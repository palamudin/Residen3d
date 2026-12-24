// Exercise the production flight integrator, terrain sampler and view basis.
// Run with node drone-test.cjs. No browser or graphics adapter is needed.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const modules=['route','dem','table','world','frame','structure','physics','renderer'];
const {Car,rig,initDrone,stepDrone,markDrone,playDrone,overlook,ground,clearRuts}=new Function(
 modules.map(n=>fs.readFileSync(__dirname+'/source/'+n+'.js','utf8')).join('\n;\n')+
 ';return {Car,rig,initDrone,stepDrone,markDrone,playDrone,overlook,ground,clearRuts}')();
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const minus=(a,b)=>a.map((v,i)=>v-b[i]);
const close=(a,b,eps=1e-8)=>assert(Math.abs(a-b)<eps,a+' differs from '+b);
const equalVector=(a,b)=>close(Math.hypot(...minus(a,b)),0);
const floor=d=>ground(d.eye[0],d.eye[2]);
function checkBasis(r){
 const basis=[r.aim,r.right,r.top];
 for(let i=0;i<3;i++)for(let j=0;j<=i;j++)close(dot(basis[i],basis[j]),+(i===j));
 assert(r.eye.every(Number.isFinite)&&Number.isFinite(r.angle));
 assert.equal(r.inCar,false)
}
clearRuts();
const car=new Car(),cam={mode:7,fov:68,zoom:1,raise:0,orbit:0};
function launch(s=688){
 car.reset(s);car.settle(false);
 const d=initDrone(car,cam,false,0);
 assert(d.eye[1]>=floor(d)+3.5);
 return d
}
function view(dr){return rig(car,{...cam,drone:dr},true,3.1)}
const d=launch();
assert.equal(rig(car,cam,false,0).inCar,true);
const still=view(d);
checkBasis(still);
// A moving, tumbling vehicle must never pull the unlocked camera with it.
car.s+=50;car.speed=41;car.tumbleRoll=2;car.tumblePitch=1;car.crashing=true;
for(let i=0;i<120;i++)stepDrone(d,1/120,{});
const moved=view(d);
assert(Math.hypot(...minus(moved.center,still.center))>20);
equalVector(moved.eye,still.eye);equalVector(moved.aim,still.aim);
for(const fov of [24,60,90]){
 d.fov=fov;
 const r=view(d);checkBasis(r);
 close(Math.atan(r.angle)*360/Math.PI,fov);
 equalVector(r.eye,still.eye)
}
// The rear view reverses the horizontal basis without inverting the horizon.
d.lock=true;
const locked=view(d);
const sight=minus(locked.center,locked.eye);
close(dot(locked.aim,sight),Math.hypot(...sight));
stepDrone(d,1/120,{back:true});
const rear=view(d);checkBasis(rear);
close(dot(locked.aim,rear.aim),-1);close(dot(locked.right,rear.right),-1);
equalVector(locked.top,rear.top);equalVector(locked.eye,rear.eye);
stepDrone(d,1/120,{});equalVector(view(d).aim,locked.aim);
// Straight overhead, straight underneath and coincident targets have no
// defined yaw. Retain a finite camera basis even in these degenerate cases.
for(const h of [80,-80,0]){
 d.eye=locked.center.slice();d.eye[1]+=h;
 const r=view(d);checkBasis(r);
 if(h)assert(r.aim[1]*Math.sign(h)<-.9999)
}
d.lock=false;
for(const dy of [-10000,10000]){
 stepDrone(d,1/60,{dy});checkBasis(view(d));assert(d.aim[1]*Math.sign(dy)<-.999)
}
// At constant heading, diagonal boost has the same speed as straight
// flight. Integrate exactly two seconds at two different frame rates.
function fly(hz,controls){
 const drone=launch();drone.eye[1]+=1000;
 const start=drone.eye.slice();
 for(let i=0;i<2*hz;i++)stepDrone(drone,1/hz,controls);
 return {delta:minus(drone.eye,start),aim:drone.aim,speed:Math.hypot(...drone.velocity)}
}
const line=fly(120,{forward:1,fast:true});
const diagonal={forward:1,right:1,up:1,fast:true};
const fast=fly(120,diagonal),slow=fly(30,diagonal);
equalVector(fast.delta,slow.delta);close(fast.speed,slow.speed);
close(Math.hypot(...line.delta),Math.hypot(...fast.delta));
close(fast.speed,58,1e-4);
const look={yaw:1,pitch:.3};
equalVector(fly(30,look).aim,fly(120,look).aim);
// Full-speed descent over forest, switchback and summit terrain.
for(const s of [688,5930,17500]){
 const dr=launch(s);
 for(let i=0;i<90;i++){
  stepDrone(dr,1/30,{forward:1,up:-1,fast:true});
  assert(dr.eye[1]>=floor(dr)+.49-1e-8)
 }
 for(let i=0;i<90;i++)stepDrone(dr,1/30,{up:-1,fast:true});
 close(dr.eye[1],floor(dr)+.49);close(dr.velocity[1],0)
}
console.log('Drone independence, FOV, target lock, rear view, vertical aim, 30/120 Hz integration and terrain clearance passed.');

// Replaying two marks must preserve the lens and take the short path
// through the heading wrap. Manual input should immediately hand back control.
for(const hz of [30,120]){
 const d=launch();d.eye[1]+=100;d.fov=34;d.yaw=Math.PI-.2;
 assert(!playDrone(d));markDrone(d,0);assert(!playDrone(d));
 d.eye[0]+=32;d.eye[1]+=20;d.fov=80;d.yaw=-Math.PI+.2;
 markDrone(d,1);assert(playDrone(d));
 equalVector(d.eye,d.marks[0].eye);close(d.fov,34);
 for(let i=0;i<5*hz;i++)stepDrone(d,1/hz,{});
 close(d.yaw,Math.PI);close(d.fov,57);close(d.eye[0],d.marks[0].eye[0]+16);
 for(let i=0;i<5*hz+1;i++)stepDrone(d,1/hz,{});
 equalVector(d.eye,d.marks[1].eye);close(d.fov,80);assert(!d.shot);
 assert(playDrone(d));stepDrone(d,1/hz,{forward:1});assert(!d.shot)
}
console.log('Ten-second camera moves, short arc, FOV interpolation and takeover passed.');

// A viewpoint cut neither teleports the subject nor overwrites a dolly path.
const tourist=launch(688);markDrone(tourist,0);markDrone(tourist,1);
const saved=JSON.stringify(tourist.marks);
for(let i=0;i<3;i++){
 tourist.lock=true;playDrone(tourist);
 overlook(tourist,i);const shot=view(tourist);
 checkBasis(shot);
 assert(!tourist.lock&&!tourist.shot&&tourist.eye[1]>floor(tourist));
 stepDrone(tourist,.1,{});
 equalVector(view(tourist).aim,shot.aim);equalVector(view(tourist).eye,shot.eye);
 assert.equal(JSON.stringify(tourist.marks),saved);assert.equal(car.s,688)
}
