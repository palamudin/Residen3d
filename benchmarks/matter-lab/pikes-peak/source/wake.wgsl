// Two world-aligned volumes with different sampling pitches, stacked in Z.
// Reconstruct the moving field from its compact supports, independent of view.
// Positive distance is empty space. Extinction within the union is additive.
struct WakeSource {center:vec4f,shape:vec4f}
struct WakeCell {dust:atomic<u32>,smoke:atomic<u32>,proximity:atomic<u32>,low:atomic<u32>}
@group(0) @binding(16) var<storage,read> emitters:array<WakeSource>;
@group(0) @binding(17) var<storage,read_write> cells:array<WakeCell>;
@group(0) @binding(18) var wakeOut:texture_storage_3d<rgba16float,write>;
@group(0) @binding(19) var suspended:texture_3d<f32>;
@group(0) @binding(20) var mist:texture_2d<f32>;
const WSIZE=vec3i(128,48,128);
const WNEAR=vec3f(.158,.127,.158);
const WFAR=vec3f(.88,.6,.88);
fn pitchAt(far:bool)->vec3f{return select(WNEAR,WFAR,far);}
fn wakeOrigin(far:bool)->vec3f{
 let cell=pitchAt(far);
 let pos=C.body.xyz+select(vec3f(0.,1.55,0.),C.reserved.xyz,far);
 return (floor(pos/cell)-.5*vec3f(WSIZE))*cell;
}
fn slot(p:vec3i)->u32{return u32((p.z*48+p.y)*128+p.x);}
fn band(far:bool)->f32{return select(.54,2.25,far);}
// One occupancy record per 8 × 4 × 4 brick in the tail of the cell buffer.
// Empty records and empty texels are both zero, including on the first use.
// Retire the previous frame's footprints even if the origin jumped. After a
// spell with no dust the first active frame still performs this retirement.
fn brickIndex(g:vec3u)->u32{return 128u*48u*256u+(g.z*12u+g.y)*16u+g.x;}
var<workgroup> retire:u32;
@compute @workgroup_size(8,4,4)
fn clearWake(@builtin(workgroup_id) g:vec3u,@builtin(global_invocation_id) id:vec3u,
             @builtin(local_invocation_index) lane:u32){
 if(lane==0u){retire=atomicExchange(&cells[brickIndex(g)].dust,0u);}
 if(workgroupUniformLoad(&retire)==0u){return;}
 let p=vec3i(id);let n=slot(p);
 atomicStore(&cells[n].dust,0u);atomicStore(&cells[n].smoke,0u);
 atomicStore(&cells[n].proximity,0u);atomicStore(&cells[n].low,0u);
 textureStore(wakeOut,p,vec4f(0.));
}
@compute @workgroup_size(64)
fn seedWake(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) thread:u32){
 let item=emitters[g.x];
 let far=g.y==1u;
 let cell=pitchAt(far);
 let mid=(item.center.xyz-wakeOrigin(far))/cell-.5;
 let raw=vec3f(item.center.w,item.shape.x,item.center.w);
 // Conserve integrated density when a footprint falls below a cell.
 let radius=max(raw,cell*1.31);
 let ratio=raw/radius;
 let mass=item.shape.y*ratio.x*ratio.y*ratio.z;
 let pad=band(far);
 let reach=(radius+pad)/cell;
 let low=max(vec3i(ceil(mid-reach)),vec3i(0));
 let high=min(vec3i(floor(mid+reach))+1,WSIZE);
 let dims=high-low;
 if(any(dims<=vec3i(0))||mass<.0002){return;}
 // Include the exterior SDF band. This marks the entire write domain
 // with one atomic per emitter/brick pair instead of per voxel.
 let brick=vec3i(8,4,4);
 let first=low/brick;
 let extent=(high+brick-1)/brick-first;
 let blocks=u32(extent.x*extent.y*extent.z);
 for(var k=thread;k<blocks;k+=64u){
  let q=i32(k)/extent.x;
  let pos=first+vec3i(i32(k)%extent.x,q%extent.y,q/extent.y);
  let mark=brickIndex(vec3u(pos)+vec3u(0,0,32u*g.y));
  atomicOr(&cells[mark].dust,1u);
 }
 let count=u32(dims.x*dims.y*dims.z);
 let inv=cell/radius;
 // Recover the voxel row and slice from the centre of its linear slot.
 // Even the whole 128 × 48 × 128 cascade stays well below the f32 limit.
 let strides=vec2f(1.)/vec2f(f32(dims.x),f32(dims.x*dims.y));
 for(var k=thread;k<count;k+=64u){
  let q=vec2i((f32(k)+.5)*strides);
  let p=low+vec3i(i32(k)-q.x*dims.x,q.x-q.y*dims.y,q.y);
  let d=(vec3f(p)-mid)*inv;
  // Conservative ellipsoid signed distance. Truncate only the exterior.
  let d2=dot(d,d);
  let sd=(sqrt(d2)-1.)*min(radius.x,radius.y);
  if(sd>=pad){continue;}
  let n=slot(p+vec3i(0,0,128*i32(g.y)));
  atomicMax(&cells[n].proximity,u32((pad-sd)*4096.));
  if(d2<1.){
   let fall=(1.-d2);
   let rho=u32(32768.*mass*fall*fall*(1.+.55*d2));
   if(item.shape.z>.5){atomicAdd(&cells[n].smoke,rho);}
   else{
    atomicAdd(&cells[n].dust,rho);
    let height=item.shape.w+d.y*radius.y;
    let lowAir=1.-smoothstep(.08,1.56,height);
    atomicAdd(&cells[n].low,u32(f32(rho)*lowAir));
   }
  }
 }
}
// Bake sunlight through the suspended medium once per occupied voxel.
// Reuse the same projected shadow as the trees, car and cut bank.
@compute @workgroup_size(8,4,4)
fn lightWake(@builtin(global_invocation_id) id:vec3u,@builtin(workgroup_id) g:vec3u){
 if(atomicLoad(&cells[brickIndex(g)].dust)==0u){return;}
 let p=vec3i(id);
 let n=slot(p);
 let far=p.z>=128;
 let proximity=f32(atomicLoad(&cells[n].proximity))*(1./4096.);
 let rho=vec2f(f32(atomicLoad(&cells[n].dust)),f32(atomicLoad(&cells[n].smoke)))*(1./32768.);
 var trans=1.;
 if(rho.x+rho.y>.001){
  let cell=pitchAt(far);
  let start=select(0,128,far);
  let pos=wakeOrigin(far)+(vec3f(p-vec3i(0,0,start))+.5)*cell;
  let dir=C.sun.xyz/cell;
  var integral=0.;
  var stepLen=select(.225,.74,far);
  var t=0.;
  for(var j=0;j<6;j++){
   t+=stepLen;
   let at=p+vec3i(round(dir*t));
   if(any(at<vec3i(0,0,start))||any(at>=WSIZE+vec3i(0,0,start))){break;}
   let index=slot(at);
   integral+=stepLen*f32(atomicLoad(&cells[index].dust)+atomicLoad(&cells[index].smoke))*(1./32768.);
   stepLen*=1.41;
  }
  let sun=sunVisibility(pos,vec3f(0.,1.,0.),1);
  // Less sky is visible through the near-ground sheet.
  let lowAir=f32(atomicLoad(&cells[n].low))*(1./32768.)/(rho.x+rho.y);
  let transmission=scatteredSun(1.7*integral+.26*(rho.x+rho.y));
  trans=transmission*(1.-.55*lowAir)*sun;
 }
 // Store proximity and obstruction to keep opaque voxels with values above zero.
 // Thus a never-written brick decodes to the band's maximum clear distance
 // and full sunlight. This also applies across trilinear brick boundaries.
 textureStore(wakeOut,p,vec4f(rho,proximity,1.-trans));
}
fn wakeAt(p:vec3f,nearO:vec3f,farO:vec3f)->vec4f{
 let nearUV=(p-nearO)/(WNEAR*vec3f(WSIZE));
 let b=abs(nearUV-.5);
 let f=smoothstep(.325,.479,max(b.x,max(b.y,b.z)));
 var field=vec4f(0);
 if(f<1.){field=textureSampleLevel(suspended,clampSam,vec3f(nearUV.xy,.5*nearUV.z),0.);}
 if(f>0.){
  let farUV=(p-farO)/(WFAR*vec3f(WSIZE));
  let m=abs(farUV-.5);
  let edge=smoothstep(.402,.493,max(m.x,max(m.y,m.z)));
  var coarse=vec4f(0.);
  if(edge<1.){coarse=textureSampleLevel(suspended,clampSam,vec3f(farUV.xy,.5+.5*farUV.z),0.);}
  field=mix(field,coarse*(1.-edge),f);
 }
 return vec4f(field.xy,mix(band(false),band(true),f)-field.z,1.-field.w);
}
fn zView(uv:vec2f)->f32{
 let dim=vec2i(textureDimensions(depth));
 let z=textureLoad(depth,clamp(vec2i(uv*vec2f(dim)),vec2i(0),dim-1),0);
 return .085/max(.000001,1.0000123-z);
}
// Grav Pong's bounded march, now clipped by the opaque road and car, with
// the sky volume's advected turbulence, shadowing and coloured in-scattering.
@fragment fn wakeFS(v:SkyV)->@location(0)vec4f{
 let dir=worldRay(v.uv);
 let ro=C.eye.xyz;
 let inv=1./select(vec3f(.000001),dir,abs(dir)>vec3f(.000001));
 let a=(C.wakeLo.xyz-ro)*inv;
 let b=(C.wakeHi.xyz-ro)*inv;
 let lo=min(a,b);let hi=max(a,b);
 // Clip against the four diagonal planes of the swept wake as well.
 // An extra two diagonal units allow for the coarse cell footprint,
 // turbulence and the offset probes for the ground shadow.
 let origin=vec2f(ro.x+ro.z,ro.x-ro.z);
 let axis=vec2f(dir.x+dir.z,dir.x-dir.z);
 let rev=1./select(vec2f(.000001),axis,abs(axis)>vec2f(.000001));
 let c=(C.wakeDiag.xy-2.-origin)*rev;
 let d=(C.wakeDiag.zw+2.-origin)*rev;
 let entry=min(c,d);let exit=max(c,d);
 let start=max(max(.085,max(max(lo.x,lo.y),lo.z)),max(entry.x,entry.y));
 let end=min(min(min(hi.x,hi.y),hi.z),min(exit.x,exit.y));
 if(end<=start){return vec4f(0);}
 let opaque=zView(v.uv)/max(.01,dot(dir,C.aim.xyz));
 let stop=min(opaque,end);
 if(stop<=start){return vec4f(0);}
 let nearO=wakeOrigin(false);let farO=wakeOrigin(true);
 let mu=sat(dot(dir,C.sun.xyz));
 let phase=.13+.62*forwardLobe(mu);
 let sunlight=C.beam.rgb*phase;
 let drift=vec3f(.64,.73,-.25)*C.wakeLo.w;
 let jitter=fract(52.982*.999*fract(dot(v.clip.xy,vec2f(.06711056,.00583715))));
 let stride=96./C.detail.y;
 var t=start+jitter*(.068+.013*start)*stride;
 var throughput=1.;var col=vec3f(0);
 let follow=(C.extra.z==0.||C.extra.z==3.)&&C.wakeHi.w>.5;
 let wheel=C.extra.z==5.||C.extra.z==6.;
 // Fade along the chase boom only, leaving the body, horizon and plume sides visible.
 let cone=1.-smoothstep(.035,.234,length((v.uv-vec2f(.5,.6))*vec2f(C.right.w,.78)));
 let keep=select(0.,cone,follow);
 for(var j=0;j<i32(C.detail.y);j++){
  if(t>=stop||throughput<.014){break;}
  let p=ro+t*dir;
  let sample=wakeAt(p,nearO,farO);
  let ds=min(1.48,.104+t*.024)*stride;
  if(sample.z>.32){t+=max(ds,.92*sample.z-.15);continue;}
  let q=p-drift;
  let eddy=textureSampleLevel(cloudNoise,sm,q*.112,0.).rg-.5;
  let rip=textureSampleLevel(cloudNoise,sm,q*.31+.139*eddy.x,0.).rg-.5;
  let turn=vec3f(eddy.x+.43*rip.y,eddy.y+.54*rip.x,rip.x-.48*eddy.x);
  let displacement=turn*(.33+.76*smoothstep(2.,14.,t));
  let s=wakeAt(p+displacement,nearO,farO);
  let mass=s.x+s.y;
  if(mass>.00034){
   let veil=textureSampleLevel(cloudNoise,sm,q*.94+.18*rip.y,0.).rg-.5;
   let roll=.87*eddy.x+.51*eddy.y+.62*rip.x+.46*rip.y+.35*veil.x+.16*veil.y;
   let swirl=clamp(.91+3.33*roll,.014,2.85);
   var rho=mass*swirl;
   rho*=smoothstep(.09,select(.57,1.28,wheel),t);
   if(follow){
    let free=smoothstep(.0,1.75,t);
    rho*=free*mix(1.,.14,keep*(1.-smoothstep(6.,11.,t)));
   }
   // The wheel lens looks through the fresh plume. Keep the immediate
   // footprint readable, then restore the full cloud along the ray.
   if(wheel){rho*=mix(.21,.84,smoothstep(.8,4.2,t));}
   let opacity=1.-exp(-rho*min(stop-t,ds));
   let smoke=s.y/mass;
   let reflectance=mix(vec3f(.83,.663,.529),vec3f(.74,.804,.885),smoke);
   let fill=vec3f(.125,.16,.203)+.078*C.fill.xyz;
   let rim=textureSampleLevel(cloudNoise,sm,(q+.28*C.sun.xyz)*.31+.139*eddy.x,0.).rg;
   let slope=dot(rip+.5-rim,vec2f(.91,.94));
   let sun=clamp(s.w*(.93+.72*slope-.34*roll)+.24*(veil.y-eddy.y),0.,1.);
   let ambient=fill*(.94-.41*sat(mass*.55))+.023;
   var radiance=reflectance*(ambient+sunlight*(.036+.82*sun));
   if(C.tune.x>.5){
    // Thin, exposed folds catch warm forward light, while sky fill
    // scatters back out of denser layers. Smoke has a cooler edge.
    let face=smoothstep(-.25,.46,slope+.19*(veil.y-veil.x));
    let thin=1./(1.+.84*mass);
    let powder=face*thin*sun*(.23+.77*mu*mu);
    let diffusion=(1.-thin)*(.28+.72*s.w);
    let edge=mix(vec3f(1.,.79,.54),vec3f(.66,.8,1.),smoke);
    radiance+=.19*edge*sunlight*powder+.15*reflectance*C.fill.xyz*diffusion;
   }
   col+=throughput*opacity*radiance;
   throughput*=1.-opacity;
  }
  t+=ds;
 }
 // Imprint a soft, shifting shadow where the view ray meets the road.
 if(opaque<62.&&throughput>.025){
  let ground=ro+dir*opaque;
  let core=wakeAt(ground+C.sun.xyz*.47,nearO,farO);
  let high=wakeAt(ground+C.sun.xyz*1.63,nearO,farO);
  let occl=(core.x+core.y)*.52+(high.x+high.y)*1.28;
  throughput*=.62+.38*exp(-occl);
 }
 return vec4f(col,1.-throughput);
}
// Four-tap depth-guided reconstruction, avoiding light halos on silhouettes.
fn resolveMist(uv:vec2f,eyeZ:f32)->vec4f{
 let size=vec2f(textureDimensions(mist));
 // At full resolution both buffers share the exact same texel centres.
 // The other three bilateral weights would all be zero.
 if(all(textureDimensions(mist)==textureDimensions(depth))){
  return textureLoad(mist,clamp(vec2i(uv*size),vec2i(0),vec2i(size)-1),0);
 }
 let pos=uv*size-.5;
 let f=fract(pos);
 let base=vec2i(floor(pos));
 var result=vec4f(0);var total=0.;
 for(var i=0;i<4;i++){
  let o=vec2i(i&1,i>>1);
  let tap=clamp(base+o,vec2i(0),vec2i(size)-1);
  let w=mix(1.-f,f,vec2f(o));
  let z=zView((vec2f(tap)+.5)/size);
  let err=(z-eyeZ)/max(.035,eyeZ*.038);
  let a=w.x*w.y/(1.+err*err);
  result+=textureLoad(mist,tap,0)*a;total+=a;
 }
 return result/max(total,.0001);
}
