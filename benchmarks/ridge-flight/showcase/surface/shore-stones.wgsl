// The two triangles bound a ray domain only. The actual silhouette,
// surface normal and depth come from a convex intersection of three
// signed sphere fields in the rotated, scaled frame of the fragment.
const lightDir=vec3f(.49010709,.45404007,-.74407168);
struct Stone {
  @builtin(position) clip:vec4f,
  @location(0) offset:vec3f,
  @location(1) @interpolate(flat) center:vec3f,
  @location(2) @interpolate(flat) extent:vec3f,
  @location(3) @interpolate(flat) turn:vec2f,
  @location(4) @interpolate(flat) seed:vec4f
}
@vertex fn vertex(@builtin(vertex_index) i:u32,@location(0) place:vec4f,
  @location(1) shape:vec4f,@location(2) seed:vec4f)->Stone {
  let corners=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(1.,1.),
    vec2f(-1.,-1.),vec2f(1.,1.),vec2f(-1.,1.));
  // The near orthographic pass uses the same camera as the meadow.
  let camera=select(vec3f(frame.eye.x,abs(frame.eye.y),frame.eye.z),frame.rays[0].xyz,sunPass);
  let d=distance(camera,place.xyz);
  let far=min(40.,7.+place.w*207.);
  if d>=far {
    return Stone(vec4f(0.,0.,2.,1.),vec3f(0.),place.xyz,vec3f(1.),shape.xy,seed);
  }
  let extent=vec3f(place.w,shape.zw)*(1.-smoothstep(.72*far,far,d));
  let eye=frame.eye-place.xyz;
  let n=select(normalize(eye),lightDir,sunPass);
  let tangent=normalize(cross(select(vec3f(0.,1.,0.),vec3f(1.,0.,0.),abs(n.y)>.99),n));
  let UV=corners[i];
  let bound=extent.x*inverseSqrt(max(.6,1.-extent.x*extent.x/max(.01,dot(eye,eye))));
  let delta=(tangent*UV.x+cross(n,tangent)*UV.y)*bound;
  return Stone(frame.clip*vec4f(place.xyz+delta,1.),delta,place.xyz,extent,shape.xy,seed);
}

fn interval(p:vec3f,v:vec3f,r:f32)->vec2f {
  let t=-dot(v,p);
  let h=p+v*t;
  let disc=r*r-dot(h,h);
  if disc<0. {discard;}
  let root=sqrt(max(0.,disc));
  return vec2f(t-root,t+root);
}
struct RockHit { p:vec3f, normal:vec3f, local:vec3f, depth:f32 }
fn hitStone(s:Stone)->RockHit {
  let rot=mat3x3f(vec3f(s.turn.x,0.,s.turn.y),vec3f(0.,1.,0.),vec3f(-s.turn.y,0.,s.turn.x));
  // Use a ray through the proxy plane to avoid subtracting two distant
  // quadratic roots. All three intervals are in the same local units.
  let ray=select((s.center-frame.eye)+s.offset,-lightDir,sunPass);
  let v=normalize((transpose(rot)*ray)/s.extent);
  let p=(transpose(rot)*s.offset)/s.extent;
  let a=vec3f(.32+.31*s.seed.x,.16+.48*s.seed.y,-.34);
  let b=vec3f(-.32,.57-.85*s.seed.x,.28+.44*s.seed.y);
  let L=interval(p,v,1.);
  let M=interval(p-a,v,1.33);
  let H=interval(p-b,v,1.28);
  let near=max(L.x,max(M.x,H.x));
  if near>min(L.y,min(M.y,H.y)){discard;}
  let q=p+near*v;
  let world=s.center+rot*(q*s.extent);
  let clip=frame.clip*vec4f(world,1.);
  if clip.z<0.||clip.z>clip.w {discard;}
  // Signed distances soften normals at the cut edges without moving
  // the analytic intersection used for both visibility and sunlight.
  let sd=vec3f(length(q)-1.,length(q-a)-1.33,length(q-b)-1.28);
  let w=smoothstep(vec3f(-.13),vec3f(0.),sd);
  let normal=normalize(rot*((q*w.x+(q-a)*(w.y/1.33)+(q-b)*(w.z/1.28))/s.extent));
  return RockHit(world,normal,q,clip.z/clip.w);
}
@fragment fn shadowPixel(s:Stone)->@builtin(frag_depth) f32 {
  return hitStone(s).depth;
}

// Material stage
@group(1) @binding(0) var directCloud:texture_2d<f32>;
@group(1) @binding(1) var stonePigment:texture_2d<f32>;
struct SurfaceStone { @location(0) color:vec4f, @location(1) share:vec4f, @builtin(frag_depth) depth:f32 }
@fragment fn pixel(s:Stone)->SurfaceStone {
  let h=hitStone(s);
  if frame.eye.y<0. && h.p.y<0. {discard;}
  let view=normalize(frame.eye-h.p);
  let size=vec2f(textureDimensions(stonePigment));
  // Basalt and porphyry occupy adjacent 128-square tiles on both coasts.
  let tile=vec2f(select(0.,128.,s.seed.w>.65),0.);
  let pixels=frame.focalScale*frame.size.y*s.extent.x/max(.15,distance(frame.eye,h.p));
  let lod=clamp(log2(56./max(.1,pixels)),0.,6.);
  let inset=.5*exp2(ceil(lod));
  let coord=h.local.xz+h.local.y*vec2f(.31,-.14);
  let st=clamp((.5+.264*coord+.183*(s.seed.xy-.5))*128.,vec2f(inset),vec2f(128.-inset));
  let grain=textureSampleLevel(stonePigment,linearRepeat,(tile+st)/size,lod).rgb;
  let wet=1.-smoothstep(.11,.78,h.p.y);
  let stone=pow((grain+.055)/1.055,vec3f(2.4));
  let tint=mix(vec3f(.91,.95,1.),vec3f(1.26,1.06,.84),s.seed.z);
  let dust=mix(vec3f(.17,.144,.122),vec3f(.48,.445,.39),s.seed.x);
  let grey=dot(stone,vec3f(.2126,.7152,.0722));
  let base=mix(mix(stone,vec3f(grey),.62),dust,.11+.66*pow(s.seed.z,2.))*tint*(1.-.39*wet);
  let light=worldLight(h.p);
  let uv=clamp((h.p.xz+10000.)/20000.,vec2f(.00196),vec2f(.99804));
  let n=h.normal;
  let sun=textureSampleLevel(directCloud,linearRepeat,uv,0.).r*sampledSun(h.p,n,light.direct);
  let sky=vec3f(.43,.51,.63)*light.sky*(.49+.51*max(0.,n.y));
  let occlusion=.55+.45*smoothstep(-.05,.65,h.local.y);
  let halfVec=normalize(view+lightDir);
  let spec=pow(clamp(dot(halfVec,n),0.,1.),mix(17.,91.,wet))*(.025+.20*wet);
  let diffuse=max(0.,dot(lightDir,n));
  let lit=base*(sky+light.bounce)*occlusion+vec3f(1.18,1.073,.895)*sun*diffuse*(base+spec);
  let c=contactColor(lit,base*sky*occlusion);
  return SurfaceStone(c.color,c.ambientShare,h.depth);
}
