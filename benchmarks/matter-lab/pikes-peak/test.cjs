// Run with node test.cjs. The dynamics, course and road data are the shipping files.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=f=>fs.readFileSync(path.join(__dirname,'source',f+'.js'),'utf8');
const code=['route','dem','table','world','memory','frame','structure','physics','pilot'].map(source).join('\n');
const {road,autopilot,imprint,clearRuts,END,rdata,RESPONSE,Car,packRuts,unpackRuts,roadSurface,pageSize,signedRut,gritAt,createMemory,pendingPages}=new Function(code+';return {road,autopilot,imprint,clearRuts,END,rdata,RESPONSE,Car,packRuts,unpackRuts,roadSurface,pageSize,signedRut,gritAt,createMemory,pendingPages}')();
// Fixed-route comparisons must not inherit or overwrite saved tyre prints.
{
 const memory=createMemory(()=>{});
 rdata[7]=191;rdata[pageSize+71]=110;
 pendingPages.add(0);pendingPages.add(1);
 memory.beginComparison();
 assert.equal(rdata[7],128);assert.equal(rdata[pageSize+71],128);
 assert.equal(pendingPages.size,0);
 rdata[7]=208;rdata[3*pageSize]=142;
 pendingPages.add(0);pendingPages.add(3);memory.flush(true);
 assert.equal(memory.endComparison(),true);
 assert.equal(memory.endComparison(),false);
 assert.equal(rdata[7],191);assert.equal(rdata[pageSize+71],110);
 assert.equal(rdata[3*pageSize],128);assert.deepEqual([...pendingPages],[0,1]);
 clearRuts()
}
const dt=1/120;
for(let i=0;i<END;i+=2){
  const r=road(i);
  assert.ok([...r.p,r.curvature,r.grade,r.heading].every(Number.isFinite));
  assert.ok(Math.abs(r.curvature)*5.02<1);
  assert.ok(Math.hypot(...road(i+1).p.map((v,j)=>v-r.p[j]))<1.25);
}
assert.equal(RESPONSE.length,19);
for(let i=0;i<19;i++)assert.ok(RESPONSE[i].every(Number.isFinite));
const tile=fs.readFileSync(path.join(__dirname,'source','pavement'));
assert.equal(tile.length,2*1024*1024*4);
for(let y=0;y<2048;y++){
  let sum=0;for(let j=0;j<1024;j++)sum+=tile[(1024*y+j)*4+3];
  assert.ok(sum>1024*80,'Empty or damaged tile row '+y);
}
const straight=()=>({grade:0,bank:0,curvature:0,width:5.02,rut:()=>0});
straight.lengthMeters=30000;
function stop(gravel){
  const c=new Car();
  for(let j=0;j<3000&&c.speed<25;j++)c.step(dt,{throttle:1},straight,gravel);
  assert.ok(c.speed>=25);
  const start=c.s;
  for(let j=0;j<2400&&c.speed>.25;j++)c.step(dt,{brake:1},straight,gravel);
  assert.ok(c.speed<=.25);return c.s-start;
}
const hard=stop(false),soft=stop(true);
console.log('Flat 90 km/h brake test in metres',hard.toFixed(2),soft.toFixed(2));
assert.ok(soft>hard);
const hit=new Car();
for(let i=0;i<540;i++)hit.step(dt,{throttle:1},straight,false);
for(let i=0;i<160;i++)hit.step(dt,{throttle:1,steer:1},straight,false);
assert.ok(hit.chassisJ>0&&hit.damage>0&&hit.dents.some(d=>d>0));
console.log('Barrier impact, dent weights',hit.dents);
hit.reset();assert.ok(hit.damage===0&&hit.dents.every(d=>d===0));
const mixed=new Car();
for(let i=0;i<380;i++){mixed.step(dt,{throttle:1},road,true);imprint(mixed,dt)}
const trace=rdata.slice();assert.ok(trace.some(x=>x>128)&&trace.some(x=>x<128));
const before=mixed.speed;for(let i=0;i<2;i++)mixed.step(dt,{},road,false);
assert.ok(Math.abs(mixed.speed-before)<1&&mixed.s>10);
assert.deepEqual(trace,rdata);
assert.ok(mixed.wheels.every(w=>!w.rut));
// The sparse format must survive reloads, including the very last sample.
for(let i=0;i<trace.length;i+=pageSize){
 const old=trace.subarray(i,i+pageSize),packed=packRuts(old);
 const restored=new Uint8Array(pageSize).fill(128);
 unpackRuts(packed,restored);assert.deepEqual(restored,old);
 unpackRuts(packed,restored);assert.deepEqual(restored,old);
}
const dense=new Uint8Array(pageSize).fill(201);dense[pageSize-1]=93;
const restored=new Uint8Array(pageSize).fill(128);
unpackRuts(packRuts(dense),restored);assert.deepEqual(dense,restored);
assert.throws(()=>unpackRuts(Uint8Array.from([255,255,4,22]),restored));
const startDepth=signedRut(6,.79);
const firstSupply=roadSurface(6,.79,true).fines;
assert.ok(startDepth>.003&&startDepth<.010);
assert.ok(firstSupply>0&&firstSupply<=1);
assert.equal(roadSurface(6,.79,false).cut,0);
mixed.reset();
assert.equal(signedRut(6,.79),startDepth);
for(let i=0;i<380;i++){mixed.step(dt,{throttle:1},road,true);imprint(mixed,dt)}
assert.ok(signedRut(6,.79)>startDepth);
assert.ok(roadSurface(6,.79,true).fines<firstSupply);
for(let i=0;i<trace.length;i++)if(trace[i]>128)assert.ok(rdata[i]>=trace[i]);
console.log('Depth after first and second passes, mm',1000*startDepth,1000*signedRut(6,.79));
let dirty=0;
for(let s=30;s<END;s+=2)if(gritAt(s,3.1)>.63){dirty=s;break}
assert.ok(dirty>0);
assert.ok(roadSurface(dirty,3.1,false).grip<roadSurface(dirty,0,false).grip);
assert.equal(roadSurface(dirty,3.1,false).fines,gritAt(dirty,3.1));
// A previously saturated 140 mm trench is the same saved cell on the
// thinner bed. Its new depth must match the repeated-contact maximum.
const roadPage=new Uint8Array(pageSize).fill(128);
roadPage[256]=128+112;
unpackRuts(packRuts(roadPage),rdata.subarray(pageSize,pageSize*2));
const limit=signedRut((128-48)/12,0);
assert.ok(Math.abs(limit-.0168)<1e-8);
const wheel={x:0,z:0,steer:0,load:20000,slip:1};
const testRig={x:0,yaw:0,speed:36,wheels:[wheel]};
for(let j=0;j<40;j++)for(let i=1;i<=16;i++){
 testRig.s=80+i*.3;
 imprint(testRig,dt)
}
const strip=rdata.subarray(1010*512,1050*512);
assert.equal(Math.max(...strip),128+112);
assert.ok(Math.min(...strip)>=128-40&&Math.min(...strip)<128);
clearRuts();assert.ok(rdata.every(v=>v===128));
assert.ok(roadSurface(6,.79,true).fines>firstSupply);
// Start from the outside edge and turn on the actual tyres. A 4.6 m long
// car cannot pivot in the centre of a 10 m road at full throttle.
for(const dir of [-1,1])for(const gravel of [false,true])for(const side of [-1,1]){
 const c=new Car();c.reset(5000,dir);c.x=-side*dir*1.92;c.settle(gravel);
 for(let i=0;i<560&&Math.cos(c.yaw)*dir>-.995;i++)c.step(dt,{steer:side,throttle:1},straight,gravel);
 assert.ok(Math.cos(c.yaw)*dir<=-.995&&c.direction===-dir&&!c.damage);
}
const wide=Object.assign(()=>({...straight(),width:500}),{lengthMeters:30000});
for(const gravel of [false,true]){
 const c=new Car();c.reset(8000);c.speed=24;c.gear=3;c.throttle=.9;c.settle(gravel);
 let peak=0,caught=false;
 for(let j=0;j<425;j++){
   c.step(dt,{steer:j<111?1:0,throttle:j<22?0:j<127?.92:.25,brake:j<22?.45:0,handbrake:j>25&&j<44},wide,gravel);
   peak=Math.max(peak,c.slide);caught||=c.slide>.15&&c.steer<-.08;
 }
 console.log('Slide',gravel?'gravel':'tarmac',Math.round(peak*180/Math.PI),'degrees, final slip',c.slide.toFixed(3));
 assert.ok(caught&&peak>.165&&Math.abs(c.slide)<.08);
}
const radians=Math.PI/180;
function strike(angle,v=35,x=0,g=false){
 const c=new Car();c.reset(5000);c.speed=v;c.gear=4;c.x=x;c.course=c.yaw=angle*radians;c.settle(g);
 let angleAtHit=null,spinAtHit,travelAtHit,roll=0,rollover=false,hard=false;
 for(let i=0;i<600;i++){
   const prev=c.yaw;
   c.step(dt,{},straight,g);
   if(c.chassisJ&&angleAtHit===null){
     angleAtHit=Math.abs(Math.atan2(Math.sin(c.yaw-prev),Math.cos(c.yaw-prev)))/radians;
     spinAtHit=c.yawRate;travelAtHit=c.rigid.v[2]
   }
   const b=c.rigid;
   assert.ok([c.x,c.yaw,c.lift,c.speed,c.tumbleRoll,c.tumblePitch,...b.L,...b.v].every(Number.isFinite));
   roll=Math.max(roll,Math.abs(c.tumbleRoll));
   rollover||=b.basis[1][1]<0;hard||=c.crashing;
   if(c.wrecked)break;
 }
 assert.ok(c.damage>0);
 return {angleAtHit,spinAtHit,travelAtHit,hard,rollover,roll,c}
}
const shallow=strike(6,35,3.85);
assert.ok(!shallow.hard&&shallow.angleAtHit<1&&shallow.travelAtHit>33);
const a=strike(13.7,35,3.6),b=strike(13.8,35,3.6);
assert.ok(Math.abs(a.angleAtHit-b.angleAtHit)<.2&&Math.abs(a.travelAtHit-b.travelAtHit)<.25);
const square=strike(90,44,2.68);
assert.ok(Math.abs(square.spinAtHit)<.1&&Math.abs(square.c.dents[0]-square.c.dents[1])<.04);
const oblique=strike(70,50);
assert.ok(oblique.hard&&oblique.rollover);
console.log('Wall scrape, continuous response, paired nose impact and rollover passed.');
// Phase independence at a narrow post. Six centimetres of lateral clearance
// matter, the fraction of a tick separating two launches should not.
const post={kind:'post',s0:5000,s1:5000,x:5.15,radius:.074,bottom:-.32,top:.955};
const posts=Object.assign(()=>straight(),{lengthMeters:30000,obstacles:()=>[post]});
function clip(offset,gap=4.5){
 const c=new Car();c.reset(5000-gap);c.speed=35;c.gear=3;c.x=5.15-offset;c.settle(false);
 for(let i=0;i<36;i++){c.step(dt,{},posts,false);if(c.chassisJ)return c.rigid.v[2]}
 return null
}
assert.equal(clip(1.05),null);assert.ok(clip(.985)>33&&clip(0)<0);
const phases=Array.from({length:15},(_,i)=>clip(.90,4.50+i*.005));
assert.ok(phases.every(Number.isFinite)&&Math.max(...phases)-Math.min(...phases)<.2);
console.log('Post miss, graze, direct hit and swept contact passed.');
// Post hit that throws a rolling shell across a guardrail. Crossing the
// centreline of the beam must never teleport it onto the opposite side.
{
  const c=new Car();c.reset(16147.5,1);c.x=-4.63;c.speed=56;c.gear=5;c.settle(true);
  for(let i=0;i<300;i++){
    const x=c.x,v=Math.abs(c.speed);
    c.step(dt,{},road,true);
    assert.ok(Math.abs(c.x-x)<Math.max(v,Math.abs(c.speed))*dt+.15,'Excess rail correction on tick '+i)
  }
  assert.ok(c.chassisJ>0);
}
for(const dir of [1,-1])for(const surface of (dir===1?[0,1,1,1,75,765]:[0,1,75])){
  const target=dir===1?END:0;
  const c=new Car();let tick=0,max=0,depth=0;
  c.reset(END-target,dir);c.settle(surface===1);
  while(c.s!==target&&tick<120*1300){
    const gravel=surface===1||surface>1&&Math.floor(c.s/surface)%2===1;
    c.step(dt,autopilot(c,road,gravel,dt),road,gravel);
    if(gravel)imprint(c,dt);
    depth=Math.max(depth,...c.wheels.map(w=>w.rut));max=Math.max(c.speed,max);tick++;
    assert.ok(Number.isFinite(c.speed)&&Number.isFinite(c.x));
  }
  assert.equal(c.s,target);assert.equal(c.chassisJ,0);
  assert.ok(depth<=limit+1e-8);
  console.log(dir>0?'Uphill':'Downhill',surface>1?'Switch every '+surface+' m':surface?'Gravel':'Tarmac',(depth*1000).toFixed(1)+' mm max depth',c.s+' m',(tick*dt).toFixed(2)+' s',(max*3.6).toFixed(2)+' km/h peak',c.damage+' damage');
}
console.log('Passed');
