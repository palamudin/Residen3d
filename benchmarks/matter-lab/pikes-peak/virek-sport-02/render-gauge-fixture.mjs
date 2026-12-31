import fs from 'node:fs';
import {create,globals} from '../validator/node_modules/webgpu/index.js';
Object.assign(globalThis,globals);
globalThis.gpu=create(['backend=vulkan']);
const a=await gpu.requestAdapter();if(!a)throw Error('No software Vulkan adapter');
const d=await a.requestDevice();
const q=d.queue;
d.addEventListener('uncapturederror',e=>console.log('uncaptured',e.error.message));
const W=768,H=432,row=W*8;
const norm=v=>{let m=Math.hypot(...v);return v.map(x=>x/m)},sub=(a,b)=>a.map((v,i)=>v-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const lookup=fs.readFileSync('Pikes-Peak-Sport-02.html','utf8').match(/const roadLookupWGSL=`([\s\S]*?)`;/)[1];
const geo={arrayStride:40,attributes:[{shaderLocation:0,format:'float32x3',offset:0},{shaderLocation:1,format:'float32x3',offset:12},{shaderLocation:2,format:'float32x4',offset:24}]};
const rest={arrayStride:40,attributes:[{shaderLocation:3,format:'float32x3',offset:0}]};
function buffer(bytes,usage){const b=d.createBuffer({size:bytes.byteLength,usage:usage|GPUBufferUsage.COPY_DST});q.writeBuffer(b,0,bytes);return b;}
const u=d.createBuffer({size:1728,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
function constants(eye,target,fov,pack,rpm,kph){
 eye=[-eye[0],eye[1],eye[2]];target=[-target[0],target[1],target[2]];const c=new Float32Array(432),aim=norm(sub(target,eye)),right=norm(cross(aim,[0,1,0])),up=cross(right,aim),sy=1/Math.tan(fov*Math.PI/360),sx=sy/(W/H);
 for(let j=0;j<3;j++){c[4*j]=right[j]*sx;c[4*j+1]=up[j]*sy;c[4*j+2]=aim[j];c[4*j+3]=aim[j]}
 c.set([...eye,0,...aim,1/sy,...right,W/H,...up,0,...norm([-.4,.85,.35]),0,.3,.38,.48,0,.76,.81,.9,1,0,0,0,0],32);
 c.set([-1,0,0,rpm,0,1,0,8000,0,0,1,1],72); // disable terrain contact in the no-road fixture
 c.set([0,kph/3.6,0,0],108);c[143]=1;c[148]=1;c[160]=1;c[180]=pack;
 q.writeBuffer(u,0,c);
}
const texCache=new Map();
function resources(code,n){
 if(n===0)return {buffer:u};
 if(texCache.has(n))return texCache.get(n);
 const decl=code.match(new RegExp('@group\\(0\\) @binding\\('+n+'\\) var(?:<([^>]+)>)? [^:]+:([^;]+);'));
 let type=decl[2].trim(),space=decl[1]||'',r;
 if(space){r={buffer:d.createBuffer({size:space.includes('uniform')?65536:1<<20,usage:space.includes('uniform')?GPUBufferUsage.UNIFORM:GPUBufferUsage.STORAGE})}}
 else if(type==='sampler'||type==='sampler_comparison')r=d.createSampler(type==='sampler'?{minFilter:'linear',magFilter:'linear'}:{compare:'less'});
 else {
  const dep=type.includes('depth'),array=type.includes('_array'),layers=array?16:1;
  const t=d.createTexture({size:[4,4,layers],format:dep?'depth32float':'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|(dep?GPUTextureUsage.RENDER_ATTACHMENT:GPUTextureUsage.COPY_DST)});
  if(dep){const enc=d.createCommandEncoder();enc.beginRenderPass({colorAttachments:[],depthStencilAttachment:{view:t.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'}}).end();q.submit([enc.finish()])}
  else for(let z=0;z<layers;z++){
    const rgba=n===56?[255,255,255,255]:n===12?[84,111,146,0]:n===22?[0,0,0,0]:n===23?[0,0,0,0]:n===21?[50,65,85,255]:[128,128,128,128];
    const data=new Uint8Array(4*4*4);for(let k=0;k<data.length;k+=4)data.set(rgba,k);
    q.writeTexture({texture:t,origin:[0,0,z]},data,{bytesPerRow:16,rowsPerImage:4},[4,4,1]);
  }
  r=t.createView(array?{dimension:'2d-array'}:{});
 }
 texCache.set(n,r);return r;
}
async function pipeline(module,code,v,f,ids,trail=false){
 const p=await d.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:v,buffers:v==='cabinVS'?[geo,rest]:[geo]},fragment:{module,entryPoint:f,targets:[{format:'rgba16float',...(trail?{blend:{color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha',operation:'add'},alpha:{srcFactor:'one',dstFactor:'zero',operation:'add'}}}:{})}]},primitive:{topology:'triangle-list',cullMode:'none'},depthStencil:{format:'depth32float',depthCompare:'less-equal',depthWriteEnabled:!trail}});
 return {p,g:d.createBindGroup({layout:p.getBindGroupLayout(0),entries:ids.map(binding=>({binding,resource:resources(code,binding)}))})};
}
for(const [name,dir,shader] of [['new','.','shader.wgsl']]){
 const code=fs.readFileSync(shader,'utf8').replace('// LOOKUP',lookup).replace('__SHARED_MUD_01__','true').replace('__READ_AHEAD_03__','true');
 const module=d.createShaderModule({code});
 const ids=[0,1,2,5,6,7,12,13,21,22,23,28,55,56];if(name==='old')ids.splice(8,0,15);
 const cabin=await pipeline(module,code,'cabinVS','cabinFS',ids);
 const glass=await pipeline(module,code,'cabinVS','crackFS',[0,1,2,5,13,22],true);
 const bytes=fs.readFileSync(dir+'/preview-rest.bin'),tri=fs.readFileSync(dir+'/preview-indices.bin');
 const a=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4),ix=new Uint32Array(tri.buffer,tri.byteOffset,tri.byteLength/4);
 // This is a frozen exact mesh/material pass. No full world or GPU timing.
 const selected=[];for(let j=0;j<ix.length;j+=3){const p=ix[j]*10;if(a[p] > -.6 && a[p]<-.17 && a[p+1]>.76 && a[p+1]<.99 && a[p+2]>.44 && a[p+2]<.61)selected.push(ix[j],ix[j+1],ix[j+2]);}const v=buffer(bytes,GPUBufferUsage.VERTEX),i=buffer(new Uint32Array(selected),GPUBufferUsage.INDEX);
 const covers=[],pane=[];
 for(let j=0;j<selected.length;j+=3){let k=Math.floor(a[selected[j]*10+9]);if(k>=52&&k<=54)covers.push(selected[j],selected[j+1],selected[j+2]);if(k===12)pane.push(selected[j],selected[j+1],selected[j+2]);}
 for(const test of [
  
  
  
  {id:'gauges',eye:[-.38,.985,.20],target:[-.38,.869,.504],fov:33,pack:0,rpm:4000,kph:130}
 ]){
  const cockpit=test.id==='cockpit'||test.id==='gauges';
  const pipe=cabin;constants(test.eye,test.target,test.fov,test.pack,test.rpm,test.kph);
  const color=d.createTexture({size:[W,H],format:'rgba16float',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
  const depth=d.createTexture({size:[W,H],format:'depth32float',usage:GPUTextureUsage.RENDER_ATTACHMENT});
  const b=d.createBuffer({size:row*H,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
  const enc=d.createCommandEncoder(),pass=enc.beginRenderPass({colorAttachments:[{view:color.createView(),clearValue:[.022,.028,.045,1],loadOp:'clear',storeOp:'store'}],depthStencilAttachment:{view:depth.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'}});
  pass.setPipeline(pipe.p);pass.setBindGroup(0,pipe.g);pass.setVertexBuffer(0,v);if(cockpit)pass.setVertexBuffer(1,v);pass.setIndexBuffer(i,'uint32');pass.drawIndexed(selected.length);
  const g=cockpit?[...covers,...pane]:covers;
  if(g.length){const j=buffer(new Uint32Array(g),GPUBufferUsage.INDEX);pass.setPipeline(glass.p);pass.setBindGroup(0,glass.g);pass.setVertexBuffer(0,v);pass.setVertexBuffer(1,v);pass.setIndexBuffer(j,'uint32');pass.drawIndexed(g.length)}
  pass.end();enc.copyTextureToBuffer({texture:color},{buffer:b,bytesPerRow:row,rowsPerImage:H},[W,H]);q.submit([enc.finish()]);await b.mapAsync(GPUMapMode.READ);fs.writeFileSync(name+'-final-'+test.id+'.rgba16',Buffer.from(b.getMappedRange()));b.unmap();b.destroy();color.destroy();depth.destroy();console.log(name,test.id,'rendered');
 }
}
