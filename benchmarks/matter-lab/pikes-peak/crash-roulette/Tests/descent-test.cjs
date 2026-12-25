// Measure HUD, camera and rigid-body motion on long descents at 120 Hz.
// Compare old builds with --report. An independent world-space speed check
// prevents a change to the HUD alone from passing this test.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2],'utf8');
const report=process.argv.includes('--report');
const sim=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// The demo only commands pedals'));
const camera=html.slice(html.indexOf('const crashViews='),html.indexOf('function wakeScissor('));
const {Car,road,rig,ground,END}=new Function('globalThis',sim+'\n'+camera+'\nreturn {Car:globalThis.Car,road,rig,ground,END}')({});
const input={steer:0,throttle:0,brake:0,shift:0,handbrake:false,clutch:false,analog:true,auto:true};
const m=1300,dt=1/120,norm=a=>Math.hypot(...a),sub=(a,b)=>a.map((n,i)=>n-b[i]),dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0);
for(const [s,deg,speed,inject] of [[19653,180,55],[19622,-85,45],[19564,0,55],[19984,180,55],[19670,120,45],[19653,-90,601/3.6,true]]){
 road.resetObstacles();
 const c=new Car();c.reset(s);c.yaw=c.course=deg*Math.PI/180;c.speed=c.longSpeed=speed;c.gear=4;c.settle(false);
 const b=c.rigid=new Car.Body(c),cam={mode:0,zoom:1,orbit:0,raise:0};
 if(inject){
  c.gear=2;c.crashing=true;c.x=-15;b.air=1;b.y=90;c.lift=b.y-.595+.012*Math.abs(c.x)-c.heave;b.L=[5500,3000,2200];
 }
 let old=rig(c,cam,false,0),start=old.center[1],E0=.5*(m*speed*speed+dot(b.L,b.inertia(b.L)));
 let maxEnergy=0,maxV=0,hud=0,jump=0,longest=0,vertical=0,frames=0,fall=0,miss=0,angle=0,rate=0,lastV=speed;
 const n=Math.floor((inject?15:Number(process.env.SECONDS_TEST||60))/dt);
 for(let i=1;i<=n;i++){
  c.step(dt,input,road,false);frames++;const curr=rig(c,cam,false,i*dt),p=curr.center;
  const v=norm(b.v),delta=sub(p,old.center),w=b.inertia(b.L);
  const energy=.5*(m*v*v+dot(b.L,w))+m*9.81*(p[1]-start);
  const to=sub(p,curr.eye),dist=norm(to);
  const offset=Math.acos(Math.min(1,dot(curr.aim,to)/dist));
  longest=Math.max(dist,longest);angle=Math.max(angle,offset*180/Math.PI);
  if(offset>Math.atan(curr.angle))miss++;
  maxEnergy=Math.max(maxEnergy,energy/E0-1);maxV=Math.max(maxV,v);
  vertical=Math.max(vertical,Math.abs(b.v[1]));rate=Math.max(rate,norm(w));
  hud=Math.max(hud,Math.abs(c.speed)*3.6);fall=Math.max(fall,start-p[1]);
  jump=Math.max(jump,norm(delta)-Math.max(v,lastV)*dt);
  lastV=v;old=curr;
  if(c.wrecked||v>300||norm(w)>500)break
 }
 const metrics={s,deg,seconds:frames*dt,peakHUD:Math.round(hud),peak3D:maxV,vertical,rate,fall,maxEnergy,jump,maxBoom:longest,maxAim:angle,miss,wrecked:c.wrecked,finalVelocity:norm(b.v),finalOmega:norm(b.inertia(b.L)),wheelsLost:c.hubMask,panelsLost:c.partMask,synthetic601:!!inject};
 console.log(JSON.stringify(metrics,(k,v)=>typeof v==='number'?+v.toFixed(4):v));
 if(!report){
  assert(maxEnergy<.12,'unpowered fall created energy');
  assert(jump<.25,'discontinuous world position');
  assert(longest<35&&miss<10,'subject left the chase camera')
 }
}
