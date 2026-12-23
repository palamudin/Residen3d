// Run with node cockpit-test.cjs. No GPU, external libraries or browser required.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=n=>fs.readFileSync(path.join(__dirname,'source',n+'.js'),'utf8');
const modules=['route','dem','table','world','car','frame','structure','trim','skin','physics','renderer'];
const {Car,rig,road,clearRuts,steeringRotation,createBodyMesh}=new Function(modules.map(src).join('\n;\n')+
 ';return {Car,rig,road,clearRuts,steeringRotation,createBodyMesh}')();
const {indices,base,source,data}=createBodyMesh();
let rotating=0,fixed=0;
for(let t=0;t<indices.length;t+=3){
 const i=indices[t];
 const wheel=base[i*10+9]===16.25;
 const part=data[source[i]*16+3];
 if(part===89){if(wheel)rotating++;else fixed++}
 if(wheel)assert.equal(part,89);
 for(let j=1;j<3;j++)assert.equal(base[indices[t+j]*10+9]===16.25,wheel);
}
assert(rotating>928);assert.equal(fixed,327);
clearRuts();
const car=new Car();car.reset(8755);car.settle(false);
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' vs '+b);
const cam={mode:7,raise:0,zoom:1,orbit:0};
const shot=()=>rig(car,cam,false,0);
assert(shot().inCar);
close(Math.atan(shot().angle)*360/Math.PI,66);
const dot=(u,v)=>u.reduce((a,c,i)=>a+c*v[i],0);
const {eye,p,x,y,f}=shot(),d=eye.map((v,i)=>v-p[i]);
close(dot(d,x),-.38);close(dot(d,y),1.173);close(dot(d,f),-.135);
for(let mode=0;mode<8;mode++){
 cam.mode=mode;
 for(const fov of [30,61,90]){cam.fov=fov;close(Math.atan(shot().angle)*360/Math.PI,fov)}
}
cam.rear=true;assert(!shot().inCar);close(shot().angle,.493);
cam.rear=false;
for(const mode of [7,1,2,5,6,0,3,4]){
 cam.mode=mode;cam.fov=63;
 for(const [crashing,blend] of [[true,.01],[true,1],[false,.65],[false,0]]){
  car.crashing=crashing;car.impactBlend=blend;
  for(let step=0;step<=48;step++){
   car.tumbleRoll=step*Math.PI/24;car.tumblePitch=step*Math.PI/12;
   const r=shot(),offset=r.eye.map((v,i)=>v-r.p[i]);
   assert.equal(r.inCar,mode===7);close(Math.atan(r.angle)*360/Math.PI,63);
   for(const v of [r.right,r.top,r.aim])close(dot(v,v),1);
   if(mode===7){
    close(dot(offset,r.x),-.38);close(dot(offset,r.y),1.173);close(dot(offset,r.f),-.135);
    assert(dot(r.top,r.y)>.99);
    const mirror=rig(car,{rear:true,mirror:true,mode:2},false,0);
    assert(dot(mirror.top,r.y)>.99&&dot(mirror.aim,r.f)<-.99)
   }
   const length=Math.hypot(...offset);
   assert([1,2,5,6,7].includes(mode)?length<3:length>4);
  }
  cam.rear=true;assert(!shot().inCar);cam.rear=false;assert.equal(shot().inCar,mode===7)
 }
}
car.tumbleRoll=car.tumblePitch=0;
car.speed=18;car.gear=2;car.rigid=null;
let min=0,max=0,assisted=0;
for(let i=0;i<115;i++){
 car.step(1/120,{steer:i<30?-.85:i<85?.9:0},road,false);
 const angle=steeringRotation(car);
 for(const w of car.wheels.slice(0,2)){
  const radius=2.73/Math.tan(w.steer-w.set)+w.x;
  close(angle,9*Math.atan(2.73/radius))
 }
 min=Math.min(angle,min);max=Math.max(angle,max);
 if(Math.abs(car.counter)>.001)assisted++;
}
assert(min<-.15&&max>.15&&assisted>0);
console.log('HT15 steering wheel, fixed column, assisted rack, driver eye, FOV on 8 cameras, rear view and locked impact cameras passed.');
