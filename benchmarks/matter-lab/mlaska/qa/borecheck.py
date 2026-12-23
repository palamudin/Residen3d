"""Check WGSL rock response on synthetic forward, reverse, dry and still water.
Uses wgpu-py and NumPy. Run from the Mlaska source root.
"""
import wgpu,numpy as np
from pathlib import Path
a=wgpu.gpu.request_adapter_sync()
d=a.request_device_sync()
prefix='@group(0) @binding(7) var clampSam:sampler;fn sat(x:f32)->f32{return clamp(x,0.,1.); }'
code=prefix+Path('bore.wgsl').read_text()+"""
@group(0) @binding(0) var<storage,read_write> dest:array<vec4f>;
@compute @workgroup_size(8,8) fn probeBore(@builtin(global_invocation_id) p:vec3u){
 let k=p.z/5u;
 let center=array<vec2f,5>(vec2f(-8.,-1.52),vec2f(-4.,-.77),vec2f(-1.,-1.184),vec2f(1.6,-.66),vec2f(5.7,-1.21))[p.z%5u];
 let q=center+(vec2f(p.xy)-vec2f(48.,56.))*.012;
 let v=array<f32,5>(1.3,-1.3,0.,1.3,1.3)[k];
 let h=array<f32,5>(.115,.115,.115,0.,1.)[k];
 dest[p.z*10752u+p.y*96u+p.x]=rockBore(q,h,v,4.5);
}
"""
sh=d.create_shader_module(code=code)
U=wgpu.BufferUsage;T=wgpu.TextureUsage
buf=d.create_buffer(size=96*112*25*16,usage=U.STORAGE|U.COPY_SRC)
tex=d.create_texture(size=(384,1536,1),format='rgba8unorm',usage=T.COPY_DST|T.TEXTURE_BINDING)
d.queue.write_texture(dict(texture=tex),Path('assets/bore').read_bytes(),dict(bytes_per_row=384*4,rows_per_image=1536),(384,1536,1))
samp=d.create_sampler(min_filter='linear',mag_filter='linear')
p=d.create_compute_pipeline(layout='auto',compute={'module':sh,'entry_point':'probeBore'})
bg=d.create_bind_group(layout=p.get_bind_group_layout(0),entries=[dict(binding=0,resource=dict(buffer=buf)),dict(binding=7,resource=samp),dict(binding=26,resource=tex.create_view())])
e=d.create_command_encoder()
g=e.begin_compute_pass();g.set_pipeline(p);g.set_bind_group(0,bg);g.dispatch_workgroups(12,14,25)
g.end();d.queue.submit([e.finish()])
x=np.frombuffer(d.queue.read_buffer(buf),'<f4').reshape(5,5,112,96,4)
assert np.isfinite(x).all() and (x[2:]==0.).all()
assert np.all(x[:2,:,:,:,2].max((2,3))>.001)
assert x[...,3].min()>=-.0411 and x[...,3].max()<=.0611
assert np.all((x[...,2]>=0.) & (x[...,2]<=1.))
print(a.info['device'],x.size//4,'samples')
print('min',x.min((0,1,2,3)))
print('max',x.max((0,1,2,3)))
print('peak aeration per rock', x[:2,:,:,:,2].max((2,3)))
