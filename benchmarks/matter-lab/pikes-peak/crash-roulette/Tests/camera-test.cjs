// Runs the real rig, track and car from a trusted standalone build, without a renderer.
// Optional second HTML path prints the same traces for the previous build.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const deg=180/Math.PI,sub=(a,b)=>a.map((x,i)=>x-b[i]),norm=v=>Math.hypot(...v);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const angle=(a,b)=>Math.acos(Math.min(1,Math.max(-1,dot(a,b))))*deg;
const close=(a,b,why)=>assert(Math.abs(a-b)<1e-6,why+' '+a+' vs '+b);
function test(path,baseline=false){
 const html=fs.readFileSync(path,'utf8');
 const sim=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// The demo only commands pedals'));
 const camera=html.slice(html.indexOf('const crashViews='),html.indexOf('function wakeScissor('));
 const {Car,road,ground,rig,makeMotionView,axangle}=new Function('globalThis',sim+'\n'+camera+
   '\nreturn {Car:globalThis.Car,road,ground,rig,makeMotionView,axangle}')({});
 function setup(s){
  const c=new Car();c.reset(s);c.settle(false);c.rigid=new Car.Body(c);return c
 }
 function external(v){
  for(const a of [v.aim,v.right,v.top])close(norm(a),1,'unit view basis');
  close(dot(v.aim,v.right),0,'orthogonality');close(v.right[1],0,'horizon');
  assert(v.top[1]>.55&&!v.inCar,'external camera flipped');
  assert(v.eye.every(Number.isFinite)&&dot(sub(v.center,v.eye),v.aim)>0,'lost subject')
 }
 // The signed velocity and course change branch when the car rotates
 // through 90 degrees. The actual world velocity remains continuous.
 function spin(c,t,speed=18){
  const yaw=axangle(13*t),fwd=Math.cos(yaw),sign=fwd<0?-1:1;
  Object.assign(c,{yaw,yawRate:13,speed:sign*speed,longSpeed:fwd*speed,course:sign<0?Math.PI:0,
   tumbleRoll:axangle(22*t),tumblePitch:Math.sin(15*t)*1.48,lift:.4*(1-Math.cos(21*t)),
   grounded:0,crashing:true,impactBlend:Math.min(1,t/.12),impact:1,crashTime:t});
  c.rigid.v=[0,0,speed]
 }
 function trace(mode=0,hz=120,s=688,mixed=false){
  const c=setup(s),motion=makeMotionView(c),cam={mode,orbit:0,raise:0,zoom:1};
  let prev,peak=0,vertical=0,sum=0,n=0,total=0,lastRate,lastAcc;
  c.speed=c.longSpeed=18;c.crashHeading=road(s).heading;
  for(let frame=-hz/2;frame<hz*2;frame++){
   const t=frame/hz;motion.capture();c.s=s+18*t;
   if(t>=0)spin(c,t);
   // Same exact pose through both the raw and interpolated object.
   const v=rig(mixed&&frame%3?motion.view(1):c,cam,false,t+.5);
   external(v);
   if(t>=0){
    const delta=angle(prev.aim,v.aim);
    peak=Math.max(peak,delta*hz);total+=delta;
    vertical=Math.max(vertical,Math.abs(v.eye[1]-prev.eye[1])*hz);
    // Third derivative of the unit view direction, avoiding Euler seams.
    const rate=sub(v.aim,prev.aim).map(x=>x*hz*deg);
    if(lastRate){
     const acc=sub(rate,lastRate).map(x=>x*hz);
     if(lastAcc){sum+=(norm(sub(acc,lastAcc))*hz)**2;n++}
     lastAcc=acc
    }
    lastRate=rate
   }
   prev=v
  }
  return {peak,total,vertical,jerk:Math.sqrt(sum/n)}
 }
 console.log(path,'| peak deg/s | total deg | peak vertical m/s | RMS aim jerk deg/s³');
 let reference;
 for(const args of [[0,120,688],[0,120,688,true],[0,60,688],[0,480,688],[3,120,688],[4,120,688],
                     [0,120,13324],[0,120,314]]){ // steep grade and a heading wrap at 328 m
  const r=trace(...args);
  console.log(args.join('/'),Object.values(r).map(x=>x.toFixed(2)).join(' | '));
  if(!baseline){
   assert(r.peak<45&&r.total<35,'violent spin reached camera');
   assert(r.vertical<12,'vertical shake');
   if(args[1]===120)assert(r.jerk<35000,'abrupt aim reversals');
   if(args[3])for(const k in r)close(r[k],reference[k],'motion view changed '+k)
  }
  reference??=r
 }
 // Give the real rigid body one impulse. Run the solver through takeoff,
 // inversion, touchdown and recovery. Cockpit stays attached throughout.
 const c=setup(688),cam={mode:0,zoom:1,orbit:0,raise:0},cab={mode:7};
 const input={steer:0,throttle:0,brake:0,shift:0,handbrake:false,clutch:false,analog:true,auto:true};
 c.rigid.v=[0,0,18];c.speed=c.longSpeed=18;c.gear=3;
 let prev,peak=0,inverted=0;
 for(let i=-30;i<360;i++){
  if(i===0){c.rigid.v=[0,6.5,18];c.rigid.L=[3300,9000,5300];c.rigid.flash=.5;c.impact=1}
  c.step(1/120,input,road,false);
  const t=(i+30)/120,v=rig(c,cam,false,t),seat=rig(c,cab,false,t);
  external(v);
  if(prev)peak=Math.max(peak,angle(prev.aim,v.aim)*120);
  if(v.y[1]<-.5)inverted++;
  assert(seat.inCar&&dot(seat.top,v.y)>.98,'cockpit detached');
  close(dot(seat.right,v.x),1,'cockpit roll');
  close(dot(sub(seat.eye,v.p),v.x),-.38,'driver seat offset');
  prev=v
 }
 console.log('Rigid body inversion frames',inverted,'peak deg/s',peak.toFixed(2));
 if(baseline)return;
 assert(inverted>10&&peak<120,'rigid body tumble');
 // On an ordinary bend, heading crosses +/-pi at 328 m. Check that the
 // camera still responds to this turn and never winds around the long way.
 {
  const car=setup(314),cam={mode:0,zoom:1,orbit:0,raise:0};
  car.speed=car.longSpeed=18;
  let last,total=0;
  for(let i=0;i<=180;i++){
   car.s=314+18*i/120;
   const v=rig(car,cam,false,i/120);external(v);
   if(last){
    const change=angle(last.aim,v.aim);
    assert(change<.25,'road heading seam');total+=change
   }
   last=v
  }
  assert(total>13&&total<19,'ordinary corner follow')
 }
 // Stop just past the +/-pi wrap, let the impact blend decay, then
 // verify that the camera takes the short route and settles without a snap.
 for(const hz of [60,120,480]){
  const car=setup(688),yaw=Math.PI+.08,cam={mode:0,zoom:1,orbit:0,raise:0};
  let prev,rate=0,peak=0,travel=0,jump=0;
  for(let i=-hz/2;i<=hz*5;i++){
   const t=i/hz;
   if(i>=0){
    car.yaw=axangle(yaw*Math.min(1,t/.2));car.crashing=t<.2;
    car.impactBlend=Math.min(1,Math.max(0,(.85-t)/.65));car.yawRate=t<.2?yaw/.2:0
   }
   const v=rig(car,cam,false,t+.5);external(v);
   if(prev){
    const delta=angle(prev.aim,v.aim);
    if(t>1)jump=Math.max(jump,Math.abs(delta*hz-rate));
    rate=delta*hz;peak=Math.max(peak,rate);travel+=delta
   }
   prev=v
  }
  const steady=setup(688);steady.yaw=axangle(yaw);
  const error=angle(prev.aim,rig(steady,cam,false,0).aim);
  console.log('Recovery',hz,'Hz, peak deg/s',peak.toFixed(2),'max speed step deg/s',jump.toFixed(2),'angle error deg',error.toFixed(4));
  assert(travel<185&&peak<135&&error<.05,'recovery failed');
  assert(jump<22,'recovery speed discontinuity')
 }
 // A world-space orbit should translate by precisely the COM displacement.
 // Pick a clear elevated angle so terrain clearance does not shorten the boom.
 for(const s of [314,13324]){
  const car=setup(s),orbit={yaw:1.3,pitch:.58,distance:7.5};
  const cam={mode:0,zoom:1,orbit:0,raise:0,lockedOrbit:orbit};
  const start=rig(car,cam,false,0),offset=sub(start.eye,start.center);
  close(norm(offset),orbit.distance,'orbit radius');
  close(-start.aim[1],Math.sin(orbit.pitch),'orbit pitch');
  close(Math.atan2(start.aim[0],-start.aim[2]),orbit.yaw,'orbit azimuth');
  for(let i=1;i<=240;i++){
   const t=i/120;car.s=s+18*t;spin(car,t);
   const v=rig(car,cam,false,t);external(v);
   close(norm(sub(v.aim,start.aim)),0,'orbit rotated');
   close(norm(sub(sub(v.eye,v.center),offset)),0,'orbit moved')
  }
  const back=rig(car,{...cam,mode:2,rear:true},false,2);
  const rear=rig(car,{mode:2,rear:true},false,2);
  close(norm(sub(back.aim,rear.aim)),0,'look-back overridden by lock');
  orbit.yaw+=Math.PI/2;
  assert(angle(start.aim,rig(car,cam,false,2.01).aim)>55,'user cannot rotate orbit')
 }
 // A bank blocks this 27 m shot. Keep both requested angles and shorten
 // the radius only. Raising the lens clears the bank and restores the zoom.
 {
  const car=setup(13410),lockedOrbit={yaw:21*Math.PI/12,pitch:.19,distance:27};
  const cam={mode:0,lockedOrbit},v=rig(car,cam,false,0);
  let radius=norm(sub(v.eye,v.center));
  assert(radius>10&&radius<16,'orbit passed through the bank');
  assert(v.eye[1]-ground(v.eye[0],v.eye[2])>.22,'lens below terrain');
  close(-v.aim[1],Math.sin(lockedOrbit.pitch),'bank changed pitch');
  close(axangle(Math.atan2(v.aim[0],-v.aim[2])-lockedOrbit.yaw),0,'bank changed yaw');
  close(lockedOrbit.distance,27,'bank changed user zoom');
  lockedOrbit.pitch=.9;
  for(let i=1;i<=150;i++){
   const q=rig(car,cam,false,i/120),next=norm(sub(q.eye,q.center));
   assert(next>=radius-1e-6&&next-radius<.13,'orbit popped on clearing bank');
   radius=next
  }
  close(radius,27,'orbit did not restore user zoom')
 }
 console.log('PASS. Chase, high and front, interpolated poses, rollover, cockpit and fixed orbit.')
}
if(process.argv[3])test(process.argv[3],true);
test(process.argv[2]||'mp/Pikes-Peak-Residen3d.html');
