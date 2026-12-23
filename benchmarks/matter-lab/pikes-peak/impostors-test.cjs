// Run with node impostors-test.cjs. Optionally supply the base-level
// WebGPU albedo/coverage capture as tightly packed RGBA8 for the pixel test.
const fs=require('node:fs'),assert=require('node:assert/strict');
const code=fs.readFileSync(__dirname+'/source/impostors.js','utf8');
const {crownViews,makeCrownAtlas}=new Function('GPUTextureUsage','GPUBufferUsage',
 code+';return {crownViews,makeCrownAtlas}')({TEXTURE_BINDING:1,RENDER_ATTACHMENT:2},{UNIFORM:1,COPY_DST:2});
const table=crownViews(),seen=new Set;
let j=0;
for(const [ring,n] of [16,12,8,3,1].entries()){
 for(const sign of ring===0?[1]:[1,-1]){
  for(let i=0;i<n;i++){
   const [c,s,u,v]=table.slice(j*4,j*4+4);
   const point=[u*s,v,u*c];
   assert(Math.abs(Math.hypot(...point)-1)<1e-6);
   assert(Math.abs(v-Math.sin(sign*ring*Math.PI/8))<1e-6);
   assert(Math.abs(s-Math.sin(i*2*Math.PI/n))<1e-6);
   seen.add(point.map(x=>Math.round(1024*x)).join('/'));
   j++;
  }
 }
}
assert.equal(seen.size,64);
async function verify(small){
 const textures=[],draws=[],bindings=[];
 let packets=0,destroyed=0;
 const renderer={
  createTexture(descriptor){textures.push(descriptor);return {createView:o=>({o}),destroy(){destroyed++}}},
  createBuffer(){return {destroy(){destroyed++}}},
  createRenderPipelineAsync(){return {getBindGroupLayout(){return {}}}},
  createCommandEncoder(){return {finish(){return {}},beginRenderPass(){return {
   setPipeline(){},setBindGroup(){},draw(...args){draws.push(args)},end(){}
  }}}},
  createBindGroup(){return {}},
  queue:{writeBuffer(b,i,bytes){assert.deepEqual(bytes,table)},submit(){packets++}}
 };
 const atlas=await makeCrownAtlas(renderer,{},bindings,small);
 await atlas.bake([]);
 assert.equal(packets,1);assert.equal(destroyed,2);
 assert.deepEqual(draws,[[6144,1024],[3],[3],[3],[3]]);
 assert(bindings[29]&&bindings[30]);
 for(const t of textures.slice(0,2)){
  assert.deepEqual(t.size,small?[2048,3584]:[3584,6144]);
  assert.equal(t.mipLevelCount,5);
  for(let k=0;k<t.mipLevelCount;k++)assert(t.size.every(n=>(n>>k)%32===0));
 }
}
async function check(){
 await verify(false);await verify(true);
 console.log('64 unique views, both poles, all 16 variants and 5 aligned mip levels passed.');
 if(!process.argv[2])return;
 const buf=fs.readFileSync(process.argv[2]);
 const [w,h]=buf.length===2048*3584*4?[64,112]:[112,192];
 assert.equal(buf.length,w*h*4096);
 let lo=w*h,hi=0;
 const tiles=new Set();
 for(let j=0;j<1024;j++){
  const tile=Buffer.allocUnsafe(w*h*4);
  let n=0;
  for(let y=0;y<h;y++){
   const k=4*w*((j>>5)*h*32+y*32+(j%32));
   buf.copy(tile,y*w*4,k,k+w*4)
  }
  for(let i=3;i<tile.length;i+=4)n+=+(tile[i]>0);
  assert(n>150&&n<w*h);
  tiles.add(tile.toString('latin1'));
  lo=Math.min(n,lo);hi=Math.max(n,hi)
 }
 assert.equal(tiles.size,1024);
 console.log(tiles.size,'distinct populated captures, coverage range',lo,hi)
}
check().catch(e=>{console.error(e);process.exitCode=1});
