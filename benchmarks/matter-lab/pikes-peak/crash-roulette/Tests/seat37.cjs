// node seat37.cjs Crash-Roulette.html   (run only on a trusted standalone)
const fs=require('node:fs'), assert=require('node:assert/strict'), dt=1/120;
const html=fs.readFileSync(process.argv[2]||'Crash-Roulette.html','utf8');
const src=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// The demo only commands pedals'));
const camSrc=html.slice(html.indexOf('const crashViews='),html.indexOf('// Project the same slab bounds'));
assert(html.includes('seatStep37(rr.active?rr.focus:car,dt)'));
const {Car,rig,view,step,head,coating,road}=new Function('globalThis',src+'\n'+camSrc+
 '\nclearRuts();return {Car:globalThis.Car,rig,view:makeMotionView,step:seatStep37,head:()=>head37,coating,road}')({peakRivals:[]});
function measure(p,cam=7,t=0){
 const {eye,aim,right,top}=rig(p,{mode:cam},true,t);
 const q=[...eye,...aim,...right,...top];
 assert(q.every(Number.isFinite));
 for(let k=3;k<12;k+=3)assert(Math.abs(1-Math.hypot(...q.slice(k,k+3)))<1e-8);
 return q
}
function run(hz){
 const c=new Car();c.reset(914);c.speed=c.longSpeed=21;c.x=.4;c.gear=3;
 c.settle(true);c.rigid=new Car.Body(c);
 const pair=view(c);step(c,dt);
 const poses=[],history=[];let tick=0;
 // 24 Hz, 60 Hz and 480 Hz presentations all observe one physics trajectory.
 for(let i=0;i<hz;i++){
  let f=i*120/hz;
  while(tick<=f){
   pair.capture();c.step(dt,{throttle:.16,auto:true,steer:0},road,true,true);
   assert(!c.off&&!c.crashing);step(c,dt);tick++;
   history.push(head().q.slice())
  }
  poses.push(measure(pair.view(f%1),7,i/hz))
 }
 return {poses,history}
}
coating.set(4);
const fast=run(480), motion=Math.max(...fast.history.map(q=>Math.abs(q[0])));
assert(motion>1e-6 && motion<=.02);
for(const hz of [24,60,120,144,240]){
 const {poses,history}=run(hz);
 assert.deepEqual(history,fast.history.slice(0,history.length));
 let common=0;
 for(let i=0;i<poses.length;i++)if(Number.isInteger(480*i/hz)){
  assert.deepEqual(poses[i],fast.poses[480*i/hz]);common++
 }
 console.log('PASS',hz,'Hz',common,'common frames identical to 480 Hz')
}
// Precisely repeated seat excitation with a stationary root. Assert bounded
// dynamic lag, settling, no synthetic shake and no history across cars.
const c=new Car();
c.reset(910);c.settle(true);step(c,dt);
const ref=measure(c);c.heave+=.01;step(c,dt);
assert(head().q[0]<-.004);const kick=head().q[0];
assert.notDeepEqual(measure(c),ref);
c.heave-=.01;c.ay=9;c.ax=-5;
for(let k=0;k<90;k++)step(c,dt);
assert(head().q[3]<0&&head().q[4]>0);
c.ay=c.ax=0;
for(let k=0;k<120;k++)step(c,dt);
assert(Math.max(...head().q.map(Math.abs))<1e-6);
for(const mode of [0,1,2,3,4,5,6,7])assert.deepEqual(measure(c,mode,0),measure(c,mode,.85));
c.heave+=.08;step(c,dt);assert(Math.abs(head().q[0])<=.02);
const empty=()=>assert(head().q.every(q=>q===0));
const other=new Car();other.reset(920);step(other,dt);empty();
other.heave+=.02;step(other,dt);other.reset(920);step(other,dt);empty();
other.heave+=.02;step(other,dt);other.s+=10;step(other,dt);empty();
for(const state of ['crashing','off','wrecked']){
 other.heave+=.02;step(other,dt);
 other[state]=true;step(other,dt);assert.equal(head(),null);
 other[state]=false;step(other,dt);empty()
}
console.log('PASS, mud drive peak head motion (mm):',1000*motion,'10 mm step response (mm):',1000*kick);
