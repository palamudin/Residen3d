"""Check that the original three metre caustic period has disappeared.
Use the shipped ray-splat data, simulated waves and WGSL on a compute adapter.
"""
import base64
import importlib.util
import json
from pathlib import Path
import subprocess
import numpy as np
import wgpu

spec = importlib.util.spec_from_file_location('spectrum',Path(__file__).with_name('check-spectrum.py'))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
root=m.SOURCE.parent
adapter=wgpu.gpu.request_adapter_sync()
device=adapter.request_device_sync()
t,wind=m.CARDS[0]
js=json.loads(subprocess.check_output(['node','-e',m.NODE,str(m.SOURCE),json.dumps([[t,wind]])]))
surface=next(m.compute(device,js['code'],base64.b64decode(js['seeds']))).astype('<f2')

def array(size,fmt,bpp,pixels,layer=0):
    tex=device.create_texture(size=size,format=fmt,
        usage=wgpu.TextureUsage.COPY_DST|wgpu.TextureUsage.TEXTURE_BINDING)
    device.queue.write_texture(dict(texture=tex,origin=(0,0,layer)),pixels,
        dict(bytes_per_row=size[0]*bpp,rows_per_image=size[1]),(size[0],size[1],size[2]-layer))
    return tex.create_view(dimension='2d-array')

tex=array((m.N,m.N,m.LAYERS),'rgba16float',8,surface)
tiles=array((512,512,19),'rgba8unorm',4,(root/'assets/focus').read_bytes(),18)
sm=device.create_sampler(address_mode_u='repeat',address_mode_v='repeat',mag_filter='linear',min_filter='linear')
n=32768
out=device.create_buffer(size=n*8*4,usage=wgpu.BufferUsage.STORAGE|wgpu.BufferUsage.COPY_SRC)
code="""struct Mock{eye:vec4f,met:vec4f,sun:vec4f}
const C=Mock(vec4f(0.,0.,0.,%s),vec4f(0.,%s,0.,0.),vec4f(.36,.8,.48,0.));
@group(0) @binding(0) var<storage,read_write> output:array<vec4f>;
@group(0) @binding(1) var tiles:texture_2d_array<f32>;
@group(0) @binding(2) var sm:sampler;
"""%(t,wind)+(root/'chop.wgsl').read_text()
optics=(root/'optics.wgsl').read_text()
code+=optics[optics.index('fn lensPatch'):]
code+="""
fn oldFocus(p:vec2f)->f32 {
 let t=C.eye.w;
 let projectionUV=p/3.;
 let a=textureSampleLevel(tiles,sm,projectionUV+vec2f(-.036,.025)*t,18,0.);
 let b=textureSampleLevel(tiles,sm,projectionUV.yx+vec2f(.027,.037)*t+.062*(a.rg-.5),18,0.);
 return 1.91*a.x*a.x+2.3*b.y*b.y+.88*b.x*b.x;
}
@compute @workgroup_size(64) fn probe(@builtin(global_invocation_id) id:vec3u){
 let p=vec2f(f32(id.x % 256u)*.1747-22.,f32(id.x/256u)*.2198-31.);
 let x=p+vec2f(3,0); let z=p+vec2f(0,3);
 output[2u*id.x]=vec4f(oldFocus(p),oldFocus(x),oldFocus(z),0.);
 output[2u*id.x+1u]=vec4f(focusedSun(p,1.2,1.1),focusedSun(x,1.2,1.1),focusedSun(z,1.2,1.1),0.);
}"""
pipe=device.create_compute_pipeline(layout='auto',compute=dict(module=device.create_shader_module(code=code),entry_point='probe'))
group=device.create_bind_group(layout=pipe.get_bind_group_layout(0),
    entries=[dict(binding=k,resource=v) for k,v in [(0,dict(buffer=out)),(1,tiles),(2,sm),(23,tex)]])
enc=device.create_command_encoder()
gpu=enc.begin_compute_pass()
gpu.set_pipeline(pipe)
gpu.set_bind_group(0,group)
gpu.dispatch_workgroups(n//64)
gpu.end()
device.queue.submit([enc.finish()])
samples=np.frombuffer(device.queue.read_buffer(out),'<f4').reshape(n,2,4)[:,:,:3]
assert np.isfinite(samples).all()
a,b=[np.corrcoef(x.T)[0,1:] for x in samples.transpose(1,0,2)]
print(json.dumps(dict(adapter=adapter.info['device'],points=n,depth=1.2,
    old3mXZ=a.tolist(),new3mXZ=b.tolist(),newStd=float(samples[:,1,0].std())),indent=2))
assert a.min()>.99 and np.abs(b).max()<.09 and samples[:,1,0].std()>.1
