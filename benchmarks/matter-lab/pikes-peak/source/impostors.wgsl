// The capture pass shares the crown recipes, sky exposure and needle
// fields with pineVS. The stored lighting inputs are independent of the sun.
@group(0) @binding(29) var crownPaint:texture_2d<f32>;
@group(0) @binding(30) var crownRelief:texture_2d<f32>;
@group(0) @binding(31) var<uniform> crownAngles:array<vec4f,64>;
struct Capture {
 @builtin(position) clip:vec4f,
 @location(0) uv:vec2f,
 @location(1) @interpolate(flat) a:vec4f,
 @location(2) @interpolate(flat) b:vec4f,
 @location(3) @interpolate(flat) paint:vec4f,
 @location(4) @interpolate(flat) right:vec3f,
 @location(5) @interpolate(flat) up:vec3f,
 @location(6) @interpolate(flat) towards:vec3f,
 @location(7) plane:vec2f,
 @location(8) st:vec2f
}
struct CrownData { @location(0) pigment:vec4f, @location(1) relief:vec4f }
fn tileOrigin(index:u32)->vec2f{
 return vec2f(f32(index%32u),f32(index/32u))*(1./32.);
}
const CROWN_WIDTH=.656;
const CROWN_HEIGHT=1.144;
@vertex fn imprintCrown(@builtin(vertex_index) vertex:u32,@builtin(instance_index) index:u32)->Capture{
 var out:Capture;
 out.clip=vec4f(0.,0.,-1.,1.);
 let part=pineParts[(index>>6u)*1024u+vertex/6u];
 if(part.a.w<=0.||part.scatter.w>1.5){return out;}
 let rotator=crownAngles[index&63u];
 let right=vec3f(rotator.x,0.,-rotator.y);
 let towards=vec3f(rotator.y*rotator.z,rotator.w,rotator.x*rotator.z);
 let up=cross(towards,right);
 let origin=vec3f(0.,.5,0.);
 let a=part.a.xyz-origin;let b=part.b.xyz-origin;
 let p=vec2f(dot(a,right),dot(a,up));
 let q=vec2f(dot(b,right),dot(b,up));
 let uv=QUAD[vertex%6u];
 let axis=q-p;
 let unit=select(vec2f(1.,0.),axis*inverseSqrt(max(dot(axis,axis),1.e-11)),dot(axis,axis)>1.e-11);
 let plane=mix(p,q,uv.x)+part.a.w*1.025*(unit*(2.*uv.x-1.)+vec2f(-unit.y,unit.x)*(2.*uv.y-1.));
 let st=.5+plane/vec2f(CROWN_WIDTH,-CROWN_HEIGHT);
 let tile=tileOrigin(index)+st*(1./32.);
 out.clip=vec4f(tile*vec2f(2.,-2.)+vec2f(-1.,1.),.5,1.);
 out.uv=uv;out.st=st;out.plane=plane;
 out.a=vec4f(a,part.a.w);out.b=vec4f(b,part.b.w);
 out.right=right;out.up=up;out.towards=towards;
 let gain=.29+part.scatter.x*.31+.62*part.scatter.y;
 let filtered=mix(vec3f(.52,.65,.84),vec3f(1.15,1.12,1.08),part.scatter.z);
 out.paint=vec4f(part.albedo.rgb*gain*filtered,part.albedo.w);
 return out;
}
struct CrownBake { @location(0) pigment:vec4f, @location(1) relief:vec4f, @builtin(frag_depth) depth:f32 }
@fragment fn bakeCrown(v:Capture)->CrownBake{
 let du=dpdx(v.uv);let dv=dpdy(v.uv);
 if(any(abs(v.st-.5)>vec2f(.5))){discard;}
 let ray=v.towards;
 let axis=v.b.xyz-v.a.xyz;
 let side=axis-ray*dot(axis,ray);
 let point=v.plane.x*v.right+v.plane.y*v.up;
 let t=sat(dot(point-v.a.xyz,side)/max(.00000001,dot(side,side)));
 let mid=v.a.xyz+t*axis;
 let delta=point-mid+ray*dot(ray,mid);
 let width=mix(v.a.w,v.b.w,t);
 let d2=width*width-dot(delta,delta);
 if(d2<0.){discard;}
 var albedo=v.paint.rgb;
 var depth=sqrt(d2);
 if(v.paint.w>=0.){
  let m=textureSampleGrad(pineSprays,clampSam,v.uv,i32(v.paint.w),du*.76,dv*.76);
  if(m.a<.398){discard;}
  depth*=.25+.79*m.g;
  let tint=vec3f(.61,.73,.79)+vec3f(.57,.39,.17)*(.28+.72*m.r);
  albedo*=tint*(.22+.99*m.r)*(.41+.97*m.g);
 }else{
  albedo*=.76;
 }
 let n=normalize(delta+ray*depth+axis*((v.a.w-v.b.w)/max(.000001,dot(axis,axis)))+vec3f(.00001));
 let z=dot(mid,ray)+depth;
 return CrownBake(vec4f(sqrt(albedo),1.),vec4f(n*.5+.5,.5+.84*z),.5-.84*z);
}
@fragment fn crownMip(v:SkyV)->CrownData{
 let p=vec2i(v.clip.xy)*2;
 let a=textureLoad(crownPaint,p,0)+textureLoad(crownPaint,p+vec2i(0,1),0)
      +textureLoad(crownPaint,p+vec2i(1,0),0)+textureLoad(crownPaint,p+vec2i(1,1),0);
 let b=textureLoad(crownRelief,p,0)+textureLoad(crownRelief,p+vec2i(0,1),0)
      +textureLoad(crownRelief,p+vec2i(1,0),0)+textureLoad(crownRelief,p+vec2i(1,1),0);
 // Preserve the projected coverage of subpixel twigs without allowing the
 // premultiplied colour or normals to darken at the transparent edges.
 let weight=min(.269,1./max(.001,a.a));
 return CrownData(a*weight,b*weight);
}

// Select adjacent images on each of two latitude rings, with azimuth
// wrapping within each ring. The polar image rotates with its local basis.
struct CrownRing { a:vec2f,b:vec2f,f:f32 }
fn crownRing(kind:u32,level:i32,turn:f32,under:bool)->CrownRing{
 var first=0u;var n=16u;
 switch(level){
  case 1:{ first=16u;n=12u; }
  case 2:{ first=40u;n=8u; }
  case 3:{ first=56u;n=3u; }
  case 4:{ first=62u;n=1u; }
  default:{}
 }
 let base=kind*64u+first+select(0u,n,under&&level>0);
 let theta=fract(turn)*f32(n);
 let a=min(n-1u,u32(theta));
 return CrownRing(tileOrigin(base+a),tileOrigin(base+select(a+1u,0u,a+1u>=n)),select(fract(theta),0.,n==1u));
}
fn pineSpin(a:vec4f)->f32{return a.y*6.283185+fract(a.w)*3.18;}
fn species(a:vec4f)->u32{return u32(a.z)*4u+u32(fract(a.w)*4.);}
struct CrownV {
 @builtin(position) clip:vec4f,
 @location(0) p:vec3f,
 @location(1) @interpolate(flat) origin:vec4f,
 @location(2) @interpolate(flat) tree:vec4f,
 @location(3) @interpolate(flat) low:vec4f,
 @location(4) @interpolate(flat) high:vec4f,
 @location(5) @interpolate(flat) weight:vec4f,
 @location(6) uv:vec4f,
 @location(7) @interpolate(flat) orient:vec2f
}
fn crownPlane(v:Inst,i:u32,sunPass:bool)->CrownV{
 var out:CrownV;
 out.clip=vec4f(0.,0.,-1.,1.);
 let root=v.a.xyz;let h=v.a.w;
 var fade=0.;
 if(!sunPass){
  fade=pineWeight(root,v.b.w);
  if(fade>=1.){return out;}
 }
 let center=root+vec3f(0.,.5*h,0.);
 let Vdir=select(C.eye.xyz-center,C.sun.xyz,sunPass);
 let width=.82+.36*v.b.x;
 let tangent2=select(vec2f(0.,1.),Vdir.xz*inverseSqrt(max(dot(Vdir.xz,Vdir.xz),1.e-9)),dot(Vdir.xz,Vdir.xz)>1.e-9);
 let horizontal=max(.00001,length(Vdir.xz));
 let yz=normalize(vec2f(horizontal,Vdir.y*width));
 let right=vec3f(tangent2.y,0.,-tangent2.x);
 let up=vec3f(-tangent2.x*yz.y*width,yz.x,-tangent2.y*yz.y*width);
 let angle=pineSpin(v.b);
 let ca=cos(angle);let sa=sin(angle);
 let azimuth=vec2f(ca*tangent2.x+sa*tangent2.y,ca*tangent2.y-sa*tangent2.x);
 let turn=atan2(azimuth.x,azimuth.y+1.e-8)*.1591549431;
 let level=min(4.,2.54647909*atan2(abs(yz.y),yz.x));
 let row=min(3,i32(level));
 let under=yz.y<0.;
 let variant=species(v.b);
 let low=crownRing(variant,row,turn,under);
 let high=crownRing(variant,row+1,turn,under);
 let xy=(QUAD[i]-.5)*vec2f(CROWN_WIDTH,-CROWN_HEIGHT);
 let baseUV=.5+xy/vec2f(CROWN_WIDTH,-CROWN_HEIGHT);
 var hiUV=baseUV;
 if(row==3){
  let s=select(1.,-1.,under);
  let q=vec2f(azimuth.y,s*azimuth.x);
  hiUV=.5+(mat2x2f(q,vec2f(-q.y,q.x))*xy)/vec2f(CROWN_WIDTH,-CROWN_HEIGHT);
 }
 var p=center+h*(right*xy.x*width+up*xy.y);
 if(!sunPass&&C.tune.x>.5){
  let phase=dot(root.xz,vec2f(.013,.038))+.14*C.eye.w;
  let wind=vec3f(.0019,0.,-.00072)*h*(pineGust(phase)+.32*pineGust(2.31*phase+fract(v.b.w)));
  p+=wind*(.5+xy.y)*(.5+xy.y);
 }
 out.clip=select(C.vp*vec4f(p,1.),C.sl*vec4f(p,1.),sunPass);
 out.p=p;out.origin=v.a;out.tree=v.b;
 out.low=vec4f(low.a,low.b);out.high=vec4f(high.a,high.b);
 out.weight=vec4f(low.f,high.f,level-f32(row),fade);
 out.uv=vec4f(baseUV,hiUV);out.orient=vec2f(ca,sa);
 return out;
}
@vertex fn distantTree(v:Inst,@builtin(vertex_index) i:u32)->CrownV{return crownPlane(v,i,false);}
@vertex fn treeSilhouette(v:Inst,@builtin(vertex_index) i:u32)->CrownV{return crownPlane(v,i,true);}
fn crownUV(uv:vec4f,lod:f32)->vec4f{
 let size=vec2f(textureDimensions(crownPaint));
 let pad=(16.*exp2(ceil(lod)))/size;
 return clamp(uv,pad.xyxy,vec4f(1.)-pad.xyxy)*(1./32.);
}
fn crownChannels(map:texture_2d<f32>,v:CrownV,st:vec4f,lod:f32)->vec4f{
 let a=textureSampleLevel(map,clampSam,v.low.xy+st.xy,lod);
 let b=textureSampleLevel(map,clampSam,v.low.zw+st.xy,lod);
 let lower=mix(a,b,v.weight.x);
 if(v.weight.z<.012){return lower;}
 let c=textureSampleLevel(map,clampSam,v.high.xy+st.zw,lod);
 let d=textureSampleLevel(map,clampSam,v.high.zw+st.zw,lod);
 return mix(lower,mix(c,d,v.weight.y),v.weight.z);
}
@fragment fn cutCrown(v:CrownV){
 // One nearest capture is sufficient for the stationary sun. Do not
 // allow the camera angle, wind or LOD to invalidate the shadow cache.
 let upper=v.weight.z>.5;
 let pair=select(v.low,v.high,upper);
 let at=select(pair.xy,pair.zw,select(v.weight.x,v.weight.y,upper)>.5);
 let uv=select(v.uv.xy,v.uv.zw,upper);
 if(textureSampleLevel(crownPaint,clampSam,at+clamp(uv,vec2f(.009),vec2f(.991))*(1./32.),0.).a<.40){discard;}
}
@fragment fn shadeCrown(v:CrownV)->@location(0)vec4f{
 let span=vec2f(textureDimensions(crownPaint))*(1./32.);
 let footprint=max(length(dpdx(v.uv.xy)*span),length(dpdy(v.uv.xy)*span));
 let lod=clamp(.5*log2(max(.0001,footprint*footprint))-.22,0.,4.);
 if(pineMask(v.clip.xy)<v.weight.w){discard;}
 let st=crownUV(v.uv,lod);
 let tex=crownChannels(crownPaint,v,st,lod);
 let local=v.p-v.origin.xyz;
 let h=v.origin.w;
 let dif=v.p-C.eye.xyz;
 let dist=length(dif);
 if(tex.a<mix(.392,.252,smoothstep(130.,850.,dist))){discard;}
 let ray=dif/dist;
 let above=sat(local.y/h);
 let trunk=tex.r>tex.g*1.08;
 if(!trunk&&dist<32.){
  let arm=C.body.xyz+.57*C.by.xyz-C.eye.xyz;
  let closest=dif-arm*sat(dot(dif,arm)/max(.01,dot(arm,arm)));
  if(pineMask(v.clip.xy)>smoothstep(.17,1.46,dot(closest,closest))){discard;}
 }
 let near=1.-smoothstep(168.,315.,dist);
 var surf=v.p;
 let axisNormal=normalize(vec3f(local.x,.13*h,local.z)-ray*(.105*h));
 var normal=axisNormal;
 if(near>0.){
  let map=crownChannels(crownRelief,v,st,lod)/tex.a;
  let n=map.xyz*2.-1.;
  let spin=mat2x2f(v.orient,vec2f(-v.orient.y,v.orient.x));
  let radial=vec3f(spin*n.xz,n.y).xzy;
  normal=normalize(mix(axisNormal,radial+.06*axisNormal,near));
  surf-=ray*h*(map.w-.5)*1.190476*near;
 }
 let radial=(surf.xz-v.origin.xz)/h;
 let outward=radial*inverseSqrt(max(dot(radial,radial),1.e-8));
 let air=sat(length(radial)/(.215-.154*above));
 let gap=smoothstep(.34,1.44,air+.74*dot(outward,C.sun.xz)+.43*above+.3*C.sun.y);
 let tint=mix(vec3f(.89,.976,.987),vec3f(1.29,1.067,.772),v.tree.x)*(.76+.63*v.tree.y);
 let c=tex.rgb/tex.a;
 let paint=c*c*tint;
 let cover=sunVisibility(surf,normal,1);
 let beam=C.beam.rgb*mix(.29,1.,cover);
 let sky=.32+.68*above;
 let fill=sky*vec3f(.23,.34,.48)*(.63+.36*air);
 let sun=sat(.425+.83*dot(normal,C.sun.xyz));
 let tier=mix(vec3f(.69,.79,.95),vec3f(1.03,1.035,.95),gap);
 let scatter=pow(sat(dot(ray,C.sun.xyz)),4.);
 var color=paint*tier*(fill+beam*(.208+sun*(.43+.99*gap)));
 color+=vec3f(.042,.057,.022)*gap*.28*cover*sky;
 color+=C.beam.rgb*vec3f(.11,.16,.044)*scatter*sky*cover*(.24+air)*.68;
 if(C.tune.x>.5){
  let trans=sat(.24-dot(normal,C.sun.xyz))*(.24+.76*gap)*.68*sky;
  color+=beam*vec3f(.062,.081,.026)*trans*(.60+scatter)*.78+paint*vec3f(.016,.037,.073)*sky*(1.-cover);
 }
 if(trunk){color=paint*(.38*vec3f(.51,.59,.72)+sat(.10+dot(normal,C.sun.xyz)*.92)*beam);}
 return vec4f(fog(color,dist,ray),1.);
}
