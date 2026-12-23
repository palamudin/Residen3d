// Near crowns use distance fields. The far pass and this pass test
// complementary coverage with the same stationary interleaved gradient.
fn pineWeight(root:vec3f,word:f32)->f32{
 let r=C.quality.x;let row=floor(word);
 if(r<=0.||row<1.){return 0.;}
 // Match pineReach() exactly, including the seed's binary shift.
 let end=r*(1.-.05*(row-1.)-.109*fract(word*8.));
 return 1.-smoothstep(end-.245*r,end,length(root.xz-C.eye.xz));
}
fn pineMask(p:vec2f)->f32{
 return fract(52.982*fract(dot(floor(p),vec2f(.06711056,.00583715))));
}
struct PinePart {a:vec4f,b:vec4f,albedo:vec4f,scatter:vec4f}
struct PineTree {root:vec4f,spin:vec4f,tint:vec4f}
@group(0) @binding(36) var<storage,read> pineTrees:array<PineTree>;
@group(0) @binding(26) var<storage,read> pineParts:array<PinePart>;
@group(0) @binding(27) var pineSprays:texture_2d_array<f32>;
struct PineVertex{
 @builtin(position) clip:vec4f,
 @location(0) ray:vec3f,
 @location(1) @interpolate(flat) a:vec4f,
 @location(2) @interpolate(flat) b:vec4f,
 @location(3) @interpolate(flat) paint:vec4f,
 @location(4) @interpolate(flat) params:vec4f,
 @location(5) uv:vec2f
}
// Wind deflects the upper crown in a coherent gust. The same deformation
// is evaluated at each attachment height so neighbouring segments stay joined.
fn pineGust(t:f32)->f32{
 let f=4.*abs(fract(t)-.5)-1.;
 return .5*f*(3.-f*f);
}
@vertex fn pineVS(@location(0) key:u32,@location(1) coverage:f32,@builtin(vertex_index) id:u32)->PineVertex{
 let tree=pineTrees[key>>16u];
 let root=tree.root.xyz;let h=tree.root.w;
 let part=pineParts[(key&65535u)+(id>>2u)];
 var output:PineVertex;
 output.clip=vec4f(0.,0.,-1.,1.);
 if(part.a.w<=0.){return output;}
 let spin=mat2x2f(tree.spin.xy,vec2f(-tree.spin.y,tree.spin.x));
 let local=root-C.eye.xyz;
 var a=local+vec3f(spin*part.a.xz,h*part.a.y).xzy;
 var b=local+vec3f(spin*part.b.xz,h*part.b.y).xzy;
 // Never remove a collidable stem (-1). Thin only individual sprays
 // between the lens and car so a crash does not pop the entire tree.
 var weight=coverage;
 if(part.albedo.w!= -1.&&dot(local.xz,local.xz)<1024.){
  let span=C.body.xyz+.57*C.by.xyz-C.eye.xyz;
  let center=.5*(a+b);
  let along=sat(dot(center,span)/max(.01,dot(span,span)));
  let s=center-along*span;
  let r=.26+.67*along;
  weight*=smoothstep(.39*r*r,(r+.64)*(r+.64),dot(s,s));
  if(weight<=0.){return output;}
 }
 if(C.tune.x>.5){
  let phase=dot(root.xz,vec2f(.013,.038))+.14*C.eye.w;
  let wind=vec3f(.0019,0.,-.00072)*h*(pineGust(phase)+.32*pineGust(2.31*phase+tree.spin.w));
  a+=wind*part.a.y*part.a.y;
  b+=wind*part.b.y*part.b.y;
 }
 let axis=b-a;
 let ortho=cross(axis,a+b);
 let side=ortho*inverseSqrt(max(.00000001,dot(ortho,ortho)));
 let lim=cross(a+b,side);
 let facing=lim*inverseSqrt(max(.00000001,dot(lim,lim)));
 let r=part.a.w*h;
 let uv=vec2f(f32(id&1u),1.-f32((id>>1u)&1u));
 // The proxy only limits raster work. Intersection, surface normal,
 // width, shading, and fragment depth are calculated against the field.
 let proxy=mix(a,b,uv.x)+r*1.025*(side*(2.*uv.y-1.)+facing*(2.*uv.x-1.));
 output.clip=C.vp*vec4f(proxy,0.);
 output.clip.z-=.085*6900./(6900.-.085);
 output.ray=proxy;
 output.a=vec4f(a,r);output.b=vec4f(b,part.b.w*h);
 let height=part.scatter.x;
 let open=part.scatter.y;
 // The baked local sky visibility retains tier shadows as the tree turns
 // through the light. Direct transmission varies along the sun direction.
 let outward=normalize((b-local).xz+vec2f(.00001));
 let facingSun=dot(outward,C.sun.xz);
 let sunGap=smoothstep(.34,1.44,open+.74*facingSun+.43*height+.3*C.sun.y);
 let gain=.29+height*.31+.62*open;
 let tier=mix(vec3f(.69,.79,.95),vec3f(1.03,1.035,.95),sunGap);
 let lightWrap=select(vec3f(1.),tier,part.albedo.w>=0.);
 let filtered=mix(vec3f(1.),mix(vec3f(.52,.65,.84),vec3f(1.15,1.12,1.08),part.scatter.z),C.tune.x);
 output.paint=vec4f(part.albedo.rgb*tree.tint.rgb*gain*lightWrap*filtered,part.albedo.w);
 output.params=vec4f(weight,height,open,sunGap);
 output.uv=uv;
 return output;
}
struct PineHit{@location(0) color:vec4f,@builtin(frag_depth) depth:f32}
@fragment fn pineFS(v:PineVertex)->PineHit{
 let du=dpdx(v.uv);let dv=dpdy(v.uv);
 if(v.params.x<1.&&pineMask(v.clip.xy)>=v.params.x){discard;}
 let axis=v.b.xyz-v.a.xyz;
 let ray=normalize(v.ray);
 let forward=dot(ray,axis);
 let segment=dot(axis,axis);
 let t=sat((dot(v.a.xyz,ray)*forward-dot(axis,v.a.xyz))/max(.0000001,segment-forward*forward));
 let mid=v.a.xyz+axis*t;
 let d=dot(mid,ray);
 let offset=ray*d-mid;
 let radius=mix(v.a.w,v.b.w,t);
 // Zero is the tapered distance field boundary. Compare squared
 // distances so misses and empty needle texels cost no square root.
 let plane=radius*radius-dot(offset,offset);
 if(plane<0.){discard;}
 let leaf=v.paint.w>=0.;
 var scale=1.;
 var tex=vec4f(1.);
 if(leaf){
  // Distance to the union of needle capsules cuts into the bough envelope.
  // Mips carry integrated coverage to avoid glitter at grazing angles.
  let bias=1.07-.11*C.quality.y;
  let m=textureSampleGrad(pineSprays,clampSam,v.uv,i32(v.paint.w),du*bias,dv*bias);
  let size=(abs(du)+abs(dv))*vec2f(256.,128.);
  let footprint=max(size.x,size.y);
  let needleDistance=(.5-m.b)*5.1;
  let cover=mix(.5-needleDistance,m.a,smoothstep(.56,2.6,footprint));
  if(cover<mix(.515,.398,smoothstep(2.,18.,footprint))){discard;}
  tex=m;
  scale=.25+.79*m.g;
 }
 let depth=sqrt(plane)*scale;
 let surface=ray*(d-depth);
 let viewZ=dot(C.aim.xyz,surface);
 if(viewZ<.085){discard;}
 let radial=normalize(offset-ray*depth+vec3f(.000001));
 let L=C.sun.xyz;
 let normal=normalize(radial+axis*((v.a.w-v.b.w)/max(.000001,segment)));
 let shadow=sunVisibility(surface+C.eye.xyz,normal,1);
 let h=v.params.y;let air=v.params.z;
 let beam=C.beam.rgb*mix(.29,1.,shadow);
 var color=vec3f(0.);
 if(leaf){
  let tip=.28+.72*sat(tex.r);
  let sky=.32+.68*h;
  let sun=sat(.32+.83*dot(normal,L)+.21*tex.g);
  let scatter=pow(sat(dot(ray,L)),4.);
  let tint=vec3f(.61,.73,.79)+vec3f(.57,.39,.17)*tip;
  let reflectance=v.paint.rgb*tint*(.22+.99*tex.r)*(.41+.97*tex.g);
  let gap=v.params.w;
  let edgeLight=gap*smoothstep(.22,.95,t)*tip;
  let fill=sky*vec3f(.23,.34,.48)*(.63+.36*air);
  color=reflectance*(fill+beam*(.09+sun*(.43+.99*gap)+.235*t));
  color+=vec3f(.042,.057,.022)*edgeLight*shadow*sky;
  color+=C.beam.rgb*vec3f(.11,.16,.044)*scatter*sky*shadow*(.24+air)*tip;
  if(C.tune.x>.5){
   // Backlit needle wax, warm new growth and blue sky in shaded gaps.
   // The tip mask follows local distance-field relief, even below a pixel.
   let trans=sat(.24-dot(normal,L))*(.24+.76*gap)*tip*sky;
   let sheen=sat(dot(reflect(ray,normal),L));
   let glint=sheen*sheen;
   let gloss=glint*glint*glint;
   let wax=.004+.024*gloss*gloss*tex.g;
   let warm=vec3f(.062,.081,.026)*trans*(.60+scatter)*(.34+.66*tex.r);
   color+=beam*(warm+wax*air*tip)+reflectance*vec3f(.016,.037,.073)*sky*(1.-shadow);
  }
 }else{
  let p=surface-v.a.xyz;
  let bark=vec2f(atan2(normal.x,normal.z)*10.8,h*74.+p.y*4.);
  let split=abs(noise(bark+noise(bark*.32)*1.7)-.53);
  let plate=smoothstep(.012,.129,split);
  let grain=noise(bark*vec2f(3.,5.));
  let diffuse=sat(.1+dot(normal,L)*.92+.21*(grain-.5));
  color=v.paint.rgb*(.47+.52*plate+.29*grain)*(.38*vec3f(.51,.59,.72)+diffuse*beam);
 }
 let z=(viewZ-.085)*6900./(6900.-.085);
 return PineHit(vec4f(fog(color,d,ray),1.),z/viewZ);
}
