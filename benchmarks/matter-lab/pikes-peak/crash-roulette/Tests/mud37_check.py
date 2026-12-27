"""Compile the production WebGPU shader and compare actual generated clay heights to physics."""
import json,sys,os
from pathlib import Path
from playwright.sync_api import sync_playwright
s=Path(sys.argv[1] if len(sys.argv)>1 else 'Crash-Roulette.html').read_text(encoding='utf-8')
assert 'fn clay37(' in s, 'Use a trusted R37 or later build'
code=json.JSONDecoder().raw_decode(s.split('const shader=')[1])[0]
lookup=s.split('const roadLookupWGSL=`')[1].split('`;')[0]
shader=code.replace('// LOOKUP',lookup)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),headless=True,args=['--disable-dev-shm-usage','--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface','--disable-gpu-watchdog'])
    p=b.new_page()
    p.route("http://127.0.0.1/**",lambda r:r.fulfill(body='<p>Compiling</p>',content_type='text/html; charset=utf-8'))
    p.goto('http://127.0.0.1/')
    result=p.evaluate("""async shader=>{
 const a=await navigator.gpu?.requestAdapter();
 if(!a)throw Error('WebGPU adapter unavailable');
 const d=await a.requestDevice();
 const c=d.createShaderModule({code:shader});
 const info=await c.getCompilationInfo();
 window.dev=d;
 return info.messages.map(e=>[e.type,e.lineNum,e.linePos,e.message,shader.split('\\n')[e.lineNum-1]]);
}""",shader)
    print('Compilation',result[:8],flush=True)
    assert not [x for x in result if x[0]=='error']
    header="""var<private> basePage:f32;
fn roadOrigin()->f32{return basePage;}
"""
    def pick(name):
      i=shader.index('fn '+name+'(')
      j=shader.index('}',i)
      assert shader[i:j].count('{')==1
      return shader[i:j+1]+'\n'
    code=header+'var<private> clayBase37:f32;\n'+''.join(pick(name) for name in ('sat','sealedHash','sealedNoise','sealedPool','clodField','clay37'))+"""
@group(0) @binding(0) var<storage,read_write> samples:array<vec4f>;
@compute @workgroup_size(64) fn test(@builtin(global_invocation_id) id:vec3u){
let v=samples[id.x];
basePage=floor(v.y/128.+.5)*128.;
clayBase37=v.w;
let p=sealedPool(v.x,v.y);
let h=clay37(vec2f(v.x,v.y-basePage),p,v.z);
samples[id.x]=vec4f(h.x,h.y,max(h.x,h.y),p);
}
"""
    js='\n'.join(next(l for l in s.splitlines() if l.startswith('function '+name+'(')) for name in ['hash01','valnoise'])
    errors=p.evaluate("""async code=>{
const smooth=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t)};
const lerp=(a,b,t)=>a+(b-a)*t;
"""+js+"""
const count=4096, rows=new Float32Array(count*4),d=window.dev;
const pressure=[0,.06,.35,1,-.05,-.5,-.7,.75];
for(let i=0;i<count;i++){
 const x=9*(hash01(i,122)-.5),s=19900*hash01(i,533),cut=pressure[i%8],bed=.009*(hash01(i,771)-.5);
 rows.set([x,s,cut,bed],4*i)
}
const size=rows.byteLength;
let a=d.createBuffer({size,usage:GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST|GPUBufferUsage.STORAGE});
let b=d.createBuffer({size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
d.queue.writeBuffer(a,0,rows);
const module=d.createShaderModule({code});
const pipe=await d.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'test'}});
const g=d.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:a}}]});
const enc=d.createCommandEncoder(),pass=enc.beginComputePass();
pass.setPipeline(pipe);pass.setBindGroup(0,g);pass.dispatchWorkgroups(count/64);
pass.end();enc.copyBufferToBuffer(a,0,b,0,size);d.queue.submit([enc.finish()]);await b.mapAsync(GPUMapMode.READ);
const out=new Float32Array(b.getMappedRange());
let height=0,water=0,surface=0,wet=0,raised=0,buried=0;
for(let i=0;i<count;i++){
 let k=4*i;const [x,s,cut,bed]=rows.subarray(k,k+4);
 const pool=smooth(.24,.81,.66*valnoise(.63*x,.33*s)+.34*valnoise(1.82*x,.93*s));
 const c=valnoise(8*x,5*s)-.5;
 const floor=bed+.016+.014*(.5-pool)+.010*c-.043*Math.max(0,cut)+(.099+.036*c)*Math.max(0,-cut);
 const line=.004+.008*pool;
 height=Math.max(height,Math.abs(out[k]-floor));water=Math.max(water,Math.abs(out[k+1]-line));surface=Math.max(surface,Math.abs(out[k+2]-Math.max(floor,line)));
 if(out[k+2]===out[k+1])wet++;
 if(cut<0&&out[k]>bed+.016+.014*(.5-pool)+.010*c)raised++;
 if(cut===1&&out[k]<out[k+1])buried++;
}
return {count,height,water,surface,wet,raised,buried};
}""",code)
    print('WebGPU vs double reference',errors)
    assert errors['raised']==1536 and errors['buried']==512
    assert max(errors['height'],errors['water'],errors['surface'])<.0003
    b.close()
