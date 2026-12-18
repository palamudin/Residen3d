import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createResidentGraph } from './bridge.mjs';
import { transformRidgeGpu } from './gpu-transform.mjs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const [root, routePath] = process.argv.slice(2);
if (!routePath) throw Error('node --experimental-loader ./wgsl-loader.mjs graph-check.mjs RIDGE_CHECKOUT ROUTE');
const at = name => pathToFileURL(resolve(root,name));
const gpuSourceURL=at('src/coast/gpu.js');
const { openGPU } = await import(gpuSourceURL);
const pristineSource=await readFile(gpuSourceURL,'utf8');
const candidateSource=transformRidgeGpu(pristineSource).replace(/ from '([^']+)'/g,(_,p)=>' from '+JSON.stringify(new URL(p,gpuSourceURL).href));
const candidateModule='data:text/javascript;base64,'+Buffer.from(candidateSource).toString('base64');
const {openGPU:openPairedGPU}=await import(candidateModule);
const { Matrix4, PerspectiveCamera, WebGPUCoordinateSystem } = await import('three');
const src = await readFile(routePath), wasm = await readFile(new URL('./graph.wasm',import.meta.url));
const poses = new Float64Array(src.buffer.slice(src.byteOffset,src.byteOffset+src.byteLength));
const instance = (await WebAssembly.instantiate(wasm,{})).instance.exports;
const mem = instance.memory.buffer;
const current = new Float32Array(mem,instance.input_ptr(),40);
const mirrored = new Float32Array(mem,instance.reflection_ptr(),40);
const temporal = new Float32Array(mem,instance.temporal_ptr(),20);
const packet = new Uint32Array(mem,instance.graph_ptr(),30);
globalThis.GPUBufferUsage = { VERTEX:1, UNIFORM:2, COPY_DST:4, STORAGE:8 };
globalThis.GPUShaderStage = { VERTEX:1 };
globalThis.GPUTextureUsage = { TEXTURE_BINDING:1, COPY_DST:2, RENDER_ATTACHMENT:4 };
const writes = [], passes = [];
let gen = 0, capture = false, nextFrame = 0, views=0, groups=0;
const texture = (desc = {}) => ({
  ...desc, name: 'texture-'+(++gen), mipLevelCount: desc.mipLevelCount ?? 1,
  createView(view={}) { views++; return { texture: this.name, mip:view.baseMipLevel??0, count:view.mipLevelCount??this.mipLevelCount }; },
  destroy() {}
});
const pipeline = desc => ({ desc, getBindGroupLayout() { return {}; } });
const device = {
  createBuffer({size}) { const name='buffer-'+(++gen); return {size,name,getMappedRange:()=>new ArrayBuffer(size),unmap(){} }; },
  createSampler:()=>({}),
  createBindGroupLayout:({entries})=>({entries}),
  createBindGroup:({layout,entries})=>{groups++;return {layout,entries}},
  createPipelineLayout:desc=>desc,
  createShaderModule:desc=>desc,
  createRenderPipeline:pipeline,
  createRenderPipelineAsync:async desc=>pipeline(desc),
  createTexture:texture,
  createCommandEncoder() { return {
    beginRenderPass(desc) {
      const rec = { desc, binds: [], pipeline:null, calls:[] };
      if (capture) passes.push(rec);
      return {
        setBindGroup(i,group) {rec.binds[i]=group;},
        draw(...args) {rec.calls.push(args);},
        setPipeline(p) {rec.pipeline=p;},
        end() {}
      };
    }, finish() {return 1;}
  }; },
  queue: { writeTexture(){}, copyExternalImageToTexture(){}, submit(){},
    writeBuffer(buffer, offset, data) { if (capture) writes.push({buffer,offset,data:data.slice()}); },
    async onSubmittedWorkDone() {} }
};
Object.defineProperty(globalThis,'navigator',{value:{gpu:{
  requestAdapter:async()=>({info:{isFallbackAdapter:false},requestDevice:async()=>device}),
  getPreferredCanvasFormat:()=> 'bgra8unorm'
}}});
const canvas = {width:1920,height:1080,getContext:()=>({configure(){},getCurrentTexture:()=>texture({name:'display-'+nextFrame++})})};
globalThis.fetch = async name => {
  const data=await readFile(at('public/coast/'+name.split('/').at(-1)));
  return new Response(data);
};
globalThis.createImageBitmap = async () => ({ width:64,height:64,close(){} }); // Wind load is only bootstrap, not pixel/descriptor evidence.
const gpu = await openGPU(canvas);
const paired = await openPairedGPU(canvas,{residentGraph:await createResidentGraph(wasm)});
assert.ok(gpu&&paired);
function initTargets(width,height) {
  canvas.width=width; canvas.height=height;
  const [scene, reflection] = gpu.resize();
  const [sceneB,reflectionB]=paired.resize();
  instance.cut();
  return {
    A:{scene:scene.texture,reflection:reflection.texture,mips:reflection.count},
    B:{scene:sceneB.texture,reflection:reflectionB.texture,mips:reflectionB.count}
  };
}
let targets=initTargets(1920,1080);
const cam=new PerspectiveCamera(65,1920/1080,.12,6800), clip=new Matrix4(), inverse=new Matrix4();
cam.coordinateSystem=WebGPUCoordinateSystem;
const landscape=[p=>p.draw(11,21),p=>p.draw(12,22),p=>p.draw(13,23)], weather=[p=>{p.draw(3);p.draw(1538,512);}];
function traceAndCheck(target, n) {
  const final=passes.at(-1), reflection=passes[0], opaque=passes[target.mips], weather=passes[target.mips+1];
  const slot=['', ''].map((_,s)=>s); // The sampled texture must alternate; stable abstract handles assigned per target generation.
  const t = final.desc.colorAttachments[1].view.texture;
  const s = final.binds[1].entries[1].resource.texture;
  if (!target.history) target.history=packet[(n-1)*3+2]===0?[t,s]:[s,t];
  assert.equal(passes.length,n);
  assert.equal(reflection.desc.colorAttachments[0].resolveTarget.texture,target.reflection);
  assert.deepEqual(reflection.calls,[[11,21],[12,22],[13,23]]);
  assert.deepEqual(opaque.calls,reflection.calls);
  assert.deepEqual(weather.calls,[[3],[1538,512]]);
  assert.deepEqual(final.calls,[[3]]);
  assert.equal(opaque.desc.colorAttachments[0].view.texture,target.scene);
  const observed=[[1,0,0]];
  for (let i=1;i<target.mips;++i) {
    const p=passes[i], last=p.binds[0].entries[0].resource;
    const view=p.desc.colorAttachments[0].view;
    assert.equal(last.texture,target.reflection); assert.equal(view.texture,target.reflection);
    observed.push([2,last.mip,view.mip]); assert.deepEqual(p.calls,[[3]]);
  }
  observed.push([3,0,0],[4,0,0],[5,target.history.indexOf(s),target.history.indexOf(t)]);
  assert.deepEqual(Array.from(packet.subarray(0,n*3)),observed.flat());
  assert.equal(writes.length,3);
  assert.ok(writes.every(x=>x.offset===0));
  for (const [data, expected] of [[writes[0].data,current],[writes[1].data,mirrored],[writes[2].data,temporal]]) {
    assert.deepEqual(Buffer.from(data.buffer,data.byteOffset,data.byteLength),Buffer.from(expected.buffer,expected.byteOffset,expected.byteLength));
  }
}
capture=true;
const repeated = new Set([10,12,5500]);
for (let frame=0;frame<poses.length/8;frame++) {
  if (frame===1800||frame===4000) {
    capture=false; targets=initTargets(frame===1800?64:1920,frame===1800?64:1080); capture=true;
  }
  if (frame===1000||frame===2000) { gpu.resetHistory(); paired.resetHistory(); instance.cut(); }
  const index=(repeated.has(frame)?frame-1:frame)*8;
  cam.position.fromArray(poses,index);
  cam.quaternion.fromArray(poses,index+3);
  cam.fov=poses[index+7]; cam.aspect=canvas.width/canvas.height;
  cam.updateProjectionMatrix();cam.updateMatrixWorld();
  clip.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
  inverse.copy(cam.matrixWorld).setPosition(0,0,0).multiply(cam.projectionMatrixInverse);
  current.set(clip.elements,0); current.set(inverse.elements,16);
  current.set([cam.position.x,cam.position.y,cam.position.z,frame/60,canvas.width,canvas.height,1,cam.projectionMatrix.elements[5]],32);
  writes.length=0; passes.length=0;
  const n=instance.plan(targets.A.mips);
  views=groups=0;
  await gpu.draw(current,landscape,weather);
  const originalAlloc=[views,groups];
  traceAndCheck(targets.A,n);
  writes.length=0; passes.length=0;
  views=groups=0;
  await paired.draw(current,landscape,weather);
  traceAndCheck(targets.B,n);
  if(![0,1,1800,1801,4000,4001].includes(frame)){
    assert.deepEqual([views,groups],[1,0]); // Only the current swapchain image.
    assert.deepEqual(originalAlloc,[13+2*(targets.A.mips-1),targets.A.mips]);
  }
}
// Main compiled world path: the added layer is scheduled once, after weather and
// before the temporal resolve. Switching the host mode preserves the instance/clock.
let worldClock=0,worldAdvances=0,worldEncodes=0,worldTarget=texture({name:'fixture-world'});
const traceLayer={
  resize(){},
  advance(seconds,override){worldClock=override??seconds;worldAdvances++},
  encode({encoder}) {
    worldEncodes++;
    const pass=encoder.beginRenderPass({colorAttachments:[{view:worldTarget.createView()}]});
    pass.draw(301);pass.end();
    return worldTarget.createView();
  }
};
paired.installWorldLayer(traceLayer);
for(const mode of ['stock','resident']){
  paired.setWorldGraph(mode);
  passes.length=0;writes.length=0;
  await paired.draw(current,landscape,weather,{worldTick:48});
  assert.equal(worldClock,48);
  assert.equal(passes.length,targets.B.mips+4);
  assert.deepEqual(passes.at(-2).calls,[[301]]);
  assert.equal(passes.at(-1).binds[1].entries[0].resource.texture,worldTarget.name);
}
assert.equal(worldAdvances,2);assert.equal(worldEncodes,2);
assert.equal(instance.plan(0),0);assert.equal(instance.plan(8),0);assert.equal(instance.plan(7,2),0);
console.log(JSON.stringify({
  pinnedRidgeGpuJsSha256:createHash('sha256').update(pristineSource).digest('hex'),
  routeFrames:poses.length/8, orderPassChecks:poses.length/8, exactUniformBlocksPerFrame:[160,160,80],
  explicitCuts:2, resizes:2, deliberateStationaryPoses:repeated.size, candidateFrames:poses.length/8, combinedModeSwitchChecks:2,
  trace:'actual original gpu.draw and instrumented C-owned gpu.draw on non-rendering recorder; stubbed landscape/weather payloads and wind decode', gpuRendered:false
},null,2));
