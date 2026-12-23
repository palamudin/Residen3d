// Verify conservative dust projection. Node only. Positive intersections
// use the wakeFS slab test before diagonal and scene-depth rejection.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const src=['route','dem','table','world','frame','structure','physics','pilot','renderer']
 .map(x=>fs.readFileSync(__dirname+'/source/'+x+'.js','utf8')).join('\n');
const {wakeScissor,Car,Spray,rig,road,imprint,autopilot,Vnorm,cross3}=
 new Function(src+';return {wakeScissor,Car,Spray,rig,road,imprint,autopilot,Vnorm,cross3}')();
const c=new Float32Array(160);
const setCamera=(eye,aim,right,top,angle,aspect)=>c.set([...eye,0,...aim,angle,...right,aspect,...top,0],32);
const box=(lo,hi)=>c.set([...lo,0,...hi,0],132);
setCamera([0,0,0],[0,0,-1],[1,0,0],[0,1,0],.5,1);
box([-1,-1,2],[1,1,7]);assert.equal(wakeScissor(c,511,511),null);
box([-1,-1,-1],[1,1,1]);assert.deepEqual(wakeScissor(c,511,511),[0,0,511,511]);
box([-9,-1,-1],[-4,1,1]);assert.equal(wakeScissor(c,511,511),null);
box([-.6,.5,-3],[.6,.7,1]);
const crossing=wakeScissor(c,511,511);
assert(crossing[1]===0&&crossing[3]<256);
let seed=218;
const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
let hits=0,rays=0,culled=0;
for(let k=0;k<650;k++){
 const eye=[-5700+7600*rand(),2780+1580*rand(),-1400+12800*rand()];
 const aim=Vnorm([rand()-.5,rand()-.5,rand()-.5]);
 const right=Vnorm(cross3(aim,[rand()-.5,rand()-.5,rand()-.5])),top=cross3(right,aim);
 const W=19+Math.floor(89*rand()),H=17+Math.floor(71*rand());
 const half=k%2,w=Math.ceil(W/(1+half)),h=Math.ceil(H/(1+half));
 setCamera(eye,aim,right,top,.268+.732*rand(),W/H);
 const d=rand()*76-13;
 const center=eye.map((p,i)=>p+d*aim[i]+(rand()-.5)*40);
 const ext=[.5+rand()*37,.4+rand()*6,.5+rand()*37];
 box(center.map((p,i)=>p-ext[i]),center.map((p,i)=>p+ext[i]));
 const rect=wakeScissor(c,w,h);
 if(!rect)culled++;
 else assert(rect[0]>=0&&rect[1]>=0&&rect[0]+rect[2]<=w&&rect[1]+rect[3]<=h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  rays++;
  const u=(2*(x+.5)/w-1)*c[39]*c[43],v=(1-2*(y+.5)/h)*c[39];
  const scale=1/Math.hypot(1,u,v);
  let near=.085,far=Infinity;
  for(let i=0;i<3;i++){
   const dir=(c[36+i]+c[40+i]*u+c[44+i]*v)*scale;
   const inv=1/(Math.abs(dir)>1e-6?dir:1e-6);
   const a=(c[132+i]-c[32+i])*inv,b=(c[136+i]-c[32+i])*inv;
   near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b))
  }
  if(far<=near)continue;
  hits++;
  assert(rect&&x>=rect[0]&&x<rect[0]+rect[2]&&y>=rect[1]&&y<rect[1]+rect[3],'Clipped an active sample')
 }
}
assert(culled>30&&hits>30000);
console.log(rays,'rays including',hits,'intersections covered at odd full and half sizes');
function test(gravel,start,mode){
 const dt=1/120,car=new Car(),wake=new Spray();
 car.reset(start);car.settle(gravel);
 let active=0,off=0,area=0;
 for(let i=0;i<2700;i++){
  car.step(dt,autopilot(car,road,gravel,dt),road,gravel);
  if(gravel)imprint(car,dt);
  wake.tick(car,gravel,dt,i*dt);
  if(i<300||!wake.air.length)continue;
  const rear=!gravel&&i>=2347&&i<=2458;
  const {eye,aim,right,top,angle}=rig(car,{mode:rear?2:mode,zoom:1,orbit:0,rear},gravel,i*dt);
  setCamera(eye,aim,right,top,angle,2560/1440);
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
  for(const a of wake.air){
   const x=a.p[0],y=a.p[1],z=a.p[2],r=a.rx+.39,h=a.ry+.32;
   x0=Math.min(x0,x-r);x1=Math.max(x1,x+r);y0=Math.min(y0,y-h);
   y1=Math.max(y1,y+h);z0=Math.min(z0,z-r);z1=Math.max(z1,z+r)
  }
  box([x0,y0,z0],[x1,y1,z1]);
  const rect=wakeScissor(c,2560,1440);
  active++;if(!rect)off++;
  else area+=rect[2]*rect[3]
 }
 const saved=1-area/(active*2560*1440);
 assert(active>0&&saved>.05);
 console.log(gravel?'Gravel':'Tarmac',start,'m, camera',mode,active,'active frames,',off,'outside,',
  (saved*100).toFixed(2)+'% of full-screen dust samples avoided')
}
test(false,0,0);test(true,10700,4);
