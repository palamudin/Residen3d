'use strict';
// Compare adjacent reconstructed depths with the same road in double precision.
// This models vertex and depth arithmetic, not rasterization or GPU throughput.
const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync(process.argv[2]||require('node:path').join(__dirname,'../Pikes-Peak-Residen3d.html'),'utf8');
const shader=JSON.parse(html.split('const shader=')[1].split('\n')[0].replace(/;\s*$/,''));
const code=shader.replace(/\/\/[^\n]*/g,'').replace(/\s+/g,'');
const world=code.split('fnworldClip(')[1].split('}fn')[0];
const legacy=world.includes('if(C.extra.z!=9.){returnC.vp*vec4f(point,1.);}');
if(!legacy){
 assert(world.includes('returnrelativeClip(point-C.eye.xyz);'),'world position must be relative to the eye');
 assert(code.includes('varv=C.vp*vec4f(offset,0.);v.z=(v.w-viewNear())*viewScale();returnv;'),'unexpected relative projection');
 assert(code.split('fnlinearDepth(')[1].split('}')[0].includes('viewNear()*viewScale()'),'projection and inverse must agree');
}
const sim=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// The demo only commands pedals'));
const camera=html.slice(html.indexOf('function lens(pos'),html.indexOf('function wakeScissor('));
const {Car,road,ground,rig,lens,initDrone}=new Function('globalThis',sim+'\n'+camera+
 '\nreturn {Car:globalThis.Car,road,ground,rig,lens,initDrone}')({});
const f=Math.fround;
function measure(s,orbit,fly=false){
 const car=new Car();car.reset(s);car.settle(false);car.rigid=new Car.Body(car);
 const cam={mode:0,orbit,raise:.54,zoom:1};
 if(fly){
  cam.drone=initDrone(car,cam,false,0);
  cam.drone.eye[1]+=75;cam.drone.lock=true;
 }
 const {eye,aim,right,top,angle}=rig(car,cam,false,.1);
 const altitude=fly?eye[1]-ground(eye[0],eye[2]):0;
 const near=Math.min(34,Math.max(.085,(altitude-22)*.085));
 const m=lens(eye,aim,right,top,9/(16*angle),1/angle,false,near);
 const n=f(near),scale=f(6900/(6900-near)),absolute=legacy&&!fly;
 function project(a,k){
  const xy=f(f(a[0]*m[k])+f(a[1]*m[4+k]));
  return f(f(xy+f(a[2]*m[8+k]))+(absolute?m[12+k]:0));
 }
 const errors=[];let breaches=0;
 for(let j=-60;j<60;j++){
  const row=road(s+j/12);let last;
  for(let i=1;i<190;i++){
   const p=row.p.map((v,k)=>f(v+row.right[k]*i*.025-(k===1?.012*i*.025:0)));
   const rel=p.map((v,k)=>v-f(eye[k]));
   const ref=rel.reduce((a,v,k)=>a+v*f(aim[k]),0);
   if(!fly&&(ref<4||ref>12)){last=undefined;continue}
   const w=project(absolute?p:rel.map(f),3);
   const z=absolute?project(p,2):f(f(w-n)*scale);
   const error=f((absolute?n:f(n*scale))/f(scale-f(z/w)))-ref;
   if(last!==undefined){
    const step=Math.abs(error-last);
    errors.push(step);
    if(step>.004+.001*ref)breaches++;
   }
   last=error;
  }
 }
 assert(errors.length>5000,'too few road samples');
 errors.sort((a,b)=>a-b);
 const p95=errors[Math.floor(.95*errors.length)]*1000;
 console.log(s,fly?'drone':'orbit '+orbit,errors.length,'pairs, p95',p95.toFixed(3),'mm, above contact bias',breaches);
 return p95<(fly?1:.5)&&breaches===0;
}
const checks=[measure(688,0),measure(5200,1.25),measure(13324,1.25),
 measure(13324,1.251),measure(17400,-1.25),measure(13324,0,true)];
assert(checks.every(Boolean),'spurious depth gradients on a continuous road');
