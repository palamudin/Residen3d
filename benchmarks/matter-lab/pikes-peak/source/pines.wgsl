// Near crowns use distance fields. The far pass and this pass test
// complementary coverage with the same stationary interleaved gradient.
// A drone may fly directly over a distant tree. Measure its separation
// from the vertical stem, retaining the road-level handoff inside the crown.
fn pineDistance(local:vec3f,h:f32)->f32{
 if(C.extra.z!=9.){return length(local.xz);}
 let dy=max(0.,max(local.y,-local.y-h));
 return sqrt(dot(local.xz,local.xz)+dy*dy);
}
fn pineWeight(root:vec3f,h:f32,word:f32)->f32{
 let r=C.quality.x;let row=floor(word);
 if(r<=0.||row<1.){return 0.;}
 // Match pineReach() exactly, including the seed's binary shift.
 let end=r*(1.-.05*(row-1.)-.109*fract(word*8.));
 return 1.-smoothstep(end-.245*r,end,pineDistance(root-C.eye.xyz,h));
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
// Match pigment in the live crown and all 64 atlas directions. Some
// high-elevation stands have a blue, waxy cuticle. Older sheltered
// needles tend toward ochre, leaving the exposed end growth fresh.
fn crownPigment(seed:f32,altitude:f32,age:f32)->vec3f{
 let mature=smoothstep(.51,.94,fract(seed*37.793));
 let high=smoothstep(2930.,3610.,altitude);
 let wax=smoothstep(.23,.97,fract(seed*51.75))*(.61+.39*high);
 let straw=mature*sat(.23+.77*age);
 return mix(vec3f(.94,1.,.98),vec3f(.84,1.04,1.37),wax)
       *mix(vec3f(1.),vec3f(1.84,.94,.72),straw);
}
@vertex fn pineVS(@location(0) key:u32,@location(1) coverage:f32,@builtin(vertex_index) id:u32)->PineVertex{
 let tree=pineTrees[key>>16u];
 let root=tree.root.xyz;let h=tree.root.w;
 let index=(key&16383u)+(id>>2u);
 let shoot=(key>>14u)&3u;
 let part=pineParts[index];
 var output:PineVertex;
 output.clip=vec4f(0.,0.,-1.,1.);
 if(part.a.w<=0.||(shoot>0u&&part.albedo.w<0.)){return output;}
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
 var r=part.a.w*h;
 var endRadius=part.b.w*h;
 var pigment=part.albedo;
 if(C.apex.z>.5&&part.albedo.w>=0.){
  let range=pineDistance(local,h);
  let scaled=range*min(1.,C.aim.w/.445)/h;
  let live=(1.-smoothstep(2.37,5.5,scaled))*(1.-smoothstep(.32,.49,range/max(C.quality.x,.01)));
  let age=1.-.55*part.scatter.x-.45*part.scatter.y;
  let tint=crownPigment(tree.spin.w,root.y,age);
  let id0=vec2f(f32(index),tree.spin.w*487.);
  let habit=hash2(id0);
  let bud=hash2(id0.yx+f32(shoot)*7.31);
  // Replace the envelope by its leader and three shorter sprays. The
  // attachment is on the bent, wind-displaced axis. Local asymmetry is
  // seeded by tree and bough, independent of sample time or camera.
  var gain=1.+(.28*habit-.14)*live;
  if(shoot>0u){
   if(live<.01){return output;}
   let stem=b-a;
   let side=normalize(vec3f(-stem.z,.000001,stem.x));
   let crossAxis=normalize(cross(stem,side)+vec3f(.000001));
   let phase=(f32(shoot)-1.)*2.094395+habit*5.95+.57*bud;
   let direction=side*cos(phase)+crossAxis*sin(phase);
   let joint=.16+.32*bud+.086*f32(shoot);
   let extent=min(1.-joint,.26+.22*habit);
   let offset=direction*(1.14+.93*bud)+vec3f(0.,.46*part.scatter.x-.24,0.);
   a+=joint*stem;
   b=a+live*(extent*stem+r*offset);
   r*=live*(.27+.25*habit);
   endRadius=r*(.37+.28*bud);
   gain*=.84+.53*bud;
   pigment.w=floor(bud*8.);
  }else{
   // The old broad proxy is restored as the side shoots recede.
   r*=1.-live*(.46-.18*habit);
   endRadius*=1.-live*(.61-.23*bud);
  }
  pigment=vec4f(pigment.rgb*tint*gain,pigment.w);
 }
 let axis=b-a;
 let ortho=cross(axis,a+b);
 let side=ortho*inverseSqrt(max(.00000001,dot(ortho,ortho)));
 let lim=cross(a+b,side);
 let facing=lim*inverseSqrt(max(.00000001,dot(lim,lim)));
 let uv=vec2f(f32(id&1u),1.-f32((id>>1u)&1u));
 // The proxy only limits raster work. Intersection, surface normal,
 // width, shading, and fragment depth are calculated against the field.
 let proxy=mix(a,b,uv.x)+r*1.025*(side*(2.*uv.y-1.)+facing*(2.*uv.x-1.));
 output.clip=C.vp*vec4f(proxy,0.);
 output.clip.z-=viewNear()*viewScale();
 output.ray=proxy;
 output.a=vec4f(a,r);output.b=vec4f(b,endRadius);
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
 output.paint=vec4f(pigment.rgb*tree.tint.rgb*gain*lightWrap*filtered,pigment.w);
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
  let bias=(1.07-.11*C.quality.y)*select(1.,.84,C.apex.z>.5);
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
 if(viewZ<viewNear()){discard;}
 let radial=normalize(offset-ray*depth+vec3f(.000001));
 let L=C.sun.xyz;
 let normal=normalize(radial+axis*((v.a.w-v.b.w)/max(.000001,segment)));
 let shadow=sunVisibility(surface+C.eye.xyz,normal,1);
 let h=v.params.y;let air=v.params.z;
 let beam=C.beam.rgb*mix(.29,1.,shadow);
 var color=vec3f(0.);
 if(leaf){
  let tip=.28+.72*sat(tex.r);
  let tint=vec3f(.76,.81,.83)+vec3f(.38,.30,.13)*tip;
  let reflectance=v.paint.rgb*tint*(.22+.99*tex.r)*(.41+.97*tex.g);
  color=coniferLight(ray,normal,reflectance,h,air,v.params.w,shadow,tip);
 }else{
  let p=surface-v.a.xyz;
  var bark=vec2f(atan2(normal.x,normal.z)*10.8,h*74.+p.y*4.);
  let closeBark=C.apex.z>.5&&v.paint.w== -1.;
  if(closeBark){
   // Continuous world height keeps fissures joined across stem segments.
   let y=(surface.y+C.eye.y)*3.7;
   bark=vec2f(atan2(normal.x,normal.z)*4.774648,y);
  }
  let split=abs(noise(bark+noise(bark*.32)*1.7)-.53);
  let plate=smoothstep(.012,.129,split);
  let grain=noise(bark*vec2f(3.,5.));
  let diffuse=sat(.1+dot(normal,L)*.92+.21*(grain-.5));
  color=v.paint.rgb*(.47+.52*plate+.29*grain)*(.38*vec3f(.51,.59,.72)+diffuse*beam);
  if(closeBark&&viewZ<32.){
   let lichen=smoothstep(.68,.82,noise((surface+C.eye.xyz).xy*5.7)+.23*(grain-.5));
   let flake=mix(vec3f(.25,.29,.33),vec3f(1.37,1.16,1.07),plate)*(.65+.73*grain);
   color*=mix(vec3f(1.),mix(flake,vec3f(1.16,1.58,1.31),lichen),1.-smoothstep(18.,32.,viewZ));
  }
 }
 let z=(viewZ-viewNear())*viewScale();
 return PineHit(vec4f(fog(color,d,ray),1.),z/viewZ);
}
