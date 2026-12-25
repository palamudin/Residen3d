// Drop an already airborne Virek near the summit. No graphics device or network.
// Compare the sim's authoritative basis, camera basis and fractional view poses.
// Run with --report to measure older builds without enforcing the new bounds.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||'mp/Pikes-Peak-Residen3d.html','utf8');
const sim=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// The demo only commands pedals'));
const camera=html.slice(html.indexOf('const crashViews='),html.indexOf('function wakeScissor('));
const {Car,road,rig,makeMotionView,axangle,add,mul,sub,dot,cross,unit,END}=new Function('globalThis',sim+'\n'+camera+
   '\nreturn {Car:globalThis.Car,road,rig,makeMotionView,axangle,add:Vadd,mul:Vmul,sub:Vsub,dot:dot3,cross:cross3,unit:Vnorm,END}')({});
const deg=180/Math.PI,norm=a=>Math.hypot(...a),max=Math.max;
function worldBasis(b,r){
 // Solver axes use +Z forward, rendering uses -Z. Rotate into the graded
 // orthonormal road frame before comparing the three principal axes.
 const u=unit(cross(r.right,r.d)),f=unit(r.d),x=cross(f,u);
 return b.map(([a,b,c])=>add(add(mul(x,a),mul(u,b)),mul(f,c)))
}
function shot(car){
 const {x,y,f,center,p}=rig(car,{poseOnly:true},false,0);
 assert(norm(sub(add(p,mul(y,car.comHeight)),center))<1e-7,'inconsistent model origin');
 const cab=rig(car,{mode:7},false,0);
 assert(cab.inCar&&norm(sub(cab.right,x))<1e-6,'driver rolled separately');
 assert(dot(cross(x,f),y)>.99999,'lost handedness');
 return [x,y,f]
}
const err=(a,b)=>max(...a.map((v,i)=>2*Math.asin(Math.min(1,norm(sub(v,b[i]))*.5))*deg));
// Independent axis-angle reference for the shortest rotation between poses.
function between(a,b,t){
 const skew=a.map((v,i)=>cross(v,b[i])).reduce(add);
 const trace=a.reduce((sum,v,i)=>sum+dot(v,b[i]),0);
 if(norm(skew)<1e-10)return a;
 const n=unit(skew),phi=t*Math.atan2(norm(skew),trace-1),co=Math.cos(phi),si=Math.sin(phi);
 return a.map(v=>add(add(mul(v,co),mul(cross(n,v),si)),mul(n,dot(v,n)*(1-co))))
}
const input={steer:0,throttle:0,brake:0,shift:0,handbrake:false,clutch:false,analog:true,auto:true},dt=1/120;
function trace(name,L){
 const c=new Car();c.reset(END-100);c.settle(false); c.rigid=new Car.Body(c);
 const b=c.rigid, m=makeMotionView(c);
 const E=()=>.5*dot(b.L,b.inertia(b.L));
 b.y+=60;c.lift+=60;b.air=2;c.crashing=true;
 b.L=L.slice();
 const E0=E(),L0=norm(b.L);
 let gain=0,drift=0,interp=0,render=0,step=0,skipped=0,endpoint=0,yawJump=0;
 for(let i=0;i<300;i++){
   m.capture();const old=shot(c),yaw=c.yaw;
   c.step(dt,input,road,false);
   assert.equal(c.grounded,0,'free-flight test made tyre contact');
   const now=shot(c),world=worldBasis(b.basis,road(c.s));
   render=max(render,err(now,world));
   step=max(step,err(old,now));
   for(const t of [.25,.5,.75]){
    const mid=m.view(t);
    if(t===.5&&mid===c)skipped++;
    interp=max(interp,err(between(old,now,t),shot(mid)))
   }
   endpoint=max(endpoint,err(old,shot(m.view(0))),err(now,shot(m.view(1))));
   yawJump=max(yawJump,Math.abs(axangle(c.yaw-yaw))*deg);
   gain=max(gain,E()/E0-1);drift=max(drift,Math.abs(norm(b.L)/L0-1));
 }
 console.log(name,'peak energy gain %',(100*gain).toFixed(5),'|L| drift',drift.toExponential(2),
  'peak yaw delta deg',yawJump.toFixed(2),'physical step deg',step.toFixed(3),'skipped ticks',skipped,
  'raw / endpoint / fractional error deg',...[render,endpoint,interp].map(a=>a.toFixed(5)));
 return {gain,drift,interp,render,step,skipped,endpoint}
}
const runs=[
 trace('pitch',[30000,0,0]),trace('off-axis pitch',[39000,25,110]),
 trace('mixed',[35000,27000,12100]),trace('roll',[0,0,35000])
];
if(!process.argv.includes('--report')){
 for(const r of runs){
  assert(r.gain<.005,'free flight added angular energy');
  assert(r.drift<.0001,'unforced angular momentum drift');
  assert(r.render<.1,'rendered body disagrees with solver axes');
  assert(!r.skipped&&r.endpoint<.05,'interpolator jumped to end pose');
  assert(r.interp<.2,'visible rotation departed from the short arc')
 }
 console.log('PASS. Summit free spin, cockpit attachment, pitch inversion, roll and fractional poses.')
}
// Stress the torque-free integrator separately from tyres and terrain.
// Reversing angular momentum must retrace the attitude without energy gain.
if(Car.Body.prototype.spin){
 const body=new Car.Body(new Car()),identity=v=>v;
 const energy=()=>.5*dot(body.L,body.inertia(body.L));
 let drift=0,orthogonal=0,retrace=0;
 for(let k=1;k<=300;k++){
  body.L=[Math.cos(k*37)*k*600,Math.sin(k*13)*k*390,Math.sin(k)*k*130];
  body.basis=[[1,0,0],[0,1,0],[0,0,1]];
  const e0=energy(),start=body.basis.map(v=>v.slice());
  for(let j=0;j<120;j++){
   body.spin(dt,identity,true);
   drift=max(drift,Math.abs(energy()/e0-1));
   orthogonal=max(orthogonal,norm(sub(cross(body.basis[0],body.basis[1]),body.basis[2])));
  }
  body.L=mul(body.L,-1);
  for(let j=0;j<120;j++)body.spin(dt,identity,true);
  retrace=max(retrace,err(body.basis,start))
 }
 console.log('300 forward/reverse runs. Relative energy drift',drift,'basis error',orthogonal,'return error deg',retrace);
 assert(drift<1e-8&&orthogonal<1e-10&&retrace<.001,'torque-free rotation failed to retrace')
}
