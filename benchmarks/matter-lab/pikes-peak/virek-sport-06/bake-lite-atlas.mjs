/* Bake every legacy Lite sprite angle from the same decoded Sport05 rest
   stream used by the game (default kit, no authored-model substitution).
   Fixed 512x384 cells and 80 px/m at target; retain camera handedness. */
import fs from 'node:fs';
import {create,globals} from '../validator/node_modules/webgpu/index.js';
Object.assign(globalThis,globals);globalThis.gpu=create(['backend=vulkan']);
const device=await (await gpu.requestAdapter()).requestDevice(),q=device.queue;
const W=512,H=384,row=W*4;
const norm=v=>{let m=Math.hypot(...v);return v.map(x=>x/m)};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const code=`
struct Camera{vp:mat4x4<f32>,eye:vec4f};
@group(0) @binding(0) var<uniform> cam:Camera;
struct Vout {@builtin(position) pos:vec4f,@location(0) n:vec3f,@location(1) @interpolate(flat) col:vec4f,@location(2) p:vec3f};
@vertex fn vs(@location(0) p:vec3f,@location(1) n:vec3f,@location(2) col:vec4f)->Vout{
 var o:Vout;o.pos=cam.vp*vec4f(p,1.);o.n=n;o.col=col;o.p=p;return o;
}
@fragment fn fs(i:Vout)->@location(0) vec4f{
 let k=i32(floor(i.col.w)); let m=k-10;
 let view=normalize(cam.eye.xyz-i.p);let n=normalize(i.n)*select(-1.,1.,dot(i.n,view)>=0.);
 let light=normalize(vec3f(-.5,.85,.37));let h=normalize(view+light);let sky=clamp(n.y*.5+.5,0.,1.);
 let ndl=max(0.,dot(n,light));let sp=pow(max(0.,dot(n,h)),48.);let edge=pow(1.-max(0.,dot(n,view)),4.);
 var base=pow(max(i.col.rgb,vec3f(.015)),vec3f(2.2));var gloss=.035;var refl=.02;
 if(k==11){base=vec3f(.48,.021,.013);gloss=.26;refl=.18;}
 if(k==12||k==52||k==53||k==54){base=vec3f(.024,.040,.058);gloss=.16;refl=.24;}
 if(m>=8&&m<40){
   if(m%8==0){base=vec3f(.014,.016,.018);gloss=.025;refl=.02;}
   else if(m%8==1||m%8==3){base=vec3f(.27,.30,.33);gloss=.38;refl=.18;}
 }
 if(k==13){gloss=.21;refl=.12;}
 if(k==14){base=vec3f(.30,.008,.006);gloss=.16;}
 if(k==15){base=vec3f(.65,.72,.77);gloss=.1;}
 let env=vec3f(.40,.52,.69)*(sky*.12+edge*.13)*refl;
 let col=base*(.34+.60*ndl+.31*sky)+vec3f(1.,.91,.8)*sp*gloss+env;
 return vec4f(pow(clamp(col,vec3f(0.),vec3f(1.)),vec3f(1./2.2)),1.);
}`;
const module=device.createShaderModule({code});
const info=await module.getCompilationInfo();if(info.messages.some(m=>m.type==='error'))throw Error(JSON.stringify(info.messages));
const pipeline=await device.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:'vs',buffers:[{arrayStride:40,attributes:[{shaderLocation:0,format:'float32x3',offset:0},{shaderLocation:1,format:'float32x3',offset:12},{shaderLocation:2,format:'float32x4',offset:24}]}]},fragment:{module,entryPoint:'fs',targets:[{format:'rgba8unorm'}]},primitive:{topology:'triangle-list',cullMode:'none'},depthStencil:{format:'depth32float',depthCompare:'less-equal',depthWriteEnabled:true}});
function buffer(bytes,usage){const b=device.createBuffer({size:bytes.byteLength,usage:usage|GPUBufferUsage.COPY_DST});q.writeBuffer(b,0,bytes);return b}
const vertices=fs.readFileSync('../sport5/after-base.bin'),ind=fs.readFileSync('../sport5/after-detail.bin');
const v=buffer(vertices,GPUBufferUsage.VERTEX),ix=buffer(ind,GPUBufferUsage.INDEX);
const u=device.createBuffer({size:80,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:u}}]});
const output=device.createTexture({size:[W,H],format:'rgba8unorm',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
const depth=device.createTexture({size:[W,H],format:'depth32float',usage:GPUTextureUsage.RENDER_ATTACHMENT});
const read=device.createBuffer({size:row*H,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
const angles=[0,4,8,14,24,42,65,88,112,138,158,172,180,0,10,28];
for(let side=0;side<2;side++) for(let i=0;i<16;i++){
 const a=angles[i]*Math.PI/180*(side?-1:1),e=(i>=13?26:15)*Math.PI/180,D=7.5;
 const target=[0,.75,0],eye=[D*Math.sin(a)*Math.cos(e),.75+D*Math.sin(e),-D*Math.cos(a)*Math.cos(e)];
 const aim=norm(target.map((v,j)=>v-eye[j]));
 // Runtime car basis (right, up, forward) is left-handed, as in rig().
 const right=norm(cross([0,1,0],aim)),top=cross(aim,right);
 const sx=80*D/(W*.5),sy=80*D/(H*.5);
 const c=new Float32Array(20);
 for(let j=0;j<3;j++){c[j*4]=right[j]*sx;c[j*4+1]=top[j]*sy;c[j*4+2]=aim[j];c[j*4+3]=aim[j]}
 c[12]=-dot(eye,right)*sx;c[13]=-dot(eye,top)*sy;c[14]=-dot(eye,aim)-2.5;c[15]=-dot(eye,aim);c.set([...eye,0],16);
 q.writeBuffer(u,0,c);
 const enc=device.createCommandEncoder(),pass=enc.beginRenderPass({colorAttachments:[{view:output.createView(),clearValue:{r:0,g:0,b:0,a:0},loadOp:'clear',storeOp:'store'}],depthStencilAttachment:{view:depth.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'}});
 pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.setVertexBuffer(0,v);pass.setIndexBuffer(ix,'uint32');pass.drawIndexed(ind.byteLength/4);pass.end();
 enc.copyTextureToBuffer({texture:output},{buffer:read,bytesPerRow:row,rowsPerImage:H},{width:W,height:H,depthOrArrayLayers:1});q.submit([enc.finish()]);await read.mapAsync(GPUMapMode.READ);fs.writeFileSync('lite-'+(side*16+i)+'.rgba',Buffer.from(read.getMappedRange()));read.unmap();
 console.log(side*16+i,'ok');
}
await q.onSubmittedWorkDone();device.destroy();
