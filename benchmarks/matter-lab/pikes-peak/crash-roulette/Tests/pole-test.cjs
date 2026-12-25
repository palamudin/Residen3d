// Compare the game's own swept collision response to a rigid cylindrical post.
// The geometry and the offset examples follow the earlier Virek benchmark.
// This fixture has no breakaway joint and measures the game, not a real vehicle.
'use strict';
const A=require('node:assert/strict'),path=require('node:path');
const {world}=require('./local-impact.cjs');
const {Car,rig,road}=world(process.argv[2]||path.resolve(__dirname,'../Pikes-Peak-Residen3d.html'));
const flat=Object.assign(s=>({p:[0,0,-s],right:[1,0,0],d:[0,0,-1],bank:0,curvature:0,width:5.02,grade:0,heading:0}),{lengthMeters:road.lengthMeters,obstacles:()=>[]});
const dt=1/120,rounded=a=>+a.toFixed(3);
function strike(offset,kph){
 const post={kind:'post',x:4+offset,s0:1570,s1:1570,radius:.115,bottom:0,top:.74};
 // The approach is near the edge, where the road obstacle broadphase runs.
 const lane=Object.assign(s=>flat(s),{lengthMeters:flat.lengthMeters,obstacles:()=>[post]});
 const c=new Car();c.reset(1567.1);c.speed=c.longSpeed=kph/3.6;c.gear=2;c.x=4;c.course=c.yaw=0;c.settle(false);c.rigid=new Car.Body(c);
 for(let i=0;i<62;i++)c.step(dt,{},lane,false);
 A(c.chassisJ>0&&c.structure.delta.every(Number.isFinite));
 const peak=side=>Math.max(...Array.from(rig.id,(v,i)=>rig.groups[v]==='front_wing_'+side?
    Math.hypot(...c.structure.delta.slice(3*i,3*i+3)):0));
 const L=peak('L'),R=peak('R');
 console.log(offset,kph,Math.round(1000*L),Math.round(1000*R),rounded(c.wheels[1].hubDamage),rounded(c.wheels[1].shaft),c.hubMask);
 return {L,R,c}
}
console.log('Post offset m, initial km/h, peak wings L/R mm, FR hub damage, FR drive fraction, lost wheel bits');
const scrape=strike(.79,15);
A(scrape.c.hubMask===0&&scrape.c.partMask===0&&scrape.R>scrape.L&&scrape.R<.15);
let last=0;
for(const kph of [35,45,55,65]){
 const {L,R,c}=strike(.55,kph),w=c.wheels[1];
 A(R>last&&L<R*.3);last=R;
 A.equal(c.wheels[0].shaft,1);
 A.equal(c.wheels[0].hubDamage,0);
 if(kph<=55)A(w.hubDamage>0&&!w.lost);
 if(kph===45)A(w.shaft>0&&w.shaft<1);
 if(kph===55)A.equal(w.shaft,0);
 if(kph===65)A(c.hubMask===2&&w.load===0&&w.lost)
}
const mirror=strike(-.55,65);A(Math.abs(mirror.L-last)<.02&&mirror.c.hubMask===1);
const middle=strike(0,65);A(Math.abs(middle.L-middle.R)<.03);
// Prove that a damaged vehicle can accelerate from rest without phantom
// wheel loads, leftover collision velocity or any automatic recovery.
for(let i=0;i<4;i++){
 const c=new Car();c.reset(1568);c.settle(false);c.rigid=new Car.Body(c);
 const w=c.wheels[i];c.hitKind='rock';c.dent([w.x,-.28,w.z],96000,[-Math.sign(w.x),0,0]);
 let start;
 for(let j=0;j<600;j++){
  const steer=Math.max(-1,Math.min(1,-2*c.course-.33*c.yawRate-.47*c.x));
  c.step(dt,{auto:true,analog:true,throttle:j>=120?1:0,brake:0,steer},flat,false);
  if(j===120)start=c.s;
  A(c.hubMask===1<<i&&w.load===0&&w.shaft===0&&w.lost)
 }
 A(c.s-start>10&&c.speed>2&&Math.abs(c.x)<2);
 console.log(['FL','FR','RL','RR'][i],'lost, four seconds under throttle, m',rounded(c.s-start));
}
console.log('PASS. Progressive suspension failure, mirror, centered post, low-speed brush and four damaged launches.')
