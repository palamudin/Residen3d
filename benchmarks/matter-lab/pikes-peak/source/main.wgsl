diagnostic(off, derivative_uniformity);
struct Constants {
 vp:mat4x4f,sl:mat4x4f,eye:vec4f,aim:vec4f,right:vec4f,up:vec4f,
 sun:vec4f,fill:vec4f,beam:vec4f,met:vec4f,opts:vec4f,
 body:vec4f,bx:vec4f,by:vec4f,bz:vec4f,
 wheels:array<vec4f,4>, reserved:vec4f,info:vec4f,extra:vec4f,roadY:vec4f,hubs:array<vec4f,4>,wakeLo:vec4f,wakeHi:vec4f,
}
@group(0) @binding(0) var<uniform> C:Constants;
@group(0) @binding(1) var sm:sampler;
@group(0) @binding(2) var clampSam:sampler;
@group(0) @binding(3) var foliage:texture_2d_array<f32>;
@group(0) @binding(4) var material:texture_2d_array<f32>;
@group(0) @binding(5) var tracks:texture_2d_array<f32>;
@group(0) @binding(6) var shadows:texture_depth_2d;
@group(0) @binding(7) var shadSampler:sampler_comparison;
@group(0) @binding(8) var hdr:texture_2d<f32>;
@group(0) @binding(9) var depth:texture_depth_2d;
struct SkyV {@builtin(position) clip:vec4f,@location(0) uv:vec2f}
@vertex fn fullscreen(@builtin(vertex_index) n:u32)->SkyV{
 let p=vec2f(f32(n&1u)*2.,f32(n>>1u)*2.);
 return SkyV(vec4f(p*vec2f(2,-2)+vec2f(-1,1),0.999999,1),p);
}
fn sat(a:f32)->f32{return clamp(a,0.,1.);}
fn hash2(p:vec2f)->f32{
 var p3=fract(p.xyx*vec3f(.1031,.1030,.0973));
 p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);
}
fn noise(p:vec2f)->f32{
 let f=fract(p); let u=f*f*(3.-2.*f);let i=floor(p);
 return mix(mix(hash2(i),hash2(i+vec2f(1,0)),u.x),mix(hash2(i+vec2f(0,1)),hash2(i+1.),u.x),u.y);
}
fn rot(p:vec2f,a:f32)->vec2f{return vec2f(cos(a)*p.x-sin(a)*p.y,sin(a)*p.x+cos(a)*p.y);}
// ATMOSPHERE
// GRADE
fn skyCol(ray:vec3f)->vec3f{
 let d=normalize(vec3f(ray.x,max(.00022,ray.y),ray.z));
 let adj=vec2f(C.eye.x+C.met.y*C.eye.w,C.eye.z+C.met.y*C.eye.w*.48)*.000018;
 let uv=octSky(normalize(vec3f(d.x+adj.x*d.y,d.y,d.z+adj.y*d.y)));
 return textureSampleLevel(dome,sm,uv,0.).rgb;
}
fn worldRay(uv:vec2f)->vec3f{
 let p=uv*2.-1.;
 return normalize(C.aim.xyz+C.aim.w*(C.right.xyz*p.x*C.right.w-C.up.xyz*p.y));
}
// Distant Front Range silhouettes beyond the sampled elevation patch.
// Local occlusion is still determined by the depth buffer and the DEM.
fn skyline(ray:vec3f,sky:vec3f)->vec3f{
 if(ray.y>.092){return sky;}
 let t=normalize(ray.xz)*7.5;
 let height=(C.eye.y-3300.)/1000.;
 let haze=pow(sat(dot(ray,C.sun.xyz)),5.);
 var land=sky;
 for(var i=0;i<4;i++){
  let k=f32(i);let a=t*(1.+k*.26)+vec2f(k*31.,k*48.);
  let crest=(noise(a)-.5)*.077+(noise(a*2.33)-.5)*.038
    +(noise(a*7.4)-.5)*.017+(noise(a*27.)-.5)*.006+(noise(a*101.)-.5)*.002;
  let h=.006-k*.038-height*(.035+.019*k)+crest;
  let face=smoothstep(-.0015,.0015,h-ray.y);
  let band=noise(a*3.7+ray.y*17.);
  let lit=mix(vec3f(.13,.228,.36),vec3f(.052,.102,.155),k*.26)*(.85+.32*band);
  let base=mix(lit,sky,.74-.15*k+.23*smoothstep(0.,.108,h-ray.y));
  land=mix(land,base+C.beam.rgb*haze*.058,face);
 }
 return land;
}
@fragment fn skyFS(v:SkyV)->@location(0)vec4f{
 let ray=worldRay(v.uv);let mu=sat(dot(ray,C.sun.xyz));
 return vec4f(skyline(ray,skyCol(ray))+C.beam.rgb*(.035*pow(mu,8.)+.14*pow(mu,42.)),1);
}
fn light(p:vec3f,n:vec3f)->f32{
 let c=C.sl*vec4f(p+n*.039,1.);
 let uv=c.xy*vec2f(.5,-.5)+.5;
 let dist=max(abs(c.x),abs(c.y));
 if(dist>=.998){return 1.;}
 let z=c.z-.00019;
 var val=0.;
 for(var i=0;i<4;i++){
  let t=f32(i)*2.4;
  val+=textureSampleCompareLevel(shadows,shadSampler,uv+vec2f(cos(t),sin(t))*.00047,z);
 }
 return mix(val*.25,1.,smoothstep(.76,.998,dist));
}
fn fog(c:vec3f,d:f32,dir:vec3f)->vec3f{
 let mu=sat(dot(C.sun.xyz,dir));
 let warm=smoothstep(.08,.72,C.beam.x-C.beam.y);
 let mist=mix(mix(vec3f(.243,.436,.716),vec3f(.343,.396,.576),warm),C.beam.rgb*.75,pow(mu,5.)*.77);
 let farSky=vec3f(.535,.70,.90)+vec3f(.35,.25,.14)*pow(mu,6.);
 let valley=(1.-smoothstep(-.32,.09,dir.y))*(1.-exp(-d*.00116));
 let base=mix(c,mist+valley*vec3f(.12,.109,.092),1.-exp(-d*.000485*C.met.z-.23*valley));
 return mix(base,farSky,smoothstep(1800.,5650.,d));
}
@group(0) @binding(13) var relief:texture_2d<f32>;
@group(0) @binding(14) var spill:texture_2d<f32>;
struct RoadFrame {pos:vec4f,x:vec4f,n:vec4f}
@group(0) @binding(15) var<storage,read> spine:array<RoadFrame>;
// LOOKUP
// Three independent local mineral samples on a triangular lattice. Coordinates
// are frozen to the road. Rotate normal gradients back into its tangent frame.
struct Seamless {a:vec4f,b:vec4f,c:vec4f,gain:vec3f}
fn mineralFrame(key:vec2f)->vec4f{
 let spin=6.283185*hash2(key+vec2f(19.,5.));
 return vec4f(cos(spin),sin(spin),hash2(key+33.28),hash2(key+79.32));
}
fn mosaic(t:vec2f)->Seamless{
 let skew=vec2f(t.x-t.y*.57735027,t.y*1.15470054);
 let cell=floor(skew);let f=fract(skew);let flip=f.x+f.y>1.;
 let p=select(f,1.-f,flip);
 let a=cell+select(vec2f(0),vec2f(1),flip);
 let s=select(1.,-1.,flip);
 let w=max(vec3f(0),vec3f(1.-p.x-p.y,p));
 let cubic=w*w*(3.-2.*w);
 return Seamless(mineralFrame(a),mineralFrame(a+vec2f(s,0)),mineralFrame(a+vec2f(0,s)),cubic/dot(cubic,vec3f(1)));
}
fn stoneAt(sampler0:sampler,uv:vec2f,r:vec4f,l:i32,lod:f32)->vec4f{
 let t=mat2x2f(r.xy,vec2f(-r.y,r.x));
 let v=textureSampleLevel(material,sampler0,fract(t*uv+r.zw),l,lod);
 return vec4f(v.x,transpose(t)*(v.gb-.5)+.5,v.w);
}
fn mixStone(sampler0:sampler,t:vec2f,cell:Seamless,l:i32,lod:f32)->vec4f{
 let g=cell.gain;
 let sample=stoneAt(sampler0,t,cell.a,l,lod)*g.x+stoneAt(sampler0,t,cell.b,l,lod)*g.y+stoneAt(sampler0,t,cell.c,l,lod)*g.z;
 let mean=vec4f(.52,.5,.5,.582);
 return clamp((sample-mean)*inverseSqrt(dot(g,g))+mean,vec4f(0),vec4f(1));
}

fn reliefAt(t:vec2f)->vec4f{
 return textureSampleLevel(relief,sm,vec2f((512.5+t.x*80.)/1024.,fract((48.*t.y+.5)/4096.)),0.);
}
fn closeUp(s:f32)->f32{return 1.-smoothstep(26.,34.,abs(s-C.extra.x));}
struct WIn { @location(0) p:vec3f,@location(1) n:vec3f,@location(2) a:vec4f }
struct V {@builtin(position) clip:vec4f, @location(0) p:vec3f, @location(1) n:vec3f, @location(2) a:vec4f}
fn patchVertex(i:u32,tile:u32)->V{
 let j=i/393u;let k=i32(i%393u);
 let x=select(f32(k-196)*.025,sign(f32(k-196))*select(5.6,6.6,k==0||k==392),k<2||k>390);
 let s=f32(tile)-24.+f32(j)/12.;
 let a=spine[tile+j/12u];let b=spine[tile+j/12u+1u];let f=f32(j%12u)/12.;
 let n=mix(a.n.xyz,b.n.xyz,f);
 let base=mix(a.pos.xyz,b.pos.xyz,f)+x*mix(a.x.xyz,b.x.xyz,f);
 let bed=mix(-tread(x,s)*C.up.w,reliefAt(vec2f(x,s)).w,closeUp(s)* (1.-smoothstep(4.9,6.25,abs(x))));
 let p=base+vec3f(0.,-.012*abs(x)-.25*smoothstep(4.8,6.6,abs(x))+bed,0.);
 return V(C.vp*vec4f(p,1),p,n,vec4f(x,s,mix(a.x.y,b.x.y,f),1.));
}
@vertex fn fineRoad(@builtin(vertex_index) i:u32,@builtin(instance_index) tile:u32)->V{
 return patchVertex(i,tile);
}
@vertex fn fineShadow(@builtin(vertex_index) i:u32,@builtin(instance_index) tile:u32)->@builtin(position) vec4f{
 return C.sl*vec4f(patchVertex(i,tile).p,1.);
}
fn getWorld(i:WIn)->V{
 var p=i.p;var n=i.n;var a=i.a;
 if(a.w>9.5){
  let tag=i32(a.w)-10;
  let w=tag/8;a.w=f32(tag%8+10);
  if(w>0){
   let wheel=C.wheels[w-1];
   let center=vec3f(select(-.791,.791,w==2||w==4),.35,select(1.365,-1.365,w>=3));
   p-=center;
   if(a.w==10.){a=vec4f(p,17.);}
   let track=vec2f(C.opts.y+center.x*C.opts.w+center.z*C.opts.z,C.extra.x+center.z*C.opts.w-center.x*C.opts.z);
   let contact=(reliefAt(track).w-C.roadY[w-1])*(1.-C.bz.w);
   let spin=rot(p.yz,wheel.x);let steering=rot(vec2f(p.x,spin.y),-wheel.y);
   p=center+C.hubs[w-1].xyz+vec3f(steering.x+wheel.w,spin.x+wheel.z+contact-.002,steering.y);
   let ns=rot(n.yz,wheel.x);let nd=rot(vec2f(n.x,ns.y),-wheel.y);
   n=vec3f(nd.x,ns.x,nd.y);
  }
  let basis=mat3x3f(C.bx.xyz,C.by.xyz,C.bz.xyz);
  // Project close layers relative to the lens. At high altitude a world
  // transform loses the depth difference between badges, paint and panels.
  let local=basis*p;
  var clip=C.vp*vec4f((C.body.xyz-C.eye.xyz)+local,0.);
  clip.z-=.085*6900./(6900.-.085);
  return V(clip,C.body.xyz+local,basis*n,a);
 }else if(a.w==1.&&C.up.w>.5){
  p.y-=tread(a.x,a.y);
 }
 return V(C.vp*vec4f(p,1),p,n,a);
}
@vertex fn geo(i:WIn)->V{
 var v=getWorld(i);
 // Coarse rows share the metre anchors of the wheel-scale road mesh.
 if(i.a.w==1.&&C.up.w>.5){v.a.z=spine[u32(round(i.a.y+24.))].x.y;}
 return v;
}
@vertex fn shadowGeo(i:WIn)->@builtin(position) vec4f{return C.sl*vec4f(getWorld(i).p,1.);}
fn gradeLight(base:vec3f,n:vec3f,ao:f32,vis:f32)->vec3f{
 let ndl=max(0.,dot(C.sun.xyz,n));
 let fill=vec3f(.16,.243,.36)*(.46+.54*sat(n.y))+vec3f(.14,.089,.056)*(.73-.34*n.y);
 return base*ao*(fill+C.beam.rgb*ndl*vis*1.42);
}
fn carPaint(p:vec3f,n0:vec3f,L:vec3f,srgb:vec3f,k:i32,vis:f32)->vec3f{
 let v=normalize(C.eye.xyz-p);let n=select(n0,-n0,dot(n0,v)<0.);
 let view=sat(dot(n,v));let r=reflect(-v,n);
 let gloss=pow(sat(dot(n,normalize(v+L))),select(38.,202.,k==11||k==12));
 let fresnel=.045+.91*pow(1.-view,4.);
 let hei=sat((p.y-C.body.y)*.88+.17);
 let rd=atan2(r.x,r.z);
 let ridge=.084+.15*noise(vec2f(rd*4.,.45))+.09*noise(vec2f(rd*11.,1.))+.09*noise(vec2f(rd*37.,3.))*(1.-smoothstep(3400.,3700.,C.eye.y));
 let env=mix(vec3f(.065,.055,.039)*(.28+.72*hei)+vec3f(.04,.06,.082)*sat(r.y*4.),skyCol(r),smoothstep(ridge-.023,ridge+.023,r.y));
 if(k==17){
  // Undeformed wheel coordinates rotate with the rubber.
  let theta=atan2(srgb.y,srgb.z);
  let rad=length(srgb.yz);let treadWidth=abs(srgb.x);
  let block=cos(42.*theta+24.*treadWidth+.22*sin(84.*theta));
  let channels=smoothstep(.51,.85,cos(srgb.x*128.));
  let fine=noise(srgb.xy*279.+srgb.z*157.);
  let ridge=smoothstep(.71,.87,cos(rad*226.));
  let grain=smoothstep(.25,.95,fine);
  let dust=max(C.up.w,C.extra.w)*(.43+.52*grain);
  let tread=smoothstep(.321,.348,rad);
  let groove=max(channels,smoothstep(.42,.72,block));
  let mould=mix(.46*ridge,groove,tread);
  let tex=mix(vec3f(.022,.023,.026),vec3f(.112,.084,.056),dust*(.27+.48*tread))*(1.-.74*mould);
  return gradeLight(tex,n,.78,vis)+env*(.035+.076*fresnel)*(1.-mould)+vec3f(.061)*gloss*vis;
 }
 let local=p-C.body.xyz;
 let chassis=vec3f(dot(local,C.bx.xyz),dot(local,C.by.xyz),dot(local,C.bz.xyz));
 let panel=vec2f(1.28*chassis.x+.83*chassis.z,chassis.y);
 let sunRed=k==11&&srgb.x>srgb.y*1.5;
 var paint=srgb*srgb*select(vec3f(1.),vec3f(.69,.53,.48),sunRed);
 let grime=max(C.up.w,C.extra.w)*(1.-smoothstep(.09,.82,chassis.y+.16*noise(panel*8.)))*smoothstep(.25,.78,noise(panel*43.)+.22*noise(panel*331.));
 paint=mix(paint,vec3f(.28,.176,.102),.46*grime);
 var c=gradeLight(paint,n,.23+.77*hei,vis);
 // Scratched alloy guards, recessed fasteners and underfloor ribs.
 if(k==16&&chassis.y<.35&&dot(n,C.by.xyz)<-.51){
  let a=abs(chassis.x);let z=chassis.z;
  let plate=(1.-smoothstep(.54,.552,a))*(1.-smoothstep(1.78,1.8,abs(z)));
  let seam=min(abs(a-.49),abs(abs(z-.07)-.85));
  let bolt=length(vec2f(a-.454,fract(z*2.4+.1)/2.4-.2083));
  let grit=noise(chassis.xz*71.);
  let scuff=pow(noise(chassis.xz*vec2f(312.,5.7)),3.);
  let rib=smoothstep(.54,.95,cos(a*96.))*smoothstep(.2,.46,abs(z));
  let rail=1.-smoothstep(.018,.032,abs(a-.649));
  let guard=vec3f(.236,.236,.22)*(.83+grit*.28+scuff*.49)*(1.-.53*rib);
  let metal=mix(vec3f(.056,.06,.062),guard,plate)+.13*rail;
  let rim=smoothstep(.006,.014,seam)*smoothstep(.01,.019,bolt);
  c=gradeLight(metal*mix(.25,1.,rim),n,.78,vis)+.048*metal+.15*env*(.7+rib);
 }
 let refPower=select(.15,.83,k==11||k==12||k==13)*(1.-grime*.72);
 if(sunRed){
  let glaze=pow(sat(dot(n,normalize(v+L))),613.);
  c+=C.beam.rgb*(glaze*1.65+gloss*.22)*vis+vec3f(.16,.112,.08)*pow(1.-view,3.)*hei;
  c*=.84+.16*smoothstep(.05,.45,chassis.y);
 }
 c+=refPower*(env*(fresnel+.044)+C.beam.rgb*gloss*vis*.75);
 if(k==11&&sunRed&&srgb.b>.103){
  // The skin kernel encodes the loss of clear coat where a panel folds.
  let pressure=smoothstep(.103,.162,srgb.b);
  let grain=noise(vec2f(13.,580.)*panel)+.32*noise(panel*610.);
  let scrape=pressure*smoothstep(.84,1.18,grain)*(.68-.46*smoothstep(.62,1.05,chassis.y));
  let steel=vec3f(.225,.216,.197)*(.34+.92*sat(dot(n,L))*vis)+.26*env;
  c=mix(c,steel,scrape);
 }
 if(k==12){
  c=vec3f(.009,.016,.022)+env*(.15+.67*fresnel)+vis*gloss*.54;
  if(srgb.x>1.){
   let amount=srgb.x-1.;
   // Crack paths remain in the pane as the camera and the car turn.
   let uv=vec2f(select(chassis.x,chassis.z,abs(dot(n,C.bx.xyz))>.64),chassis.y*1.53);
   let u=uv*(6.+amount*6.)+.21*vec2f(noise(uv*35.),noise(uv*69.));
   var cell=vec2f(9.);
   for(var j=-1;j<=1;j++){for(var i=-1;i<=1;i++){
    let b=vec2f(f32(i),f32(j));let seed=floor(u)+b;
    let d=length(b+vec2f(noise(seed*5.23),noise(seed*16.4))-fract(u));
    cell=vec2f(min(cell.x,d),min(cell.y,max(cell.x,d)));
   }}
   let cracks=(1.-smoothstep(.003,.032,cell.y-cell.x))*smoothstep(.01,.48,amount);
   c=mix(c,vec3f(.51,.68,.75),cracks*.73)+vec3f(.045,.065,.069)*amount;
  }
 }
 if(k==13){c=c*.34+env*.41+gloss*vis;}
 if(k==14){c+=vec3f(.54,.005,.001)*(.61+5.5*C.body.w);}
 if(k==15){c+=vec3f(.77,.76,.69);}
 return c;
}
@fragment fn shade(v:V)->@location(0)vec4f{
 let p=v.p;let delta=p-C.eye.xyz;let dist=length(delta);let ray=delta/dist;
 let kind=i32(round(v.a.w));var n=normalize(v.n);let L=C.sun.xyz;
 let flatVis=light(p,n);
 if(kind>=10){return vec4f(carPaint(p,n,L,v.a.xyz,kind,flatVis),1.);}
 var c=vec3f(0.);
 let plane=(p.xz+vec2f(.32,.18)*p.y);
 let uv=v.a.xy;let g=C.up.w;
 let dx=dpdx(p);let dy=dpdy(p);
 let detailFade=1.-smoothstep(38.,156.,dist);
 var ao=1.;
 var base=v.a.rgb;
 var sparkle=0.;
 let m=textureSampleLevel(material,sm,fract(plane*.35),1,clamp(log2(max(.001,dist*.157)),0.,8.));
 let cloud=mix(.68,1.,smoothstep(.19,.61,noise(p.xz*.00104+C.eye.w*.0013)));
 var vis=flatVis*cloud;
 if(kind==0){
  let calc=normalize(cross(dx,dy));let geom=select(calc,-calc,calc.y<0.);
  let coarse=noise(plane*.087);let fine=noise(plane*.94);
  let warm=noise(plane*.021);
  n=normalize(mix(n,geom,.53)+vec3f(m.g-.5,0.,m.b-.5)*1.06);
  let tree=smoothstep(3500.,3760.,p.y);
  let soil=mix(vec3f(.30,.192,.115),vec3f(.57,.40,.228),.55*fine+.45*coarse);
  let turf=mix(vec3f(.09,.122,.047),vec3f(.36,.325,.115),warm*.44+.41*coarse+.15*fine);
  var stone=mix(vec3f(.19,.133,.112),vec3f(.55,.433,.352),v.a.z*.31+m.w*.34+.35*coarse);
  stone=mix(stone,vec3f(.29,.294,.285),.51*warm);
  let stratum=noise(vec2f(p.x*.026+p.z*.016,p.y*.141+coarse*.71+warm*1.9));
  let crag=pow(sat(noise(plane*.015)*.55+stratum*.45),2.);
  stone=mix(stone,vec3f(.655,.527,.394),crag*.6)*(.73+.39*stratum+.19*coarse);
  let snow=smoothstep(4050.,4390.,p.y+195.*coarse-113.+86.*warm)*smoothstep(.74,.93,n.y);
  let weight=smoothstep(.51,.96,n.y*.85+.25*(coarse+v.a.y)-.36*tree);
  let verge=mix(soil,turf,smoothstep(5.,13.,v.a.x+4.*fine));
  let folds=abs(2.*noise(plane*.046+4.2*warm)-1.);
  let facet=abs(2.*noise(plane*.161+folds*1.14)-1.);
  let cliff=smoothstep(.22,.74,folds*.45+crag*.60+facet*.16)*smoothstep(3250.,3670.,p.y);
  let seams=smoothstep(.025,.13,folds)*.23+smoothstep(.008,.086,facet)*.13+.68;
  stone*=seams*(.79+.35*stratum+.268*facet);
  let scattered=mix(stone,verge,weight*(1.-cliff*.88));
  let thicket=smoothstep(.4,.72,noise(plane*.037)*.50+coarse*.32+v.a.y*.29)*(1.-smoothstep(3270.,3620.,p.y));
  base=mix(scattered,vec3f(.076,.138,.091)*(.48+.88*fine+.46*coarse),thicket*smoothstep(7.,27.,v.a.x));
  base*=.81+.25*warm+.11*folds+.11*cliff;
  base=mix(base,vec3f(.947,.951,.94),snow);
  let outcrop=smoothstep(.28,.68,crag+.23*v.a.y);
  base*=.445+.62*m.w+.21*fine+.255*outcrop;
  base*=mix(.97,.74,smoothstep(5.3,6.9,v.a.x)*(1.-smoothstep(6.9,9.8,v.a.x)));
  ao=.68+.32*v.a.y;
 }else if(kind==1){
  let f=uv.x;let side=abs(f);let s=uv.y;
  let near=closeUp(s)*(1.-smoothstep(4.9,6.25,side));
  let bed=reliefAt(uv);
  let dirtMask=spillAt(uv);
  let height=tread(f,s)*g;
  let cut=smoothstep(.0004,.0085,height);
  let raised=smoothstep(.0001,.0032,-height);
  let pu=dpdx(uv);let pv=dpdy(uv);
  let across=normalize((dx*pv.y-dy*pu.y)*sign(pu.x*pv.y-pu.y*pv.x)+vec3f(1e-9));
  let along=normalize(cross(n,across));
  let angle=sat(-dot(n,ray));
  let sight=vec2f(dot(ray,across),dot(ray,along))/max(.21,angle);
  let wide=noise(uv*vec2f(.51,.061));
  let lines=noise(uv*vec2f(2.47,.029));
  let wash=wide*.61+lines*.39;
  let lod=clamp(log2(max(.001,dist*.81))+g*(.44-.21*angle),0.,9.5);
  let blocks=mosaic(uv*.782+vec2f(.64,.73));
  let irregular=vec2f(noise(uv*.473),noise(uv*.411+67.17))-.5;
  let pebble=textureSampleLevel(material,sm,fract(uv*vec2f(.133,.109)),1,max(0.,lod-2.7)).a;
  let salt=mixStone(sm,uv*.649,blocks,1,max(0.,lod-.4)).r;
  let patches=smoothstep(.33,.91,1.45*dirtMask+.52*(salt-.49)+.37*(pebble-.51));
  let loose=max(g,max(patches,smoothstep(4.31,4.58,side+.31*(pebble-.51))));
  let layer=select(0,1,loose>.44);
  let scale=select(.87,.588+.337*g,layer==1);
  var sweptBed=0.;
  var margin=0.;
  var roughBed=0.;
  if(g>.5){
   // The bank direction gives a continuous apex bias on both road meshes.
   // Carry the worn line across bends, with loose fans interrupting its edge.
   let apex=-30.*v.a.z;
   let offset=f-apex-.8*(noise(vec2f(.7,s*.032))-.5)-.19*(wide-.5);
   let swept=1.-smoothstep(.94,2.76,abs(offset)+.42*(lines-.5)+.25*(pebble-.57));
   sweptBed=swept*(1.-.81*dirtMask);
   margin=smoothstep(3.52,5.04,side+.43*(pebble-.57)+.33*(wide-.5));
   roughBed=sat(.29+.51*dirtMask+.37*margin+.31*(salt-.52)-.28*sweptBed+.49*raised);
  }
  var at=uv*scale+vec2f(.27,.61)*noise(uv*.114)+irregular*.078;
  // Short view-dependent ray intersection against the angular stone layer.
  if(dist<14.){
   let heightRange=mix(mix(.005,.029,loose),.008+.005*roughBed,g);
   let shift=sight*scale*heightRange*(1.-smoothstep(7.,14.,dist))*(1.-.52*cut);
   let stepUv=shift/7.;
   var pos=at-shift*.48;
   var diff=1.-mixStone(sm,pos,blocks,layer,lod).r;
   for(var i=1;i<=7;i++){
    pos+=stepUv;
    let residual=1.-f32(i)/7.-mixStone(sm,pos,blocks,layer,lod).r;
    if(residual<=0.){pos-=stepUv*sat(-residual/max(.0001,diff-residual));break;}
    diff=residual;
   }
   at=pos;
  }
  let stone=mixStone(sm,at,blocks,layer,lod);
  let mixUv=vec2f(uv.x*.51+uv.y*.27,uv.y*.51-uv.x*.27);
  let rock=mixStone(sm,mixUv*.484+irregular*.217,mosaic(uv*.296),1,max(0.,lod-1.6));
  let chips=textureSampleLevel(material,sm,fract(mixUv*3.36+irregular*.52),0,lod+.9);
  let big=rock.a;
  let patchTone=noise(uv*vec2f(.96,.17));
  let tendril=noise(uv*vec2f(7.9,.14));
  let weathering=noise(uv*vec2f(.193,.058)+5.*irregular)*.35+noise(uv*.042)*.65;
  var crystals=0.;
  var path=0.;
  var tar=0.;
  if(g>.5){
   let groove=.67*noise(uv*vec2f(15.17,26.4))+.33*stone.a;
   let tyreMark=smoothstep(.31,.86,groove)*(1.-smoothstep(6.,17.,dist));
   // Red fines grade into paler, more exposed stone. Keep the coarse
   // fraction at the margins while the centre retains a fine stipple.
   let pale=sat(.17+.52*smoothstep(3280.,4050.,p.y)+.64*(weathering-.5)+.22*margin);
   let silt=mix(vec3f(.237,.108,.057),vec3f(.284,.192,.128),pale);
   let scuff=noise(vec2f(31.7*f+1.37*patchTone+irregular.x,s*1.96))-.5;
   let dustTone=.94+.17*(wash-.5)+.11*(patchTone-.5)+.12*(pebble-.57)+.08*(tendril-.5);
   let skin=dustTone+sweptBed*(.118+scuff*.135*detailFade);
   let mineral=(stone.a-.58)*(.81+.47*roughBed)+(chips.a-.57)*.36;
   crystals=smoothstep(.71,.99,stone.a+.23*(stone.r-.53))*(.24+.76*roughBed);
   base=silt*max(.23,skin+mineral+.35*(big-.58));
   base=mix(base,vec3f(.477,.39,.31),crystals*.51);
   base*=1.-.49*margin*smoothstep(4.48,6.33,side+pebble*.52);
   // A compressed print exposes the darker matrix. Tiny ridges of
   // displaced, paler fines stay broken up by the underlying stone.
   base*=1.-cut*(.203+.112*tyreMark+.079*sat(height*60.)+.063*(1.-lines));
   base+=vec3f(.066,.046,.031)*raised*(.45+big);
  }else{
   let grain=stone.a*.65+big*.24+chips.a*.11;
   path=exp(-pow(abs(abs(side-2.16+.17*(wide-.5))-.82)*2.73,2.));
   let seal=abs(f+.072*(wide-.5)+.034*(noise(uv*2.)-.5)+.016*(grain-.54));
   tar=(1.-smoothstep(.014,.046,seal))*smoothstep(.25,.58,noise(vec2f(2.,.29*s)));
   let repair=s+noise(vec2f(s*.047,.9))*6.8+noise(uv*.34)*.69+.13*pebble+.044*salt;
   let stress=abs(fract(repair*.093)-.5);
   let joint=(1.-smoothstep(.0004,.0029,stress))*smoothstep(.31,.67,wide);
   var asphalt=mix(vec3f(.033,.038,.043),vec3f(.216,.213,.203),sat(.16+(grain-.25)*1.14));
   let binder=smoothstep(.26,.74,weathering+.085*(chips.a-.5));
   asphalt*=mix(vec3f(.735,.774,.808),vec3f(1.235,1.19,1.13),binder)*(.706+.36*wash+.219*patchTone+.13*(pebble-.53));
   let cracks=1.-smoothstep(.002,.011,abs(noise(uv*.96+irregular*.37+salt*.012)-.47));
   asphalt*=1.-cracks*.40*smoothstep(.39,.64,patchTone)*detailFade;
   asphalt*=1.-path*(.098+.16*tendril)-.51*tar-.32*joint;
   let dirt=mix(vec3f(.116,.072,.042),vec3f(.574,.442,.304),sat(.47+(grain-.51)*1.32+.19*(patchTone-.59)));
   let buff=mix(dirt,vec3f(.56,.515,.447),smoothstep(.63,1.,big+.25*(stone.r-.6))*.65);
   let width=max(.0026,length(vec2f(pu.x,pv.x))*.72);
   let paintEdge=side+.009*(stone.a-.46)+.017*(pebble-.47);
   let stripe=1.-smoothstep(.052-width,.052+width,abs(paintEdge-.107));
   let edge=1.-smoothstep(.065-width,.065+width,abs(paintEdge-4.037));
   let wear=smoothstep(.22,.63,.72*stone.r+.24*pebble+.13*wide);
   let ghost=1.-smoothstep(.058-width,.058+width,abs(paintEdge-4.106));
   asphalt=mix(asphalt,vec3f(.84,.454,.052),stripe*(.24+wear*.65));
   asphalt=mix(asphalt,vec3f(.779,.768,.723),sat(.12*ghost+edge*(.18+.62*wear)));
   if(abs(s-3.)<.29||abs(s-19986.)<.39){asphalt=mix(asphalt,vec3f(select(.042,.815,fract(f*1.5+floor(s*6.)*.5)>.5)),.85);}
   base=mix(asphalt,buff*(.68+.47*wash+.16*pebble+.12*(tendril-.53)-.092*path),max(loose,dirtMask*.66));
   base*=1.-.46*smoothstep(4.9,6.55,side+pebble*.39);
  }
  let lip=(tread(f+.065,s)-tread(f-.065,s))*g;
  let natural=mix(vec2f(lip*6.,0.),bed.xy,near);
  let micro=(stone.gb-.5)*mix(mix(.48,1.25,loose),.48+.56*roughBed,g)
           +(rock.gb-.5)*mix(.24+.69*loose,.18+.45*roughBed,g)+(chips.gb-.5)*(.245+.104*g);
  let slope=natural+micro*detailFade*(1.-.36*cut);
  n=normalize(n+across*slope.x+along*slope.y);
  let spec=pow(sat(dot(reflect(ray,n),L)),46.);
  sparkle=(.074+.15*tar+.208*smoothstep(.61,.86,stone.a))*spec+(.031+.019*path)*(1.-loose)*pow(1.-angle,4.);
  sparkle=mix(sparkle,(.022+.26*crystals)*spec+.012*sweptBed*pow(1.-angle,4.),g);
  let dif=p-C.body.xyz;
  let uvcar=vec2f(dot(C.bx.xyz,dif),dot(C.bz.xyz,dif));
  let contact=length(uvcar*vec2f(.73,.35))+abs(dif.y)*C.bz.w;
  let under=length((abs(uvcar)-vec2f(.791,1.365))*vec2f(5.,3.));
  ao=(1.-.83*exp(-contact*contact*1.74))*(1.-.87*exp(-under*under))*(.74+.39*stone.r)*mix(1.,bed.z,near);
 }else if(kind==8){
  let vein=noise(vec2f(dot(plane,vec2f(.74,-.62))*.44,p.y*5.2+noise(plane*3.)*.67));
  base*=.34+.59*m.w+.25*noise(plane*2.4)+.31*vein;
  n=normalize(n+vec3f(m.g-.5,0.,m.b-.5)*.45);
  ao=.62+.38*sat(n.y+.23);
 }else if(kind==3||kind==4||kind==5){
  if(kind==4){
    let reflection=reflect(ray,n);
    let film=.57+noise(plane*1.5)*.22+noise(plane*15.)*.16;
    let sheen=mix(vec3f(.26,.207,.146),vec3f(.82,.877,.978),smoothstep(-.49,.47,reflection.y));
    base*=film*sheen+.16;sparkle=.53*pow(sat(dot(reflection,L)),23.)+.11*sat(reflection.y);
  }
  if(kind==5){base+=vec3f(.24,.022,.003);}
 }else if(kind==6){
   base=mix(vec3f(1.,.62,.015),vec3f(.024),select(0.,1.,abs(uv.x*v.a.z+.85*abs(uv.y)-.48)<.4||max(abs(uv.x),abs(uv.y))>.92));
 }else if(kind==7){
  let cut=fract(uv.y*5.-uv.x*.35);
  base=select(vec3f(1.,.084,.012),vec3f(.993,.92,.78),cut<.24);
  if(uv.y>.57){base=select(vec3f(.018,.022,.028),vec3f(.96),abs(uv.x-.5)<.06&&uv.y<.93);}
  vis=max(vis,.55);
 }
 if(kind!=1){base*=base;}
 c=gradeLight(base,n,ao,vis)+sparkle*C.beam.rgb*vis;
 return vec4f(fog(c,dist,ray),1.);
}

struct Inst { @location(0) a:vec4f,@location(1) b:vec4f }
const QUAD=array<vec2f,6>(vec2f(0,1),vec2f(1,1),vec2f(0,0),vec2f(0,0),vec2f(1,1),vec2f(1,0));
fn tuft(v:Inst,i:u32,shadow:bool)->V{
 let l=v.a; let a=v.b;let tree=a.z<4.;
 let uv=QUAD[i%6u];let x=uv.x-.5;let h=1.-uv.y;
 let r=normalize(select(C.right.xz,vec2f(C.sun.z,-C.sun.x),shadow));
 let dir=select(r,rot(r,1.561),i>=6u);
 let facing=vec3f(dir.x,0.,dir.y);
 let width=mix(.41,.59,a.x);
 var p=l.xyz+vec3f(0,h*l.w,0)+facing*l.w*x*select(.91,width,tree);
 // A chase boom can swing through roadside trees on impact. Cull only
 // billboards obstructing this line of sight, keeping the shadow pass.
 if(tree&&!shadow){
  let span=C.body.xz-C.eye.xz;
  let u=clamp(dot(l.xz-C.eye.xz,span)/max(.01,dot(span,span)),0.,1.);
  let line=mix(C.eye.xyz,C.body.xyz+.57*C.by.xyz,u);
  if(length(l.xz-line.xz)<1.48+width*l.w*.5&&line.y>l.y-1.2&&line.y<l.y+l.w+1.6){
   return V(vec4f(0.,0.,-1.,1.),p,vec3f(0.),vec4f(0.));
  }
 }
 var n=vec3f(dir.x*x*2.,.46,dir.y*x*2.);
 if(a.z==5.){
  p=l.xyz+facing*x*l.w*1.86+vec3f(0,(h-.232)*l.w,0);
 }
 if(a.z==4.){
  p+=facing*(sin(a.x*123.+C.eye.w*1.6)*.067*h*h);
 }
 return V(select(C.vp*vec4f(p,1),C.sl*vec4f(p,1),shadow),p,vec3f(uv,a.w),vec4f(a.xy,a.z,l.w));
}
@vertex fn plant(v:Inst,@builtin(vertex_index)i:u32)->V{return tuft(v,i,false);}
@vertex fn castTree(v:Inst,@builtin(vertex_index)i:u32)->V{return tuft(v,i,true);}
@fragment fn cutout(v:V){
 if(textureSample(foliage,clampSam,v.n.xy,i32(round(v.a.z))).a<.38){discard;}
}
@fragment fn leaves(v:V)->@location(0) vec4f{
 let dif=v.p-C.eye.xyz;let dist=length(dif);let d=dif/dist;
 let uv=v.n.xy;let seeds=v.a.xy;let k=i32(round(v.a.z));
 let viewNormal=normalize(vec3f(-d.x,.12,-d.z));
 var shade=light(v.p,vec3f(0,.35,0));
 var col=vec3f(0);
 if(k<4){
  let t=textureSample(foliage,clampSam,uv,k);
  if(t.a<mix(.40,.18,smoothstep(56.,440.,dist))){discard;}
  let n=normalize(viewNormal+C.right.xyz*(uv.x-.5)*2.86+vec3f(0,.5-uv.y*.5,0));
  let sky=.31+.69*(1.-uv.y);
  let rim=pow(sat(dot(d,C.sun.xyz)),5.);
  let sun=.43+.67*sat(dot(C.sun.xyz,n))+.56*rim;
  let tint=mix(vec3f(.84,.98,1.1),vec3f(1.27,1.07,.77),seeds.x);
  let base=t.rgb*t.rgb*tint;
  col=base*(vec3f(.18,.33,.47)*sky+C.beam.rgb*sun*(.36+.64*shade))*(.73+.71*seeds.y);
  let fringe=smoothstep(.47,.93,abs(uv.x-.5)*2.+.23*(1.-uv.y));
  col*=.78+.25*sky+.14*noise(v.p.xz*.143);
  col+=vec3f(.149,.187,.064)*rim*(1.-uv.y)*shade*(.33+fringe);
  col+=vec3f(.026,.05,.019)*fringe*(1.-uv.y)*shade;
  col*=mix(1.,.52,smoothstep(440.,1320.,dist));
 }else if(k==4){
  let h=1.-uv.y;let cant=(.5-seeds.y)*.59+sin(C.eye.w*1.32+seeds.x*37.)*.071;
  let x=(uv.x-.5-cant*h*h)/(.65+h);
  let slot=floor(x*17.+seeds.x*72.);
  let s=hash2(vec2f(slot,seeds.y));let cell=fract(x*17.+seeds.x*72.+.74*s*h);
  if(abs(cell-.5)>.32*(1.-h)+.017||h>.17+.82*s||h<.052){discard;}
  let dry=smoothstep(3260.,3690.,v.p.y);
  let tone=mix(mix(vec3f(.027,.052,.012),vec3f(.12,.15,.041),seeds.x),vec3f(.195,.138,.056),dry*.82);
  col=tone*(.27+1.34*h)*(.54+.74*shade)*(.6+.67*s);
 }else{
  let xy=(uv-.5)*vec2f(2.,2.15);
  let facet=noise(floor(uv*9.)+seeds*73.);
  if(dot(xy,xy)+.11*facet>.88+.20*noise(uv*4.+seeds*52.)){discard;}
  let r=normalize(viewNormal*.64+C.right.xyz*xy.x+vec3f(facet*.28,-xy.y,0));
  let rock=mix(vec3f(.068,.036,.022),vec3f(.43,.355,.279),v.n.z+.19*facet);
  col=gradeLight(rock,r,.36+.64*(1.-uv.y),shade)*(.68+.58*noise(uv*27.));
 }
 return vec4f(fog(col,dist,d),1);
}
@vertex fn trail(v:Inst,@builtin(vertex_index)i:u32)->V{
 let uv=QUAD[i];let p=v.a.xyz+(C.right.xyz*(uv.x-.5)+C.up.xyz*(uv.y-.5))*v.a.w;
 let clip=C.vp*vec4f(p,1.);
 return V(clip,p,vec3f(uv,clip.w),v.b);
}
@fragment fn dust(v:V)->@location(0)vec4f{
 let uv=v.n.xy-.5;
 let fine=noise(uv*5.+v.a.y*67.);
 let axis=rot(uv,11.*v.a.y+v.a.x*3.);
 let h=length(axis*vec2f(.91+.43*v.a.y,1.14-.24*v.a.y))+.16*fine;
 return vec4f(vec3f(.21,.161,.107)*(.46+.89*v.a.y-uv.y*.71),sat((.49-h)*11.)*sat(v.a.x*4.));
}
// WAKE
@fragment fn finish(v:SkyV)->@location(0)vec4f{
 let uv=v.uv;let px=1./vec2f(textureDimensions(hdr));
 var c=textureSampleLevel(hdr,clampSam,uv,0.).rgb;
 // Luma edge resolve at geometry silhouettes. Keep stone microcontrast in flat areas.
 let luma=vec3f(.217,.715,.068);
 let a=textureSampleLevel(hdr,clampSam,uv+px*vec2f(-1.,-1.),0.).rgb;
 let b=textureSampleLevel(hdr,clampSam,uv+px*vec2f(1.,-1.),0.).rgb;
 let d=textureSampleLevel(hdr,clampSam,uv+px*vec2f(-1.,1.),0.).rgb;
 let e=textureSampleLevel(hdr,clampSam,uv+px*vec2f(1.,1.),0.).rgb;
 let average=dot(a+b+d+e,luma)*.25;
 let edge=vec2f(-dot(a+b-d-e,luma),dot(a+d-b-e,luma));
 let contrast=length(edge);
 let weight=smoothstep(.064+.26*average,.18+.49*average,contrast);
 if(weight>.015){
  let stepUv=clamp(edge/(min(abs(edge.x),abs(edge.y))+.098*average+.012),vec2f(-5.),vec2f(5.))*px;
  let avg=(textureSampleLevel(hdr,clampSam,uv+stepUv*.162,0.).rgb+textureSampleLevel(hdr,clampSam,uv-stepUv*.162,0.).rgb)*.5;
  c=mix(c,avg,weight*.72);
 }
 let dep=textureLoad(depth,vec2i(v.clip.xy),0);
 let center=.085/max(.000001,1.0000123-dep);
 let speed=smoothstep(8.,49.,abs(C.extra.y));
 // Camera-relative shutter. The body is stable and passing shoulders move fastest.
 let bodyMask=select(0.,1.,C.extra.z==2.);
 let keep=mix(1.-smoothstep(6.,13.,center),0.,bodyMask);
 let streak=(uv-vec2f(.50,.42))*speed*(1.-keep)*(.006+.034*smoothstep(.22,.64,length(uv-.5)));
 var blur=c;
 if(speed>.008&&center<400.){
  for(var i=1;i<=4;i++){
   let u=uv+streak*(f32(i)*.26-.6);
   blur+=textureSampleLevel(hdr,clampSam,u,0.).rgb;
  }
  c=mix(c,blur*.2,.55*speed);
 }
 var glow=vec3f(0);var adj=vec3f(0);var occ=0.;
 for(var i=0;i<8;i++){
  let t=f32(i)*2.39996;let u=vec2f(cos(t),sin(t));
  let clr=textureSampleLevel(hdr,clampSam,uv+u*px*(3.+f32(i)*1.7),0.).rgb;
  glow+=max(vec3f(0),clr-.69);
  adj+=textureSampleLevel(hdr,clampSam,uv+u*px*1.33,0.).rgb;
  let loc=clamp(uv+u*px*(2.+f32(i)*.84),vec2f(0),vec2f(.99999));
  let z=.085/max(.000001,1.0000123-textureLoad(depth,vec2i(loc/px),0));
  let delta=center-z;
  occ+=smoothstep(.038,.235,delta)*(1.-smoothstep(.26,1.5,delta));
 }
 let ao=1.-.048*occ*(1.-smoothstep(8.,49.,center));
 c=max(vec3f(.00001),c+(c-adj*.125)*.137)*ao+glow*.021;
 if(C.reserved.w>.5){
  let air=resolveMist(uv,center);
  c=c*(1.-air.a)+air.rgb;
 }
 let lum=dot(c,vec3f(.21,.72,.07));c=mix(vec3f(lum),c,1.077);
 let dir=worldRay(uv);
 let mu=sat(dot(dir,C.sun.xyz));
 c+=C.beam.rgb*(pow(mu,16.)*.041+.059*pow(mu,67.));
 // Fade shafts at the forest edge and when the sun is behind the camera.
 let sunZ=dot(C.aim.xyz,C.sun.xyz);
 if(sunZ>.42){
  let sunUV=vec2f(.5)+vec2f(dot(C.sun.xyz,C.right.xyz)/C.right.w,-dot(C.sun.xyz,C.up.xyz))/(2.*C.aim.w*sunZ);
  let sunDir=sunUV-uv;
  let visibility=smoothstep(.42,.94,sunZ)*smoothstep(.63,.996,mu);
  var sum=0.;
  for(var i=0;i<9;i++){
   let u=uv+sunDir*(f32(i)+hash2(v.clip.xy))*.090;
   let z=textureLoad(depth,vec2i(clamp(u,vec2f(0),vec2f(.9999))/px),0);
   sum+=smoothstep(.9994,.99991,z);
  }
  c+=C.beam.rgb*visibility*sum*(.004+.016*pow(mu,83.));
  let halo=length((uv+sunDir*1.51-.5)*vec2f(C.right.w,1.));
  c+=vec3f(.081,.078,.036)*(1.-smoothstep(.009,.102,halo))*visibility;
 }
 let shadeSplit=1.-smoothstep(.04,.5,lum);
 c*=mix(vec3f(1.038,1.008,.978),vec3f(.928,.995,1.049),shadeSplit);
 let vig=1.-.41*dot(uv-.5,uv-.5);
 c*=vig*C.info.y;
 c+=vec3f(.0023,.0031,.0045);
 return vec4f(neutralSdr(c*1.19)+(hash2(v.clip.xy)-.5)*.005,1.);
}

// Individually lit granite chips, anchored in the same moving window as the road.
// The sequence repeats after 32 m but the compacted height and grit fields never do.
struct Chip { @builtin(position) clip:vec4f, @location(0) p:vec3f, @location(1) tint:vec3f }
@vertex fn chipsVS(@builtin(vertex_index) v:u32,@builtin(instance_index) id:u32)->Chip{
 let col=id%128u;
 let rowNum=floor(C.extra.x*10.)-160.+f32(id/128u);
 let key=vec2f(f32(col)+floor(rowNum/320.)*1.123,rowNum-floor(rowNum/320.)*320.);
 let rnd=vec2f(hash2(key),hash2(key.yx+.121));
 let grain=hash2(key+33.1);
 let uv=(vec2f(f32(col)-64.,rowNum)+rnd)*vec2f(.078125,.1);
 let grit=spillAt(uv);
 let loose=max(C.up.w,grit);
 let level=reliefAt(uv);
 let distance=abs(uv.y-C.extra.x);
 // Gravel chippings gather at the edges. A wheel seats them into the
 // compacted bed and leaves a small fraction on the displaced lip.
 let g=C.up.w;
 let ridge=mix(smoothstep(.005,.029,level.w),smoothstep(.0012,.0049,level.w),g);
 let pushed=1.-mix(smoothstep(.002,.032,-level.w),smoothstep(.0007,.0072,-level.w),g);
 let size=(.003+.014*grain*grain+.0055*ridge)*(.68+grit*.39+ridge*.32);
 let radius=size*pushed*(1.-smoothstep(10.,15.8,distance))*mix(1.,.62+.22*grit,g);
 let coverage=mix(.65*loose+.008,.26+.38*grit,g)+.33*ridge;
 if(radius<.001||hash2(key+22.)>coverage){
  return Chip(vec4f(2.,2.,1.,1.),vec3f(0.),vec3f(0.));
 }
 let corner=v%3u;
 let a=(f32(v/3u)+f32(corner))*1.570796+6.28*rnd.x;
 let top=corner==2u;
 let offset=radius*select(vec2f(cos(a),sin(a)*.74),.49*(rnd-.5),top);
 let t=uv+offset;
 let k=u32(floor(t.y)+24.);
 let current=spine[k];let next=spine[k+1u];
 let p=mix(current.pos.xyz,next.pos.xyz,fract(t.y))+t.x*mix(current.x.xyz,next.x.xyz,fract(t.y));
 let h=level.w-.012*abs(t.x)-.25*smoothstep(4.8,6.6,abs(t.x))-dot(offset,level.xy);
 let pos=p+vec3f(0,h+radius*select(-.27,.57+.31*rnd.y,top),0);
 let shade=mix(vec3f(.083,.061,.051),vec3f(.51,.444,.339),hash2(key+.724))*mix(vec3f(1),vec3f(.93,.76,.65),g);
 return Chip(C.vp*vec4f(pos,1),pos,shade*select(.41,1.39,top)*level.z);
}
@fragment fn chipsFS(v:Chip)->@location(0) vec4f{
 let facet=cross(dpdx(v.p),dpdy(v.p));
 let n=normalize(select(-facet,facet,facet.y>0.)+vec3f(0.,.00000001,0.));
 let d=v.p-C.body.xyz;
 let foot=length(vec2f(dot(C.bx.xyz,d)*.713,dot(C.bz.xyz,d)*.36));
 let color=gradeLight(v.tint,n,1.-.84*exp(-foot*foot*1.61),light(v.p,vec3f(0,1,0)));
 return vec4f(color,1.);
}
