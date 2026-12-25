// Run the packed 120 Hz car and Roulette's own equip and road handlers.
// node Tests/matchups.cjs [path/to/release.html]
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const html=fs.readFileSync(process.argv[2]||path.resolve(__dirname,'../Pikes-Peak-Residen3d.html'),'utf8');
const part=(a,b)=>{
 const start=html.indexOf(a),end=html.indexOf(b,start);
 assert(start>=0&&end>start,'Missing game section '+a);
 return html.slice(start,end)
};
const sim=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// The demo only commands pedals'));
const {Car,road,layer,r,equip,switchTo,clearRuts,imprint}=new Function('globalThis',sim+
  ';const Car=globalThis.Car,car=new Car(),r={drivers:[],time:0,author:1},renderer={dust:{clear(){}}};let gravel=false;function applyRoad(g){gravel=g;car.settle(g)};'+
 part('const spec=[[0,0,4,2]','const timing=[762')+
 part(' function equip(',' function place(')+
 ';return {Car,road,layer:coating,r,equip,switchTo,clearRuts,imprint}')({});
const straight=Object.assign(s=>({...road(s),grade:0,bank:0,curvature:0}),{lengthMeters:road.lengthMeters,obstacles(){return []}});
const dt=1/120;
const label=['Dry','Gravel','Rain','Mud','Snow','Ice'];
const speed=v=>+(v*3.6).toFixed(1);
function spawn(k,s=1568,rolling=false){
 clearRuts();layer.clear(r.base);
 const c=new Car();c.reset(s);
 c.gear=rolling?3:1;c.speed=rolling?60/3.6:0;
 const d={c};equip(d,k);
 assert.equal(c.rrKit,k);assert.equal(d.kit,k);
 assert.deepEqual(c.wheels.map(w=>Math.abs(w.x)),Array(4).fill(k===3?.85:.791));
 assert.equal(c.kit.rating,Car.affinity(k,r.surface));
 assert.strictEqual(c.kit,Car.fitment(r.base,r.cover,c));
 const normal={tyreChoice:c.tyreChoice,suspensionChoice:c.suspensionChoice};
 assert.equal(Car.fitment(r.base,r.cover,normal).rating,undefined);
 return c
}
function test(k,mode){
 const c=spawn(k,1568,mode!=='run');
 let n=0,y=0,dist=0;
 const input={steer:mode==='turn'?.70:0,auto:true,analog:true,throttle:+(mode==='run'),brake:+(mode==='stop')};
 while(n++<(mode==='run'?480:mode==='stop'?3500:103)){
  c.step(dt,input,straight,r.base);
  dist+=Math.hypot(c.s-c.prevS,c.x-c.prevX);
  y=Math.max(y,Math.abs(c.ay)/9.81);
  assert(!c.wrecked&&!c.crashing&&Number.isFinite(c.speed+c.ay+c.yaw));
  if(mode==='stop'&&c.speed<.5)break
 }
 assert(n<3500);
 return mode==='run'?speed(c.speed):mode==='turn'?+y.toFixed(3):+dist.toFixed(2)
}
// Four seconds uphill from the real start. All packages use full pedal
// and the same lane follower. Tyres write to fresh material every tick.
function hill(k){
 const c=spawn(k,688);
 const input={steer:0,wheelAngle:0,auto:true,pilot:true,throttle:1,brake:0};
 for(let j=0;j<480;j++){
  const v=Math.max(4,c.speed),look=road(c.s+v*.15);
  input.wheelAngle=Math.atan(2.73*(look.curvature-3.5*c.course/v-4*c.x/(v*v)));
  c.step(dt,input,road,r.base);layer.tick(dt);layer.mark(c,r.base);
  if(r.base&&r.cover<2)imprint(c,dt);
  assert(!c.wrecked&&!c.crashing&&Math.abs(c.x)<4);
 }
 return speed(c.speed)
}
console.log('Columns by Virek package',label.join(' | '));
console.log('run and hill = km/h after 4 s on flat and actual course, turn = peak g over 103 ticks, stop = m from 60 km/h to 0.5 m/s');
for(let i=0;i<6;i++){
 switchTo(i);
 for(const mode of ['run','turn','stop','hill']){
  const row=label.map((_,k)=>mode==='hill'?hill(k):test(k,mode));
  console.log(label[i],mode,'   ',row.join(' | '));
  const others=row.filter((v,k)=>k!==i),best=row[i];
  if(mode==='stop')assert(best*1.04<Math.min(...others),'braking on '+label[i]);
  else assert(best>Math.max(...others)*(mode==='turn'?1.16:1.08),mode+' on '+label[i]);
  if(mode==='hill'&&i===3)assert(best>1.40*Math.max(...others)&&best>2.5*row[0]);
 }
}
for(let k=0;k<6;k++){
 const fits=label.map((_,s)=>Car.affinity(k,s));
 assert.equal(fits[k],100);
 assert(fits.some(q=>q<54)&&fits.some(q=>q>=54&&q<100));
}
// Swap at speed with a damaged car, then change the road independently.
// Wheel displacement from physical damage must survive wider mud flares.
switchTo(0);
const c=spawn(0,688,true),d={c,id:r.author};r.drivers=[d];
c.step(dt,{auto:true,steer:0,brake:0,throttle:.5},straight,r.base);
c.damage=.25;c.wheels[1].set=-.012;c.wheels[0].pressure-=22;
const pose=()=>[c.s,c.x,c.speed,...c.rigid.v,...c.rigid.L,c.damage,c.wheels[1].set,c.kit.kPa-c.wheels[0].pressure];
const before=pose();
for(const k of [3,4,5,1,2,0]){
 const from=c.rrKit;
 r.time+=.25;
 equip(d,k);
 assert.deepEqual(c.vinyl,{at:r.time,from});
 assert.deepEqual(pose(),before);
 for(let i=0;i<6;i++){
  switchTo(i);
  assert.deepEqual(pose(),before);
  assert.equal(c.rrKit,k);assert.equal(c.kit.rating,Car.affinity(k,i));
  assert.equal(c.wheels[1].x,k===3?.85:.791);
 }
}
console.log('PASS. 36 matchups, 144 trials, ordinary fitment isolation, repeated live swaps, preserved momentum, pressure loss and damage.');
