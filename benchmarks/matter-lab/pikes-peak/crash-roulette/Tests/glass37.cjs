// Run only against a trusted build. Measure the windscreen opening at rest
// in 16:9. Part 97 is the front glass. Fractions refer to the image axes.
const assert=require('node:assert/strict');
const fs=require('node:fs'),zlib=require('node:zlib'),s=fs.readFileSync(process.argv[2]||'Crash-Roulette.html','utf8').split('<script>')[1],packed=JSON.parse(s.split('const packed=')[1].split(';\n')[0]);
const need=(start,end)=>s.slice(s.indexOf(start),s.indexOf(end,s.indexOf(start)));
const build=new Function('src',need('let driveCarBytes;','// Build each aggregate plane')+'\n'+need('function buildCar(tri)','// Detail fittings')+'\ndriveCarBytes=restoreBody(src);return buildCar')(zlib.gunzipSync(Buffer.from(packed.car,'base64')));
const parts={};
build((a,b,c,col,tag,mat,id)=>{if(id===97) (parts[id]??=[]).push(a,b,c)});
let vis=(x,y,z,tilt,fov)=>{
 const K=Math.tan(fov*Math.PI/360),R=16/9, cp=1/Math.hypot(1,tilt), sp=tilt*cp;
 let left=1,right=0,top=1,bot=0;
 const points=parts[97].map(([u,v,w])=>{
  const d=(w-z)*cp-(v-y)*sp, X=.5+(u-x)/(2*d*R*K), Y=.5-((v-y)*cp+(w-z)*sp)/(2*d*K);
  return [X,Y]});
 for(const [j,[a,b]] of points.entries()){
  const [c,d]=points[j%3===2?j-2:j+1]
  if((.5-b)*(.5-d)<0){const X=a+(.5-b)*(c-a)/(d-b);left=Math.min(left,X);right=Math.max(right,X)}
  if((.5-a)*(.5-c)<0){const Y=b+(.5-a)*(d-b)/(c-a);top=Math.min(top,Y);bot=Math.max(bot,Y)}
 }
 
 return {left,right,top,bot}
}
const c=s.slice(s.lastIndexOf('const ROUTE_NOTE ='),s.indexOf('// The demo only commands pedals'));
const view=s.slice(s.indexOf('const crashViews='),s.indexOf('// Project the same slab bounds'));
const r=new Function('globalThis',c+'\n'+view+"\nclearRuts();const car=new globalThis.Car();car.reset(764);car.settle(false);return [rig(car,{mode:7},false,0),drivingLens(7,0)]")({peakRivals:[]});
const [{p,eye,x,y,f,aim},lens]=r;
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0),e=eye.map((v,i)=>v-p[i]);
const old=vis(-.38,1.173,-.135,.108,66);
const now=vis(dot(e,x),dot(e,y),dot(e,f),-dot(aim,y)/dot(aim,f),Math.atan(lens)*360/Math.PI);
console.log('R36',old,'Current',now);
assert(now.left<.27&&now.left>.15&&old.left-now.left>.1);
assert(now.bot>.50&&now.bot<.66);
