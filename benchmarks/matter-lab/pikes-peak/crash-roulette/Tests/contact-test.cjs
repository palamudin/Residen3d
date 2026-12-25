// Exercise the shipped rigid body. A controlled lift changes the actual
// mount rather than moving a renderer-only mock or setting the contact flag.
'use strict';
const fs=require('node:fs'),A=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2],'utf8');
const sim=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// The demo only commands pedals'));
const {Car,road,coating,imprint,roadSurface,clearRuts}=new Function('globalThis',sim+';return {Car:globalThis.Car,road,coating,imprint,roadSurface,clearRuts}')({});
const flat=Object.assign(s=>({...road(s),grade:0,bank:0,curvature:0}),{lengthMeters:road.lengthMeters,obstacles(){return []}});
const gas={steer:0,throttle:1,brake:0,auto:true,analog:true,shift:0},dt=1/120;
function make(mode=5,base=false){
 coating.set(mode);coating.clear(base);
 const c=new Car();c.reset(1568);c.settle(base);c.rigid=new Car.Body(c);return c
}
function solve(c,base=false,pedal=1){
 const b=c.rigid;
 c.gears(dt,{...gas,throttle:pedal});c.throttle=pedal;
 b.tyres(c,dt,base,b.inertia(b.L),flat(c.s),flat);
 return b
}
function lift(c,i,dy=.21){c.structure.hubs[3*i+1]=dy}
function report(c){
 const w=c.wheels[1],p=w.contact;
 return [w.load.toFixed(2),p?.type,p?.gap?.toFixed(4),p?.grip?.toFixed(3),p?.lanes?.map(n=>n.toFixed(2)),c.grounded,c.rigid.v[2].toFixed(5)]
}
const fixture=make();lift(fixture,1);solve(fixture);
console.log('Chained FR, +210 mm tower. N, state, gap m, contact, bands, loaded wheels, speed',report(fixture));
function strike(J){
 const c=make(),w=c.wheels[1];
 c.hitKind='rock';c.dent([w.x,-.28,w.z],J,[-1,0,0]);c.structure.flush();
 c.rigid.v[1]=-.8;solve(c);return c
}
const hit=strike(32000);
console.log('32 kJ side impact, down 0.8 m/s',report(hit));
if(process.argv.includes('--report'))process.exit(0);
function airborne(c,i){
 const w=c.wheels[i],m=w.contact;
 A.equal(w.load,0);A.equal(m.type,'air');A.equal(m.grip,0);A.deepEqual(m.lanes,[0,0,0]);
 A(!w.patchLocal&&!w.patchNormal);A.equal(w.watts+w.scrub+w.slip+Math.abs(w.kappa),0)
}
airborne(fixture,1);A(fixture.wheels[1].contact.gap>.10);A.equal(fixture.grounded,3);
airborne(hit,1);A(hit.wheels[1].contact.gap>.018);A.equal(hit.grounded,3);
const grazing=strike(18000),outer=grazing.wheels[1];
A(outer.load>0&&outer.contact.grip<.60&&outer.contact.type==='edge');
A(outer.contact.lanes[2]>.8&&outer.contact.lanes[0]<.1);
A(Math.abs(outer.contact.across-outer.x)>.02);
console.log('18 kJ hit reduces usable tread',report(grazing));
// A working shaft at an airborne corner contributes no thrust or torque.
let cases=0;
for(const base of [false,true])for(let m=0;m<7;m++){
 for(let i=0;i<4;i++){
  function raised(drive){
   const c=make(m,base);lift(c,i,.225);c.wheels[i].shaft=drive;
   const b=solve(c,base);airborne(c,i);A.equal(c.grounded,3);
   return [...b.v,...b.L]
  }
  A.deepEqual(raised(1),raised(0));
  cases++
 }
 const c=make(m,base);
 for(let i=0;i<4;i++)lift(c,i,.225);
 const b=solve(c,base);A.equal(c.grounded,0);
 A(b.v[1]<0);A.equal(b.v[0],0);A.equal(b.v[2],0);A.equal(Math.hypot(...b.L),0);
}
console.log(cases,'single-corner shaft isolation trials and 14 full-throttle four-corner lifts');
// A rotating bend intermittently costs support. Never attach to the hub
// centre, including the moment the defect passes the ground.
{
 const c=make(),w=c.wheels[1];w.knuckle[1]=.055;w.hubDamage=.83;
 let down=0,up=0,largest=0;
 for(let j=0;j<360;j++){
  w.angle=j*Math.PI/180;c.rigid.v.fill(0);c.rigid.L.fill(0);solve(c);
  const p=w.contact,pt=w.patchLocal;
  if(w.load){
   A(p.gap===0&&p.grip>0);const r=c.rigid.offset([pt[0],pt[1]-.56,pt[2]]);
   A(Math.abs(c.rigid.y+r[1]-p.y)<.0081);
   A(Math.abs(Math.hypot(...w.patchNormal)-1)<1e-6);down++
  }else{
   airborne(c,1);up++;largest=Math.max(largest,p.gap)
  }
 }
 A(down>160&&up>10&&largest>.04);
 console.log('Rotating dent over 360 degrees',down,'loaded',up,'unloaded. Peak gap mm',(largest*1000).toFixed(2))
}
// Tip a compressed strut to load the flank or folded rim. At zero
// velocity neither transmits drive. In motion both dissipate energy.
for(const angle of [.94,1.2]){
 function folded(power,speed){
  const c=make(),w=c.wheels[1];w.camberBias=angle;w.hubDamage=.87;
  lift(c,1,angle>1?-.145:-.075);for(const i of [0,2,3])lift(c,i,.23);
  c.rigid.v[2]=speed;const b=solve(c,false,power);
  A.equal(w.contact.type,angle>1?'rim':'sidewall');A(w.load>0);A.equal(w.contact.grip,0);
  A.equal(c.grounded,1);return b.v[2]
 }
 A.equal(folded(1,0),0);A.equal(folded(1,8),folded(0,8));A(folded(1,8)<8-dt*(.00082*64+.2),'must dissipate more than pure aerodynamic drag')
}
// Frame updates, marks and re-contact under body roll.
{
 const c=make(),w=c.wheels[1];lift(c,1);let back=false;
 for(let i=0;i<80;i++){
  c.step(dt,gas,flat,false);const p=w.contact;
  A.equal(c.grounded,c.wheels.filter(a=>a.load>0).length);
  if(p.gap>0)airborne(c,1);
  if(i<18){airborne(c,1);coating.mark(c,false);A.equal(coating.sample(p.s,p.across,false),0)}
  if(w.load){A.equal(p.gap,0);back=true}
 }
 A(back);
 c.reset(1568);c.settle(false);A(c.wheels.every(v=>!v.contact&&!v.lost));
}
// Release and repair. A fresh impact may happen on the last substep.
{
 const c=make(),w=c.wheels[1];c.hitKind='rock';c.dent([w.x,-.28,w.z],37500,[-1,0,0]);
 c.step(dt,{},road,false);airborne(c,1);A(w.contact.gap>.05&&w.contact.gap<.065);
 console.log('Inspection after one 120 Hz tick',report(c));
 c.dent([w.x,-.28,w.z],85000,[-1,0,0]);c.step(dt,{},road,false);
 A.equal(w.contact.type,'lost');A(w.lost&&!w.load&&!w.shaft&&!w.patchLocal&&!w.contact.grip);
 c.reset(1568);A(!c.hubMask&&!c.wheels[1].contact)
}
console.log('PASS. Bent contact, all surfaces and corners, shaft isolation, edge, rotation, sidewall, rim, re-contact, snow, separation and reset.');
