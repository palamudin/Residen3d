// Optional numeric WebGPU check for the actual indirect lighting passes.
// With npm's webgpu package installed, run node bounce-colour.mjs.
// For software Vulkan, install @onirenaud/swiftshader-vulkan and add --software.
import {createRequire} from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const software=process.argv.includes('--software');
if(software){
 const {icdPath}=await import(require.resolve('@onirenaud/swiftshader-vulkan'));
 process.env.VK_ICD_FILENAMES=icdPath()
}
const {create,globals}=await import(require.resolve('webgpu'));
Object.assign(globalThis,globals);
const gpu=create(software?['backend=vulkan']:[]);
const adapter=await gpu.requestAdapter();
assert(adapter,'WebGPU adapter required');
const d=await adapter.requestDevice();
d.addEventListener('uncapturederror',e=>{console.error(e.error.message);process.exit(1)});
const source=n=>fs.readFileSync(new URL('source/'+n,import.meta.url),'utf8');
// Compile just the indirect pass and its live camera, cloud and depth helpers.
const prefix=source('main.wgsl').split('fn skyCol(')[0].replace('// ATMOSPHERE',source('clouds.wgsl'));
const zView=source('wake.wgsl').match(/fn zView\([^]+?\n}/)[0];
const shader=[prefix,zView,source('bounce.wgsl')].join('\n')+`
struct TestOut {
 @location(0) rgb:vec4f,
 @builtin(frag_depth) dep:f32
}
@fragment fn testScene(v:SkyV)->TestOut{
 // A neutral receiver, an optional grey step, and a black or red foreground.
 let blocked=C.opts.x>.5&&v.uv.x>.5;
 let relay=C.opts.z>.5&&v.uv.x>.457&&v.uv.x<.492;
 let z=select(select(3.,2.8,blocked),2.9,relay);
 let base=select(select(vec3f(.18),vec3f(C.opts.y,0.,0.),blocked),vec3f(.32),relay);
 return TestOut(vec4f(base,1.),1.0000123-.085/z);
}
@fragment fn testResolve(v:SkyV)->@location(0)vec4f{
 let base=textureLoad(hdr,vec2i(v.clip.xy),0).rgb;
 return vec4f(applyBounce(base,v.uv,zView(v.uv)),1.);
}`;
const code=d.createShaderModule({code:shader});
for(const m of (await code.getCompilationInfo()).messages){
 assert.notEqual(m.type,'error',m.lineNum+' '+m.message)
}
const frame=new Float32Array(232);
const constants=d.createBuffer({size:frame.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
const linear=d.createSampler({minFilter:'linear',magFilter:'linear'});
const compare=d.createSampler({compare:'less-equal',minFilter:'linear',magFilter:'linear'});
const width=512,height=320;
const tex=format=>d.createTexture({size:[width,height],format,
 usage:GPUTextureUsage.COPY_SRC|GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING});
const hdr=tex('rgba16float'),depth=tex('depth32float'),out=tex('rgba32float');
const bindings=[{buffer:constants},linear,linear,null,null,null,tex('depth32float').createView(),compare,
 hdr.createView(),depth.createView(),null,null,tex('rgba16float').createView()];
const pipeline=(entryPoint,format,hasDepth)=>d.createRenderPipelineAsync({
 layout:'auto',vertex:{module:code,entryPoint:'fullscreen'},
 fragment:{module:code,entryPoint,targets:[{format}]},
 depthStencil:hasDepth?{format:'depth32float',depthWriteEnabled:true,depthCompare:'always'}:undefined
});
const scene=await pipeline('testScene','rgba16float',true);
const resolve=await pipeline('testResolve','rgba32float',false);
const bind=(pip,ids)=>d.createBindGroup({layout:pip.getBindGroupLayout(0),
 entries:ids.map(i=>({binding:i,resource:bindings[i]}))});
const sceneGroup=bind(scene,[0]);
const post=()=>({link(){this.group=bind(resolve,[0,2,8,9,40])}});
const makeBounce=new Function(source('bounce.js')+';return makeBounce')();
const bounce=await makeBounce(d,code,bindings);
bounce.resize(width,height,post(),post());
// Look along -Z above treeline, where shafts contribute zero. Deliberately
// omit any valid prior projection to isolate the spatial transfer.
frame.set([0,4300,0,0,0,0,-1,.5,1,0,0,width/height,0,1,0,0],32);
frame[148]=frame[161]=1;
const attachment=view=>({view,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]});
const buf=d.createBuffer({size:width*height*16,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
async function run(wall,red,relay=false,multi=false){
 frame.set([+wall,+red,+relay],64);frame[164]=+multi;
 d.queue.writeBuffer(constants,0,frame);
 const enc=d.createCommandEncoder();
 let pass=enc.beginRenderPass({colorAttachments:[attachment(bindings[8])],
  depthStencilAttachment:{view:bindings[9],depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'store'}});
 pass.setPipeline(scene);pass.setBindGroup(0,sceneGroup);pass.draw(3);pass.end();
 const final=bounce.render(enc,frame,{mode:0,light:0});
 pass=enc.beginRenderPass({colorAttachments:[attachment(out.createView())]});
 pass.setPipeline(resolve);pass.setBindGroup(0,final.group);pass.draw(3);pass.end();
 enc.copyTextureToBuffer({texture:out},{buffer:buf,bytesPerRow:width*16},[width,height,1]);
 d.queue.submit([enc.finish()]);
 await buf.mapAsync(GPUMapMode.READ);
 const data=new Float32Array(buf.getMappedRange().slice(0));
 buf.unmap();assert(data.every(Number.isFinite));
 // Average 200 rows to suppress angular sampling noise.
 function line(x){
  const rgb=[0,0,0];
  for(let y=60;y<260;y++)for(let c=0;c<3;c++)rgb[c]+=data[(width*y+x)*4+c]/200;
  return rgb
 }
 return {far:line(50),near:line(227),edge:line(255),wall:line(256)}
}
const flat=await run(false,false);
assert(Object.values(flat).flat().every(x=>Math.abs(x-.18)<.0004));
const black=await run(true,false);
assert(black.edge[0]<.16&&black.wall[0]===0,'Occlusion or depth discontinuity failed');
const red=await run(true,true);
assert(red.edge[0]>black.edge[0]+.02,'Missing first return');
assert(Math.abs(red.edge[1]-black.edge[1])<.001);
const once=await run(true,true,true),twice=await run(true,true,true,true);
const control=await run(true,false,true,true);
assert(twice.near[0]-once.near[0]>.0005,'Missing second return from grey step');
assert(Math.abs(twice.near[1]-once.near[1])<.0001);
assert(Math.abs(twice.near[2]-once.near[2])<.0001);
assert.deepEqual(control.near.slice(1),twice.near.slice(1));
assert.deepEqual(await run(true,true,true),once,'Light persisted after disabling second return');
console.table({flat:flat.edge,black:black.edge,red:red.edge,oneBounce:once.near,twoBounces:twice.near});
d.destroy();
