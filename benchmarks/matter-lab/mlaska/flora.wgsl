// One travelling weather field for bark, terminal shoots, grass and audio.
// Its propagation speed is a fraction of the wind speed at 10 m.
fn groveGust(xz:vec2f)->f32{
 let a=dot(xz,vec2f(.819,.574));
 let b=dot(xz,vec2f(-.574,.819));
 let u=a-1.25*C.beam.w-.67*C.surf.w;
 return .52+.29*sin(.189*u+.41*sin(.122*b))+.15*sin(.395*u+.131*b)+.04*sin(.714*u-.205*b);
}
// A broad, spatially coherent bend and a faster secondary rocking mode.
// As in stiNG, tip displacement builds with height. Do not fade lateral
// sway with distance. Only the small independent leaf flicks are filtered.
fn breezeAt(p:vec3f)->vec3f{
 let speed=C.surf.y;
 if(C.opt.w==0.||speed<.001){return vec3f(0.);}
 let gust=groveGust(p.xz);
 let phase=dot(p.xz,vec2f(.143,.176));
 let low=sin(phase-1.05*C.beam.w-.024*C.surf.w);
 let high=sin(1.7*phase-2.6*C.beam.w-.037*C.surf.w);
 let swaying=.077+(.56+.36*low+.18*high)*gust+.12*low;
 let crosswind=.233*sin(.91*phase-.94*C.beam.w-.045*C.surf.w)*gust;
 let offset=vec3f(.819,-.062,.574)*swaying+vec3f(-.574,0.,.819)*crosswind;
 return offset*min(.66,.021*speed+.00099*sq(speed))*(1.-.53*C.climate.x);
}
struct CrownMotion{shift:vec3f, shear:vec2f, pivot:f32}
fn crownMotion(a:vec4f,b:vec4f,d:f32)->CrownMotion{
 let speed=C.surf.y;
 if(C.opt.w==0.||speed<.001){return CrownMotion(vec3f(0.),vec2f(0.),0.);}
 let yaw=fract(b.w);
 let anchor=floor(b.w);
 let wind=breezeAt(a.xyz);
 let phase=dot(a.xz,vec2f(.72,.493))-2.58*C.beam.w-.088*C.surf.w;
 let wave=.56*sin(phase+yaw*2.3)+.27*sin(phase*1.91)+.17*sin(phase*2.88+yaw*3.4);
 let tip=(1.-.89*smoothstep(10.,78.,d))*min(.048,.0034*speed)*wave*(1.-C.climate.x*.69);
 let flutter=vec2f(.641,.828)*tip*min(a.w,3.1);
 if(anchor<0.){
  // Whole-plant proxies pivot about the packed ground elevation.
  let root=-anchor/128.;
  let shear=wind.xz*min(1.5,b.x/6.4)+flutter;
  return CrownMotion(vec3f(shear.x,0.,shear.y)*root,shear,root);
 }
 let flex=smoothstep(.22,7.5,(anchor-1.)*(7.5/64.));
 let tilt=wind.xz*.23*flex+flutter;
 return CrownMotion(wind*flex+vec3f(tilt.x,0.,tilt.y)*.38,tilt,0.);
}
// Crown fields share a 96³ signed lattice with the offline distance volumes.
// Far field contains four independent, 8 x 8 full-octahedron view sets.
// Each texel stores premultiplied tangent normal xy, front depth and coverage.
@group(0) @binding(28) var arbor:texture_3d<f32>;
@group(0) @binding(29) var boughs:texture_2d_array<f32>;
const crownSpan=1.43;
struct Crown{
 @builtin(position) clip:vec4f,
 @location(0) q:vec3f,
 @location(1) @interpolate(flat) origin:vec4f,
 @location(2) @interpolate(flat) style:vec4f,
 @location(3) @interpolate(flat) bend:vec4f,
 @location(4) @interpolate(flat) sight:vec3f,
 @location(5) @interpolate(flat) weights:vec3f,
 @location(6) @interpolate(flat) axis0:vec4f,
 @location(7) @interpolate(flat) axis1:vec4f,
 @location(8) @interpolate(flat) axis2:vec4f,
 @location(9) @interpolate(flat) curve:vec3f,
 @location(10) @interpolate(flat) base:vec4f,
 @location(11) plane:vec3f
}
fn crownWorld(p:vec3f,axes:vec4f)->vec3f{
 let v=vec2f(axes.x*p.x-axes.y*p.z,axes.y*p.x+axes.x*p.z);
 return vec3f(v.x,p.y,v.y);
}
fn crownLocal(p:vec3f,axes:vec4f,scale:vec3f)->vec3f{
 let q=p.xz-axes.zw*(p.y/scale.y);
 return vec3f(axes.x*q.x+axes.y*q.y,p.y,axes.x*q.y-axes.y*q.x)/scale;
}
fn octView(xy:vec2f,kind:f32)->vec4f{
 // Octahedral reflection at the four seams, including the south pole.
 var s=xy;
 if(s.x<0.||s.x>7.){s=vec2f(clamp(s.x,0.,7.),7.-s.y);}
 if(s.y<0.||s.y>7.){s=vec2f(7.-s.x,clamp(s.y,0.,7.));}
 var xz=(s+.5)*.25-1.;
 let y=1.-abs(xz.x)-abs(xz.y);
 if(y<0.){xz=(1.-abs(xz.yx))*sign(xz);}
 return vec4f(normalize(vec3f(xz.x,y,xz.y)),kind*64.+s.x+8.*s.y);
}
@vertex fn tree(@location(0)a:vec4f,@location(1)b:vec4f,@builtin(vertex_index)i:u32)->Crown{
 let uv=corner(i);
 let casting=C.opt.w==0.;
 let d=distance(vec3f(C.eye.x,abs(C.eye.y),C.eye.z),a.xyz);
 let scale=a.www*vec3f(1.,b.x/a.w,1.);
 let yaw=fract(b.w);
 let movement=crownMotion(a,b,d);
 let focus=a.xyz+movement.shift;
 let tilt=movement.shear;
 let axes=vec4f(cos(yaw*6.2831853),sin(yaw*6.2831853),tilt);
 // A moving proxy plane can trade depth with another entire crown,
 // even with a fixed camera and unchanged atlas frames. Keep its raster
 // position invariant beyond the near volume. Invert the wind instead
 // to find the moving material under each stationary pixel. A small
 // margin around the captured silhouette leaves room for the tips.
 let restAxes=vec4f(axes.xy,0.,0.);
 let rest=crownLocal(select(C.eye.xyz-a.xyz,C.sun.xyz,casting),restAxes,scale);
 let free=select(1.-smoothstep(22.,33.,d),0.,casting);
 let rasterFocus=a.xyz+movement.shift*free;
 let rasterAxes=vec4f(axes.xy,tilt*free);
 let sight=crownLocal(select(C.eye.xyz-rasterFocus,C.sun.xyz,casting),rasterAxes,scale);
 let v=safeN(sight);
 let side=safeN(vec3f(v.z+.000001,0.,-v.x));
 let top=cross(v,side);
 let expand=select(1.+.27/max(.42,dot(sight,sight))+.054*(1.-free),1.,casting);
 let planeQ=(side*(uv.x-.5)-top*(uv.y-.5))*crownSpan*expand;
 let offset=vec3f(tilt.x,0.,tilt.y)*planeQ.y;
 let p=rasterFocus+crownWorld(planeQ*scale,axes)+offset*free;
 var q=planeQ-crownLocal((movement.shift+offset)*(1.-free),axes,scale);
 var clip=project(p);
 // An eye inside a canopy must not clip the proxy. Intersect the signed
 // volume directly with perspective rays from the near plane in this case.
 if(!casting&&dot(sight,sight)<.70){
  let xy=vec2f(uv.x,1.-uv.y)*2.-1.;
  let ray=C.fwd.xyz+C.up.xyz*xy.y*C.up.w+C.right.xyz*xy.x*C.right.w;
  q=sight+crownLocal(ray,axes,scale);
  clip=vec4f(xy,.005,1.);
 }
 // Select physical images from the rest view. Wind alone cannot
 // switch the selected octahedral neighbourhood back and forth.

 var st=rest.xz/max(.000001,abs(rest.x)+abs(rest.y)+abs(rest.z));
 if(rest.y<0.){st=(1.-abs(st.yx))*select(vec2f(-1.),vec2f(1.),st>=vec2f(0.));}
 st=(st+1.)*4.-.5;
 let root=floor(st);
 let f=fract(st);
 let pivot=select(vec2f(0.,1.),vec2f(1.,0.),f.x>f.y);
 let weights=vec3f(1.-max(f.x,f.y),abs(f.x-f.y),min(f.x,f.y));
 return Crown(clip,q,vec4f(focus,a.w),vec4f(b.xyz,yaw),axes,sight,weights,
   octView(root,b.y),octView(root+pivot,b.y),octView(root+1.,b.y),vec3f(crownLocal(vec3f(tilt.x,0.,tilt.y),axes,scale).xz,movement.pivot),
   vec4f(a.xyz,d),p-C.eye.xyz);
}
// The four-vertex proxy shears linearly. Remove the excess at mid-height
// when reconstructing material positions so displacement follows height².
// Apply the inverse at the depth hit for lighting and reflection.
fn curveOffset(curve:vec3f,y:f32)->vec2f{
 let h=curve.z;
 return curve.xy*select(0.,(y+h)*(.5-y)/(.5+h),h>0.);
}
fn materialCrown(c:Crown)->Crown{
 var out=c;
 let u=curveOffset(c.curve,c.q.y);
 out.q+=vec3f(u.x,0.,u.y);
 return out;
}
struct Tip{normal:vec3f,t:f32,coverage:f32}
fn crownMap(q:vec3f,v:vec3f,frame:vec4f,lod:f32,refine:bool)->Tip{
 let z=frame.xyz;
 let side=normalize(vec3f(z.z,0.,-z.x));
 let top=cross(z,side);
 let align=1./max(.275,dot(z,v));
 let t=-dot(z,q)*align;
 let film=q+v*t;
 let st=vec2f(dot(film,side),dot(film,top))/crownSpan+.5;
 let tile=i32(frame.w);
 var data=textureSampleLevel(boughs,sm,st,tile,lod);
 if(any(abs(st-.5)>vec2f(.5))){data=vec4f(0.);}
 // Reproject along the local ray to the measured front of the cluster.
 if(refine&&data.a>.14){
  let travel=(data.z/data.a-.5)*crownSpan*align;
  let delta=vec2f(dot(v,side),dot(v,top))*travel/crownSpan;
  let next=textureSampleLevel(boughs,sm,st+delta,tile,lod);
  let valid=1.-smoothstep(.36,.51,max(abs(st.x+delta.x-.5),abs(st.y+delta.y-.5)));
  data=mix(data,next,valid*.66);
 }
 let f=max(.025,data.w);
 let packed=clamp(data.xyz/f,vec3f(0.),vec3f(1.));
 let tangent=packed.xy*2.-1.;
 let bn=side*tangent.x+top*tangent.y+z*sqrt(max(.023,1.-dot(tangent,tangent)));
 return Tip(bn*data.a,(t+(packed.z-.5)*crownSpan*align)*data.a,data.a);
}
fn crownImage(i:Crown,v:vec3f,lod:f32,refine:bool)->Tip{
 let a=crownMap(i.q,v,i.axis0,lod,refine);
 let b=crownMap(i.q,v,i.axis1,lod,refine);
 let c=crownMap(i.q,v,i.axis2,lod,refine);
 let w=i.weights;
 let alpha=dot(w,vec3f(a.coverage,b.coverage,c.coverage));
 let depth=dot(w,vec3f(a.t,b.t,c.t))/max(.025,alpha);
 let normal=safeN(a.normal*w.x+b.normal*w.y+c.normal*w.z);
 return Tip(normal,depth,alpha);
}
fn rootPoint(i:Crown,q:vec3f)->vec3f{
 let tilt=vec3f(i.bend.z,0.,i.bend.w);
 let curve=curveOffset(i.curve,q.y);
 let hit=q-vec3f(curve.x,0.,curve.y);
 return i.origin.xyz+crownWorld(hit*vec3f(i.origin.w,i.style.x,i.origin.w),i.bend)+tilt*q.y;
}
fn leafField(q:vec3f,k:f32)->vec4f{
 let xyz=clamp(q,vec3f(-.49479166),vec3f(.49479166))+.5;
 return textureSampleLevel(arbor,sm,vec3f(xyz.xy,(xyz.z+k)*.25),0.);
}
fn marchCrown(i:Crown,v:vec3f,foot:f32)->Tip{
 let inv=select(vec3f(-1.),vec3f(1.),v>=vec3f(0.))/max(vec3f(.000001),abs(v));
 let a=(-.5-i.q)*inv;
 let b=(.5-i.q)*inv;
 let front=max(a,b);let back=min(a,b);
 let end=max(back.x,max(back.y,back.z));
 var t=min(min(front.x,min(front.y,front.z)),dot(i.sight-i.q,v)-.015);
 var best=96.;
 var hit=vec4f(0.);
 var here=t;
 let limit=select(32,58,C.opts.x>.5);
 let filterWidth=clamp(foot*48.,.135,.76);
 for(var s=0;s<limit;s++){
  if(t<end){break;}
  let data=leafField(i.q+v*t,i.style.y);
  let d=(data.x*255.-128.)*.125;
  if(d<best){best=d;here=t;hit=data;}
  if(d<-.12){break;}
  t-=max(.37,d*.91)/96.;
 }
 let coverage=1.-smoothstep(-.22,filterWidth,best);
 let normal=safeN(hit.yzw*2.-1.);
 return Tip(normal,here+clamp(-best,-.49,.72)/96.,coverage);
}
@fragment fn treeDepth(in:Crown)->@builtin(frag_depth) f32{
 let v=safeN(in.sight);
 let foot=max(length(dpdx(in.q)),length(dpdy(in.q)));
 let tip=crownImage(in,v,clamp(log2(select(89.51,44.755,PHONE)*foot),0.,4.6),false);
 if(tip.coverage<.41){discard;}
 return sat(shad(rootPoint(in,in.q+tip.t*v)).z);
}
struct NeedlePixel{@location(0) color:vec4f,@builtin(sample_mask) mask:u32,@builtin(frag_depth) depth:f32}
struct StandPixel{@location(0) color:vec4f,@builtin(sample_mask) mask:u32}
fn crownShade(i:Crown,v:vec3f,tip:Tip,d:f32,lamina:vec3f,selfLight:f32)->NeedlePixel{
 let far=smoothstep(20.,83.,d);
 let threshold=mix(.472,.36,far);
 let cover=smoothstep(threshold-.18,threshold+.18,tip.coverage);
 let levels=array<u32,5>(0u,1u,9u,13u,15u);
 let left=levels[u32(round(4.*cover))];
 let shift=u32(i.style.w*31.)%4u;
 var mask=((left<<shift)|(left>>(4u-shift)))&15u;
 if(C.fwd.w>.5||C.quality.w>1.5){mask=select(0u,15u,cover>.48);}
 if(mask==0u){discard;}
 let q=i.q+v*tip.t;
 let p=rootPoint(i,q);
 if(C.fwd.w>.5&&p.y<.013){discard;}
 let dst=distance(C.eye.xyz,p);
 let eye=safeN(C.eye.xyz-p);
 let L=C.sun.xyz;
 let k=i32(i.style.y);
 let scale=vec3f(i.origin.w,i.style.x,i.origin.w);
 let n=crownWorld((tip.normal+q*.77)/scale,i.bend);
 let h=i.curve.z;
 let bendSlope=select(1.,2.*max(0.,h+q.y)/(.5+h),h>0.);
 let leaned=vec3f(n.x,n.y-bendSlope*dot(n.xz,i.bend.zw)/scale.y,n.z);
 let bn=safeN(leaned+.28*eye/scale.x);
 // Both the solar depth atlas and the diffuse probes were baked with
 // wind at zero. Sample them at the corresponding undeformed leaf. Live
 // normals still drive directional lighting, transmission and glints.
 let restHit=i.base.xyz+crownWorld(q*scale,i.bend);
 let restNormal=safeN(n+.28*safeN(C.eye.xyz-restHit)/scale.x);
 let gi=diffuseGI(restHit,restNormal);
 let key=lightAt(restHit+restNormal*.109);
 let sun=mix(key,sunTrans(i.base.xyz),.23*far)*selfLight;
 let palette=array<vec3f,4>(vec3f(.315,.38,.203),vec3f(.31,.363,.219),vec3f(.43,.455,.331),vec3f(.299,.346,.19));
 let hue=(fract(24.23*i.style.w)-.5)*.29;
 let lift=sat(.54+q.y*.94);
 let exposed=sat(length(q)*1.85);
 let edge=sat((1.-tip.coverage)*.54+.57*exposed+.26*lift);
 let skyward=sat(.43+.41*bn.y+.42*q.y);
 let tint=vec3f(1.09+hue,1.03+hue*.19,.96-hue*.32);
 let color=palette[k]*clamp(i.style.z,.704,1.25)*(.6+.427*lift+.236*exposed);
 // The captured normal carries cooler or warmer light across leaf pairs.
 let tilt=dot(tip.normal,vec3f(-.758,.45,.49));
 let pigment=color*color*tint*(.967+.293*tilt)*lamina;
 let wrapped=sat((dot(bn,L)+.47)/1.47);
 let back=sat(dot(-bn,L));
 let forward=pow(sat(dot(-eye,L)),5.);
 let snow=smoothstep(.28,.86,skyward+.41*(tip.coverage-.65))*C.climate.x;
 let base=mix(pigment,vec3f(.685,.78,.881),snow*.89);
 let filtering=mix(vec3f(1.16,.965,.31),vec3f(1.11,1.02,.63),select(.0,1.,k==2));
 let trans=filtering*(.18+1.16*forward)*(.18+.61*edge)*(.46+.54*back)*(1.-snow);
 let glossy=select(.0,1.,k>1);
 let glint=pow(sat(dot(bn,safeN(L+eye))),13.+glossy*6.)*(.011+.017*glossy+.065*C.met.w)*(1.-.67*far);
 let diffuse=C.fill.rgb*(.603+.715*skyward)*(.46+.54*gi.w)+gi.rgb;
 let skyTint=select(vec3f(1.),vec3f(.897,1.024,1.155),k==2);
 let lit=diffuse*skyTint+C.beam.rgb*sun*(wrapped*(.87+.49*edge)+trans);
 var foliage=base*(lit+campLamp(p)*.49)+glint*sun*C.beam.rgb;
 // Treat dense clumps as thicker tissue. Reuse the three sunlight
 // samples from the SDF pass. Distant impostors retain their baked lobe.
 let local=1.-smoothstep(7.,20.,d);
 if(local>0.){
  let thickness=.86+.42*sat(tip.coverage)+.94*(1.-selfLight)-.24*edge;
  let dry=select(.08,.35,k==2);
  let optic=leafTransport(bn,eye,pigment,thickness,dry,.32+.52*glossy,.64);
  let change=optic*(1.-snow)-base*trans-glint;
  foliage+=local*sun*C.beam.rgb*change;
 }
 let clip=project(p);
 // Keep the depth used by AO, refraction and reflections consistent
 // with the depth test. The near pass retains reconstructed hit depth.
 let flat=smoothstep(33.,45.,d);
 let z=mix(sat(clip.z/max(.0001,clip.w)),i.clip.z,flat);
 let depth=mix(dst,length(i.plane),flat);
 return NeedlePixel(vec4f(hazePath(foliage,dst,-eye),depth),mask,z);
}
@fragment fn needles(proxy:Crown)->NeedlePixel{
 let in=materialCrown(proxy);
 let d=in.base.w;
 let v=safeN(proxy.sight-proxy.q);
 let foot=max(length(dpdx(in.q)),length(dpdy(in.q)));
 let lod=clamp(log2(max(.00001,select(89.51,44.755,PHONE)*foot)),0.,4.6);
 let quality=select(1.,1.45,C.opts.x>.5);
 let local=(1.-smoothstep(10.*quality,18.*quality,d))*(1.-smoothstep(.013,.033,foot));
 var light=1.;
 var lamina=vec3f(1.);
 var tip=Tip(vec3f(0.),0.,0.);
 if(local<1.){tip=crownImage(in,v,lod,d<32.);}
 if(local>.0){
  var surf=marchCrown(in,v,foot);
  if(surf.coverage>.16){
   // Carry the fine needle and broadleaf pigment into three dimensions.
   // Intersect first, then project the species' leaf prints on two oblique
   // axes of the bough, independent of view, wind and billboard rotation.
   let r=in.q+surf.t*v;
   let uv=vec2f(.5)+vec2f(.713*r.x+.326*r.z,.24*r.x-.967*r.y-.34*r.z);
   let uv2=vec2f(.5)+vec2f(-.821*r.z+.192*r.y,.67*r.x+.48*r.y);
   let layer=5+i32(in.style.y);
   let level=clamp(log2(max(.00001,489.*foot)),0.,5.);
   let a=textureSampleLevel(tiles,sm,uv,layer,level);
   let b=textureSampleLevel(tiles,sm,uv2,layer,level);
   let both=a+b;
   let leaf=both.rgb/max(both.a,.066);
   let tone=clamp(leaf/vec3f(.369,.422,.243),vec3f(.39),vec3f(1.52));
   lamina=mix(vec3f(1.),tone*(.63+.435*both.a),.84*local);
   surf.coverage*=mix(.394,1.,smoothstep(.02,.59,both.a));
  }
  let weights=vec2f((1.-local)*tip.coverage,local*surf.coverage);
  let alpha=weights.x+weights.y;
  let offset=dot(weights,vec2f(tip.t,surf.t))/max(.001,alpha);
  tip=Tip(safeN(tip.normal*weights.x+surf.normal*weights.y),offset,alpha);
  if(surf.coverage>.25){
   let p=in.q+surf.t*v;
   let scale=vec3f(in.origin.w,in.style.x,in.origin.w);
   let dir=safeN(crownLocal(C.sun.xyz,in.bend,scale));
   let a=leafField(p+.039*dir,in.style.y).x;
   let b=leafField(p+.092*dir,in.style.y).x;
   let c=leafField(p+.167*dir,in.style.y).x;
   light=mix(1.,.446+.554*dot(smoothstep(vec3f(.466),vec3f(.536),vec3f(a,b,c)),vec3f(.23,.36,.41)),local);
  }
 }
 return crownShade(in,v,tip,d,lamina,light);
}
@fragment fn farNeedles(proxy:Crown)->StandPixel{
 let in=materialCrown(proxy);
 let d=in.base.w;
 let v=safeN(proxy.sight-proxy.q);
 let foot=max(length(dpdx(in.q)),length(dpdy(in.q)));
 let lod=clamp(log2(max(.00001,select(89.51,44.755,PHONE)*foot)),0.,4.6);
 let result=crownShade(in,v,crownImage(in,v,lod,false),d,vec3f(1.),1.);
 return StandPixel(result.color,result.mask);
}
