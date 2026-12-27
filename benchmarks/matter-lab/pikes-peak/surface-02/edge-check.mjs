import {create,globals} from 'webgpu';
import fs from 'node:fs';import assert from 'node:assert/strict';
Object.assign(globalThis,globals);
const native=create(['backend=vulkan']);const adapter=await native.requestAdapter();assert(adapter);
const d=await adapter.requestDevice(),q=d.queue;
const source=fs.readFileSync(process.argv[2]||'Pikes-Peak-Surface-02.html','utf8');
const body=JSON.parse(source.match(/^const shader=(.*);$/m)[1]);
const lookup=source.match(/const roadLookupWGSL=`([^\x60]*)`/)[1];
const close=process.env.CLOSE==='1',sx=close?.005:.012,sy=close?.010:.018;
const shader=body.replace('// LOOKUP',lookup).replace('__SHARED_MUD_01__','true')+`
@vertex fn edgeView02(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{
 let q=vec2f(f32(i&1u)*4.,f32(i>>1u)*4.);return vec4f(q-vec2f(1.),0.,1.);
}
@fragment fn edgeLayers02(@builtin(position) p:vec4f)->@location(0) vec4f{
 // Each texel spans 12 mm by 18 mm at this mid-camera sample.
 let x=(p.x-160.)*${sx}+${close?".68":"0."};
 let s=405.+(p.y-112.)*${sy};
 pressureLayer=9;clayBase37=0.;
 let r=skinSample(x,s);
 let mud=clay37(vec2f(x,s-roadOrigin()),sealedPool(x,s),r/edgeWeight(x));
 let h=mud.y-mud.x;
 let old=smoothstep(-${close?.00279:.00447},${close?.00279:.00447},h);
 let detail=sealedNoise(vec2f(27.*x+.21*s,31.*s-3.6*x));
 let crumbs=sealedNoise(vec2f(38.*x-.7*s,24.*s-3.4*x))-.5;
 let line=meniscus02(h,detail,crumbs,${sy});
 let width=fwidth(line);
 let next=coverage02(line,width);
 let damp=coverage02(line+.00055+.00064*detail,width);
 return vec4f(old,next,damp,select(0.,1.,h>0.));
}
`;
d.pushErrorScope('validation');
const module=d.createShaderModule({code:shader});
const pipe=await d.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:'edgeView02'},fragment:{module,entryPoint:'edgeLayers02',targets:[{format:'rgba8unorm'}]},
 primitive:{topology:'triangle-list'}});
const r=d.createTexture({format:'r8unorm',size:[512,4097,2],usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING});
const skin=d.createTexture({format:'r8unorm',size:[256,4096,10],usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING});
const constants=d.createBuffer({size:4096,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
const frame=new Float32Array(1024);frame[108]=405;
q.writeBuffer(constants,0,frame);
const s0=405,make=(n,low,width)=>{
 const grid=new Uint8Array(n*width).fill(128);
 for(let row=0;row<n;row++){
  const station=(low+row-(width===512?48:0))/12;
  for(let x=0;x<width;x++){
   const across=(x-width/2)/(width===512?40:20);
   const shoulder=Math.abs(Math.abs(across-.014*(station-s0))-.79);
   const factor=Math.exp(-1.2*(station-s0)**2);
   const value=width===512?28*Math.exp(-227*shoulder**2):-23*Math.exp(-633*(shoulder-.15)**2)+77*Math.exp(-168*shoulder**2);
   grid[row*width+x]=128+Math.round(factor*value);
  }
 }
 return grid;
};
const row0=4832,count=96,grit=make(count,row0+48,512),pressure=make(count,row0,256);
q.writeTexture({texture:r,origin:[0,(row0+48)%4096,(row0+48)>>12]},grit,{bytesPerRow:512},[512,count,1]);
q.writeTexture({texture:skin,origin:[0,row0%4096,9]},pressure,{bytesPerRow:256},[256,count,1]);
const W=320,H=224,stride=W*4;
const target=d.createTexture({size:[W,H],format:'rgba8unorm',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
const read=d.createBuffer({size:stride*H,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
const linear={minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'};
const g=d.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[
 {binding:0,resource:{buffer:constants}},
 {binding:1,resource:d.createSampler({...linear,addressModeU:'repeat',addressModeV:'repeat',addressModeW:'repeat'})},
 {binding:2,resource:d.createSampler(linear)},
 {binding:5,resource:r.createView({dimension:'2d-array'})},
 {binding:59,resource:skin.createView({dimension:'2d-array'})}
]});
const e=d.createCommandEncoder(),p=e.beginRenderPass({colorAttachments:[{view:target.createView(),clearValue:[0,0,0,0],loadOp:'clear',storeOp:'store'}]});
p.setPipeline(pipe);p.setBindGroup(0,g);p.draw(3);p.end();e.copyTextureToBuffer({texture:target},{buffer:read,bytesPerRow:stride},[W,H,1]);q.submit([e.finish()]);
const issue=await d.popErrorScope();assert(!issue,issue?.message);
await read.mapAsync(GPUMapMode.READ);
const got=new Uint8Array(read.getMappedRange());
let counts=Array.from({length:4},()=>({transitional:0,opaque:0,holes:0}));
for(let k=0;k<got.length;k+=4){
 for(let j=0;j<4;j++){const n=got[k+j]; if(n>=26&&n<=229)counts[j].transitional++;if(n>229)counts[j].opaque++;if(got[k+3]>128&&n<26)counts[j].holes++}
}
console.log({view:close?'close':'mid',width:W,height:H,before:counts[0],after:counts[1],damp:counts[2],physical:counts[3]});
assert(counts[0].opaque>150&&counts[1].opaque>150);
assert(counts[1].transitional<counts[0].transitional*.64,counts);
assert(counts[1].holes<175,counts);
fs.writeFileSync(close?'edge-close.rgba':'edge-layers.rgba',got);
read.unmap();d.destroy();process.exit(0);
