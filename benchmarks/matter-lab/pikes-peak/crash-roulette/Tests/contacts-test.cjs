'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const html=fs.readFileSync(process.argv[2]||'release/Pikes-Peak-Surface-06.html','utf8');
const text=html.includes('const peakTouchTimes=')?'':fs.readFileSync(path.join(__dirname,'contacts.js'),'utf8');
const source=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// The demo only commands pedals'));
const {Car,Body,road,peakContacts:resolve,mass}=new Function('globalThis',source.replace('globalThis.Car=Car;',()=>text+';Object.assign(globalThis,{Car,Body,road,peakContacts,mass});')+';return globalThis')({});
assert(resolve);
const flat=Object.assign(s=>({p:[0,0,-s],right:[1,0,0],d:[0,0,-1],bank:0,curvature:0,width:5.02,grade:0,heading:0}),{lengthMeters:road.lengthMeters,obstacles(){return []}});
const PI=Math.PI,dt=1/120,gas={steer:0,throttle:0,brake:0,shift:0,auto:true},dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
function spawn(id,s,x,yaw=0,speed=0,course=yaw){
 const c=new Car();
 c.reset(s,Math.cos(yaw)<0?-1:1);c.netId=id;c.x=x;c.yaw=yaw;c.speed=speed;c.course=course;c.settle(false);
 c.rigid=new Body(c);return c
}
function energy(cars){
 return cars.reduce((s,{rigid:r})=>s+.5*(mass*dot(r.v,r.v)+dot(r.L,r.inertia(r.L))),0)
}
function momentum(cars){
 return [0,1,2].map(i=>mass*cars.reduce((s,c)=>s+c.rigid.v[i],0))
}
function run(cars,count=1,lane=flat,checks=true){
 const hits=[],impacts=[];let contacts=0;
 let roll=0,yaw=0,peak=0;
 for(let t=0;t<count;t++){
  for(const c of cars)c.step(dt,gas,lane,false);
  const pre=energy(cars),P=momentum(cars);
  contacts+=resolve(cars,t,(a,b,speed,joules)=>{
   hits.push([a.netId,b.netId,speed,joules]);
   impacts.push({kinds:[a.hitKind,b.hitKind],za:a.rigid.v[2],zb:b.rigid.v[2]});
   assert(speed>=.5&&joules>50)
  },lane);
  const post=energy(cars),Q=momentum(cars);
  if(checks){
   for(const i of [0,1,2])assert(Math.abs(P[i]-Q[i])<1e-7);
   assert(post<=pre*1.0000001+1e-7,'gained energy '+(post-pre));
  }
  for(const c of cars){
   assert(Number.isFinite(c.speed+c.yaw+c.x+c.s+c.damage+c.rigid.y+c.rigid.L[2]));
   roll=Math.max(roll,Math.abs(c.roll+c.tumbleRoll));
   yaw=Math.max(yaw,Math.abs(c.yawRate));
   peak=Math.max(peak,c.damage);
  }
 }
 assert(contacts===hits.length);

 return {hits,impacts,roll,yaw,peak,cars}
}
function between(a,lo,hi){assert(a>=lo&&a<=hi,`${a} outside [${lo}, ${hi}]`)}
function round(v){return Number(v.toFixed(3))}
const head=run([spawn(1,684,0,0,29),spawn(2,691,0,PI,29)],90);
assert.equal(head.hits.length,1);
// Capture the collision at the actual pair event. The sills hit the road
// after both cars lose their front wheels, updating the last hit kind.
assert.deepEqual(head.impacts[0].kinds,['car','car']);
assert(head.cars.every(c=>c.structure.version>0&&c.structure.maxFrame>.07&&c.damage>.30&&c.dents[0]>c.dents[2]));
assert(head.cars.every(c=>c.hubMask===3&&c.wheels.slice(0,2).every(w=>w.lost&&w.load===0)));
assert(head.impacts[0].za<0&&head.impacts[0].zb>0);
assert(head.cars.every(c=>Math.abs(c.rigid.v[2])<.25));
between(head.yaw,0,.03);
console.log('Head on',round(head.hits[0][2]),'m/s closing, one event, both front structures crushed');
for(const dir of [1,-1]){
 const face=dir===1?0:PI;
 const {hits,cars}=run([spawn(1,681,0,face,29),spawn(2,681+7*dir,0,face,4)],80);
 assert.equal(hits.length,1);
 const [striker,lead]=cars;
 assert(striker.dents[0]>striker.dents[2]&&lead.dents[2]>lead.dents[0]);
 assert(lead.rigid.v[2]*dir>striker.rigid.v[2]*dir);
 between(lead.rigid.v[2]*dir,14,20);
 between((lead.s-striker.s)*dir,4.5,7);
 console.log('Rear contact, direction',dir,'lead velocity',round(lead.rigid.v[2]),'m/s');
}
const reverse=run([spawn(1,691,0,0,-12),spawn(2,684,0)],60);
assert.equal(reverse.hits.length,1);
assert(reverse.cars[0].dents[2]>reverse.cars[0].dents[0]&&reverse.cars[1].dents[0]>reverse.cars[1].dents[2]);
const brush=run([spawn(1,689,-1.12,0,32,.1),spawn(2,690,1,0,30)],100);
assert.equal(brush.hits.length,1);
assert(brush.cars.every(c=>c.speed>28));
between(brush.peak,.001,.06);
console.log('Reversing and glancing contacts passed, sideswipe damage',round(brush.peak));
const miss=run([spawn(1,684,-1.1,0,55),spawn(2,691,1.1,PI,54)],40);
assert.equal(miss.hits.length,0);
assert.equal(miss.peak,0);
const high=spawn(1,684,0,0,30);
high.rigid.y+=3;
const over=run([high,spawn(2,691,0,PI,30)],36);
assert.equal(over.hits.length,0);
// A low sill hit strips the two right uprights. Raising the strike point
// loads the upper cage with enough torque to turn the target over.
function sideStrike(height){
 const flying=spawn(1,684,0,0,65);
 flying.rigid.y+=height;flying.rigid.v[1]=-1.3;
 return run([flying,spawn(2,691,0,PI/2,0)],180)
}
const lowStrike=sideStrike(.23);
assert(lowStrike.hits.length&&lowStrike.cars[0].hubMask===3&&lowStrike.cars[1].hubMask===10);
const roll=sideStrike(.42);
assert(roll.hits.length&&roll.roll>2.8);
const yaw=run([spawn(1,684,-1.15,0,40),spawn(2,691,0,PI/2,0)],170);
assert(yaw.hits.length&&yaw.yaw>2);
console.log('Two clearances, off-centre yaw',round(yaw.yaw),'rad/s, airborne side impact roll',round(roll.roll),'rad');
const pile=()=>[spawn(1,684,0,0,24),spawn(2,691,0),spawn(3,695.55,0)];
const cluster=run(pile(),90),shuffled=run(pile().reverse(),90);
assert.deepEqual(cluster.hits,shuffled.hits);
for(const [i,c] of cluster.cars.entries()){
 const other=shuffled.cars[2-i];
 assert.deepEqual([c.s,c.x,c.damage,c.rigid.v,c.rigid.L],[other.s,other.x,other.damage,other.rigid.v,other.rigid.L]);
}
assert(cluster.hits.some(([a,b])=>a===2&&b===3));
assert(cluster.cars[2].speed>3);
console.log('Three-car pile-up identical in reverse array order, final car',round(cluster.cars[2].speed),'m/s');
const course=run([spawn(1,685,0,0,25),spawn(2,691,0,PI,25)],120,road,false);
assert(course.hits.length===1&&course.cars.every(c=>c.structure.version>0));
console.log('Opposite directions on the actual route',round(course.hits[0][2]),'m/s closing');
const stacked=run([spawn(1,600,0),spawn(2,600,0)],100);
assert.equal(stacked.hits.length,0);
assert.equal(stacked.peak,0);
assert(Math.abs(stacked.cars[1].x-stacked.cars[0].x)>1.8);
const dense=Array.from({length:8},(_,i)=>spawn(i+1,684+4.7*(i>>1),i%2?1:-1,0,i<2?30:0));
const crowded=run(dense,80);
assert(crowded.cars.every(c=>c.speed>1));
console.log('Stationary overlap separates without damage. Eight-car queue transmitted contact to both leaders.');
// Arbitrary headings test energy and momentum strictly around the contact
// phase, excluding tyres, ground reaction and aerodynamic drag.
let state=218,count=0;
function random(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
for(let i=0;i<160;i++){
 const a=spawn(1,682,0,random()*PI*2,random()*65,0),b=spawn(2,684,random()*3-1.5,random()*PI*2,random()*65,PI);
 b.rigid.y+=random()*.65;
 const pair=[a,b];
 for(const c of pair)c.rigid.L=[random()*4000-2000,random()*4000-2000,random()*4000-2000];
 const P=momentum(pair),E=energy(pair);
 count+=resolve(pair,i,()=>{},flat);
 const Q=momentum(pair);
 for(const j of [0,1,2])assert(Math.abs(P[j]-Q[j])<1e-7);
 assert(energy(pair)<=E*1.0000001+1e-7);
}
assert(count>70);
console.log('160 seeded heading checks passed,',count,'impact events, linear momentum conserved and no energy gains.');
