// Drive the release solver against baked summit granite at 120 Hz.
// The control keeps the road, terrain, rails and dynamic roadside props.
// Only the static shard lookup is disabled.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||__dirname+'/../Pikes-Peak-Residen3d.html','utf8');
const sim=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// The demo only commands pedals'));
const {Car,road,at}=new Function('globalThis',sim+';return {Car:globalThis.Car,road,at}')({});
assert.equal(typeof road.rocksNear,'function');
const bare=Object.assign(s=>road(s),road,{rocksNear:null});
const input={steer:0,throttle:0,brake:0,shift:0,handbrake:false,clutch:false,analog:true,auto:true};
const dt=1/120;
function launch(s,x,heading,speed){
 road.resetObstacles();
 const c=new Car();
 c.reset(s);c.x=x;c.yaw=c.course=heading*Math.PI/180;
 c.speed=c.longSpeed=speed;c.gear=2;
 c.settle(false);c.rigid=new Car.Body(c);
 return c
}
function run(track,s,heading,speed,ticks){
 const c=launch(s,0,heading,speed),body=c.rigid,dent=c.dent;
 let first=null,departure=-1,step=0;
 c.dent=function(p,energy,normal){
  if(!first&&this.hitKind==='rock'&&energy>200)
   first={step,energy,off:this.off,x:this.x};
  return dent.apply(this,arguments)
 };
 for(;step<ticks;step++){
  c.step(dt,input,track,false);
  if(c.off&&departure<0)departure=step;
  assert(Number.isFinite(c.x+c.s+body.y+Math.hypot(...body.v,...body.L)),'invalid crash state')
 }
 return {first,departure,out:Math.sign(heading)*c.x,speed:Math.hypot(...body.v)}
}
// The bumper reaches the first rock while the centre is on the shoulder.
// The next two paths hit outcrops only after entering the free terrain frame.
for(const [s,heading,speed,ticks,off] of [
 [19670,120,45,35,false],[19749.78,-90,24,45,false],[19654.808,-90,23,150,true],[19456.032,90,23,150,true]
]){
 const hit=run(road,s,heading,speed,ticks),free=run(bare,s,heading,speed,ticks);
 assert.equal(free.first,null,'another obstacle contaminated the no-granite control');
 assert(hit.first&&hit.first.energy>1000,'no significant body strike at '+s);
 assert.equal(hit.first.off,off,'collision in the wrong frame');
 if(off){
  assert(hit.departure>=0&&hit.first.step>hit.departure,'did not strike past departure');
  assert(hit.first.x*Math.sign(heading)>9.8&&free.departure>=0,'missing runout')
 }
 assert(free.out-hit.out>(off?4:1),'car passed through the rock');
 assert(free.speed>hit.speed+3,'rock impact produced no deceleration');
 console.log(s+' m, impact tick '+hit.first.step+', lateral '+hit.first.x.toFixed(2)+
   ' m, final speed with / without rock '+hit.speed.toFixed(2)+' / '+free.speed.toFixed(2)+' m/s')
}
// Place the front left tyre over one terrain fragment on each shoulder.
// The damaged path uses the footprint solver. A detached wheel must not
// support the car, even on a rock tall enough to fully compress the tyre.
function wheel(track,s,x,damage,lost=false){
 const c=launch(s,x,0,0),w=c.wheels[0];
 c.damage=damage;w.lost=lost;
 c.step(dt,input,track,false);
 return w
}
for(const [s,x] of [[19302.86624,-6.49562],[19504.17773,6.89156]]){
 const [X,,Z]=at(road(s+1.365),x-.791);
 const near=road.rocksNear(X,Z,.2,[]);
 assert(near.some(o=>o.h>0&&o.a>0&&o.b>0),'empty rock lookup under the tyre');
 const tyre=wheel(road,s,x,0),control=wheel(bare,s,x,0);
 assert(tyre.travel>control.travel+.02&&tyre.load>control.load,'tyre ignored granite');
 const loaded=wheel(road,s,x,.04),flat=wheel(bare,s,x,.04);
 assert(loaded.contact.active&&loaded.load>0&&loaded.contact.gap<=.0005,'missing contact map');
 assert(loaded.contact.y>flat.contact.y+.02,'damaged wheel sampled through granite');
 const detached=wheel(road,s,x,.04,true);
 assert.equal(detached.load,0,'detached wheel carried load');
 assert.equal(detached.contact.type,'lost','detached wheel reported ground');
 console.log(s+' m, mapped contact rise '+(1000*(loaded.contact.y-flat.contact.y)).toFixed(1)+' mm')
}
console.log('PASS. Summit shoulder, two off-road impacts, clean controls and stock, damaged and detached wheel contacts.');
