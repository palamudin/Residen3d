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
// Run the shipping compute kernels and evaluate the actual flower geometry
// at every vertex of a few instances. The probes never enter the game.
const main=source('main.wgsl'),meadow=source('meadow.wgsl');
const code=main.split('// ATMOSPHERE')[0]+source('clouds.wgsl').match(/const PI=[^;]+;/)[0]+
 '\n'+main.match(/struct Inst\s*\{[^}]+\}/)[0]+'\n'+meadow.split('@vertex fn botanyVS')[0]+`
@group(0) @binding(51) var<storage,read_write> probe:array<vec4f>;
@compute @workgroup_size(84)
fn inspectFlower(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) i:u32){
 if(g.x>=atomicLoad(&ranges[6])){return;}
 let root=botany[g.x];
 if(root.b.x>=0.){return;}
 let v=i%7u;
 let out=bloom(Inst(root.a,root.b),i/7u,v,f32(v/2u)/3.);
 probe[84u*g.x+i]=vec4f(out.pos,1.);
}`;
const module=d.createShaderModule({code});
for(const m of (await module.getCompilationInfo()).messages)assert.notEqual(m.type,'error',m.lineNum+' '+m.message);
const pipeline=entryPoint=>d.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint}});
const [sow,collect,inspect,turn,resident]=await Promise.all(
 ['sow','collectSprigs','inspectFlower','turnNursery','sowResident'].map(pipeline));

// Moving two metres crosses a dispatch boundary. A 24x24 workgroup crop
// covers the near field at every tier without drawing the full mountain.
const side=24,eye=10,header=116*204;
const nAt=(a,b)=>[4,16,32][(a+b+6)%3];
const elevation=(x,z)=>3000+x/8-z/16+x*z/1024;
const soil=new Uint32Array(header+4*33*33*2);
function terrain(kind='slope'){
 let at=header;
 for(let j=-1;j<=0;j++)for(let i=-1;i<=0;i++){
  const n=nAt(i,j);
  soil[(j+24)*116+i+88]=64*at+n;
  for(let v=0;v<=n;v++)for(let u=0;u<=n;u++){
   const x=64*(i+u/n),z=64*(j+v/n);
   const y=kind==='summit'?4320:kind==='cliff'?3000+2*x:elevation(x,z);
   const span=kind==='road'?5:kind==='cliff'?10:Math.min(63,Math.abs(x));
   const word=Math.round((y-1024)*512);
   soil[at++]=word+2097152*(span*32);
   soil[at++]=word+2097152*256;
  }
 }
 d.queue.writeBuffer(pages,0,soil,0,at);
}
// Independent triangular interpolation with a 25 cm roadside berm.
function bed(x,z){
 const q=64/nAt(Math.floor(x/64),Math.floor(z/64));
 const x0=Math.floor(x/q)*q,z0=Math.floor(z/q)*q;
 const edge=(x-x0)+(z-z0)>q?q:0;
 const u=x0+edge,v=z0+edge;
 const y=elevation(u,v)+(1/8+v/1024)*(x-u)+(u/1024-1/16)*(z-v);
 const span=Math.abs(x);
 if(span>=7.22)return y;
 const lip=span<5.95?.14*(span-5.95)/.62:span<6.35?.25*(span-5.95)/.4:.25-.65*(span-6.35)/.87;
 return y+Math.max(0,lip-.012*span)
}
// Use the real encoder. The first tree straddles four bins. The smallest
// test stone sits between the centres of four 25 cm growth samples.
const treeRootPages=new Function('terrainWorker',['route','dem','world'].map(n=>source(n+'.js')).join('\n')+';return treeRootPages')(true);
const trees=[[8,-8],[16,-16],[7,-17]],rocks=[[12,-8,.61],[10,-4,.17],[16,-12,1.26]];
const treeBuf=new Float32Array(trees.flatMap(([x,z])=>[x,3000,z,18,.5,.2,1,.44]));
const index=treeRootPages([{buf:treeBuf}],rocks.flat());
const U=GPUBufferUsage;
const buffer=(size,flags=0)=>d.createBuffer({size,usage:U.STORAGE|U.COPY_DST|flags});
const frame=new Float32Array(232);
const uniform=d.createBuffer({size:frame.byteLength,usage:U.UNIFORM|U.COPY_DST});
const pages=buffer(soil.byteLength),influence=buffer(index.byteLength);
// The first and last records are outside the batch. Two other visible
// woody plants are excluded by competition and rock. One of each type survives.
const woodland=new Float32Array([[11,-14],[9,-20],[14,-20],[8,-8],[12,-8],[10,15],[45,-6],[0,-158],[10,-30]]
 .flatMap(([x,z],i)=>[x,bed(x,z),z,.6,.25,.4,i===2?8:6,0]));
const shrubs=buffer(woodland.byteLength),jobs=buffer(8);
d.queue.writeBuffer(shrubs,0,woodland);
d.queue.writeBuffer(jobs,0,new Uint32Array([1,7]));
const bladeBytes=16*1048576,plantBytes=32*16384,probeCount=16,probeBytes=probeCount*84*16;
const blades=buffer(bladeBytes,U.COPY_SRC|U.VERTEX),plants=buffer(plantBytes,U.COPY_SRC|U.VERTEX);
const probe=buffer(probeBytes,U.COPY_SRC);
const initial=new Uint32Array([15,0,0,0,0,180,0,0,0,0,0,0,0,0,0,0]);
const packet=initial.byteLength,args=buffer(packet,U.COPY_SRC|U.INDIRECT);
const stateOffset=packet+bladeBytes+plantBytes+probeBytes;
const guard=new Uint32Array(64).fill(0xdecafbad);
const read=d.createBuffer({size:stateOffset+8+guard.byteLength,usage:U.COPY_DST|U.MAP_READ});
const inputs={0:uniform,44:pages,45:shrubs,46:blades,47:plants,48:args,49:jobs,50:influence,51:probe};
const bind=(pip,ids,limit=false)=>d.createBindGroup({layout:pip.getBindGroupLayout(0),
 entries:ids.map(binding=>({binding,resource:{buffer:inputs[binding],
  ...(limit&&binding===46?{size:7*16}:limit&&binding===47?{size:3*32}:{})}}))});
const sowBindings=[0,44,46,47,48,50];
const woody=bind(collect,[0,45,47,48,49,50]),check=bind(inspect,[0,47,48,51]);
const full=bind(sow,sowBindings),limited=bind(sow,sowBindings,true);
// Each mode gets a fresh world directory. Bind only the two banks,
// leaving a readback canary outside the storage binding.
function nursery(records){
 const bytes=2*records*16;
 const roots=buffer(bytes+guard.byteLength,U.COPY_SRC);
 const plots=buffer(side*side*64*8),state=buffer(8,U.COPY_SRC);
 d.queue.writeBuffer(roots,bytes,guard);
 const group=(pipe,ids)=>d.createBindGroup({layout:pipe.getBindGroupLayout(0),
  entries:ids.map(binding=>({binding,resource:binding===52?{buffer:roots,size:bytes}:
   {buffer:binding===53?plots:binding===54?state:inputs[binding]}}))});
 return {turn:group(turn,[52,54]),sow:group(resident,[...sowBindings,52,53,54]),
  state,roots,bytes,destroy(){roots.destroy();plots.destroy();state.destroy()}}
}
function checkFlower(data,root){
 assert(data.every(Number.isFinite));
 const stem=4*4*7,tip=stem+4*6;
 assert(Math.abs(data[tip+1]-root[1]-root[3])<.001,'Stalk height differs from plant record');
 for(let j=0;j<3;j++)assert(Math.abs((data[stem+j]+data[stem+4+j])*.5-root[j])<.001,'Detached stalk');
 const petals=[];
 for(let k=6;k<12;k++){
  const p=4*(k*7+6);
  const radius=Math.hypot(data[p]-data[tip],data[p+1]-data[tip+1],data[p+2]-data[tip+2]);
  assert(radius>.012&&radius<.06,'Degenerate flower');
  for(const q of petals)assert(Math.hypot(data[p]-data[q],data[p+1]-data[q+1],data[p+2]-data[q+2])>.01,'Coincident petals');
  petals.push(p)
 }
}
async function run(tier,{x=eye,y=3002,wood=false,overflow=false,geometry=false,cache=null}={}){
 frame.set([x,y,0,0,0,0,-1,.52,1,0,0,1.6,0,1,0,0],32);
 frame[166]=tier;
 d.queue.writeBuffer(uniform,0,frame);d.queue.writeBuffer(args,0,initial);
 const enc=d.createCommandEncoder(),pass=enc.beginComputePass();
 if(wood){pass.setPipeline(collect);pass.setBindGroup(0,woody);pass.dispatchWorkgroups(1)}
 if(cache){
  pass.setPipeline(turn);pass.setBindGroup(0,cache.turn);pass.dispatchWorkgroups(1);
  pass.setPipeline(resident);pass.setBindGroup(0,cache.sow)
 }else{
  pass.setPipeline(sow);pass.setBindGroup(0,overflow?limited:full)
 }
 pass.dispatchWorkgroups(side,side);
 if(geometry){pass.setPipeline(inspect);pass.setBindGroup(0,check);pass.dispatchWorkgroups(probeCount)}
 pass.end();
 enc.copyBufferToBuffer(args,0,read,0,packet);
 enc.copyBufferToBuffer(blades,0,read,packet,bladeBytes);
 enc.copyBufferToBuffer(plants,0,read,packet+bladeBytes,plantBytes);
 if(geometry)enc.copyBufferToBuffer(probe,0,read,packet+bladeBytes+plantBytes,probeBytes);
 if(cache){
  enc.copyBufferToBuffer(cache.state,0,read,stateOffset,8);
  enc.copyBufferToBuffer(cache.roots,cache.bytes,read,stateOffset+8,guard.byteLength)
 }
 d.queue.submit([enc.finish()]);
 await read.mapAsync(GPUMapMode.READ);
 try{
  const data=read.getMappedRange(),head=new Uint32Array(data,0,12),n=head[1],m=head[6];
  assert.deepEqual([...head],[15,n,0,0,0,180,m,0,0,0,overflow?head[10]:0,head[11]]);
  const [built,hits,roots,uncached]=new Uint32Array(data,48,4);
  const [used,epoch]=new Uint32Array(data,stateOffset,2);
  if(cache){
   assert.deepEqual(new Uint32Array(data,stateOffset+8,guard.length),guard,'Write past the nursery');
   assert(built+hits<=side*side*64&&uncached<=built);
  }else assert.deepEqual([built,hits,roots,uncached],[0,0,0,0]);
  assert(n*16<=bladeBytes&&m*32<=plantBytes);
  const raw=new Float32Array(data,packet,n*4).slice(),bits=new Uint32Array(raw.buffer);
  const stems=[],flowers=[];
  let tested=0;
  for(let j=0;j<m;j++){
   const a=new Float32Array(data,packet+bladeBytes+32*j,8).slice();
   assert(a.every(Number.isFinite));
   if(a[4]<0){
    assert(a[6]===7&&a[3]>0&&a[5]>=0&&a[5]<=1);
    assert(Math.abs(a[1]+.019-bed(a[0],a[2]))<.0015);
    if(geometry&&j<probeCount){
     checkFlower(new Float32Array(data,packet+bladeBytes+plantBytes+j*84*16,84*4),a);tested++
    }
    flowers.push(a)
   }else stems.push(a)
  }
  if(geometry)assert(tested>0);
  assert.equal(flowers.length,head[11]);
  const compare=(a,b)=>a[0]-b[0]||a[2]-b[2];
  if(wood)assert.deepEqual(stems.sort(compare),[woodland.slice(8,16),woodland.slice(16,24)]);
  else assert.equal(stems.length,0);
  flowers.sort(compare);
  for(let i=1;i<flowers.length;i++)assert(compare(flowers[i-1],flowers[i])!==0);
  // Only instance order depends on atomic scheduling. Sort references
  // to verify the exact position, elevation and packed traits on replay.
  const order=new Uint32Array(n);
  for(let i=0;i<n;i++)order[i]=i*4;
  order.sort((a,b)=>raw[a]-raw[b]||raw[a+2]-raw[b+2]);
  return {n,m,raw,bits,order,flowers,dropped:head[10],stats:{built,hits,roots,uncached,used,epoch}}
 }finally{read.unmap()}
}
function validate({raw,bits,order,flowers},blocked){
 let bank=0,near=0,previous=-1;
 const subcells=new Map();
 function exclusion(x,z){
  for(const [u,v] of trees)assert((x-u)**2+(z-v)**2>.125*2.95**2,'Growth on tree roots');
  for(const [u,v,r] of rocks)assert((x-u)**2+(z-v)**2>.58*r*r,'Growth on a rock')
 }
 for(const i of order){
  const x=raw[i],y=raw[i+1],z=raw[i+2];
  assert((bits[i+3]&255)>0);
  if(previous>=0)assert(x!==raw[previous]||z!==raw[previous+2],'Duplicate blade root');
  previous=i;
  assert(Math.abs(x)>=5.48&&z<1.4&&Math.abs(x-eye)<(-z+1.5)*.52*1.6+1.5,'Outside verge or camera');
  assert(Math.abs(y+.016-bed(x,z))<.0015,'Blade detached from triangle');
  if(blocked)exclusion(x,z);
  if(Math.abs(x)>6.1&&Math.abs(x)<6.5)bank++;
  if(z> -8){
   near++;
   const cell=512*Math.floor(x*4)+Math.floor(z*4);
   const quadrant=(Math.floor(x*16)&3)+4*(Math.floor(z*16)&3);
   const record=subcells.get(cell)??{mask:0,n:0};
   record.mask|=1<<quadrant;record.n++;subcells.set(cell,record)
  }
 }
 for(const [x,,z] of flowers){
  assert(Math.abs(x)>=5.56);
  if(blocked)exclusion(x,z)
 }
 let rich=0,filled=0;
 for(const {mask,n} of subcells.values())if(n>=32){
  rich++;for(let b=0;b<16;b++)filled+=mask>>b&1
 }
 assert(rich>50&&filled>rich*13,'Roots concentrate on lines or repeated clump centres');
 assert(near>10000&&bank>100&&flowers.length>40,'Missing understory, verge or flowers')
}
function overlap(a,b){
 let n=0,i=0,j=0;
 while(i<a.n&&j<b.n){
  const x=a.order[i],y=b.order[j],cmp=a.raw[x]-b.raw[y]||a.raw[x+2]-b.raw[y+2];
  if(cmp===0){
   assert(a.bits[x+1]===b.bits[y+1]&&a.bits[x+3]===b.bits[y+3],'Root changed appearance');
   n++
  }
  if(cmp<=0)i++;
  if(cmp>=0)j++
 }
 return n
}
// Ignore atomic append order only. Compare all four words including
// the unmodified packed trait bits, plus the full sorted flower records.
function identical(reference,actual,label){
 assert.equal(actual.n,reference.n,label+' blade count');
 assert.equal(actual.m,reference.m,label+' plant count');
 assert.deepEqual(actual.flowers,reference.flowers,label+' flowers');
 for(let i=0;i<reference.n;i++){
  const a=reference.order[i],b=actual.order[i];
  for(let j=0;j<4;j++)if(reference.bits[a+j]!==actual.bits[b+j])
   assert.fail(label+' differs at blade '+i+' word '+j)
 }
 return actual.stats
}
async function residency(home,shifted){
 const wide=nursery(1048576);
 const step=await run(3,{x:eye+.25});
 const sample=async(cache,x,reference,label)=>identical(reference,await run(3,{cache,x}),label);
 try{
  const cold=await sample(wide,eye,home,'cold');
  assert(cold.built>0&&cold.roots>=home.n&&cold.epoch===1&&!cold.hits&&!cold.uncached);
  // Force a real second GPU dispatch. The application normally skips
  // this one entirely when parked, hiding any cache hit bugs.
  const parked=await sample(wide,eye,home,'parked');
  assert.deepEqual(parked,{...cold,built:0,hits:cold.built,roots:0});
  const small=await sample(wide,eye+.25,step,'25 cm');
  const moved=await sample(wide,eye+2.25,shifted,'2.25 m');
  for(const s of [small,moved]){
   assert(s.hits>0&&s.built>0&&s.roots>0&&s.roots<cold.roots&&!s.uncached)
  }
  const back=await sample(wide,eye,home,'return');
  assert(back.hits>0&&!back.uncached);
  // The directory wraps once every side*2 metres. This translation
  // crosses x=0 and aliases the exact same slots for disjoint plots.
  const otherX=eye-side*2;
  const other=await run(3,{x:otherX});
  assert(other.n>0&&other.flowers.length>0);
  const wrapped=await sample(wide,otherX,other,'directory wrap');
  assert(wrapped.built>0&&wrapped.hits===0);
  const restore=await sample(wide,eye,home,'after directory wrap');
  assert(restore.built>0);
  console.table({cold,parked,small,moved,back,wrapped,restore})
 }finally{wide.destroy()}
 // A tiny bank forces turnover before every subsequent dispatch.
 // Allocation order may vary. The visible output must stay identical
 // even when the plot cannot be stored or its bank has been recycled.
 const tiny=nursery(4096);
 try{
  const tour=[[eye,home],[eye,home],[eye+.25,step],[eye+2.25,shifted],[eye,home]];
  for(const [i,[x,reference]] of tour.entries()){
   const s=await sample(tiny,x,reference,'bank turnover '+i);
   assert.equal(s.epoch,i+1);
   assert(s.used>4096&&s.uncached>0&&s.uncached<s.built);
   if(i===1)assert(s.hits>0,'Previous generation unreadable')
  }
 }finally{tiny.destroy()}
}
try{
 terrain();
 const open=await run(3);
 validate(open,false);
 // Ensure every obstacle actually intersects a populated patch, including
 // the small rock between four samples, before asserting a clean interior.
 for(const [x,z,r=.9] of [...trees,...rocks]){
  assert(open.order.some(i=>(open.raw[i]-x)**2+(open.raw[i+2]-z)**2<.58*r*r),
   'Obstacle on empty ground at '+[x,z])
 }
 d.queue.writeBuffer(influence,0,index);
 let last;
 const counts=[];
 for(let tier=0;tier<=3;tier++){
  const field=await run(tier,{wood:true,geometry:tier===3});
  if(last){
   assert(field.n>last.n);
   assert.equal(overlap(last,field),last.n,'A new quality tier reseeded a blade')
  }
  counts.push(field.n);last=field
 }
 validate(last,true);
 assert(last.n<open.n*.96,'Root and stone map did not suppress enough growth');
 const shifted=await run(3,{x:eye+2.25});
 const shared=overlap(last,shifted);
 assert(shared>last.n*.64,'Camera motion reseeded the meadow');
 const returned=await run(3);
 assert.equal(overlap(last,returned),last.n);assert.equal(last.n,returned.n);
 assert.deepEqual(last.flowers,returned.flowers);
 await residency(returned,shifted);
 const limited=await run(3,{overflow:true});
 assert.equal(limited.n,7);assert.equal(limited.m,3);
 assert.equal(limited.dropped,returned.n+returned.m-10);
 for(const [kind,y] of [['road',3002],['summit',4322],['cliff',3022]]){
  terrain(kind);
  const result=await run(3,{y});
  assert.equal(result.n+result.m,0,kind)
 }
 console.log({open:open.n,counts,flowers:last.flowers.length,shared,overflow:limited.dropped})
}finally{d.destroy()}
