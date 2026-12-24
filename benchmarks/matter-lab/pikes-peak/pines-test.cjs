// Deterministic coverage and residency checks. Run with node pines-test.cjs.
const fs=require('node:fs'),assert=require('node:assert/strict');
const src=fs.readFileSync(__dirname+'/source/pines.js','utf8');
const {pineRecipes,pineNeedles,makePines,pineClusters,pineBatchSize,pineRows,pineReach,pineRanges}=new Function('GPUBufferUsage','GPUTextureUsage',
 src+';return {pineRecipes,pineNeedles,makePines,pineClusters,pineBatchSize,pineRows,pineReach,pineRanges}')({STORAGE:1,VERTEX:2,COPY_DST:4,INDEX:8},{TEXTURE_BINDING:1,COPY_DST:2});
async function check(){
 const {maxCount,parts}=pineRecipes();
 assert.deepEqual(parts,pineRecipes().parts);
 assert(parts.every(Number.isFinite));
 assert(maxCount<=1024&&maxCount>500);
 const skins=new Set();
 for(let i=0;i<16;i++){
  const data=parts.subarray(i*1024*12,(i+1)*1024*12);
  let count=0;
  for(let j=0;j<1024;j++)if(data[j*12+3]>0)count++;
  assert(count>400&&count<=maxCount);
  skins.add(data[12*5+4])
 }
 assert.equal(skins.size,16);
 const frustumSource=fs.readFileSync(__dirname+'/source/frustum.js','utf8');
 const makeFrustum=new Function(frustumSource+';return createResidentTreeFrustum')();
 const frustum=await makeFrustum(Buffer.from(fs.readFileSync(__dirname+'/source/sim.b64','utf8'),'base64'));
 assert.throws(()=>frustum.classifySphere({}),/not set/);
 const identity={elements:Float32Array.from({length:16},(_,i)=>+(i%5===0))};
 frustum.setFromProjectionMatrix(identity,false);
 const sphere=(x,y,z,radius)=>({center:{x,y,z},radius});
 assert.equal(frustum.classifySphere(sphere(0,0,.5,.1)),0);
 assert.equal(frustum.classifySphere(sphere(2,0,.5,.3)),-1);
 for(let i=0;i<800;i++){
  const x=Math.cos(23*i)*1.4,y=Math.sin(11*i)*1.5,z=.5+.95*Math.sin(i);
  const parent=sphere(x,y,z,.38),mask=frustum.classifySphere(parent);
  assert.equal(mask!==-1,frustum.intersectsSphere(parent));
  const child=sphere(x+.15,y-.13,z+.16,.09);
  const accepted=mask===0||mask>0&&frustum.classifySphere(child,mask)!==-1;
  assert.equal(accepted,frustum.intersectsSphere(child))
 }
 const needle=pineNeedles();
 assert.deepEqual(needle,pineNeedles());
 for(let layer=0;layer<8;layer++){
   const alpha=needle.subarray(layer*256*128*4,(layer+1)*256*128*4).filter((_,i)=>i%4===3);
   assert(alpha.some(x=>x===0)&&alpha.some(x=>x===255))
 }
 const {packed,shape}=pineClusters({maxCount,parts});
 assert(packed.every(Number.isFinite));
 const visibility=[];
 for(let variant=0;variant<16;variant++){
  let active=0;
  for(const block of shape[variant]){
   for(let k=0;k<pineBatchSize;k++){
    const i=(block.base+k)*16;
    if(!packed[i+3])continue;
    active++;
    visibility.push(packed[i+14]);
    // Conservatively bound the entire expanded proxy, in the widest
    // tree pose and under the maximum possible sway.
    for(const u of [i,i+4]){
     const horiz=1.18*Math.hypot(packed[u],packed[u+2]);
     const pad=1.45*packed[i+3]+.003;
     assert(Math.hypot(horiz,packed[u+1]-block.mid)+pad<block.r+1e-6);
     assert(Math.hypot(horiz,packed[u+1]-.48)+pad<.64)
    }
   }
  }
  const base=1024*12*variant;
  let original=0;
  for(let j=0;j<1024;j++)if(parts[base+12*j+3])original++;
  assert.equal(active,original)
 }
 assert(Math.min(...visibility)<.5&&Math.max(...visibility)>.98);
 let bound,uploaded,poses,index,mips=0,draws=0,regathers=0;
 const d={
  createRenderPipelineAsync:async()=>({getBindGroupLayout:()=>1}),
  createBuffer:b=>({...b,destroy(){}}),
  createBindGroup:g=>(bound=g),
  createTexture:()=>({createView:()=>1}),
  queue:{
   writeBuffer:(buf,off,data,start,n)=>{
    if(buf.usage&2)uploaded=data.slice(start,start+n);
    if(buf.usage&8)index=data.slice();
    if(buf.usage&1&&n){poses=data.slice(start,start+n);regathers++}
   },
   writeTexture:({mipLevel},data,layout,[w,h,z])=>{
    assert.equal(mipLevel,mips++);assert.equal(w*h*z,data.length/4);assert.equal(layout.bytesPerRow,w*4)
   }
  }
 };
 const row=x=>[x,2,3,11,.47,.82,1,.32];
 const group=(xs,dist,station)=>({x:128,z:128,buf:new Float32Array(xs.flatMap(row)),
  roadDistance:new Float32Array(dist??xs.map(()=>7)),roadStation:new Float32Array(station??xs)});
 // Two terrain cells share the same stretch. Rank by side across the
 // splice. A fifth stem, distant stand and out-of-bounds point stay in
 // the impostor stream and never exceed the near tree allocation.
 const east=group([1,2,3,4,5,6],[11,10,9,8,-11,-10],[77,78,79,80,80,80]);
 const west=group([7,8,9,10,11,12,13,14],[7,12,-9,-8,-7,31,7,7],[81,81,80,80,80,77,84,-1]);
 const seeds=[0,.2499999,.25,.49,.5,.74,.75,.99999994];
 seeds.forEach((v,i)=>west.buf[i*8+7]=v);
 const words=cell=>Array.from(cell.buf.filter((_,i)=>i%8===7));
 const ranks=cell=>words(cell).map(Math.floor);
 const selected=pineRows([east,west]);
 assert.equal(selected.reduce((sum,t)=>sum+t.buf.length/8,0),9);
 assert.deepEqual(ranks(east),[0,4,3,2,0,4]);
 assert.deepEqual(ranks(west),[1,0,3,2,1,0,1,0]);
 assert.deepEqual(words(west).map(v=>Math.floor(v%1*4)),seeds.map(v=>Math.floor(v*4)));
 const encoded=west.buf.slice();
 pineRows([west,east]);
 assert.deepEqual(west.buf,encoded);
 for(let i=0;i<1024;i++){
  const seed=i/1024;
  assert.equal(pineReach(seed),0);
  assert(pineReach(seed+1)>pineReach(seed+2));
  assert((pineReach(seed+4)-.245)*pineRanges[3]>72);
  assert(pineReach(seed+1)<=1);
 }
 const groups=[group([9,25,44,66,180])];
 const inputs=Array.from({length:58},(_,i)=>({id:i}));
 const p=await makePines(d,{},inputs,groups);
 assert.deepEqual(p.resources.map(r=>r.binding),[26,27]);
 assert.equal(mips,8);
 assert.equal(new Set(index).size,pineBatchSize*4);
 assert.equal(index.length,pineBatchSize*6);
 const pass={setPipeline(){},setBindGroup(){},setVertexBuffer(){},setIndexBuffer(buf,type){assert.equal(type,'uint16')},
  drawIndexed(m,n){
   draws++;assert.equal(m,6*pineBatchSize);assert.equal(n*pineBatchSize,p.parts);
   assert.equal(n,uploaded.length/2)
  }
 };
 function test(range,x,expected,fr,angle=.445){
  const prev=draws;
  assert.equal(p.draw(pass,[x,0,3],range,fr,angle),+!!expected.length);
  assert.equal(draws-prev,+!!expected.length);
  assert.equal(p.submitted,expected.length);
  if(!expected.length){assert.equal(p.parts,0);return}
  const seen=new Set(),weights=new Float32Array(uploaded.buffer);
  for(let i=0;i<uploaded.length;i+=2){
   const tree=uploaded[i]>>>16,id=uploaded[i]&65535;
   assert(id>=5*1024&&id<6*1024&&id%pineBatchSize===0);
   assert(weights[i+1]>0&&weights[i+1]<=1);
   seen.add(poses[tree*12]);
  }
  assert.deepEqual(seen,new Set(expected))
 }
 test(0,0,[]);test(22,0,[9]);
 assert.equal(p.parts,pineBatchSize*shape[5].length);
 inputs[6]={shadow:8192};inputs[12]={sky:4096};inputs[28]={moving:512};
 p.link();
 for(const id of [1,6,12,28,56])assert.equal(bound.entries.find(e=>e.binding===id).resource,inputs[id]);
 test(22,5,[9,25]);assert.equal(regathers,1);
 test(42,0,[9,25]);test(42,5,[9,25,44]);
 test(72,0,[9,25,44,66]);
 const reduced=p.parts;
 assert(reduced<4*maxCount);
 test(72,0,[9,25,44,66],null,.23);
 assert(p.parts>reduced);
 test(72,0,[25],{intersectsSphere:t=>t.center.x===25});
 const full=p.parts;
 test(72,0,[25],{intersectsSphere:t=>t.center.x===25&&t.center.y<8});
 assert(p.parts<full);
 test(22,180,[180]);test(72,2000,[]);
 // Traverse the blend in both directions. Probe the first silhouette
 // group's submitted opacity to detect any distance or cache pop.
 const range=pineRanges[3],far=range*pineReach(groups[0].buf[7]),seen=[];
 const onlyFirst={intersectsSphere:t=>t.center.x===9};
 // The two spare bits select child shoots, leaving the parent recipe
 // and transform intact. Crossing the atlas transition is unchanged.
 p.draw(pass,[0,0,3],range,onlyFirst);
 const normalBatch=uploaded.slice();
 assert.equal(p.draw(pass,[0,0,3],range,onlyFirst,.445,true),1);
 const own=new Set(),child=new Set();
 for(let j=0;j<uploaded.length;j+=2){
  const key=uploaded[j],arm=key>>>14&3;
  assert.equal(key>>>16,0);
  if(!arm)own.add(key);
  else{
   assert(own.has(key&16383));
   child.add(arm)
  }
 }
 assert.equal(own.size,normalBatch.length/2);
 assert.deepEqual(child,new Set([1,2,3]));
 p.draw(pass,[0,0,3],range,onlyFirst);
 assert.deepEqual(uploaded,normalBatch);
 p.draw(pass,[9-far+6,0,3],range,onlyFirst,.445,true);
 assert(uploaded.length);
 for(let j=0;j<uploaded.length;j+=2)assert.equal(uploaded[j]&49152,0);
 assert.equal(regathers,1);
 function fadeAt(distance){
  const n=p.draw(pass,[9-distance,0,3],range,onlyFirst);
  return n?new Float32Array(uploaded.buffer)[1]:0
 }
 for(let i=0;i<=200;i++){
  const dist=far-44+i*.25,alpha=fadeAt(dist);
  if(i){assert(alpha<=seen[i-1]);assert(seen[i-1]-alpha<.011)}
  seen.push(alpha);
 }
 assert.equal(seen[0],1);assert.equal(seen[200],0);
 for(let i=200;i>=0;i--)assert.equal(fadeAt(far-44+i*.25),seen[i]);
 // The first tree has a root at y=2 and a tip at y=13. Rising directly
 // above its tip must traverse the same fade as horizontal motion, even
 // though the drone never forces a new XZ gather.
 const verticalFade=y=>p.draw(pass,[9,y,3],range,onlyFirst,.445,false,true)?
   new Float32Array(uploaded.buffer)[1]:0;
 for(let i=0;i<=200;i++)assert.equal(verticalFade(13+far-44+i*.25),seen[i]);
 assert.equal(verticalFade(1300),0);
 assert.equal(verticalFade(8),1);
 assert.equal(p.draw(pass,[9,1300,3],range,onlyFirst),1);
 console.log('16 variants, 4 rows per side across tiles, 8 needle mips, indexed bounds, exposure, bidirectional fade, frustum and shadow rebind passed.')
}
check().catch(e=>{console.error(e);process.exitCode=1})
