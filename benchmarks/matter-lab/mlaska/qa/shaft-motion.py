"""Run python qa/shaft-motion.py with NumPy and wgpu-py.

Move a submerged eye forward on a frozen ray. The light integral over
the lost prefix plus the remaining path should reproduce the original.
Only the light source is synthetic. This isolates quadrature from the
FFT, scene visibility, exposure, optical attenuation and frame rate.
"""
import json
from pathlib import Path

import numpy as np
import wgpu

ROOT = Path(__file__).resolve().parents[1]
N = 4096

LIGHT = """
var<private> uniformLight:bool;
fn shaftSource(p:vec3f)->f32{
 if(uniformLight){return 1.;}
 return .55+.27*sin(dot(p,vec3f(3.8,.64,-2.4)))+.16*cos(dot(p,vec3f(1.6,-.73,6.1)));
}
"""
PROBE = """
@group(0) @binding(0) var<storage,read> cases:array<vec4f>;
@group(0) @binding(1) var<storage,read_write> result:array<vec2f>;
@compute @workgroup_size(64)
fn probe(@builtin(global_invocation_id) id:vec3u){
 let a=cases[2u*id.x]; let b=cases[2u*id.x+1u];
 var eye=a.xyz; var ray=b.xyz; var path=a.w;
 switch id.y {
  case 1u: {path=b.w;}
  case 2u: {eye+=ray*b.w;path-=b.w;}
  case 3u: {eye+=ray*path;ray=-ray;}
  case 4u: {uniformLight=true;}
  default: {}
 }
 // 08 averaged these six camera-relative samples. Scale the average
 // by metres so it has the same units as the new unnormalized integral.
 var old=0.;
 for(var i=0;i<6;i++){
  old+=shaftSource(eye+ray*path*(.084+.1666*f32(i)));
 }
 result[5u*id.x+id.y]=vec2f(old*path/6.,shaftIntegral(eye,ray,path));
}
"""


def run():
    rng = np.random.default_rng(218)
    cases = np.empty((N, 8), dtype='<f4')
    cases[:, :3] = rng.uniform([-32, -6, -110], [45, -1, -24], (N, 3))
    cases[:, 3] = rng.uniform(.6, 11.99, N)
    ray = cases[:, 4:7]
    ray[:] = rng.normal(size=(N, 3))
    ray[:6] = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 0, -1], [1, 1, 1], [-1, 1e-7, 0]]
    ray /= np.linalg.norm(ray, axis=1, keepdims=True)
    cases[:, 1] -= np.maximum(0, ray[:, 1]*cases[:, 3])
    cases[:, 7] = rng.uniform(.05, .45, N)

    post = (ROOT/'post.wgsl').read_text()
    block = post[post.index('// BEGIN SHAFT INTEGRATION'):post.index('// END SHAFT INTEGRATION')]
    helpers = [line for f in ['render.wgsl', 'distance.wgsl']
               for line in (ROOT/f).read_text().splitlines() if line.startswith(('fn sat(', 'fn safeN('))]
    adapter = wgpu.gpu.request_adapter_sync()
    device = adapter.request_device_sync()
    module = device.create_shader_module(code='\n'.join([*helpers, LIGHT, block, PROBE]))
    pipe = device.create_compute_pipeline(layout='auto', compute=dict(module=module, entry_point='probe'))
    usage = wgpu.BufferUsage
    args = device.create_buffer_with_data(data=cases, usage=usage.STORAGE)
    out = device.create_buffer(size=N*5*8, usage=usage.STORAGE | usage.COPY_SRC)
    group = device.create_bind_group(layout=pipe.get_bind_group_layout(0), entries=[
        dict(binding=i, resource=dict(buffer=b)) for i, b in enumerate([args, out])])
    enc = device.create_command_encoder()
    p = enc.begin_compute_pass()
    p.set_pipeline(pipe)
    p.set_bind_group(0, group)
    p.dispatch_workgroups(N//64, 5)
    p.end()
    device.queue.submit([enc.finish()])
    data = np.frombuffer(device.queue.read_buffer(out), '<f4').reshape(N, 5, 2).astype(float)
    assert np.isfinite(data).all()
    full, prefix, tail, reverse, constant = data.transpose(1, 2, 0)
    split = np.abs(full - prefix - tail)
    flip = np.abs(full - reverse)
    unit = np.abs(constant - cases[:, 3])
    variability = np.std(full / cases[:, 3], axis=1)
    metrics = {name: dict(split_p95=np.percentile(split[k], 95), split_max=split[k].max(),
                          reverse_max=flip[k].max(), constant_max=unit[k].max(),
                          path_mean_std=variability[k])
               for k, name in enumerate(['legacy_six_taps', 'world_cells'])}
    print(json.dumps(dict(adapter=adapter.info['device'], rays=N, advance_m=[.05, .45],
                          path_m=[.6, 11.99], results=metrics), indent=2))
    assert full.min() > 0 and variability[1] > .01
    assert unit[1].max() < .0001
    assert max(split[1].max(), flip[1].max()) < .001
    assert np.percentile(split[1], 95) < .01*np.percentile(split[0], 95)


if __name__ == '__main__':
    run()
