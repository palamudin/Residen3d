'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const code=['vendor/matterlab','vendor/camera','stage','loaf','view'].map(name=>fs.readFileSync(path.resolve(__dirname,'..',name+'.js'),'utf8')).join('\n');
const {chefView,raisedLoaf,onPastry,apply,mul,S,RY}=Function(code+';return {chefView,raisedLoaf,onPastry,apply,mul,S,RY}')();
const check=(a,b,tolerance=.00003)=>a.forEach((x,i)=>assert(Math.abs(x-b[i])<tolerance,[x,b[i],i]));
const N=257,top=new Float32Array(N*N),bottom=new Float32Array(N*N);
for(let i=0;i<N*N;i++){
 const r=Math.hypot(i%N-128,(i/N|0)-128)/128;
 top[i]=r<.85&&r>.36?.2:0;
}
const ring={peak:.2,top,bottom};
let n=0;
for(const aspect of [390/844,1,1.16,1.6,16/9,21/9]){
 const initial=chefView(140,aspect);
 const pose={panX:0,panY:0,angle:.8,rx:.47,ry:.52,lift:0,zoom:1,midY:.33};
 let previous=0,ref=null;
 for(let height=140;height<=220;height++){
   const cam=chefView(height,aspect),[x,y,z]=cam.eye;
   assert(cam.elev>previous);
   previous=cam.elev;
   check([x,y,z],[initial.eye[0],(height-11-91)/5.5,initial.eye[2]]);
   const land=raisedLoaf(cam,pose);
   check([...land.m],[...RY(pose.angle)]);
   assert.equal(land.lens,cam.crop);
   const hold=raisedLoaf(cam,{...pose,lift:1});
   const projected=mul(S(hold.lens,hold.lens,1),cam.view,hold.m);
   if(!ref)ref=projected;
   check([...ref],[...projected]);
   const from=cam.eye;
   const dummy={at(x,y,h){
     const t=(h-from[1])/(.1-from[1]);
     return [from[0]+(x-from[0])*t,h,from[2]+(y-from[2])*t]
   }};
   assert(onPastry(dummy,.62,0,ring,pose.angle));
   assert(!onPastry(dummy,0,0,ring,pose.angle));
   assert(!onPastry(dummy,-.94,-.91,ring,pose.angle));
   n++;
 }
}
console.log('Passed',n,'height and aspect combinations. Stationary stance, landing pose, hand framing and ring picking.');
