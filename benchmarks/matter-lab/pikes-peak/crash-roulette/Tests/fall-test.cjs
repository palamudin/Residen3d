// Deterministic 120 Hz summit launches. Supply a second, older trusted HTML
// to print a comparison. No speed cap, camera filter or solver stub in play.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const input={steer:0,throttle:0,brake:0,shift:0,handbrake:false,clutch:false,analog:true,auto:true};
const dt=1/120,mass=1300;
const norm=v=>Math.hypot(...v),sub=(a,b)=>a.map((x,i)=>x-b[i]);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const deg=Math.PI/180;
function run(path,baseline){
 console.log(path);
 const html=fs.readFileSync(path,'utf8');
 const sim=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// The demo only commands pedals'));
 const camera=html.slice(html.indexOf('const crashViews='),html.indexOf('function wakeScissor('));
 const {Car,road,rig,ground,END}=new Function('globalThis',sim+'\n'+camera+'\nreturn {Car:globalThis.Car,road,rig,ground,END}')({});
 const pose=c=>rig(c,{poseOnly:true},false,0);
 function launch(s,yaw,speed){
  road.resetObstacles();
  const c=new Car();c.reset(s);
  c.yaw=c.course=yaw*deg;c.speed=c.longSpeed=speed;c.gear=4;
  c.settle(false);c.rigid=new Car.Body(c);
  return c
 }
 // A contact-free fall isolates the rotational integrator. The direction
 // and speed of omega can vary with attitude even when both invariants hold.
 const flat=Object.assign(s=>({...road(s),grade:0,bank:0,curvature:0}),{lengthMeters:END,obstacles(){return []}});
 for(const scale of [1,10,20,35]){
  const c=launch(19622,0,0),b=c.rigid;
  c.crashing=true;b.y=1500;
  const initial=b.L=[1300*scale,1800*scale,480*scale];
  const L0=initial.slice(),T0=.5*dot(L0,b.inertia(L0));
  let drift=0,torque=0,ortho=0;
  for(let i=0;i<12*120;i++){
   c.step(dt,input,flat,false);
   const omega=b.inertia(b.L),T=.5*dot(b.L,omega);
   drift=Math.max(drift,Math.abs(T/T0-1));
   torque=Math.max(torque,norm(sub(b.L,L0))/norm(L0));
   for(let j=0;j<3;j++){
    const v=b.basis[j],w=b.basis[(j+1)%3];
    ortho=Math.max(ortho,Math.abs(dot(v,v)-1),Math.abs(dot(v,w)))
   }
   assert.equal(c.grounded,0,'unexpected tyre contact during free spin')
  }
  console.log('12 s torque-free L',L0.join(','),'max |ΔT/T₀|',drift.toExponential(3),'max |ΔL|/|L₀|',torque.toExponential(3),'orthogonality',ortho.toExponential(3));
  if(!baseline){
   assert(drift<1e-7,'free spin created or lost energy');
   assert(torque<1e-7&&ortho<1e-8,'angular momentum or basis drift')
  }
 }
 // Normal input, real rails, shoulders, terrain and hull. World-space
 // movement comes from the very same pose the renderer receives. A moving
 // road frame cannot disguise a jump by changing its lateral coordinates.
 const routes=[
  // Broadside launch into a hairpin, crossing a folded road frame, summit.
  // The former 19670 launch now hits granite before the drop.
  [19622,-85,45,16],[19672,120,45,16],[19970,120,45,22],
  // Straight off a bend downhill and uphill, then directly from the summit.
  [19653,180,55,16],[19564,0,55,16],[19984,180,55,22]
 ];
 for(const [s,yaw,speed,seconds] of routes){
  const c=launch(s,yaw,speed),b=c.rigid;
  let prev=pose(c),y0=prev.center[1],prevV=norm(b.v),prevW=norm(b.inertia(b.L));
  const E0=.5*(mass*prevV*prevV+dot(b.L,b.inertia(b.L)));
  let peak=0,turn=0,excess=0,frame=0,climb=0,jump=0,air=0,longest=0,sink=0,spin=0,drop=0;
  for(let i=1;i<=seconds*120;i++){
   c.step(dt,input,road,false);
   const q=pose(c),p=q.center,w=b.inertia(b.L),omega=norm(w),v=norm(b.v);
   const dz=p[1]-y0,E=.5*(mass*v*v+dot(w,b.L))+mass*9.81*dz;
   const dp=norm(sub(p,prev.center)),error=dp-dt*Math.max(prevV,v);
   if(error>excess){excess=error;frame=i}
   const arc=Math.acos(Math.max(-1,Math.min(1,(dot(q.x,prev.x)+dot(q.y,prev.y)+dot(q.f,prev.f)-1)*.5)));
   turn=Math.max(turn,arc-dt*Math.max(omega,prevW));jump=Math.max(jump,dp);
   peak=Math.max(peak,omega);spin+=omega*dt/(2*Math.PI);
   drop=Math.max(drop,-dz);climb=Math.max(climb,E/E0-1);
   sink=Math.max(sink,ground(p[0],p[2])-p[1]);
   if(c.grounded===0&&b.air>0)air+=dt;else air=0;
   longest=Math.max(longest,air);
   assert(Number.isFinite(E+omega+v+arc+dp),'nonfinite pose');
   prev=q;prevV=v;prevW=omega;
   if(c.wrecked)break
  }
  console.log(s+' m',yaw+'°',seconds+' s, drop',drop.toFixed(1),'m, longest flight',longest.toFixed(2),'s, spin',spin.toFixed(2),'turns, peak',peak.toFixed(2),'rad/s, displacement',jump.toFixed(3),'m/tick, excess',excess.toFixed(3),'m at tick',frame,'angular excess',(turn/deg).toFixed(2)+'°, ΔE/E₀ max',climb.toFixed(3),'ground intrusion',sink.toFixed(2),'m');
  if(!baseline){
   assert(longest>.25&&drop>5,'did not leave the road and fall');
   assert(excess<.25,'world pose jumped beyond predicted travel');
   assert(turn<.22,'orientation jumped beyond angular velocity');
   assert(climb<.08,'unpowered crash generated energy');
   assert(sink<.15,'COM passed below terrain')
  }
 }
 // Let three cars coast up a shoulder and roll back without player input.
 // The long oblique path crosses the 9.4 m departure and 7.75 m return
 // thresholds at road stations more than 100 m apart.
 if(!baseline){
  // Isolate the historic 100 m roll-back from the boulders which now
  // obstruct it. Also drive two clear uphill routes with all rocks live.
  const openSlope=Object.assign(s=>road(s),road,{rocksNear:null});
  for(const [s,yaw,speed] of [[18842,-90,14],[18840,-90,14],[19395,85,14],[19895,-150,22]]){
   const c=launch(s,yaw,speed),b=c.rigid;
   let prev=pose(c),off=false,count=0,excess=0,turn=0,maxX=0,runout=0;
   for(let i=1;i<=15*120;i++){
    c.step(dt,input,(s===19895||s===18840)?openSlope:road,false);
    const q=pose(c),distance=norm(sub(q.center,prev.center));
    maxX=Math.max(maxX,Math.abs(c.x));runout=Math.max(runout,Math.abs(c.runout));
    excess=Math.max(excess,distance-dt*norm(b.v));
    if(off!==c.off){
     count++;off=c.off;
     const tr=dot(q.x,prev.x)+dot(q.y,prev.y)+dot(q.f,prev.f);
     turn=Math.max(turn,Math.acos(Math.max(-1,Math.min(1,(tr-1)*.5))));
     assert(off?Math.abs(c.x)>9.35:Math.abs(c.x)<7.9,'invalid frame boundary')
    }
    prev=q;
    if(count===2&&Math.abs(c.x)<6)break
   }
   console.log(s+' m shoulder, lateral extent',maxX.toFixed(2),'m, tangent travel',runout.toFixed(2),'m, max excess',excess.toFixed(4),'m, transition rotation',(turn/deg).toFixed(2)+'°');
   assert(count===2&&!c.off&&c.runout===0,'failed to rejoin or changed frames repeatedly');
   assert(c.grounded===4&&Math.abs(c.x)<6&&maxX>14,'failed to drive back onto shoulder');
   assert(excess<.05&&turn<3*deg,'visible snap on frame change');
   if(s===19895)assert(runout>50&&s-c.s>70,'rejoined stale departure station')
  }
  // An airborne car may cross another portion of the climb far below.
  const c=launch(19622,0,0);c.off=true;c.rigid.y=30;
  for(let i=0;i<120;i++)c.step(dt,input,road,false);
  assert(c.off&&c.rigid.y>20,'latched onto a road while airborne')
 }
}
const report=process.argv[3]==='--report';
if(process.argv[3]&&!report)run(process.argv[3],true);
run(process.argv[2]||'mp/Pikes-Peak-Residen3d.html',report);
if(!report)console.log('PASS. Torque-free spin, summit falls, road crossing and re-entry.');
