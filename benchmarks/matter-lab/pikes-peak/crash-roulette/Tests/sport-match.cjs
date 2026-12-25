// Compare gearing and redline behaviour to a trusted v8 HTML, with engine
// response excluded. The v9 gear map retains the previous defaults.
const fs=require('node:fs'),A=require('node:assert/strict');
const [a,b]=process.argv.slice(2).map(p=>{
 const html=fs.readFileSync(p,'utf8');
 const sim=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('function approachRoadEnd('));
 return new Function('globalThis',sim+';return {Car:globalThis.Car,coating}')({})
});
const dt=1/120,off={throttle:0,brake:0,steer:0,auto:false};
let checks=0;
for(const gravel of [false,true])for(let mode=0;mode<7;mode++)for(let box=0;box<4;box++){
 const [x,y]=[a,b].map(sim=>{
  sim.coating.set(mode);
  const c=new sim.Car();c.box=box;c.reset(688);c.settle(gravel);return c
 });
 for(const gear of [-1,1,2,3,4,5,6]){
  for(const c of [x,y]){c.gear=gear;c.speed=c.longSpeed=0;c.gears(dt,off)}
  A.equal(x.top,y.top);
  for(let j=0;j<=50;j++){
   for(const c of [x,y]){
    c.speed=c.longSpeed=Math.sign(gear)*c.top*j/45;
    c.gears(dt,off)
   }
   A.equal(x.limiter,y.limiter);A.equal(x.gear,y.gear);checks++
  }
 }
}
console.log(checks,'checks vs v8. All four ratio sets, reverse included, 14 road and covering combinations. Matched default-engine gear limits and in-gear cut.');
