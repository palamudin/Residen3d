// Optional WebGPU check. Install webgpu and run node meadow-check.mjs.
// Install @onirenaud/swiftshader-vulkan and add --software to use CPU Vulkan.
import {createRequire} from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const software=process.argv.includes('--software');
if(software){
 const {icdPath}=await import(require.resolve('@onirenaud/swiftshader-vulkan'));
 process.env.VK_ICD_FILENAMES=icdPath();
}
const {create,globals}=await import(require.resolve('webgpu'));
Object.assign(globalThis,globals);
const gpu=create(software?['backend=vulkan']:[]);
const adapter=await gpu.requestAdapter();
assert(adapter,'WebGPU adapter required');
const d=await adapter.requestDevice();
d.addEventListener('uncapturederror',e=>{console.error(e.error.message);process.exit(1)});
const source=n=>fs.readFileSync(new URL('source/'+n,import.meta.url),'utf8');
const code=source('main.wgsl').split('// ATMOSPHERE')[0]+source('clouds.wgsl').match(/const PI=[^;]+;/)[0]+'\n'+source('meadow.wgsl').split('struct GrassV')[0];
const module=d.createShaderModule({code});
for(const m of (await module.getCompilationInfo()).messages)assert.notEqual(m.type,'error',m.lineNum+' '+m.message);
const pipeline=entryPoint=>d.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint}});
const [sow,collect]=await Promise.all([pipeline('sow'),pipeline('collectSprigs')]);

// A road runs along -Z through a gently twisted slope. The page sizes
// and packed words match the live mountain. The cross term makes the
// choice of triangle observable in both the height and stored gradient.
const elevation=(x,z)=>3000+x/8-z/16+x*z/1024;
const directory=116*204;
const soil=new Uint32Array(directory+36*33*33*2);
const resolution=(x,z)=>[4,16,32][(x+z+6)%3];
function terrain(kind){
 let at=directory;
 for(let j=-3;j<3;j++)for(let i=-3;i<3;i++){
  const n=resolution(i,j);
  soil[(j+24)*116+i+88]=64*at+n;
  for(let v=0;v<=n;v++)for(let u=0;u<=n;u++){
   const x=64*(i+u/n),z=64*(j+v/n);
   const y=kind==='summit'?4320:elevation(x,z);
   const span=kind==='road'?5:Math.min(63,Math.abs(x));
   const word=Math.round((y-1024)*512);
   soil[at++]=word+2097152*(span*32);
   soil[at++]=word+2097152*256; // road height and 25 cm berm crest
  }
 }
 d.queue.writeBuffer(pages,0,soil,0,at);
}
function bed(x,z){
 const step=64/resolution(Math.floor(x/64),Math.floor(z/64));
 const x0=Math.floor(x/step)*step,z0=Math.floor(z/step)*step;
 const corner=(x-x0)+(z-z0)>step?step:0;
 const u=x0+corner,v=z0+corner;
 let dx=1/8+v/1024;
 const dz=-1/16+u/1024;
 let y=elevation(u,v)+dx*(x-u)+dz*(z-v);
 const span=Math.abs(x);
 if(span<7.22){
  const slope=span<5.95?.14/.62:span<6.35?.25/.4:-.65/.87;
  const lip=span<6.35?(span-5.95)*slope:.25+(span-6.35)*slope;
  if(lip>.012*span){y+=lip-.012*span;dx+=Math.sign(x)*(slope-.012)}
 }
 return {y,dx,dz}
}
const U=GPUBufferUsage;
const buffer=(size,flags=0)=>d.createBuffer({size,usage:U.STORAGE|U.COPY_DST|flags});
const frame=new Float32Array(232);
const uniform=d.createBuffer({size:frame.byteLength,usage:U.UNIFORM|U.COPY_DST});
const pages=buffer(soil.byteLength);
// The first and last records are guards that a bad batch range would
// admit. Only one shrub in the selected range passes all three tests.
const old=new Float32Array([[0,-14],[1,-20],[0,15],[45,-6],[0,-158],[2,-30]]
 .flatMap(([x,z])=>[x,3000,z,.6,.25,.4,6,0]));
const tufts=buffer(old.byteLength),jobs=buffer(8);
d.queue.writeBuffer(tufts,0,old);
d.queue.writeBuffer(jobs,0,new Uint32Array([1,4]));
const capacity=32768,bytes=capacity*32;
const stems=buffer(bytes,U.COPY_SRC|U.VERTEX),cards=buffer(bytes,U.COPY_SRC|U.VERTEX);
// Indexed blade/flower draw, card draw, overflow and flower counters.
const initial=new Uint32Array([180,0,0,0,0,6,0,0,0,0,0]);
const header=initial.byteLength,args=buffer(header,U.COPY_SRC|U.INDIRECT);
const read=d.createBuffer({size:header+2*bytes,usage:U.COPY_DST|U.MAP_READ});
const inputs={0:uniform,44:pages,45:tufts,46:stems,47:cards,48:args,49:jobs};
const bind=(pip,ids,limit=capacity)=>d.createBindGroup({layout:pip.getBindGroupLayout(0),
 entries:ids.map(binding=>({binding,resource:{buffer:inputs[binding],
  ...((binding===46||binding===47)?{size:limit*32}:{})}}))});
const shrubs=bind(collect,[0,45,47,48,49]);
const roots=bind(sow,[0,44,46,47,48]),limited=bind(sow,[0,44,46,47,48],8);
async function run(quality,{x=0,oldPlants=false,overflow=false}={}){
 frame.set([x,3001,0,0,0,0,-1,.52,1,0,0,1.6,0,1,0,0],32);
 frame[166]=quality;
 d.queue.writeBuffer(uniform,0,frame);d.queue.writeBuffer(args,0,initial);
 const enc=d.createCommandEncoder(),pass=enc.beginComputePass();
 if(oldPlants){pass.setPipeline(collect);pass.setBindGroup(0,shrubs);pass.dispatchWorkgroups(1)}
 pass.setPipeline(sow);pass.setBindGroup(0,overflow?limited:roots);pass.dispatchWorkgroups(160,160);
 pass.end();
 enc.copyBufferToBuffer(args,0,read,0,header);
 enc.copyBufferToBuffer(stems,0,read,header,bytes);
 enc.copyBufferToBuffer(cards,0,read,header+bytes,bytes);
 d.queue.submit([enc.finish()]);
 await read.mapAsync(GPUMapMode.READ);
 const data=read.getMappedRange();
 const counts=new Uint32Array(data,0,initial.length).slice(),n=counts[1],m=counts[6];
 const rows=(offset,length)=>{
  const values=new Float32Array(data,offset,8*length);
  assert(values.every(Number.isFinite));
  // Atomic appends are unordered. Compare root identities, not slot order.
  return Array.from({length},(_,i)=>Array.from(values.subarray(8*i,8*i+8)))
   .sort((a,b)=>a[0]-b[0]||a[2]-b[2]||a[4]-b[4]||a[6]-b[6])
 };
 const result={stems:rows(header,n),cards:rows(header+bytes,m)};
 read.unmap();
 const blooms=result.stems.filter(a=>a[4]<0).length;
 assert.deepEqual(Array.from(counts),[180,n,0,0,0,6,m,0,0,overflow?counts[9]:0,blooms]);
 if(overflow){assert.equal(n,8);assert.equal(m,8);assert(counts[9]>0)}
 return result
}
function validate(field,horizon){
 let far=0,bank=0;
 // A flower shares its parent's footprint. Each shorter blade remains
 // inside its parent's 25 cm cell, including at the edge of the lens.
 const cells=new Map();
 for(const row of field.stems){
  const id=Math.floor(row[0]*4)+','+Math.floor(row[2]*4);
  if(!cells.has(id))cells.set(id,[]);
  cells.get(id).push(row)
 }
 const secondary=new Set();
 for(const rows of cells.values()){
  const plants=rows.filter(a=>a[4]>=0).sort((a,b)=>b[3]-a[3]);
  const flowers=rows.filter(a=>a[4]<0);
  assert(plants.length>0&&plants.length<=(horizon===27?2:5));
  assert(flowers.length<=1);
  const root=plants[0];
  for(const bloom of flowers){
   assert.deepEqual(bloom.slice(0,3),root.slice(0,3));
   assert.deepEqual(bloom.slice(5),root.slice(5));
   assert(Math.abs(bloom[4]+.01+root[4])<1e-6&&bloom[3]>root[3]);
  }
  for(const child of plants.slice(1)){
   assert(Math.abs(child[5]-.82*root[5])<1e-6&&child[3]<root[3]);
   secondary.add(child)
  }
 }
 if(horizon===43)assert(secondary.size>0,'No fine understory');
 for(const group of [field.stems,field.cards])for(const row of group){
  const [x,y,z,height,seed,dry,a,b]=row;
  if(group===field.cards&&a===6)continue;
  const blade=group===field.stems;
  const {y:base,dx,dz}=bed(x,z);
  const distance=Math.hypot(x,base-3001,z);
  assert(Math.abs(x)>=5.53,'Grass in driving corridor');
  assert(distance<=(blade?horizon:155)+.001,'Plant outside LOD reach');
  if(!secondary.has(row))assert(z<=1.1&&Math.abs(x)<(-z+1.1)*.52*1.6+1.101,'Plant outside lens');
  assert(height>0&&seed>=(blade?-1.01:0)&&seed<=1&&dry>=0&&dry<=1);
  if(blade){
   if(Math.abs(x)>6.15&&Math.abs(x)<6.50)bank++;
   assert(Math.abs(dx-a)<.0001&&Math.abs(dz-b)<.0001,'Wrong terrain gradient');
  }else{
   if(distance>90)far++;
   assert(a===7||a>9&&a<10,'Unknown plant type')
  }
  const sink=blade?.032:a===7?.028:.038+.031*(dx*dx+dz*dz);
  assert(Math.abs(y+sink-base)<.0015,'Root detached from terrain');
 }
 assert(field.stems.length>200&&bank>0&&far>20,'Missing near, bank or distant cover')
}
try{
 terrain('slope');
 const light=await run(1),dense=await run(2,{oldPlants:true});
 validate(light,27);validate(dense,43);
 assert.deepEqual(dense.cards.filter(a=>a[6]===6),[Array.from(old.slice(8,16))]);
 assert(dense.stems.length>light.stems.length*1.5);
 const blooms=dense.stems.filter(a=>a[4]<0).length;
 assert(blooms>0,'No flower geometry in the dense meadow');
 const key=a=>a[0]+','+a[2]+','+(a[4]<0);
 const byRoot=new Map(dense.stems.map(a=>[key(a),a]));
 assert.equal(byRoot.size,dense.stems.length);
 for(const a of light.stems)assert.deepEqual(byRoot.get(key(a)),a);
 const shifted=await run(2,{x:2.25});
 let overlap=0;
 for(const a of shifted.stems)if(byRoot.has(key(a))){assert.deepEqual(byRoot.get(key(a)),a);overlap++}
 assert(overlap>dense.stems.length*.70);
 assert.deepEqual(await run(2,{oldPlants:true}),dense,'Reseeding on camera return');
 await run(2,{overflow:true});
 for(const kind of ['road','summit']){
  terrain(kind);assert.deepEqual(await run(2),{stems:[],cards:[]},kind)
 }
 console.log('Meadow passed. Normal / dense roots',light.stems.length,dense.stems.length,
  'blooms',blooms,'cards',dense.cards.length,'shared after camera shift',overlap);
}finally{d.destroy()}
