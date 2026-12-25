// Deterministic suspended, bent, torn and stripped axle tests on the shipped solver.
'use strict';
const fs=require('node:fs'),A=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2],'utf8');
const src=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// PEAK WORLD END',html.lastIndexOf('const ROUTE_NOTE =')));
const {Car,road,wire}=new Function('globalThis',src+';return {Car:globalThis.Car,road,wire:peakWire}')({});
const flat=Object.assign(s=>({p:[0,0,-s],right:[1,0,0],d:[0,0,-1],bank:0,curvature:0,width:5.02,grade:0,heading:0}),{lengthMeters:road.lengthMeters,obstacles(){return []}});
const dt=1/120,start=1568,gas={steer:0,throttle:1,brake:0,auto:true,analog:true,shift:0},coast={...gas,throttle:0};
function make(){
 const c=new Car();c.reset(start);c.settle(false);c.rigid=new Car.Body(c);return c
}
function strike(c,i,e){
 const w=c.wheels[i];
 c.hitKind='rock';c.dent([w.x,-.28,w.z],e,[-Math.sign(w.x),0,0]);
}
function ticks(c,n,cmd=coast){
 for(let j=0;j<n;j++){
  c.step(dt,cmd,flat,false);
  A(Number.isFinite(c.speed+c.rigid.y+c.yawRate));
  for(const w of c.wheels)if(w.lost)A.equal(w.load,0);
 }
}
for(let i=0;i<4;i++){
 const c=make(),w=c.wheels[i];
 strike(c,i,1200);ticks(c,1);
 A.equal(c.hubMask,0);A.equal(w.hubDamage,0);
 strike(c,i,24000);ticks(c,2);
 A.equal(c.hubMask,0);A(w.hubDamage>.35&&w.hubDamage<1);
 A(w.shaft<1);A(Math.abs(w.camberBias)>.1&&Math.abs(w.toeBias)>.025);
 A(Math.hypot(...w.knuckle)>.04);A(Math.abs(w.steer-w.set-w.toeBias)<1e-5);
 const mid=w.hubDamage;
 strike(c,i,27500);ticks(c,45,gas);
 A.equal(c.hubMask,1<<i);A(w.lost&&!w.load&&!w.shaft&&!w.grip&&!w.watts);
 A(c.wheels.every((k,j)=>i===j||!k.hubDamage));A(c.grounded<=3);
 const at=c.rigid.hull.length-4+[1,3,0,2][i];
 A(c.rigid.hull[at][1]>-.44);
 c.settle(true);A(w.lost);A.equal(c.hubMask,1<<i);
 console.log('Corner',i,'mid strain',mid.toFixed(3),'mask',c.hubMask,'camber rad',w.camberBias.toFixed(3));
 c.reset(start);A.equal(c.hubMask,0);A(c.wheels.every(w=>!w.lost&&w.shaft===1));
}
const roof=make();roof.dent([.36,.85,.45],500000,[0,-1,0]);ticks(roof,1);
A.equal(roof.hubMask,0);A(roof.wheels.every(w=>w.hubDamage===0));
const square=make();square.dent([0,-.28,2.24],250000,[0,0,-1]);ticks(square,1);A.equal(square.hubMask,3);
const all=make(),normal=make();
for(let j=0;j<4;j++)strike(all,j,96000);
ticks(all,180,gas);ticks(normal,180,gas);
A.equal(all.hubMask,15);A.equal(all.grounded,0);A(all.rigid.y<.445);
A(Math.abs(all.speed)<.06);A(normal.speed>3);
console.log('Stripped vs intact 1.5 s full throttle m/s',all.speed.toFixed(4),normal.speed.toFixed(4),'sill-supported COM m',all.rigid.y.toFixed(3));
for(const wheels of [0,1,5,10,15])for(const partMask of [0,5,511,1023]){
 const c=make();
 c.hubMask=wheels;c.partMask=partMask;c.tyreChoice=8;c.suspensionChoice=8;
 const bytes=wire.frame([{c,pad:6,id:1}],8,1,false,0,0,0,1);
 let r;
 wire.read(new Float32Array(bytes.buffer),v=>r=v);
 A.equal(r.pad,6);A.equal(r.fit,99);A.equal(r.partMask,partMask);A.equal(r.hubMask,wheels);
 const other=make();wire.damage(other,r);
 A.equal(other.hubMask,wheels);A.equal(other.partMask,partMask);
 A(other.wheels.every((w,i)=>w.lost===!!(wheels&(1<<i))));
}
console.log('PASS. Isolated and paired wheel damage, roof immunity, throttle/sill support, resets, setup and wheel/panel flags.');
