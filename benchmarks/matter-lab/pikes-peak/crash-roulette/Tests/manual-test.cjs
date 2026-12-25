// Run only on a trusted standalone build. No DOM or external dependencies.
'use strict';
const fs=require('node:fs'),A=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||'mp/Pikes-Peak-Residen3d.html','utf8');
const sim=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// The demo only commands pedals'));
const {Car,road,coating,clearRuts}=new Function('globalThis',sim+';return {Car:globalThis.Car,road,coating,clearRuts}')({});
const dt=1/120;
const straight=Object.assign(s=>({...road(s),grade:0,bank:0,curvature:0}),{lengthMeters:road.lengthMeters,obstacles(){return []}});
const neutral={steer:0,throttle:0,brake:0,shift:0,handbrake:false,clutch:false,analog:true,auto:true};
const same=(x,y)=>A(Math.abs(x-y)<1e-9,x+' != '+y);
const {kits,fitment}=Car,driver=new Car();
A.equal(driver.tyreChoice,-1);A.equal(driver.suspensionChoice,-1);
const family=[0,1,2,2,4,5,5,7,8];
let tests=0;
for(const g of [false,true])for(let m=0;m<=6;m++){
 const roadKit=fitment(g,m);
 A.equal(fitment(g,m,driver),roadKit);
 for(let tyreChoice=-1;tyreChoice<=8;tyreChoice++)for(let suspensionChoice=-1;suspensionChoice<=8;suspensionChoice++){
  const o={tyreChoice,suspensionChoice},k=fitment(g,m,o);
  const t=kits[tyreChoice]||roadKit,base=kits[suspensionChoice]||roadKit;
  A.equal(k,fitment(g,m,o),'stable fitment identity');
  for(const f of ['id','radius','width','rim','kPa'])A.equal(k[f],t[f]);
  for(const f of ['spring','damp','bar'])A.equal(k[f],base[f]);
  same(k.lift,base.lift+t.radius-base.radius);
  for(const f of ['drive','brake','lat']){
   A(k[f]>0);
   if(family[t.id]===family[roadKit.id])same(k[f],roadKit[f]);
   else A(k[f]<roadKit[f],'mismatched tyre retained full grip')
  }
  same(k.grip[12]/roadKit.grip[12],k.lat/roadKit.lat);
  tests++
 }
}
A.equal(fitment(true,1,{tyreChoice:999,suspensionChoice:-71}),fitment(true,1));
coating.set(0);
driver.reset(1568);
const first=driver.top;
for(const tyre of kits){
 driver.tyreChoice=tyre.id;driver.reset(1568);driver.settle(false);
 driver.step(dt,neutral,straight,false);
 A.equal(driver.gear,1);
 same(driver.top,first*tyre.radius/kits[0].radius);
 for(const w of driver.wheels)same(w.pressure,tyre.kPa)
}
const c=new Car();
c.tyreChoice=2;c.suspensionChoice=7;
c.reset(1568);c.speed=14;c.gear=3;coating.set(0);c.settle(false);
A.equal(c.kit.id,2);same(c.kit.lift,.046);same(c.kit.spring,kits[7].spring);
c.step(dt,neutral,straight,false);const b=c.rigid;
c.wheels[0].pressure-=19;
for(const [m,g,t,h] of [[1,true,2,7],[6,false,2,7],[4,true,-1,7],[0,false,8,-1],[5,false,-1,-1],[2,false,5,5],[0,false,-1,-1]]){
 const pose=[b.y,...b.v,...b.L,c.s,c.yaw,c.speed];
 coating.set(m);c.tyreChoice=t;c.suspensionChoice=h;c.settle(g);
 A.equal(c.rigid,b);A.deepEqual([b.y,...b.v,...b.L,c.s,c.yaw,c.speed],pose);
 A.equal(c.kit.id,t<0?fitment(g).id:t);
 same(c.wheels[0].pressure,c.kit.kPa-19);
 const k=c.kit;
 for(let j=0;j<100;j++){
  c.step(dt,neutral,straight,g);
  A.equal(c.kit,k);A(!c.wrecked&&!c.crashing);A(c.grounded>0)
 }
 same(c.ride,k.lift);
}
c.wheels[0].pressure=130;c.tyreChoice=8;c.settle(false);same(c.wheels[0].pressure,115);
c.tyreChoice=-1;c.settle(false);same(c.wheels[0].pressure,130);
function stop(m,g,t){
 coating.set(m);coating.clear(g);
 const c=new Car();c.tyreChoice=t;c.reset(1568);c.speed=60/3.6;c.gear=3;c.settle(g);
 const input={...neutral,brake:1};
 let n=0,d=0;
 while(c.speed>.5&&n++<2400){c.step(dt,input,straight,g);d+=Math.hypot(c.s-c.prevS,c.x-c.prevX)}
 A(n<2400&&!c.wrecked&&Number.isFinite(d));return d
}
clearRuts();
const dry=stop(0,false,-1),rain=stop(1,false,-1),slickRain=stop(1,false,0);
const ice=stop(6,false,-1),slickIce=stop(6,false,0);
A(dry<rain&&rain<slickRain&&slickRain<ice&&ice<slickIce);
console.log('PASS',tests,'fitments, stable caches, reset, independent changes, pressure retention and return to automatic.');
console.log('60 km/h brake to 0.5 m/s, metres',{dry,rain,slickRain,ice,slickIce});
