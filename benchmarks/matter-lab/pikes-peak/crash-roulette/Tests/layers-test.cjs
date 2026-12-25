// Execute the release surface routines. Each sweep writes to the same
// signed texture pages read by the contact solver and the room transport.
'use strict';
const fs=require('node:fs'),A=require('node:assert/strict');
const h=fs.readFileSync(process.argv[2],'utf8');
const sim=h.slice(h.lastIndexOf('const ROUTE_NOTE ='),h.indexOf('// The demo only commands pedals'));
const {coating,roadSurface,sealedDepth,sealedLift,signedRut,Car,road}=new Function('globalThis',sim+';return {coating,roadSurface,sealedDepth,sealedLift,signedRut,Car:globalThis.Car,road}')({});
const w={x:0,z:0,steer:0,slip:.45,load:3400};
const c={x:0,prevX:0,prevS:1567.625,s:1568.375,yaw:0,prevYaw:0,roll:0,pitch:0,tumblePitch:0,tumbleRoll:0,grounded:1,wheels:[w],kit:{width:.255}};
const pressure=(x=0,g=false,s=1568)=>coating.sample(s,x,g);
const state=(x=0,g=false,s=1568)=>{
 const p=roadSurface(s,x,g);const bed=p.height;coating.contact(p,s,x,g,17);
 A(Math.abs(p.height-bed-p.layer)<1e-10||g);
 if(!g)A(p.height>=bed&&Math.abs(p.layer-sealedLift(x,pressure(x,g,s),sealedDepth(s,x)))<1e-10);
 return p
};
const bank=(b=8)=>Array.from({length:6},(_,j)=>coating.page(b,2349+j)?.bytes.slice());
coating.set(4);
const virgin=state();
coating.mark(c,false);
const swept=state();
A(swept.grip>virgin.grip&&swept.layer<virgin.layer&&swept.extraDrag<virgin.extraDrag);
A(pressure()>.50&&pressure(-.25)<0&&pressure(.25)<0);
A.equal(pressure(0,true),0);
A.equal(signedRut(1568,0),0);
function volume(){
 let swept=0,piled=0;
 for(let j=-13;j<=13;j++)for(let i=-13;i<=13;i++){
  const s=1568+j/12,x=i*.05;
  const amount=state(x,false,s).layer-sealedDepth(s,x);
  if(amount>0)piled+=amount;else swept-=amount
 }
 return [swept,piled]
}
const [cut,deposited]=volume();
A(cut>0&&deposited>cut*.79&&deposited<cut*.90);
console.log('Single pass, initial / swept mm',virgin.layer*1000,swept.layer*1000,'banked %',100*deposited/cut);
const first=bank();
for(let i=0;i<1200;i++)coating.tick(1/120);
A.deepEqual(bank(),first,'mud evaporated or refilled');
for(let n=0;n<24;n++)coating.mark(c,false);
const after=state();
A(after.layer>=.00044999&&after.layer<.0006,'a hard base must not rut');
A(after.grip>swept.grip&&after.cut<=virgin.layer);
A.equal(signedRut(1568,0),0);
// The centre saturates first. Feathered edges need many lighter passes.
for(let n=0;n<360;n++)coating.mark(c,false);
const settled=bank();
for(let n=0;n<40;n++)coating.mark(c,false);
A.deepEqual(bank(),settled,'saturated grooves kept creating mud');
console.log('Film after repeated sweeps mm',(after.layer*1000).toFixed(3));
coating.mark(c,true);
A(pressure(0,true)>0);const gravel=bank(9);
A.deepEqual(bank(),settled);
coating.set(1);coating.mark(c,false);
for(let i=0;i<1800;i++)coating.tick(1/120);
A.equal(pressure(),0);
coating.set(0);A.equal(pressure(),0);A.equal(signedRut(1568,0),0);
coating.set(4);A.deepEqual(bank(),settled);A.deepEqual(bank(9),gravel);
coating.clear(false);A.equal(pressure(),0);A.deepEqual(bank(9),gravel);
w.load=0;coating.mark(c,false);A.equal(pressure(),0);w.load=3400;
const side=angle=>{
 coating.clear(false);w.steer=angle;coating.mark(c,false);
 let effect=0;
 for(let i=-10;i<=10;i++)effect+=i*Math.min(0,pressure(i*.05));
 return effect
};
A(side(.58)*side(-.58)<0,'side slip did not reverse the dominant bank');
coating.clear(false);w.steer=0;[c.prevS,c.s]=[c.s,c.prevS];coating.mark(c,false);A(pressure()>.5);
const last=bank();
w.lost=true;coating.mark(c,false);A.deepEqual(bank(),last);
// Verify actual wet-film materials over a page boundary at speed.
const driver=new Car();driver.reset(1399);driver.speed=17;driver.gear=3;driver.settle(false);
for(let j=0;j<72;j++){
 driver.step(1/120,{throttle:.28,auto:true},road,false);coating.mark(driver,false)
}
for(const corner of driver.wheels)A(corner.rut>0&&corner.layer>=.000449&&corner.load>0);
A(!driver.crashing&&!driver.wrecked);
console.log('PASS. Load, film depth, edge pile, slip reversal, saturation, rain, persistence, dry base, reverse, repair isolation and live four-wheel drive.');
