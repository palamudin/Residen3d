'use strict';
const fs=require('node:fs'),A=require('node:assert/strict'),path=require('node:path');
const html=fs.readFileSync(process.argv[2],'utf8');
const src=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// PEAK WORLD END',html.lastIndexOf('const ROUTE_NOTE =')));
const camera=html.slice(html.indexOf('const crashViews='),html.indexOf('function wakeScissor('));
const patch=fs.readFileSync(path.join(__dirname,'roulette-repair.js'),'utf8');
const {Car,road,rrRemember,rrRepair}=new Function('globalThis',src+';const Car=globalThis.Car;'+camera+';'+patch+';return {Car,road,rrRemember,rrRepair}')({});
const dt=1/120;
const c=new Car(),d={c,repaired:0,held:4,kit:3},stock=c.dent;
c.reset(1568);c.settle(false);c.step(dt,{},road,false);
const release=rrRemember(d);
A.notEqual(c.dent,stock);
rrRepair(d,dt);A.equal(d.repaired,0);
function hit(s=1){
 c.dent([-.72*s,-.06,1.96],184000,[.58*s,.08,-.81]);
 c.step(dt,{},road,false)
}
function step(n){
 for(let i=0;i<n;i++){
  let v=c.rigid?.v.slice(),p=[c.s,c.x,c.pitch,c.yaw];
  rrRepair(d,dt);
  A.deepEqual(c.rigid?.v,v);A.deepEqual([c.s,c.x,c.pitch,c.yaw],p);
  A(c.structure.delta.every(Number.isFinite));
  if(c.fragments)for(const part of c.fragments)if(part){
   A(part.p.every(Number.isFinite));
   for(const axis of part.axes)A(Math.abs(Math.hypot(...axis)-1)<1e-5)
  }
 }
}
hit();
const first=c.structure.delta.slice(),originalKit=c.kit;
A(c.partMask&&c.hubMask&&c.fragments.some(Boolean));
hit(-1);
c.structure.stone(.35,.5,.67);
A.equal(c.hubMask,3);
const full=c.damage;
step(75);
A.equal(c.hubMask,0);A(c.partMask);A(c.damage<full);
const saved=d.repaired;
for(let i=0;i<15;i++)c.step(dt,{},road,false);
A.equal(d.repaired,saved);
step(45);
A.equal(c.wheels[0].shaft,1);A.equal(c.wheels[0].pressure,c.kit.kPa);
A(d.repaired>.333&&d.repaired<.334);A(c.partMask);
step(60);
A(c.structure.delta.every((x,j)=>Math.abs(x-first[j])<1e-7));
step(129);
A.equal(c.partMask,0);A(c.structure.glass[7]>0);
const partial=c.structure.fractures[7].segments.length;
step(29);A(c.structure.fractures[7].segments.length<partial);
step(22);
A.equal(d.repaired,1);
A.equal(c.damage,0);A.equal(c.chassisJ,0);A.equal(c.structure.version,0);
A(!c.wheels.some(w=>w.lost||w.hubDamage||w.shaft!==1));
A(!c.structure.glass.some(Boolean));A(!c.fragments&&!c.seams&&!c.hubMask&&!c.partMask);
A.equal(c.kit,originalKit);A.equal(d.held,4);A.equal(d.kit,3);
hit();step(45);A(d.repaired>.1);hit(-1);A.equal(d.repaired,0);step(360);A.equal(d.repaired,1);
hit();step(50);c.reset(700);const body=c.structure;step(10);A.equal(c.structure,body);A.equal(d.repaired,0);
const other=rrRemember({c,repaired:0});release();A.notEqual(c.dent,stock);
other();A.equal(c.dent,stock);A(!Object.hasOwn(c,'dent'));
console.log('Reverse repair passed, two corner impacts, rewind through first hit, seal, interruption, fresh hit, reset, driver swap');
// A moving car under normal 120 Hz suspension and hull contacts.
{
 const c=new Car(),d={c,repaired:0},dispose=rrRemember(d);
 c.reset(1048);c.speed=16;c.longSpeed=16;c.x=2.3;c.settle(false);c.rigid=new Car.Body(c);
 c.dent([.84,-.1,-1.3],19500,[-.76,.13,.38]);c.structure.stone(.6,.38,.42);
 const lane=Object.assign(s=>road(s),road,{obstacles:()=>[]});
 for(let i=0;i<360;i++){
  c.step(dt,{auto:true,throttle:.06,brake:0,steer:0},lane,false);rrRepair(d,dt);
  A(Number.isFinite(c.speed+c.x+c.s+c.rigid.y));
 }
 A(c.s>1070);A.equal(d.repaired,1);
 A.equal(c.damage,0);A.equal(c.structure.version,0);
 dispose();
 console.info('Rolling pit test',c.s,'m',c.speed,'m/s');
}
