// Reverse the yielded shapes in impact order. Only the receiving car owns a
// short history. Save plastic rest positions too, so later hits start here.
const rrBays=new WeakMap();
function rrShape(k){
 const r={};
 for(const key of ['delta','target','beams','openWelds'])r[key]=k[key]?.slice();
 for(const key of ['frameSet','roofSet','maxCabin','maxFrame','yielded','work'])r[key]=k[key]||0;
 return r
}
function rrRemember(d){
 const c=d.c;
 rrBays.get(c)?.release();
 const own=Object.getOwnPropertyDescriptor(c,'dent'),dent=c.dent;
 const b={cage:c.structure,tape:[],driver:d,j:0};
 function record(...args){
  if(this===c&&args[1]>0){
   const k=c.structure;
   if(k!==b.cage||b.job){b.cage=k;b.tape.length=0;b.j=0}
   b.job=null;d.repaired=0;
   if(k.version&&c.chassisJ-b.j>3500&&!k.dirty){
    b.j=c.chassisJ;b.tape.push(rrShape(k));
    if(b.tape.length>7)b.tape.shift()
   }
  }
  return dent.apply(this,args)
 }
 b.release=()=>{
  if(rrBays.get(c)!==b)return;
  if(c.dent===record){
   if(own)Object.defineProperty(c,'dent',own);else delete c.dent
  }
  rrBays.delete(c)
 };
 Object.defineProperty(c,'dent',{value:record,writable:true,configurable:true});
 rrBays.set(c,b);
 return b.release
}

// Reel a loose component into the moving car's coordinate frame. Keep the
// physical car moving. No impulses or contact forces from returning parts.
function rrRecall(c,t,job){
 let pose;
 for(let i=0;i<14;i++){
  const wheel=i>=10,id=wheel?i-10:i,bit=1<<id;
  if(!((wheel?c.hubMask:c.partMask)&bit))continue;
  const start=wheel?.04*id:.52+.096*((i*7)%10);
  if(t<start)continue;
  const a=c.fragments?.[i],w=c.wheels[id];
  const u=Math.min(1,(t-start)/(wheel?.46:.72));
  if(u===1){
   if(wheel){
    c.hubMask&=~bit;w.lost=false;
    w.contact=w.patchLocal=w.patchNormal=null;
    w.spin=(c.longSpeed||0)/(c.kit?.radius||.338)
   }else{
    c.partMask&=~bit;if(c.breakDir)c.breakDir[i]=null
   }
   if(c.fragments)c.fragments[i]=null;
   continue
  }
  if(!a)continue;
  pose??=rig(c,{poseOnly:true},false,0);
  const basis=[pose.x,pose.y,pose.f],k=id*3,h=c.structure.hubs;
  const pivot=wheel?[w.x+w.set+w.knuckle[0]+h[k],.35+w.compression+w.knuckle[1]+h[k+1],w.z+w.knuckle[2]+h[k+2]]:a.pivot;
  const target=Vadd(pose.p,partVector(basis,pivot));
  const state=job.parts[i]??={};
  if(!state.delta){
   const gap=Vsub(a.p,target);
   state.delta=Vmul(gap,Math.min(1,5.1/(Math.hypot(...gap)||1)));
   state.axes=a.axes;
  }
  const s=u*u*(3-2*u);
  a.old=a.p;a.p=Vadd(target,Vmul(state.delta,1-s));
  a.p[1]+=(wheel?.45:.88)*Math.sin(Math.PI*u);
  a.radians=0;
  // Orthonormal even for a fragment which landed upside down.
  const toward=(v,z)=>{
   const axis=cross3(v,z),r=Math.hypot(...axis);
   const normal=r>.00001?Vmul(axis,1/r):Vnorm(cross3(v,Math.abs(v[1])<.9?[0,1,0]:[1,0,0]));
   const angle=Math.atan2(r,dot3(v,z))*s;
   return x=>turnPiece(x,normal,angle)
  };
  const spin=toward(state.axes[0],pose.x);
  const x=spin(state.axes[0]),y=spin(state.axes[1]);
  const angle=Math.atan2(dot3(x,cross3(y,pose.y)),dot3(y,pose.y));
  const up=turnPiece(y,x,angle*s);
  a.axes=[x,up,cross3(up,x)]
 }
}
function rrRepair(d,dt){
 const c=d.c,k=c.structure;
 if(!(dt>0))return d.repaired;
 let b=rrBays.get(c);
 if(b?.driver!==d){rrRemember(d);b=rrBays.get(c)}
 if(k.dirty)k.flush();
 if(k!==b.cage){b.job=null;b.tape=[];b.cage=k;b.j=0;d.repaired=0}
 let job=b.job;
 if(!job||job.version!==k.version||c.chassisJ!==job.energy){
  if(!c.damage&&!c.partMask&&!c.hubMask&&!k.version&&!k.glass.some(Boolean)&&!c.wheels.some(w=>w.lost||w.hubDamage))return d.repaired;
  if(job)b.tape=[];
  const pressure=c.kit?.kPa??225;
  job=b.job={t:0,damage:c.damage,parts:[],glass:k.glass.slice(),load:k.paneLoad.slice(),hubs:k.hubs.slice(),
    poses:[rrShape(k),...b.tape.slice().reverse()],seams:c.seams?.slice(),counts:[],
    wheels:c.wheels.map(w=>({...w,loss:pressure-w.pressure+(w.heldLoss||0),knuckle:w.knuckle.slice()})),dents:c.dents.slice()};
 }
 const t=job.t=Math.min(3,job.t+dt+1e-14);
 d.repaired=t/3;
 const fade=x=>{x=Math.min(1,Math.max(0,x));return 1-x*x*(3-2*x)};
 const motor=fade(t/.94),shell=fade((t-.42)/2.16),glass=fade((t-2.40)/.6);
 c.damage=job.damage*fade(t/3);
 rrRecall(c,t,job);
 for(let i=0;i<4;i++){
  const w=c.wheels[i],old=job.wheels[i],toe=w.toeBias+w.set;
  for(const q of ['set','toeBias','camberBias','bendForce','hubDamage'])w[q]=(old[q]||0)*motor;
  w.steer+=w.toeBias+w.set-toe;
  w.shaft=w.lost?0:fade((w.hubDamage-.36)/.50);
  c.dents[i]=job.dents[i]*motor;
  const pressure=(c.kit?.kPa??225)-old.loss*motor;
  w.pressure=Math.max(115,pressure);w.heldLoss=Math.max(0,115-pressure);
  for(let j=0;j<3;j++){
   w.knuckle[j]=old.knuckle[j]*motor;
   k.hubs[3*i+j]=job.hubs[3*i+j]*motor
  }
  if(!motor)w.bendAngle=0
 }
 if(c.seams)for(let i=0;i<c.seams.length;i++)c.seams[i]=job.seams[i]*shell;
 const frame=(1-shell)*job.poses.length,index=Math.floor(frame),mix=frame-index;
 const a=job.poses[index],z=job.poses[index+1];
 for(const key of ['target','delta','beams']){
  const buf=k[key];if(!buf)continue;
  const from=a?.[key],to=z?.[key];
  for(let i=0;i<buf.length;i++)buf[i]=(from?from[i]:0)*(1-mix)+(to?to[i]:0)*mix
 }
 for(const q of ['frameSet','roofSet','maxFrame','maxCabin','yielded','work'])k[q]=(a?.[q]||0)*(1-mix)+(z?.[q]||0)*mix;
 k.yielded=Math.round(k.yielded);
 if(k.openWelds){
  k.seams=0;
  for(let i=0;i<k.openWelds.length;i++)k.seams+=k.openWelds[i]=z?.openWelds?.[i]||(a?.openWelds?.[i]&&mix<(i*.618034)%1?1:0)
 }
 if(t>2.40){
  // Remove the newest tips first. Step the atlas clock backwards only
  // when the visible graph changes. Leaving a pit cannot regrow a crack.
  let rewind=false;
  for(let i=0;i<8;i++){
   k.glass[i]=job.glass[i]*glass;k.paneLoad[i]=job.load[i]*glass;
   const g=k.fractures[i];if(!g)continue;
   if(job.counts[i]==null){
    g.segments.sort((a,b)=>a[5]-b[5]);job.counts[i]=g.segments.length
   }
   const n=Math.ceil(job.counts[i]*Math.ceil(12*glass)/12);
   if(n<g.segments.length){
    g.segments.length=n;g.end=g.segments[n-1]?.[5]||0;rewind=true
   }
  }
  if(rewind)k.time=Math.max(0,k.time-.14)
 }
 job.energy=c.chassisJ;job.version=++k.version;
 if(t>=3){
  c.damage=c.impact=c.chassisJ=c.partMask=c.hubMask=0;
  c.seams=c.fragments=c.breakDir=null;
  c.structure=new k.constructor();c.structure.time=k.time;
  b.cage=c.structure;b.j=0;b.job=null;b.tape=[]
 }
 if(c.rigid){c.rigid.hull=Car.fittedShell(c);c.hubDirty=false}
 return d.repaired
}
