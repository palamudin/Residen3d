"""Probe old tile offsets on the actual Mlaska WGSL spectrum, independent of the camera.
Run python qa/check-chop.py for JSON on stdout. Requires check-spectrum.py's dependencies.
"""
import base64
import hashlib
import importlib.util
import json
from pathlib import Path
import subprocess

import numpy as np
import wgpu

spec = importlib.util.spec_from_file_location('spectrum',Path(__file__).with_name('check-spectrum.py'))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
SOURCE = m.SOURCE.with_name('chop.wgsl')
COUNT = 8192
PERIODS = [85., 12., 2.1, .37]

TEST = """
struct Out{raw:vec4f, pair:vec4f, across:vec4f, shore:vec4f, first:vec4f, second:vec4f}
@group(0) @binding(0) var<storage,read_write> data:array<Out>;
fn rotated(u:vec2f,L:f32,c:i32,r:vec2f)->vec4f{
 // Probe along both inverse-rotated lattice axes to catch a merely rotated tile.
 return vec4f(band((u+vec2f(r.x,-r.y))*L,L,c).yz,band((u+r.yx)*L,L,c).yz);
}
@compute @workgroup_size(64)
fn check(@builtin(global_invocation_id) id:vec3u){
 let c=i32(id.y)+1;
 let L=array<f32,4>(85.,12.,2.1,.37)[id.y];
 let u=6.*fract(vec2f(.754877666,.569840291)*f32(id.x))-3.;
 let dx=vec2f(1,0);
 let dz=vec2f(0,1);
 let baseline=textureSampleLevel(windSea,sm,u+.00390625,c,0.).yz;
 let rawX=textureSampleLevel(windSea,sm,u+dx+.00390625,c,0.).yz;
 let rawZ=textureSampleLevel(windSea,sm,u+dz+.00390625,c,0.).yz;
 let central=band(u*L,L,c).yz;
 let movedX=band((u+dx)*L,L,c).yz;
 let movedZ=band((u+dz)*L,L,c).yz;
 let delta=length(swell(u*L,0.));
 let sampleSea=shoalSpectrum(u*L,2.,.007);
 let total=sampleSea.a+sampleSea.b+sampleSea.c+sampleSea.d+sampleSea.e;
 data[id.y*8192u+id.x]=Out(vec4f(baseline,rawX),vec4f(central,movedX),
   vec4f(rawZ,movedZ),vec4f(delta,total.yz,sampleSea.rough),
   rotated(u,L,c,seaPrimary(c)),rotated(u,L,c,seaSecondary(c)));
}
"""

def run():
    t,wind=m.CARDS[0]
    js=json.loads(subprocess.check_output(['node','-e',m.NODE,str(m.SOURCE),json.dumps([[t,wind]])]))
    adapter=wgpu.gpu.request_adapter_sync()
    device=adapter.request_device_sync()
    surface=next(m.compute(device,js['code'],base64.b64decode(js['seeds']))).astype('<f2')
    size=(m.N,m.N,m.LAYERS)
    tex=device.create_texture(size=size,format='rgba16float',
        usage=wgpu.TextureUsage.COPY_DST|wgpu.TextureUsage.TEXTURE_BINDING)
    device.queue.write_texture(dict(texture=tex),surface,dict(bytes_per_row=m.N*8,rows_per_image=m.N),size)
    sm=device.create_sampler(address_mode_u='repeat',address_mode_v='repeat',mag_filter='linear',min_filter='linear')
    output=device.create_buffer(size=len(PERIODS)*COUNT*96,
        usage=wgpu.BufferUsage.STORAGE|wgpu.BufferUsage.COPY_SRC)
    code='''struct Mock{eye:vec4f,met:vec4f}
const C=Mock(vec4f(0.,0.,0.,%s),vec4f(0.,%s,0.,0.));
@group(0) @binding(2) var sm:sampler;
'''%(t,wind) + SOURCE.read_text() + TEST
    shader=device.create_shader_module(code=code)
    pipe=device.create_compute_pipeline(layout='auto',compute=dict(module=shader,entry_point='check'))
    group=device.create_bind_group(layout=pipe.get_bind_group_layout(0),entries=[
        dict(binding=0,resource=dict(buffer=output)),dict(binding=2,resource=sm),
        dict(binding=23,resource=tex.create_view(dimension='2d-array'))])
    enc=device.create_command_encoder()
    gpu=enc.begin_compute_pass()
    gpu.set_pipeline(pipe)
    gpu.set_bind_group(0,group)
    gpu.dispatch_workgroups(COUNT//64,len(PERIODS))
    gpu.end()
    device.queue.submit([enc.finish()])
    data=np.frombuffer(device.queue.read_buffer(output),'<f4').astype(float).reshape(len(PERIODS),COUNT,24)
    if not np.isfinite(data).all():
        raise RuntimeError('Invalid floating point values')
    error=float(np.abs(data[:,:,12]).max())
    results=[]
    for L,x in zip(PERIODS,data):
        def corr(a,b):
            return float(np.corrcoef(x[:,a:a+2].ravel(),x[:,b:b+2].ravel())[0,1])
        old=[corr(0,2),corr(0,8)]
        now=[corr(4,6),corr(4,10)]
        first=[corr(4,16),corr(4,18)]
        second=[corr(4,20),corr(4,22)]
        gain=float(np.std(x[:,4:6])/np.std(x[:,:2]))
        results.append(dict(period_m=L,raw_xz=old,projected_xz=now,rms_gain=gain,
                        projected_primary_axes=first,projected_secondary_axes=second,
                        passed=min(old)>.9999 and max(map(abs,now+first+second))<.08 and .88<gain<1.14))
    passed=all(item['passed'] for item in results) and error==0.
    print(json.dumps(dict(check='Slope correlation one original tile away along world and both rotated lattice axes',
            adapter=str(adapter.info.get('device')),seconds=t,wind_m_s=wind,points_per_layer=COUNT,
            chop_wgsl_sha256=hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
            dry_shore_max_motion_m=error,bands=results,passed=passed),indent=2,allow_nan=False))
    if not passed:
        raise SystemExit(1)

if __name__=='__main__':
    run()
