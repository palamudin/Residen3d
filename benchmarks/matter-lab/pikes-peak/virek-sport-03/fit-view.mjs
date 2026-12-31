import fs from 'node:fs';
import {create,globals} from '../validator/node_modules/webgpu/index.js';
Object.assign(globalThis,globals);
globalThis.gpu=create(['backend=vulkan']);
const d=await (await gpu.requestAdapter()).requestDevice(),q=d.queue;
d.addEventListener('uncapturederror',e=>console.log('uncaptured',e.error.message));
const W=960,H=540,row=W*4;
const norm=v=>{let m=Math.hypot(...v);return v.map(x=>x/m)},sub=(a,b)=>a.map((v,i)=>v-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const code=`
struct Camera{vp:mat4x4<f32>};
@group(0) @binding(0) var<uniform> cam:Camera;
struct Vout {@builtin(position) pos:vec4<f32>, @location(0) n:vec3<f32>, @location(1) col:vec4<f32>};
@vertex fn vs(@location(0) p:vec3<f32>,@location(1) n:vec3<f32>,@location(2) col:vec4<f32>)->Vout{
 var o:Vout;o.pos=cam.vp*vec4<f32>(p,1.0);o.n=n;o.col=col;return o;
}
@fragment fn fs(i:Vout,@builtin(front_facing) ff:bool)->@location(0) vec4<f32>{
 let n=normalize(select(-i.n,i.n,ff));
 let k=i.col.w;
 var base=pow(max(i.col.rgb,vec3<f32>(.02)),vec3<f32>(2.2));
 if(abs(k-11.)<.2){base=vec3<f32>(.38,.038,.023);}
 if(abs(k-12.)<.18){base=vec3<f32>(.085,.11,.13);}
 if(k>=52.&&k<55.){base=vec3<f32>(.22,.26,.31);}
 let sun=max(0.,dot(n,normalize(vec3<f32>(-.8,1.2,.2))));
 let light=.34+.66*sun+.23*max(0.,dot(n,vec3<f32>(.8,.6,0.)));
 return vec4<f32>(pow(clamp(base*light+.012,vec3<f32>(0),vec3<f32>(1)),vec3<f32>(1./2.2)),1);
}
`;
const module=d.createShaderModule({code});
const pipeline=await d.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:'vs',buffers:[{arrayStride:40,attributes:[{shaderLocation:0,format:'float32x3',offset:0},{shaderLocation:1,format:'float32x3',offset:12},{shaderLocation:2,format:'float32x4',offset:24}]}]},fragment:{module,entryPoint:'fs',targets:[{format:'rgba8unorm'}]},primitive:{topology:'triangle-list',cullMode:'none'},depthStencil:{format:'depth32float',depthCompare:'less',depthWriteEnabled:true}});
function buffer(bytes,usage){const b=d.createBuffer({size:Math.max(bytes.byteLength,4),usage:usage|GPUBufferUsage.COPY_DST});if(bytes.byteLength)q.writeBuffer(b,0,bytes);return b;}
const u=d.createBuffer({size:64,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
const group=d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:u}}]});
const output=d.createTexture({size:[W,H],format:'rgba8unorm',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
const depth=d.createTexture({size:[W,H],format:'depth32float',usage:GPUTextureUsage.RENDER_ATTACHMENT});
const read=d.createBuffer({size:Math.ceil(row/256)*256*H,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
for(const name of ['before','after']){
 const v=buffer(fs.readFileSync(name+'-base.f32'),GPUBufferUsage.VERTEX);
 const raw=fs.readFileSync(name+'-indices.u32');
 for(const [label,kit,eye,target] of [
 ['stock-side',6,[-7,1.7,0],[0,.72,0]],['mud-front',3,[-5,2.2,6],[0,.55,.35]],['rally-front',1,[-4.2,2.1,7],[0,.65,.3]],['race-rear',0,[-4.4,2.3,-6],[0,.70,-.3]],['winter-rear',4,[-4.4,2.3,-6],[0,.70,-.3]],['stock-bottom',6,[-3,-4,3],[0,.30,0]]
 ]){
 const aero=fs.readFileSync(name+'-kit'+kit+'.u32'),ix=Buffer.concat([raw,aero]),i=buffer(ix,GPUBufferUsage.INDEX);
 const aim=norm(sub(target,eye)),right=norm(cross(aim,[0,1,0])),up=cross(right,aim),sy=1/Math.tan(34*Math.PI/360),sx=sy/(W/H),c=new Float32Array(16);
 for(let j=0;j<3;j++){c[j*4]=right[j]*sx;c[j*4+1]=up[j]*sy;c[j*4+2]=aim[j];c[j*4+3]=aim[j]}
 const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
 c[12]=-dot(eye,right)*sx;c[13]=-dot(eye,up)*sy;c[14]=-dot(eye,aim)-.08;c[15]=-dot(eye,aim);
 q.writeBuffer(u,0,c);
 const enc=d.createCommandEncoder();const pass=enc.beginRenderPass({colorAttachments:[{view:output.createView(),clearValue:{r:.095,g:.12,b:.14,a:1},loadOp:'clear',storeOp:'store'}],depthStencilAttachment:{view:depth.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'}});
 pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.setVertexBuffer(0,v);pass.setIndexBuffer(i,'uint32');pass.drawIndexed(ix.byteLength/4);pass.end();
 const pitch=Math.ceil(row/256)*256;enc.copyTextureToBuffer({texture:output},{buffer:read,bytesPerRow:pitch,rowsPerImage:H},{width:W,height:H,depthOrArrayLayers:1});q.submit([enc.finish()]);await read.mapAsync(GPUMapMode.READ);
 let dst=Buffer.alloc(row*H),data=Buffer.from(read.getMappedRange());for(let j=0;j<H;j++)data.copy(dst,j*row,j*pitch,j*pitch+row);
 fs.writeFileSync(name+'-'+label+'.rgba',dst);read.unmap();i.destroy();
 console.log(name,label,ix.byteLength/12)
 }
 v.destroy()
}
await q.onSubmittedWorkDone();d.destroy();
