// Node, trusted assembled HTML as first argument. No DOM, no audio device.
'use strict';
const fs=require('node:fs'),A=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2],'utf8');
const sim=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('function approachRoadEnd('));
const {Car,road,coating,autopilot}=new Function('globalThis',sim+';return {Car:globalThis.Car,road,coating,autopilot}')({});
const dt=1/120,close=(x,y,eps=1e-8)=>A(Math.abs(x-y)<eps,x+' != '+y);
const neutral={steer:0,throttle:0,brake:0,shift:0,handbrake:false,clutch:false,analog:true,auto:true};
const gas={...neutral,throttle:1},manual={...neutral,auto:false};
const speed=(c,v)=>{c.speed=c.longSpeed=v};
const straight=Object.assign(s=>({...road(s),grade:0,bank:0,curvature:0}),{lengthMeters:road.lengthMeters,obstacles(){return []}});
const other=new Car(),sport=Car.boxes[1];
A.equal(other.box,1);
A.deepEqual(Car.boxes.map(b=>b.name),['City','Sport','Race','Rally']);
A.deepEqual(sport.ceiling,[0,18,30,41,52,63,74]);
close(sport.reverseGain*sport.reverse,-7140*Math.PI/30);
coating.set(0);
for(const [id,b] of Car.boxes.entries()){
 const c=new Car();c.box=id;
 for(const invalid of [null,NaN,1.5,-1,4,'0'])c.box=invalid;
 c.reset(688);
 A.equal(other.box,1);A.equal(c.box,id);A.equal(c.driveBox,b);
 A.equal(c.top,b.ceiling[1]);A.equal(c.shiftTime,0);
 A.equal(b.ceiling[6],[65,74,80,52][id]);
 for(let i=1;i<=6;i++){
  A(b.ceiling[i]>b.ceiling[i-1]);
  close(b.shaftRatio[i]*b.ceiling[i],sport.shaftRatio[i]*sport.ceiling[i]);
  close(b.shaftRatio[i]*b.ceiling[i]*30/Math.PI,7140);
  for(const gravel of [false,true]){
   c.reset(688);c.gear=i;c.settle(gravel);
   const scale=c.kit.radius/.338,top=b.ceiling[i]*scale;
   speed(c,top-.01);c.gears(dt,manual);
   close(c.top,top);A(!c.limiter);
   speed(c,top+.01);c.gears(dt,manual);A(c.limiter);
   speed(c,top*.75);
   for(let k=0;k<120;k++)c.gears(dt,manual);
   close(c.rpm,7140*.75,.02);
   A(c.engineN>0&&!c.limiter);
   c.gears(dt,{...manual,clutch:true});A(!c.coupled);A.equal(c.engineN,0);
   if(i<6){
    speed(c,top*b.up-.01);c.gears(dt,gas);A.equal(c.gear,i);
    speed(c,top*b.up+.01);c.gears(dt,gas);A.equal(c.gear,i+1);
    close(c.shiftTime,b.shift);A(!c.coupled);
    for(let k=0;k<Math.ceil(b.shift/dt);k++)c.gears(dt,gas);
    A(c.coupled);
    speed(c,top+.01);c.gears(dt,{...manual,shift:-1});A.equal(c.gear,i+1);
    speed(c,top*b.down+.01);c.gears(dt,gas);A.equal(c.gear,i+1);
    speed(c,top*b.down-.01);c.gears(dt,gas);A.equal(c.gear,i);
   }
  }
 }
 c.reset(688);c.gears(dt,{...manual,shift:-1});
 A.equal(c.gear,0);A(!c.coupled);
 for(let k=0;k<30;k++)c.gears(dt,manual);
 c.gears(dt,{...manual,shift:-1});A.equal(c.gear,-1);
 speed(c,-b.reverse-.01);for(let k=0;k<30;k++)c.gears(dt,manual);
 close(c.top,b.reverse);A(c.limiter);
 // Integrate the same wheel forces used by the game to the limiter on
 // a long flat straight, including shift cuts and all gear transitions.
 c.reset(1568);c.settle(false);
 const shifts=[];let limits=0;
 for(let k=0;k<30/dt;k++){
  const prev=c.gear;
  c.step(dt,gas,straight,false);
  if(c.limiter)limits++;
  if(c.gear!==prev)shifts.push(c.gear);
  A(!c.wrecked&&!c.damage&&c.rpm>=c.motorSpec.idle&&c.rpm<=c.motorSpec.limit)
 }
 A.deepEqual(shifts,[2,3,4,5,6]);A(limits>0);
 close(c.speed,b.ceiling[6],.1);
 const reached=(c.speed*3.6).toFixed(1),climbs=[];
 for(const gravel of [false,true]){
  c.reset(688);c.settle(gravel);
  for(let k=0;k<8/dt;k++){
   c.step(dt,autopilot(c,road,gravel,dt),road,gravel);
   A(!c.wrecked&&!c.damage&&!c.off&&Math.abs(c.x)<1.2)
  }
  A(c.s>830);climbs.push((c.s-688).toFixed(1))
 }
 console.log(b.name,'flat',reached,'km/h, 8 s climb tarmac/gravel',climbs.join('/'),'m')
}
// An in-motion swap cannot alter vehicle pose, speed, or rigid-body state.
// 20 m/s in Race first requires second in Rally on the gravel tyres.
const c=new Car();c.box=2;c.reset(688);c.speed=20;c.settle(true);
c.step(dt,manual,road,true);A.equal(c.gear,1);
const body=c.rigid,v=c.speed,x=c.x,s=c.s;c.box=3;
A.equal(c.rigid,body);A.equal(c.speed,v);A.equal(c.x,x);A.equal(c.s,s);
A.equal(c.gear,2);A(!c.coupled&&!c.limiter);A(c.shiftTime>0);
for(let k=0;k<20;k++){c.box=3;c.step(dt,manual,road,true)}
A(c.coupled);
c.reset();c.gear=0;c.box=0;A.equal(c.gear,0);A.equal(c.top,0);
c.reset();speed(c,14);c.gears(dt,{...neutral,throttle:.15});A.equal(c.gear,2);
c.reset();speed(c,14);c.gears(dt,gas);A.equal(c.gear,1);
for(let k=0;k<24;k++)c.gears(dt,neutral);A.equal(c.gear,1);
