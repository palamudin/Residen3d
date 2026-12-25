import json,sys,subprocess,numpy as np,wgpu as g
f=sys.argv[1]
s=open(f).read()
w=json.JSONDecoder().raw_decode(s.split('const shader=',1)[1])[0].replace('// LOOKUP',s.split('const roadLookupWGSL=`',1)[1].split('`;',1)[0])
w+="""
@group(0) @binding(119) var<storage,read> samples:array<vec2f>;
@group(0) @binding(120) var<storage,read_write> bufferOut:array<vec4f>;
@compute @workgroup_size(64)
fn compare(@builtin(global_invocation_id) id:vec3u){
 let j=id.x;let p=samples[j];
 bufferOut[2u*j]=vec4f(profileAt(p.x,p.y),0.);
 bufferOut[2u*j+1u]=frostPatch(p.x);
}
"""
records=subprocess.check_output(['node','-e',r"""
const fs=require('node:fs');
const html=fs.readFileSync(process.argv[1],'utf8');
const sim=html.slice(html.lastIndexOf('const ROUTE_NOTE ='),html.indexOf('// The demo only commands pedals'));
const sp=html.slice(html.indexOf(' const spine=new Float32Array(20200*12)'),html.indexOf(' const stride=403;',html.indexOf(' const spine=new Float32Array(20200*12)')));
const {profileAt,hash01,smooth,spine}=new Function('globalThis',sim+';'+sp+';return {profileAt,hash01,smooth,spine}')({});
const p=new Float32Array(16384*12),eps=1e-5;
for(let j=0;j<16384;j++){
 let s=Math.fround(hash01(j,12)*20000),x=Math.fround(hash01(j,512)*13.2-6.6);
 let a=[s,x];
 for(let g of [0,1]){
  const fx=(profileAt(s,x+eps,g)-profileAt(s,x-eps,g))*.5/eps;
  const fs=(profileAt(s+eps,x,g)-profileAt(s-eps,x,g))*.5/eps;
  a.push(profileAt(s,x,g),fx,fs)
 }
 const i=Math.floor(s/43),d=s-(43*i+12+19*hash01(i,127)),r=2.9+3.4*hash01(i,333);
 const m=smooth(.29,.47,hash01(i,138))*(.51+.49*smooth(16660,16940,s));
 a.push(m,d,r,i);p.set(a,12*j)
}
process.stdout.write(Buffer.concat([Buffer.from(spine.buffer),Buffer.from(p.buffer)]))
""",f])
a=np.frombuffer(records,dtype='f').reshape(-1,12)
spine=a[:20200]; samples=a[20200:]
device=g.gpu.request_adapter_sync().request_device_sync()
print(device.adapter.info['device'])
pipe=device.create_compute_pipeline(layout='auto',compute={'module':device.create_shader_module(code=w),'entry_point':'compare'})
B=g.BufferUsage
data={0:device.create_buffer(size=2048,usage=B.UNIFORM|B.COPY_DST),15:device.create_buffer_with_data(data=spine,usage=B.STORAGE),119:device.create_buffer_with_data(data=samples[:,:2].copy(),usage=B.STORAGE),120:device.create_buffer(size=16384*32,usage=B.STORAGE|B.COPY_SRC)}
group=device.create_bind_group(layout=pipe.get_bind_group_layout(0),entries=[dict(binding=k,resource={'buffer':v}) for k,v in data.items()])
for road in [0,1]:
 u=np.zeros(512,'f');u[47]=road;device.queue.write_buffer(data[0],0,u)
 enc=device.create_command_encoder();cp=enc.begin_compute_pass()
 cp.set_pipeline(pipe);cp.set_bind_group(0,group);cp.dispatch_workgroups(256);cp.end();device.queue.submit([enc.finish()])
 got=np.frombuffer(device.queue.read_buffer(data[120]),'f').reshape(-1,8)
 errs=np.abs(got[:,:3]-samples[:,2+road*3:5+road*3]).max(0)
 patches=np.abs(got[:,4:]-samples[:,8:]).max(0)
 print('Mode',road,'max y, dx, ds errors',errs,'patch max errors m,d,r,i',patches)
 assert errs.max()<1e-5
 assert patches[1]<.002 and patches[[0,2,3]].max()<1e-5
