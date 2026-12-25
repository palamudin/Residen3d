'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const code=['vendor/matterlab','vendor/camera','stage','loaf','view','cutting']
  .map(f=>fs.readFileSync(path.join(__dirname,'..',f+'.js'),'utf8')).join('\n');
const {chefView,apply,cuttingFrame,worldBladePoint,activeKnife,strokeAxis,swingBlade,portionPose}=
  Function(code+';return {chefView,apply,cuttingFrame,worldBladePoint,activeKnife,strokeAxis,swingBlade,portionPose}')();
function near(x,y){assert(Math.abs(x-y)<3e-5,`${x} vs ${y}`)}
let cases=0;
for(const [width,height] of [[390,844],[1440,810]]){
 const aspect=width/height,origin=chefView(180,aspect).eye;
 for(const chef of [140,180,220])for(const stance of [-50,0,50]){
   const cam=chefView(chef,aspect,0,stance),project=p=>apply(cam.VP,p);
   near(cam.eye[0]-origin[0],stance/5.5);
   near(cam.eye[1],(chef-102)/5.5);
   near(cam.eye[2],origin[2]);
   for(const yaw of [-Math.PI/2,-.81,0,.53,Math.PI/2,Math.PI])
   for(const [angle,px,pz,d] of [[0,0,0,.22],[.81,.17,-.13,-.35],[-1.2,-.23,.18,.13]])
   for(const [stroke,blade] of [[-.302,.55],[0,.29],[.526,0]]){
     const s={chef,stance,angle,yaw,d,px,pz,stroke,blade};
     const f=cuttingFrame(s),m=activeKnife(s);
     const c=Math.cos(yaw),h=Math.sin(yaw),a=Math.cos(angle),b=Math.sin(angle);
     near(f.theta,angle-yaw);near(f.nx,a*c+b*h);near(f.nz,b*c-a*h);
     near(f.d,d);
     const [offset,along]=swingBlade(yaw,yaw+.57,d,.61);
     const swung=worldBladePoint({...s,yaw:yaw+.57,d:offset},along,blade);
     worldBladePoint(s,.61,blade).forEach((v,i)=>near(v,swung[i]));
     // First tooth through the start of the bolster, in the mesh's local Z.
     const pixels=[-1.943,1.342].map(z=>{
       const t=stroke+.18+.98*z;
       assert(z<0?t< -1.14:t>1.14,'Blade must span the widest pastry throughout travel');
       const world=apply(m,[0,0,z]),point=worldBladePoint(s,t,blade);
       const x=world[0]-px,u=world[2]-pz;
       near(world[1],blade);near(c*x-h*u,f.d);near(h*x+c*u,t);
       near(f.nx*(a*x-b*u)+f.nz*(b*x+a*u),f.d);
       world.forEach((v,i)=>near(v,point[i]));
       return project(world);
     });
     const [p,q]=pixels,dx=(q[0]-p[0])*width,dy=(p[1]-q[1])*height;
     const [x,y]=strokeAxis(s,project,width,height),len=Math.hypot(dx,dy);
     near(x,dx/len);near(y,dy/len);
     const sides=[-1,1].map(side=>{
       const v=d*.5+side*.447,p=[v*f.nx,.32,v*f.nz];
       const start=apply(portionPose({...s,slide:0},cam,side),p);
       near(start[0],px+c*v);near(start[2],pz-h*v);
       return project(apply(portionPose({...s,slide:1},cam,side),p))[0];
     });
     assert(sides[0]<sides[1],'Portions must finish in label order');
     cases++;
   }
 }
}
console.log('Passed',cases,'camera, yaw, cut plane, blade reach and screen direction checks.');
