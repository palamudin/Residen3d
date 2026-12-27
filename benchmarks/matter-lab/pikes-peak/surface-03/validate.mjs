import {create,globals} from 'webgpu';
import fs from 'node:fs';
import assert from 'node:assert/strict';
Object.assign(globalThis,globals);
const native=create(['backend='+ (process.env.VULKAN?'vulkan':'null')]);
const adapter=await native.requestAdapter();
assert(adapter,'No WebGPU adapter');
const d=await adapter.requestDevice();
const source=fs.readFileSync(process.argv[2]||'Pikes-Peak-Surface-01.html','utf8');
const dispatch=source.match(/^const shader=(.*);$/m)[1];
const lookup=source.match(/const roadLookupWGSL=`([^\x60]*)`/)[1];
const shader=JSON.parse(dispatch).replace('// LOOKUP',lookup);
for(const v of [true,false]){
 const text=shader.replace('__SHARED_MUD_01__',String(v)).replace('__READ_AHEAD_03__',String(v));
 const m=d.createShaderModule({code:text,label:'Shared surface '+v});
 const report=(await m.getCompilationInfo()).messages;
 for(const e of report)console.log(e.type,e.lineNum,e.message);
 assert.equal(report.filter(e=>e.type==='error').length,0);
 console.log('Full packed shader validates:',v);
}
if(!process.env.VULKAN){d.destroy();process.exit(0)}
const get=(a,b)=>shader.slice(shader.indexOf(a),shader.indexOf(b,shader.indexOf(a)));
const wg=get('fn sealedHash','fn rainRest')+get('fn sealedPool','fn sealedDepth')+get('fn mudNumbers01','fn clay37')+
`
fn sat(v:f32)->f32{return clamp(v,0.,1.);}
@group(0) @binding(0) var<storage,read> in0:array<vec4f>;
@group(0) @binding(1) var<storage,read_write> out:array<vec4f>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id:vec3u){
 let i=id.x; let q=in0[i];let x=q.x;let s=q.y;
 let pair=mudNumbers01(sealedNoise(vec2f(8.*x,5.*s))-.5,sealedPool(x,s),q.z,q.w);
 let w=1.-smoothstep(5.45,5.95,abs(x));
 out[i]=vec4f(pair.x*w,max(pair.x,pair.y)*w,max(0.,pair.y-pair.x)*w,0.);
}
`;
const pipe=await d.createComputePipelineAsync({layout:'auto',compute:{module:d.createShaderModule({code:wg}),entryPoint:'main'}});
const hash=source.match(/^function hash01.*$/m)[0],noise=source.match(/^function valnoise.*$/m)[0],mud=source.slice(source.indexOf('function mudNumbers01'),source.indexOf('function sealedDepth'));
const js=new Function('function lim(v,a=0,b=1){return Math.min(b,Math.max(a,v))};function smooth(a,b,v){const t=lim((v-a)/(b-a));return t*t*(3-2*t)};function lerp(a,b,t){return a+(b-a)*t};'+hash+noise+mud+';return mudNumbers01')();
const N=2048,size=N*16,values=new Float32Array(N*4);
for(let j=0;j<N;j++)values.set([6.2*Math.sin(j*17.39),Math.floor(j/128)*1250+((j*37)%101)*.061,Math.cos(j*.37)*.72,Math.sin(j*.17)*.014],j*4);
const make=(usage)=>d.createBuffer({size,usage});
const buf=make(GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST),out=make(GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC),read=make(GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST);
d.queue.writeBuffer(buf,0,values);
const g=d.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:buf}},{binding:1,resource:{buffer:out}}]});
const e=d.createCommandEncoder(),p=e.beginComputePass();p.setPipeline(pipe);p.setBindGroup(0,g);p.dispatchWorkgroups(N/64);p.end();e.copyBufferToBuffer(out,0,read,0,size);
d.queue.submit([e.finish()]);await read.mapAsync(GPUMapMode.READ);
const floats=new Float32Array(read.getMappedRange());let max=0;
for(let j=0;j<N;j++){
 const i=j*4,{solid,level,water}=js(values[i+1],values[i],values[i+2],values[i+3]);
 for(const [k,v] of [solid,level,water].entries())max=Math.max(max,Math.abs(v-floats[i+k]));
}
assert(max<.00025,{max});console.log('JS vs dispatched WGSL',N,'max delta mm',max*1000,adapter.info);
read.unmap();d.destroy();process.exit(0);
