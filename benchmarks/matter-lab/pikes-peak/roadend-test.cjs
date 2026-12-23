// Run with node roadend-test.cjs. Uses the shipping body, route and tyre map.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const src=['route','dem','table','world','frame','structure','physics','pilot','roadend']
 .map(n=>fs.readFileSync(path.join(__dirname,'source',n+'.js'),'utf8')).join('\n');
const {Car,road,autopilot,approachRoadEnd,turnAtRoadEnd,imprint,rdata,preGrid,rw}=
 new Function(src+';return {Car,road,autopilot,approachRoadEnd,turnAtRoadEnd,imprint,rdata,preGrid,rw}')();
const dt=1/120;
for(const dir of [1,-1])for(const gravel of [false,true]){
 const end=dir>0?road.lengthMeters:0;
 const offset=(Math.floor(end*12)+preGrid-44)*rw;
 const marks=rdata.subarray(offset,offset+rw*88);
 for(const pilot of [false,true]){
  const c=new Car();
  c.reset(end-dir*(pilot?385:8),dir);c.assist=.63;
  if(!pilot){
   c.x=.72;
   c.dent([.73,-.2,1.95],23000,[-.2,.1,-1]);
   c.structure.flush();assert.ok(c.structure.version&&c.damage>0&&c.wheels[1].pressure<225);
  }
  const state=()=>[c.assist,c.damage,c.chassisJ,...c.dents,...c.wheels.flatMap(w=>[w.pressure,w.set])];
  const before=state(),cage=c.structure,delta=cage.delta.slice();
  c.speed=pilot?0:14;c.settle(gravel);
  let arrived=-1,turned=-1,speed;
  for(let i=0;i<5500;i++){
   const input=pilot?autopilot(c,road,gravel,dt):Object.freeze({throttle:.66});
   const v=c.speed;
   c.step(dt,approachRoadEnd(c,road,gravel,input),road,gravel);
   if(c.s===end&&arrived<0){arrived=i;speed=v}
   const x=c.x,snapshot=arrived>=0&&i===arrived+30?marks.slice():null;
   const turn=turnAtRoadEnd(c,road,gravel);
   if(gravel)imprint(c,dt);
   if(turn){
    assert.equal(turned,-1);turned=i;
    assert.ok(arrived>=0);assert.equal(turned-arrived,30);
    assert.equal(c.s,end);assert.equal(c.x,x);assert.equal(c.direction,-dir);
    assert.equal(c.speed,0);assert.equal(c.gear,1);
    assert.equal(c.prevS,c.s);assert.equal(c.prevX,c.x);assert.equal(c.prevYaw,c.yaw);
    assert.equal(Math.cos(c.yaw),-dir);
    assert.equal(c.structure,cage);assert.deepEqual(c.structure.delta,delta);assert.deepEqual(state(),before);
    assert.deepEqual(marks,snapshot);
    if(gravel)assert(marks.some(v=>v>128));
    if(pilot)assert(speed>.3&&speed<2,'Demo driver must finish at walking speed');
   }
   if(turned>=0&&i>=turned+200)break
  }
  assert(turned>=0&&dir*(end-c.s)>2&&c.speed>1&&!c.crashing);
  console.log(dir>0?'Summit':'Base',gravel?'gravel':'tarmac',pilot?'demo':'manual',
   'entry m/s',speed.toFixed(2),'hold ticks',turned-arrived,'return m',Math.abs(c.s-end).toFixed(1));
 }
 // A spawn, reverse arrival, launch inwards or rollover cannot arm a turn.
 for(const bad of [{prevS:end},{gear:-1},{direction:-dir},{yaw:Math.PI/2},{crashing:true},
                   {impactBlend:.4},{wrecked:true},{grounded:2},{tumbleRoll:1.1},{roll:.4},{speed:4}]){
  const c=new Car();c.reset(end,dir);c.step(dt,{},road,gravel);
  Object.assign(c,{s:end,prevS:end-.08*dir},bad);
  const body=c.rigid;
  for(let i=0;i<60;i++)assert.equal(turnAtRoadEnd(c,road,gravel),false);
  assert.equal(c.s,end);assert.equal(c.rigid,body);
 }
 // Cancelling the stop or resetting must discard the countdown.
 const c=new Car();c.reset(end,dir);c.step(dt,{},road,gravel);
 c.s=end;c.prevS=end-dir*.1;
 for(let i=0;i<25;i++)assert.equal(turnAtRoadEnd(c,road,gravel),false);
 c.s=end-dir*.04;assert.equal(turnAtRoadEnd(c,road,gravel),false);
 c.s=end;c.prevS=end-dir*.04;
 for(let i=0;i<25;i++)assert.equal(turnAtRoadEnd(c,road,gravel),false);
 c.reset(end,dir);c.step(dt,{},road,gravel);c.s=c.prevS=end;
 for(let i=0;i<50;i++)assert.equal(turnAtRoadEnd(c,road,gravel),false);
}
