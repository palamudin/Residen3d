import {create,globals} from 'webgpu';
import fs from 'node:fs';import assert from 'node:assert/strict';
Object.assign(globalThis,globals);
const native=create(['backend='+(process.env.VULKAN?'vulkan':'null')]);
globalThis.testDawn=native;
const adapter=await native.requestAdapter();assert(adapter);
const d=await adapter.requestDevice();
const source=fs.readFileSync(process.argv[2]||'Pikes-Peak-Surface-03.html','utf8');
const exact=JSON.parse(source.match(/^const shader=(.*);$/m)[1]);
const pick=(a,b)=>exact.slice(exact.indexOf(a),exact.indexOf(b,exact.indexOf(a)));
const wg=pick('fn sealedHash','fn rainRest')+pick('fn bedDice','const readAhead03')+pick('const readAhead03','fn strata')
 .replace('__READ_AHEAD_03__','true')+`
fn sat(t:f32)->f32{return clamp(t,0.,1.);}
@group(0) @binding(0) var<storage,read> v:array<vec4f>;
@group(0) @binding(1) var<storage,read_write> o:array<vec4f>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) t:vec3u){
 let i=t.x;if(i>=arrayLength(&v)){return;}
 let a=v[i];let d=a.z;let origin=a.w;
 let dx=vec2f(d*.00083,0.);
 let dy=vec2f(0.,d*d*.00083/1.16);
 let p=readAheadCues03(a.xy-vec2f(0.,origin),dx,dy,origin,0.);
 let worn=readAheadCues03(a.xy-vec2f(0.,origin),dx,dy,origin,.9);
 let fade=lookAheadFade03(d,0.);
 o[i]=vec4f(p.pale*fade,p.mineral*fade,worn.pale*fade,length(p.facet)*fade);
}`;
const pipeline=await d.createComputePipelineAsync({layout:'auto',compute:{module:d.createShaderModule({code:wg}),entryPoint:'main'}});
const N=2048,views=[5,10,14,18,25,35,44,55,65,75,86,95],count=N*views.length*2;
const v=new Float32Array(count*4);
for(let k=0;k<views.length;k++){
 for(let r=0;r<2;r++)for(let j=0;j<N;j++){
  const s=16256+(.9*Math.sin(j*4.1)+1)*26,x=5.2*Math.sin(j*0.8);
  v.set([x,s,views[k],r?16384:16256],(k*2*N+r*N+j)*4);
 }
}
const buf=(usage)=>d.createBuffer({size:v.byteLength,usage});
const a=buf(GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST),b=buf(GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC);
const out=buf(GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST);
d.queue.writeBuffer(a,0,v);
const enc=d.createCommandEncoder(),p=enc.beginComputePass();p.setPipeline(pipeline);
p.setBindGroup(0,d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:a}},{binding:1,resource:{buffer:b}}]}));
p.dispatchWorkgroups(count/64);p.end();enc.copyBufferToBuffer(b,0,out,0,v.byteLength);d.queue.submit([enc.finish()]);
await out.mapAsync(GPUMapMode.READ);
const f=new Float32Array(out.getMappedRange());
const report=[];
for(let k=0;k<views.length;k++){
 let white=0,features=0,mean=0,meanPatch=0,seam=0;
 for(let j=0;j<N;j++){
  const i=(k*2*N+j)*4;
  const p=f[i],patch=f[i+1],worn=f[i+2];
  assert(Number.isFinite(p)&&Number.isFinite(patch));
  assert(worn<=p+1e-5);
  white+=+(p>.022);features+=+(Math.abs(patch)>.026);
  mean+=p;meanPatch+=Math.abs(patch);
  for(let c=0;c<4;c++)seam=Math.max(seam,Math.abs(f[i+c]-f[i+N*4+c]));
 }
 assert(seam<.0008,{seam});
 report.push({distance:views[k],readablePaleSamples:white,patchSamples:features,meanPale:mean/N,meanPatch:meanPatch/N,seam});
}
assert(report.find(r=>r.distance===18).readablePaleSamples>100);
assert(report.find(r=>r.distance===35).readablePaleSamples>20);
assert(report.find(r=>r.distance===75).meanPale<report.find(r=>r.distance===35).meanPale);
assert(report.find(r=>r.distance===44).patchSamples>100);
assert(report.find(r=>r.distance===86).readablePaleSamples===0);
console.log(JSON.stringify(report,null,2));out.unmap();d.destroy();process.exit(0);
