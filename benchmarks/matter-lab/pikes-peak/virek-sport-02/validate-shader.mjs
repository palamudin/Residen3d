import fs from 'node:fs';
import assert from 'node:assert/strict';
import {create,globals} from '../validator/node_modules/webgpu/index.js';
Object.assign(globalThis,globals);
globalThis.gpu=create(['backend=null']);
const adapter=await gpu.requestAdapter();
const d=await adapter.requestDevice();
const meta=[
 ['cabinVS','cabinFS',[0,1,2,5,6,7,12,13,15,21,22,23,28,55,56]],
 ['cabinVS','crackFS',[0,1,2,5,13,22]],
 ['shadowCar',null,[0,1,2,5,13]],
 ['geo','shade',[0,1,2,4,5,6,7,12,13,14,15,22,23,28,42,50,55,56,57,58,59,60,61,73,75]]
];
const geo={arrayStride:40,attributes:[{shaderLocation:0,format:'float32x3',offset:0},{shaderLocation:1,format:'float32x3',offset:12},{shaderLocation:2,format:'float32x4',offset:24}]};
const rest={arrayStride:40,attributes:[{shaderLocation:3,format:'float32x3',offset:0}]};
const reports=[];
for(const file of ['../sport-shader.wgsl','shader.wgsl']){
 const lookup=fs.readFileSync('Pikes-Peak-Sport-02.html','utf8').match(/const roadLookupWGSL=`([\s\S]*?)`;/)[1];
 const code=fs.readFileSync(file,'utf8').replace('// LOOKUP',lookup).replace('__SHARED_MUD_01__','true').replace('__READ_AHEAD_03__','true');
 const module=d.createShaderModule({code,label:file});
 const info=await module.getCompilationInfo(),errors=info.messages.filter(x=>x.type==='error');
 if(errors.length){console.log(errors.map(m=>[m.lineNum,m.linePos,m.message]));throw Error(file+' shader compile');}
 for(const [v,f,list] of meta){
  const ids=file==='shader.wgsl'&&f==='cabinFS'?list.filter(i=>i!==15):list;
  for(const shade27 of f==='shade'?[false,true]:[false]){
   d.pushErrorScope('validation');
   const targets=f?[{format:'rgba16float',...(f==='crackFS'?{blend:{color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha',operation:'add'},alpha:{srcFactor:'one',dstFactor:'zero',operation:'add'}}}:{})}]:[];
   let pip;
   try{pip=await d.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:v,buffers:v==='cabinVS'?[geo,rest]:[geo]},fragment:f?{module,entryPoint:f,targets,...(shade27?{constants:{shade27:1}}:{})}:undefined,primitive:{topology:'triangle-list',cullMode:'none'},depthStencil:{format:'depth32float',depthCompare:'less-equal',depthWriteEnabled:f!=='crackFS'}})}catch(e){console.log(file,v,f,e.message);throw e;}
   function resource(n){
    const decl=code.match(new RegExp('@group\\(0\\) @binding\\('+n+'\\) var(?:<([^>]+)>)? [^:]+:([^;]+);'));
    assert(decl,n);
    let type=decl[2].trim(),space=decl[1]||'';
    if(space){return {buffer:d.createBuffer({size:space.includes('uniform')?65536:1<<20,usage:space.includes('uniform')?GPUBufferUsage.UNIFORM:GPUBufferUsage.STORAGE})}}
    if(type==='sampler'||type==='sampler_comparison')return d.createSampler(type==='sampler'?{minFilter:'linear',magFilter:'linear'}:{compare:'less'});
    const format=type.includes('depth')?'depth32float':'rgba8unorm';
    const array=type.includes('_array');
    return d.createTexture({size:[4,4,array?2:1],format,usage:GPUTextureUsage.TEXTURE_BINDING}).createView(array?{dimension:'2d-array'}:{});
   }
   const bg=d.createBindGroup({layout:pip.getBindGroupLayout(0),entries:ids.map(binding=>({binding,resource:resource(binding)}))});
   const error=await d.popErrorScope();if(error){console.log(file,v,f,error.message);throw Error(error.message);}
   reports.push({file,v,f,shade27,bindings:ids.length,passed:true});console.log(file,v,f,shade27,'validated');
  }
 }
}
fs.writeFileSync('shader-check.json',JSON.stringify(reports,null,2));
