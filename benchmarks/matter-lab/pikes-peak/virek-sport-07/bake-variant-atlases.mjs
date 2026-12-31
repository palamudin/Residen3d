/* Every intact-car fallback atlas uses the actual current Sport packet's
   externally visible geometry and exact shipped wheel transform. */
import fs from 'node:fs';import {execFileSync} from 'node:child_process';
import {create,globals} from '../validator/node_modules/webgpu/index.js';
Object.assign(globalThis,globals);globalThis.gpu=create(['backend=vulkan']);
const device=await (await gpu.requestAdapter()).requestDevice(),q=device.queue;
const spec=JSON.parse(fs.readFileSync('stance-spec.json'));
const cases=spec.map(t=>({id:t.id,kit:6,tyre:t.id})).concat([0,2,1,8,7,6].map((tyre,kit)=>({id:9+kit,kit,tyre})));
const W=512,H=384,row=W*4,norm=v=>{const m=Math.hypot(...v);return v.map(x=>x/m)};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
function buffer(bytes,usage){const b=device.createBuffer({size:bytes.byteLength,usage:usage|GPUBufferUsage.COPY_DST});q.writeBuffer(b,0,bytes);return b}
const wheelBytes=fs.readFileSync('atlas-wheel-vertices.bin'),wids=new Uint32Array(fs.readFileSync('atlas-wheel-ids.bin').buffer); // use exact byte offset below
const idbuf=fs.readFileSync('atlas-wheel-ids.bin'),wid=new Uint32Array(idbuf.buffer,idbuf.byteOffset,idbuf.byteLength/4);
let wcode=fs.readFileSync('wheel-eval.wgsl','utf8')
 .replace('var<storage,read_write> result:array<vec4f>;','var<storage,read_write> result:array<vec4f>;')
 .replace('result[id.y*n+id.x]=vec4f(transform(WIn(inp.p.xyz,inp.n.xyz,vec4f(0.,0.,0.,inp.p.w))).p,1.);','let v=transform(WIn(inp.p.xyz,inp.n.xyz,vec4f(0.,0.,0.,inp.p.w)));result[2u*id.x]=vec4f(v.p,1.);result[2u*id.x+1u]=vec4f(v.n,0.);');
const wm=device.createShaderModule({code:wcode}),wi=await wm.getCompilationInfo();if(wi.messages.some(x=>x.type==='error'))throw Error(JSON.stringify(wi.messages));
const wp=await device.createComputePipelineAsync({layout:'auto',compute:{module:wm,entryPoint:'eval'}});
const wv=buffer(wheelBytes,GPUBufferUsage.STORAGE);
const pose=device.createBuffer({size:32,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
const out=device.createBuffer({size:wid.length*32,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
const wr=device.createBuffer({size:wid.length*32,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
const wg=device.createBindGroup({layout:wp.getBindGroupLayout(0),entries:[wv,pose,out].map((buffer,binding)=>({binding,resource:{buffer}}))});
const oldcode=fs.readFileSync('../sport6/bake-lite-atlas.mjs','utf8');
const shader=oldcode.slice(oldcode.indexOf('const code=`')+12,oldcode.indexOf('`;\nconst module='));
const module=device.createShaderModule({code:shader}),info=await module.getCompilationInfo();if(info.messages.some(m=>m.type==='error'))throw Error(JSON.stringify(info.messages));
const pipeline=await device.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:'vs',buffers:[{arrayStride:40,attributes:[{shaderLocation:0,format:'float32x3',offset:0},{shaderLocation:1,format:'float32x3',offset:12},{shaderLocation:2,format:'float32x4',offset:24}]}]},fragment:{module,entryPoint:'fs',targets:[{format:'rgba8unorm'}]},primitive:{topology:'triangle-list',cullMode:'none'},depthStencil:{format:'depth32float',depthCompare:'less-equal',depthWriteEnabled:true}});
const baseBytes=fs.readFileSync('../sport5/after-base.bin'),orig=new Float32Array(baseBytes.buffer,baseBytes.byteOffset,baseBytes.byteLength/4);
const baseIndices=fs.readFileSync('atlas-base-indices.bin');
const v=device.createBuffer({size:baseBytes.byteLength,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});
const u=device.createBuffer({size:80,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:u}}]});
const output=device.createTexture({size:[W,H],format:'rgba8unorm',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
const depth=device.createTexture({size:[W,H],format:'depth32float',usage:GPUTextureUsage.RENDER_ATTACHMENT});
const read=device.createBuffer({size:row*H,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
const angles=[0,4,8,14,24,42,65,88,112,138,158,172,180,0,10,28];
for(const c of cases){
 const t=spec[c.tyre],seat=t.radius*.001-.348-.035-t.lift*.001,wide=c.kit===3?.059:0;
 q.writeBuffer(pose,0,new Float32Array([0,seat,c.tyre,wide,3250,1,0,0]));
 let enc=device.createCommandEncoder(),pass=enc.beginComputePass();pass.setPipeline(wp);pass.setBindGroup(0,wg);pass.dispatchWorkgroups(Math.ceil(wid.length/64));pass.end();enc.copyBufferToBuffer(out,0,wr,0,wid.length*32);q.submit([enc.finish()]);await wr.mapAsync(GPUMapMode.READ);
 const moved=new Float32Array(wr.getMappedRange()),data=new Float32Array(orig);
 for(let i=0;i<wid.length;i++){const j=wid[i]*10;data.set(moved.subarray(i*8,i*8+3),j);data.set(moved.subarray(i*8+4,i*8+7),j+3);}
 wr.unmap();q.writeBuffer(v,0,data);
 const kit=c.kit===6?Buffer.alloc(0):fs.readFileSync('../sport5/after-kit'+c.kit+'.bin'),ind=Buffer.concat([baseIndices,kit]),ix=buffer(ind,GPUBufferUsage.INDEX);
 const atlas=Buffer.alloc(2048*3072*4);
 for(let side=0;side<2;side++)for(let i=0;i<16;i++){
  const a=angles[i]*Math.PI/180*(side?-1:1),e=(i>=13?26:15)*Math.PI/180,D=7.5;
  const target=[0,.75,0],eye=[D*Math.sin(a)*Math.cos(e),.75+D*Math.sin(e),-D*Math.cos(a)*Math.cos(e)];
  const aim=norm(target.map((v,j)=>v-eye[j])),right=norm(cross([0,1,0],aim)),top=cross(aim,right),sx=80*D/(W*.5),sy=80*D/(H*.5);
  const m=new Float32Array(20);for(let j=0;j<3;j++){m[j*4]=right[j]*sx;m[j*4+1]=top[j]*sy;m[j*4+2]=aim[j];m[j*4+3]=aim[j]}
  m[12]=-dot(eye,right)*sx;m[13]=-dot(eye,top)*sy;m[14]=-dot(eye,aim)-2.5;m[15]=-dot(eye,aim);m.set([...eye,0],16);q.writeBuffer(u,0,m);
  const enc=device.createCommandEncoder(),pass=enc.beginRenderPass({colorAttachments:[{view:output.createView(),clearValue:{r:0,g:0,b:0,a:0},loadOp:'clear',storeOp:'store'}],depthStencilAttachment:{view:depth.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'}});
  pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.setVertexBuffer(0,v);pass.setIndexBuffer(ix,'uint32');pass.drawIndexed(ind.byteLength/4);pass.end();
  enc.copyTextureToBuffer({texture:output},{buffer:read,bytesPerRow:row,rowsPerImage:H},{width:W,height:H,depthOrArrayLayers:1});q.submit([enc.finish()]);await read.mapAsync(GPUMapMode.READ);
  const tile=Buffer.from(read.getMappedRange()),j=side*16+i,ax=(j%4)*W,ay=(j>>2)*H;
  for(let k=0;k<H;k++)tile.copy(atlas,((ay+k)*2048+ax)*4,k*row,(k+1)*row);
  read.unmap();
 }
 fs.writeFileSync('atlas-tmp.rgba',atlas);
 execFileSync('python',['-c',`from PIL import Image
from pathlib import Path
p=Path("atlas-tmp.rgba");a=Image.frombytes("RGBA",(2048,3072),p.read_bytes())
for i in range(32):
 x=i%4*512;y=i//4*384
 b=a.crop((x,y,x+512,y+384)).getchannel("A").getbbox();assert b and b[0]>0 and b[1]>0 and b[2]<512 and b[3]<384,(i,b)
a.save("atlas-${c.id}.webp",quality=88,alpha_quality=100,method=4)
p.unlink()`]);
 ix.destroy();console.log('atlas',c.id,'tyre',c.tyre,'kit',c.kit,fs.statSync('atlas-'+c.id+'.webp').size);
}
device.destroy();
