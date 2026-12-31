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
const lookup=fs.readFileSync('PP-geometry.html','utf8').match(/const roadLookupWGSL=`([\s\S]*?)`;/)[1];
const geo={arrayStride:40,attributes:[{shaderLocation:0,format:'float32x3',offset:0},{shaderLocation:1,format:'float32x3',offset:12},{shaderLocation:2,format:'float32x4',offset:24}]};
const rest={arrayStride:40,attributes:[{shaderLocation:3,format:'float32x3',offset:0}]};
function buffer(bytes,usage){const b=d.createBuffer({size:bytes.byteLength,usage:usage|GPUBufferUsage.COPY_DST});q.writeBuffer(b,0,bytes);return b;}
const u=d.createBuffer({size:1728,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
function constants(eye,target,fov,pack,rpm,kph,kitId,compression,wide){
 const c=new Float32Array(432),aim=norm(sub(target,eye)),right=norm(cross(aim,[0,1,0])),up=cross(right,aim),sy=1/Math.tan(fov*Math.PI/360),sx=sy/(W/H);
 for(let j=0;j<3;j++){c[4*j]=right[j]*sx;c[4*j+1]=up[j]*sy;c[4*j+2]=aim[j];c[4*j+3]=aim[j]}
 c.set([...eye,0,...aim,1/sy,...right,W/H,...up,0,...norm([-.4,.85,.35]),0,.3,.38,.48,0,.76,.81,.9,1,0,0,0,0],32);
 c.set([1,0,0,rpm,0,1,0,8000,0,0,1,0],72);
 c.set([0,kph/3.6,0,0],108);c[143]=1;c[148]=1;c[160]=1;c[180]=pack;c[104]=kitId;for(let i=0;i<4;i++){c.set([0,0,compression,wide*(i%2?1:-1)],84+i*4);c[172+i]=3250;const j=344+i*16,side=i%2?1:-1;
 const r=kitId===8?.366:.338;
 c.set([side*(.791+wide),.348+compression-r,i<2?1.365:-1.365,0,0,1,0,0,1,0,0,0,0,0,0,0],j);
 }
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
for(const [name,dir,shader] of [['before','.','before-shader.wgsl'],['after','.','after-shader.wgsl']]){
 const code=fs.readFileSync(shader,'utf8').replace('// LOOKUP',lookup).replace('__SHARED_MUD_01__','true').replace('__READ_AHEAD_03__','true');
 const module=d.createShaderModule({code});
 const ids=[0,1,2,5,6,7,12,13,21,22,23,28,55,56];

 const ext=await pipeline(module,code,'geo','shade',[0,1,2,4,5,6,7,12,13,14,15,22,23,28,42,50,55,56,57,58,59,60,61,73,75]);
 const glass=await pipeline(module,code,'cabinVS','crackFS',[0,1,2,5,13,22],true);
 const bytes=fs.readFileSync(name+'-base.bin'),tri=fs.readFileSync(name+'-detail.bin');
 const a=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
 const v=buffer(bytes,GPUBufferUsage.VERTEX);
 const variants=[['default',6,0,.338,-.026,0],['race',0,0,.338,-.026,0],['rally',1,2,.325,.039,0],['wet',2,1,.338,-.012,0],['mud',3,8,.366,.087,.059],['chains',4,7,.355,.076,0],['studs',5,6,.325,.012,0]];
 const tests=[{id:'hood-front',eye:[-2.75,3.2,4.55],target:[0,.9,1.42],fov:35,variant:variants[0]},{id:'hood-high',eye:[-.75,4.3,3.65],target:[0,.92,1.55],fov:31,variant:variants[0]}];
 for(const test of tests){
   const [_,kit,kitId,radius,lift,wide]=test.variant,pack=kit===6?0:16*(kit+1);
   const compression=radius-.348-.035-lift;
   const ib=Buffer.concat([tri,fs.readFileSync(name+'-kit'+kit+'.bin')]);
   const ix=new Uint32Array(ib.buffer,ib.byteOffset,ib.byteLength/4),i=buffer(ib,GPUBufferUsage.INDEX);
   const covers=[],pane=[];
   for(let j=0;j<ix.length;j+=3){let k=Math.floor(a[ix[j]*10+9]);if(k>=52&&k<=54)covers.push(ix[j],ix[j+1],ix[j+2]);if(k===12)pane.push(ix[j],ix[j+1],ix[j+2]);}
   const cockpit=false,pipe=ext;
   constants(test.eye,test.target,test.fov,pack,cockpit?4000:0,cockpit?130:0,kitId,compression,wide);
  const color=d.createTexture({size:[W,H],format:'rgba16float',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
  const depth=d.createTexture({size:[W,H],format:'depth32float',usage:GPUTextureUsage.RENDER_ATTACHMENT});
  const b=d.createBuffer({size:row*H,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
  const enc=d.createCommandEncoder(),pass=enc.beginRenderPass({colorAttachments:[{view:color.createView(),clearValue:[.022,.028,.045,1],loadOp:'clear',storeOp:'store'}],depthStencilAttachment:{view:depth.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'}});
  pass.setPipeline(pipe.p);pass.setBindGroup(0,pipe.g);pass.setVertexBuffer(0,v);if(cockpit)pass.setVertexBuffer(1,v);pass.setIndexBuffer(i,'uint32');pass.drawIndexed(ix.length);
  const g=cockpit?[...covers,...pane]:covers;
  if(g.length){const j=buffer(new Uint32Array(g),GPUBufferUsage.INDEX);pass.setPipeline(glass.p);pass.setBindGroup(0,glass.g);pass.setVertexBuffer(0,v);pass.setVertexBuffer(1,v);pass.setIndexBuffer(j,'uint32');pass.drawIndexed(g.length)}
  pass.end();enc.copyTextureToBuffer({texture:color},{buffer:b,bytesPerRow:row,rowsPerImage:H},[W,H]);q.submit([enc.finish()]);await b.mapAsync(GPUMapMode.READ);fs.writeFileSync(name+'-'+test.id+'.rgba16',Buffer.from(b.getMappedRange()));b.unmap();b.destroy();color.destroy();depth.destroy();console.log(name,test.id,'rendered');i.destroy();
 }
}
