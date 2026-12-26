"""Compile the complete shader and test five haze profiles across a depth step.
Run with Python 3.12, Playwright and Chromium on a trusted local build.
The HTTP fixture is intercepted in the test process.
"""
import json, sys, os
from pathlib import Path
from playwright.sync_api import sync_playwright
source=Path(sys.argv[1] if len(sys.argv)>1 else Path(__file__).resolve().parent.parent/'Pikes-Peak-Residen3d-R33.html')
s=source.read_text('utf8')
w=json.JSONDecoder().raw_decode(s.split('const shader=',1)[1])[0]
w=w.replace('// LOOKUP',s.split('const roadLookupWGSL=`',1)[1].split('`;',1)[0])
probe = '''
@group(0) @binding(0) var moments:texture_2d<f32>;
@group(0) @binding(1) var<storage,read_write> results:array<vec4f>;
fn zView(uv:vec2f)->f32{return select(6.,18.,uv.x>=.5);}
''' + w[w.index('fn matched33'):w.index('@fragment fn scatterFS')] + '''
@compute @workgroup_size(16) fn test(@builtin(global_invocation_id) id:vec3u){
let uv=vec2f((f32(id.x)+.5)/16.,.5);let z=zView(uv);
let m=matched33(uv,z);
results[id.x]=m;
}'''
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),headless=True,args=['--enable-unsafe-webgpu'])
 p=b.new_page()
 p.route('http://127.0.0.1/**', lambda r:r.fulfill(content_type='text/html',body='<html></html>'))
 p.goto('http://127.0.0.1/')
 print(p.evaluate(r"""async ([full,w])=>{
  const a=await navigator.gpu.requestAdapter();if(!a)throw Error('WebGPU required');
  const d=await a.requestDevice(); const info=await d.createShaderModule({code:full}).getCompilationInfo();
  if(info.messages.length)throw new Error(info.messages.map(e=>e.lineNum+' '+e.message).join('\n'));
  const module=d.createShaderModule({code:w});const pipeline=await d.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'test'}});
  const tex=d.createTexture({size:[4,2],format:'rgba16float',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});
  const out=d.createBuffer({size:256,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
  const read=d.createBuffer({size:256,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
  const bind=d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:tex.createView()},{binding:1,resource:{buffer:out}}]});
  const report=[];
  for(const [front,back] of [[0,8],[1,8],[3,0],[0,0],[3,8]]){
   const contents=new Float16Array(32);
   for(let i=0;i<8;i++){const rear=i%4>=2?back:0; contents.set([front+rear,.5*(front+rear),0,2*front+12*rear],4*i)}
   d.queue.writeTexture({texture:tex},contents,{bytesPerRow:32},[4,2]);
   const enc=d.createCommandEncoder();const pass=enc.beginComputePass();pass.setPipeline(pipeline);pass.setBindGroup(0,bind);pass.dispatchWorkgroups(1);pass.end();
   enc.copyBufferToBuffer(out,0,read,0,256);d.queue.submit([enc.finish()]);await read.mapAsync(GPUMapMode.READ);
   const result=[...new Float32Array(read.getMappedRange())];read.unmap();
   for(let i=0;i<16;i++){const rear=i>=8?back:0;if(Math.abs(result[4*i]-front-rear)>.0001||Math.abs(result[4*i+3]-2*front-12*rear)>.0001)throw new Error('bad depth at '+i+' '+result[4*i]);}
   report.push([front,back,result[4*7],result[4*8]]);
  }
  return report
 }""",[w,probe]))
 b.close()
