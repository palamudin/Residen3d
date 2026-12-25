// Exercise the actual release at 120 Hz, with the same wheel force and throttle path as play.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2],'utf8');
const src=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('function approachRoadEnd('));
const {Car,road,coating,autopilot}=new Function('globalThis',src+';return {Car:globalThis.Car,road,coating,autopilot}')({});
const dt=1/120,gas={steer:0,throttle:1,brake:0,handbrake:false,analog:true,shift:0,auto:false};
const off={...gas,throttle:0},auto={...gas,auto:true};
const straight=Object.assign(s=>({...road(s),grade:0,bank:0,curvature:0}),{lengthMeters:road.lengthMeters,obstacles(){return []}});
const near=(a,b,r=.001)=>assert(Math.abs(a-b)<=r,a+' vs '+b);
const create=(engine,box=3,loose=true)=>{
 const c=new Car();c.engine=engine;c.box=box;c.reset(688);c.settle(loose);
 assert.equal(c.engine,engine);assert.equal(c.box,box);assert.equal(c.boost,0);
 return c
};
function spin(c,input,ticks=1){for(let j=0;j<ticks;j++)c.gears(dt,input)}
const at=(c,rpm,gear=3)=>{
 c.gear=gear;c.rpm=rpm;
 c.speed=c.longSpeed=rpm/7140*c.driveBox.ceiling[gear]*c.kit.radius/.338;
};
coating.set(0);
assert.equal(Car.engines.length,7);
assert.equal(new Set(Car.engines.map(e=>e.limit)).size,7);
let setups=0;
for(const [id,e] of Car.engines.entries()){
 const c=create(id);
 for(const bad of [-1,7,'0',null,4.1,NaN]){c.engine=bad;assert.equal(c.engine,id)}
 assert.equal(c.rpm,e.idle);
 let kw=0;
 for(let j=1;j<e.curve.length;j++){
  const [r,n]=e.curve[j-1],[s,u]=e.curve[j];assert(s>r&&n>0&&u>0);
  for(let i=r;i<=s;i++)kw=Math.max(kw,i*(n+(u-n)*(i-r)/(s-r))*Math.PI/30000)
 }
 near(e.peakKw,kw,.51);near(e.peakNm,Math.max(...e.curve.map(p=>p[1])));
 // Fully engaged sixth at fixed shaft speeds. Verify the whole curve above launch.
 for(const [rpm,torque] of e.curve.slice(1,-1)){
  at(c,rpm,6);spin(c,gas,500);near(c.rpm,rpm);near(c.torque,torque,.06)
 }
 c.reset(688);c.settle(true);at(c,4200);spin(c,off,120);
 const times=[];
 for(let i=1;i<=360;i++){
  c.gears(dt,gas);
  if([12,36,120,360].includes(i))times.push(c.torque);
 }
 const peak=c.boost;
 if(e.turbo){
  assert(peak>.86&&times[2]>times[1]&&times[1]>times[0]&&times[2]>times[0]*1.5);
  c.gears(dt,{...gas,shift:1});assert.equal(c.driveN,0);
  while(c.shiftTime>dt){spin(c,gas);assert.equal(c.driveN,0)}
  assert(c.boost>.7*peak);spin(c,off,84);assert(c.boost<.03)
 }else if(e.blower){assert(peak>.85&&times[0]>times[3]*.86)}
 else assert.equal(peak,0);
 spin(c,{...gas,clutch:true},205);assert.equal(c.torque,0);assert.equal(c.driveN,0);
 if(e.turbo)assert(c.boost<.001);
 c.gear=0;
 let cuts=0,recovers=0;
 for(let i=0;i<240;i++){
  const was=c.limiter;spin(c,gas);
  if(c.limiter&&!was)cuts++;if(!c.limiter&&was)recovers++;
  assert(c.rpm<=e.limit&&c.driveN===0)
 }
 assert(cuts>1&&recovers>1);
 console.log(e.name,e.peakNm+' Nm',e.peakKw+' kW',e.limit+' rpm. Step at 4200 rpm, Nm at 100/300/1000/3000 ms',times.map(Math.round).join('/'));
 for(let b=0;b<4;b++)for(const g of [false,true]){
  const d=create(id,b,g);
  for(let n=1;n<=6;n++){
   at(d,3500,n);spin(d,off,60);
   near(d.rpm,3500);near(d.top,d.driveBox.ceiling[n]*d.redlineScale*d.kit.radius/.338);
   at(d,e.limit+2,n);spin(d,gas);assert(d.limiter&&d.torque===0&&d.driveN===0);
   if(n>1){spin(d,{...gas,shift:-1});assert.equal(d.gear,n)}
   at(d,3500,n);spin(d,gas);assert(!d.limiter&&d.driveN>0)
  }
  d.reset(688);d.settle(g);d.gear=-1;spin(d,gas,26);
  assert(d.driveN<0&&d.torque>0);
  const q=create(id,b,g);
  let changes=0;
  for(let k=0;k<960;k++){
   const gear=q.gear;
   q.step(dt,autopilot(q,road,g,dt),road,g);
   if(gear!==q.gear)changes++;
   assert(q.boost>=0&&q.boost<=1&&q.rpm>=e.idle&&q.rpm<=e.limit);
   assert(Number.isFinite(q.speed+q.torque+q.driveN)&&!q.off&&!q.damage&&!q.wrecked,e.name+' '+q.driveBox.name+' '+k);
   if(!q.coupled)assert.equal(q.driveN,0)
  }
  assert(changes>0&&q.s-688>90,e.name+' '+q.driveBox.name+' '+q.s);
  setups++
 }
}
function launch(id){
 const c=create(id);let spin=0,changes=[],t=0;
 for(let k=0;k<1200;k++){
  const gear=c.gear;
  c.step(dt,auto,straight,true);
  spin=Math.max(spin,...c.wheels.map(w=>Math.abs(w.kappa)));
  if(c.gear!==gear)changes.push((k*dt).toFixed(3));
  if(c.speed>=100/3.6){t=(k+1)*dt;break}
 }
 assert(t>0);
 console.log(c.motorSpec.name,'flat gravel Rally launch 0–100 km/h',t.toFixed(3),'s. Shifts (s)',changes.join('/'),'max wheel slip',spin.toFixed(3));
 return {t,spin}
}
const na=launch(0),turbo=launch(1);assert(turbo.t<na.t&&turbo.spin>na.spin);
const hot=create(1);at(hot,4400);spin(hot,gas,192);assert(hot.boost>.9);
const pressure=hot.boost;hot.engine=1;assert.equal(hot.boost,pressure);
hot.engine=6;assert(hot.boost===0&&hot.torque===0&&hot.driveN===0);
hot.engine=1;hot.reset(688);assert.equal(hot.engine,1);assert.equal(hot.boost,0);
const q=create(0,3);q.speed=q.longSpeed=14;q.step(dt,gas,road,true);
const state=[q.s,q.x,q.speed,q.yaw,q.rigid];q.engine=6;
assert.deepEqual([q.s,q.x,q.speed,q.yaw,q.rigid],state);
assert(q.gear===2&&q.shiftTime>0&&q.driveN===0);
console.log('PASS.',setups,'mountain drives. Curves, rise times, slip, clutch, boost retention, redlines, coasting, reverse, swaps and reset.');
