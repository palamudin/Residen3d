// Exercise the actual release at 120 Hz, with the same wheel force and throttle path as play.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2],'utf8');
const src=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('function approachRoadEnd('));
const {Car,road,coating,autopilot}=new Function('globalThis',src+';return {Car:globalThis.Car,road,coating,autopilot}')({});
const dt=1/120;
const run=(gear)=>{
 const c=new Car();c.engine=1;c.box=3;c.reset(688);c.settle(true);
 c.gear=gear;c.speed=c.longSpeed=38/3.6;
 c.rpm=c.longSpeed*7140/c.driveBox.ceiling[gear]*.338/c.kit.radius;
 console.log('Rally I4T',gear,c.kit.radius,'m tyre. Start',Math.round(c.rpm),'rpm, coast onto throttle at 38 km/h.');
 const samples=[];
 for(let i=1;i<=180;i++){
  const input=autopilot(c,road,true,dt);
  c.step(dt,{...input,throttle:1,brake:0,auto:false,shift:0},road,true);
  assert.equal(c.gear,gear);assert(c.damage===0&&!c.off&&!c.limiter);
  if([24,60,120,180].includes(i)){
   const bar=c.motorSpec.boostBar*c.boost;
   samples.push([bar,c.torque,c.speed*3.6]);
   console.log((i/120).toFixed(2),'s',Math.round(c.rpm),'rpm',bar.toFixed(2),'bar',Math.round(c.torque),'Nm',Math.round(c.driveN),'N requested', (c.speed*3.6).toFixed(1),'km/h')
  }
 }
 return samples
};
coating.set(0);
const low=run(2),high=run(3);
assert(low[1][0]>high[1][0]&&low[1][1]>high[1][1]&&low[2][2]>high[2][2]);
