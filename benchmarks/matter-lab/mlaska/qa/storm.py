"""Check weather against the actual FFT and WGSL water projection (requires check-spectrum.py dependencies).

Run python qa/storm.py. These are uniform-depth probes of one model cove,
not a field survey, a simulation of fetch history, or hardware frame times.
"""
import base64
import importlib.util
import hashlib
import json
from pathlib import Path
import subprocess

import numpy as np
import wgpu

spec = importlib.util.spec_from_file_location('spectrum', Path(__file__).with_name('check-spectrum.py'))
fft = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fft)
CHOP = fft.SOURCE.with_name('chop.wgsl')
COUNT = 8192
CASES = [(0., 0.), (3.9, 0.), (6.8, 0.), (6.8, .93), (13., 0.), (13., .93), (20., 1.)]
TIMES = [2.75, 6.5, 12.125]
CONTINUITY = [(900., 12.99), (900., 13.), (900., 13.01)]

PREFIX = '''
struct Weather { eye: vec4f, met: vec4f }
@group(0) @binding(0) var<uniform> C: Weather;
@group(0) @binding(2) var sm: sampler;
'''
TEST = '''
struct Reading { heights: vec4f, slopes: vec4f }
@group(0) @binding(1) var<storage,read_write> results: array<Reading>;
@compute @workgroup_size(64)
fn probe(@builtin(global_invocation_id) id:vec3u){
 let q=(fract(vec2f(.754877666,.569840291)*f32(id.x))-.5)*vec2f(168.,106.)-vec2f(0.,60.);
 let h=swell(q,4.5);
 let edge=swell(q,0.);
 let thin=swell(q,.16);
 let f=shoalSpectrum(q,4.5,.001,0.);
 results[id.x]=Reading(vec4f(h.y,length(edge),thin.y,length(h.xz)),
       vec4f(f.d.yz+f.e.yz,(f.a.w+f.b.w+.65*f.c.w)*.98,seaGust(q)));
}
'''


def run():
    adapter = wgpu.gpu.request_adapter_sync()
    device = adapter.request_device_sync()
    js = json.loads(subprocess.check_output(['node','-e',fft.NODE,str(fft.SOURCE),'[]']))
    cards = [(t,w) for t in TIMES for w,r in CASES] + CONTINUITY
    rains = [r for t in TIMES for w,r in CASES] + [0.]*len(CONTINUITY)
    size = (fft.N,fft.N,fft.LAYERS)
    tex = device.create_texture(size=size,format='rgba16float',
             usage=wgpu.TextureUsage.COPY_DST | wgpu.TextureUsage.TEXTURE_BINDING)
    sm = device.create_sampler(address_mode_u='repeat',address_mode_v='repeat',mag_filter='linear',min_filter='linear')
    param = device.create_buffer(size=32,usage=wgpu.BufferUsage.COPY_DST | wgpu.BufferUsage.UNIFORM)
    out = device.create_buffer(size=COUNT*32,usage=wgpu.BufferUsage.STORAGE | wgpu.BufferUsage.COPY_SRC)
    shader = device.create_shader_module(code=PREFIX+CHOP.read_text()+TEST)
    pipe = device.create_compute_pipeline(layout='auto',compute=dict(module=shader,entry_point='probe'))
    group = device.create_bind_group(layout=pipe.get_bind_group_layout(0),entries=[
        dict(binding=0,resource=dict(buffer=param)),dict(binding=1,resource=dict(buffer=out)),
        dict(binding=2,resource=sm),dict(binding=23,resource=tex.create_view(dimension='2d-array'))])
    samples = []
    for (t,wind), rain, surface in zip(cards,rains,fft.compute(device,js['code'],base64.b64decode(js['seeds']),cards),strict=True):
        device.queue.write_texture(dict(texture=tex),surface.astype('<f2'),
                dict(bytes_per_row=fft.N*8,rows_per_image=fft.N),size)
        device.queue.write_buffer(param,0,np.array([0,0,0,t,rain,wind,0,0],dtype='f'))
        cmd = device.create_command_encoder()
        p = cmd.begin_compute_pass()
        p.set_pipeline(pipe)
        p.set_bind_group(0,group)
        p.dispatch_workgroups(COUNT//64)
        p.end()
        device.queue.submit([cmd.finish()])
        samples.append(np.frombuffer(device.queue.read_buffer(out),'<f4').astype(float).reshape(COUNT,8))
    a = np.stack(samples)
    if not np.isfinite(a).all():
        raise ValueError('Non-finite weather response')
    jump = float(np.max(np.abs(np.diff(a[-len(CONTINUITY):,:,[0,7]],axis=0))))
    fields = a[:-len(CONTINUITY)].reshape(len(TIMES),len(CASES),COUNT,8)
    results = []
    for i,(wind,rain) in enumerate(CASES):
        s = fields[:,i].reshape(-1,8)
        results.append(dict(wind=wind, rain=rain, offshore_4sigma_m=4*np.std(s[:,0]),
            shallow_4sigma_m=4*np.std(s[:,2]), short_slope_rms=np.sqrt(np.mean((s[:,4:6]**2).sum(1))),
            high_compression_share=np.mean(s[:,6]>.19)))
    still, evening, cloud, shower, gust, storm, gale = results
    dry = float(np.max(a[:,:,1]))
    same_swell = all(np.array_equal(fields[:,i,:,:4],fields[:,i+1,:,:4]) for i in [2,4])
    passed = (dry==0 and jump<.008 and same_swell and
              still['offshore_4sigma_m'] < evening['offshore_4sigma_m'] < cloud['offshore_4sigma_m'] and
              cloud['offshore_4sigma_m']*2 < storm['offshore_4sigma_m'] < gale['offshore_4sigma_m'] and
              shower['short_slope_rms'] > cloud['short_slope_rms']*1.15 and
              storm['short_slope_rms'] > gust['short_slope_rms']*1.15 and
              storm['high_compression_share'] > cloud['high_compression_share']*2 and
              gale['shallow_4sigma_m'] < .08)
    print(json.dumps(dict(adapter=str(adapter.info.get('device')), samples_per_time=COUNT, seconds=TIMES,
        spectrum_sha256=hashlib.sha256(fft.SOURCE.read_bytes()).hexdigest(),
        chop_sha256=hashlib.sha256(CHOP.read_bytes()).hexdigest(), cases=results,
        stationary_dry_max_m=dry, rain_preserves_swell=same_swell,
        max_jump_height_or_gust_across_13ms_at_900s=jump,passed=bool(passed)),indent=2,allow_nan=False))
    if not passed:
        raise SystemExit(1)


if __name__=='__main__':
    run()
