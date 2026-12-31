from pathlib import Path
import subprocess,re,json
# Build the real runtime's exact body and invoke the exact Lite rasterizer
# rather than replacing it with a picture. Canvas sink/flat surrounding
# depth are simulated only; camera and mesh paths are unchanged.
s=Path('Pikes-Peak-Sport-06.html').read_text()
def seg(a,b):
 i=s.index(a);return s[i:s.index(b,i+len(a))]
orig=Path('../sport5/test.cjs').read_text()
prefix=orig[:orig.index('const assert=require')].replace('fs.readFileSync("sport-car.bin.gz")','fs.readFileSync("../sport5/sport-car.bin.gz")')
test=r'''
const assert=require('assert');
const mesh=createBodyMesh(false);
const W=640,H=360,zs=new Float32Array(W*H);
const lim=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),smooth=(a,b,v)=>{const t=lim((v-a)/(b-a));return t*t*(3-2*t)},
lerp=(a,b,t)=>a+(b-a)*t;
const dot3=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const padCanvas=()=>({width:0,height:0,getContext(){return {createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},putImageData(){},drawImage(){}}}});
const document={createElement:()=>padCanvas()},ctx={drawImage(){}};
const section=new Uint8Array(mesh.vertices.length/10);
for(let i=mesh.cabinCount-1;i>=0;i--)section[mesh.indices[i]]=i<mesh.frameCount?1:2;
const body={mesh,section,clip:new Float32Array((mesh.vertices.length/10+2)*7),layer:padCanvas()};
const car={rpm:1000,speed:0,brake:0,hubMask:0,wheels:[[ -.791,1.365],[.791,1.365],[-.791,-1.365],[.791,-1.365]].map(([x,z])=>({x,z,compression:0,angle:0,steer:0,load:0}))};
const steeringRotation=()=>0,fractureMip=()=>null;
const coating={mode:0},fitment=()=>({radius:.338});
'''
# avoid redeclaring existing vector helpers
test=test.replace('const dot3=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);','')
# use real program's definitions in prefix if declared
if 'const lim=' in prefix or 'function lim(' in prefix:
 test=test.replace("const lim=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),smooth=(a,b,v)=>{const t=lim((v-a)/(b-a));return t*t*(3-2*t)},\nlerp=(a,b,t)=>a+(b-a)*t;","")
if 'function steeringRotation(' in prefix:test=test.replace('const steeringRotation=()=>0,fractureMip=()=>null;','const fractureMip=()=>null;')
test+=seg('function rrLiteCoat(mesh,k){',' function drawBody(')+seg(' function drawBody(',' const roofs33=')
test+=r'''
const norm=a=>{const n=Math.hypot(...a);return a.map(x=>x/n)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const p=[0,0,0],x=[1,0,0],y=[0,1,0],f=[0,0,-1];
const cam={mode:1,light:2,section:0,photo:false};
const eye=[0,1.31,-1.065],aim=norm([0,-.083,-1]),right=norm(cross(aim,[0,1,0])),top=cross(right,aim);
drawBody(car,cam,[.55,.85,.27],{p,x,y,f,eye,aim,right,top},H/(2*.493),false);
let pixels=0,paint=0;
for(let i=0;i<body.img.data.length;i+=4){const a=body.img.data;if(a[i+3]){pixels++;if(a[i]>1.5*a[i+1]&&a[i]>1.5*a[i+2])paint++}}
assert(paint>500 && pixels>1000,JSON.stringify({pixels,paint}));
fs.writeFileSync("lite-hood-actual.rgba",Buffer.from(body.img.data));
console.log(JSON.stringify({pixels,paint,meshVertices:body.mesh.base.length/10,mode:cam.mode,exactRasterizer:true}));
'''
Path('hood-actual.cjs').write_text(prefix+test)
subprocess.run(['node','hood-actual.cjs'],check=True)
