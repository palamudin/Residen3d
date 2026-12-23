// Three camera-independent cascades. 32 x 12 x 32 texels per level.
// Each slice is a horizontal xz plane. One texel stores reflected light and
// the fraction of unblocked sky, including trees outside the current view.
@group(0) @binding(19) var irradiance:texture_2d<f32>;
fn originGI(layer:i32)->vec3f{if(layer==2){return vec3f(-256.,-8.,-256.);}return select(vec3f(-80.,-6.,-112.),vec3f(-15.,-2.,-11.),layer==1);}
fn extentGI(layer:i32)->vec3f{if(layer==2){return vec3f(512.,144.,512.);}return select(vec3f(160.,44.,160.),vec3f(30.,9.,22.),layer==1);}
fn cascade(p:vec3f,layer:i32)->vec4f{
 let q=clamp((p-originGI(layer))/extentGI(layer),vec3f(.015625,.041667,.015625),vec3f(.984375,.95833,.984375));
 let g=q.y*12.-.5;
 let uv=vec2f((q.x+f32(layer))/3.,(floor(g)+q.z)/12.);
 let a=textureSampleLevel(irradiance,clampSam,uv,0.);
 let b=textureSampleLevel(irradiance,clampSam,uv+vec2f(0.,1./12.),0.);
 return mix(a,b,fract(g));
}
fn diffuseGI(p:vec3f,n:vec3f)->vec4f{
 let u=abs((p-originGI(0))/extentGI(0)-.5);
 let l=abs((p-originGI(1))/extentGI(1)-.5);
 let near=1.-smoothstep(.37,.477,max(l.x,max(l.y,l.z)));
 let far=1.-smoothstep(.41,.49,max(u.x,max(u.y,u.z)));
 if(any(abs(islandUV(p)-.5)>vec3f(.49))||C.quality.z<.5){return vec4f(0.,0.,0.,1.);}
 var result=cascade(p+n*1.53,0);
 if(far<1.){result=mix(cascade(p+n*4.4,2),result,far);}
 if(near>.0){result=mix(result,cascade(p+n*.42,1),near);}
 // Progressive rays replace the static diffuse bounce inside the trace domain.
 if(C.opts.x>1.5){return vec4f(0.,0.,0.,result.w);}
 return result;
}
@fragment fn lightCache(in:SkyV)->@location(0) vec4f{
 let layer=i32(in.clip.x/32.);let close=layer==1;
 let coords=vec3f(in.clip.x%32.,floor(in.clip.y/32.)+.5,in.clip.y%32.);
 var p=originGI(layer)+extentGI(layer)*coords/vec3f(32.,12.,32.);
 var c=vec3f(0.);var sky=0.;
 let count=select(select(18,32,C.opts.x>.5),14,layer==2);
 // Relocate probes that just fall below the beach.
 let d=mapScene(p);
 if(d<0.){p.y+=min(-d+.18,select(2.6,.61,close));}
 for(var i=0;i<count;i++){
  let h=2.*(f32(i)+.5)/f32(count)-1.;
  let theta=f32(i)*2.399963+hash2(coords.xz)*1.81;
  let radial=sqrt(1.-h*h);
  let r=vec3f(radial*cos(theta),h,radial*sin(theta));
  let t=shoot(p,r,select(55.,20.,close));
  if(t<0.){sky+=max(0.,h);continue;}
  let hit=p+t*r;let n=gradient(hit);
  let surface=sdfColor(hit-n*cellSize(hit)*.68);
  var trans=lightAt(hit+n*.17);
  if(layer==2&&dot(n,C.sun.xyz)>0.&&shoot(hit+n*1.9,C.sun.xyz,24.)>0.){trans=0.;}
  let sunlight=C.beam.rgb*sat(dot(n,C.sun.xyz))*trans;
  // Visible ray hits carry both direct light and reflected radiance from
  // the preceding solve. Sample the adjacent free-space side, in this cascade.
  let next=cascade(hit+n*select(1.46,.34,close),layer);
  let bleed=min(next.rgb,vec3f(.87))*(.41+.27*sat(-dot(r,n)));
  let source=surface*surface*(C.fill.rgb*.83+sunlight+bleed+campLamp(hit));
  c+=min(vec3f(1.65),source)*(.36+.64*sat(-dot(n,r)));
 }
 return vec4f(1.66*c/f32(count),sat(4.*sky/f32(count)));
}
