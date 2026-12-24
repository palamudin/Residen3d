"""Run python qa/blade-joins.py with NumPy and wgpu-py.

Exercise both index ranges on the production vertex function. Only grass
and broad leaves switch topology. The probe tests geometry, not shading.
"""
import json
from pathlib import Path
import re

import numpy as np
import wgpu

ROOT = Path(__file__).resolve().parents[1]
DIST = [1., 3., 4.85, 4.999, 5.]
WIND = [0., 13.]
TIME = [0., .25, 1., 2., 3.]
COUNT = 16  # per species
PROBE = """
@group(0) @binding(0) var<storage,read> cases:array<vec4f>;
@group(0) @binding(1) var<storage,read_write> result:array<vec4f>;
@compute @workgroup_size(64)
fn probe(@builtin(global_invocation_id) id:vec3u){
 if(id.x>=60u){return;}
 let v=cases[id.y];
 let k=floor(v.w*.5);
 let phi=2.39996*k+.31;
 let dir=vec3f(cos(phi),0.,sin(phi));
 let a=vec4f(6.*sin(phi),.65,9.*cos(2.*phi),.18);
 let b=vec4f(.18+.012*k,fract(.71*k+.08),fract(.381*k+.13),v.w%2.+.24);
 C.eye=vec4f(a.xyz+dir*v.x,v.z);
 C.right=vec4f(-dir.z,0.,dir.x,1.);
 C.opt.w=1.;
 C.surf.y=v.y;
 C.surf.w=v.y*v.z;
 C.beam.w=v.z;
 let o=blade(a,b,id.x);
 let j=4u*(id.y*60u+id.x);
 result[j]=vec4f(o.p,o.d.x);
 result[j+1u]=vec4f(o.n,o.widthCoord);
 result[j+2u]=vec4f(o.color,o.d.y);
 result[j+3u]=o.rest;
}
"""


def source():
    render, flora, distance, blade = [(ROOT/(name+'.wgsl')).read_text()
                                     for name in ['render', 'flora', 'distance', 'blade']]
    pre = [render.splitlines()[0], 'var<private> C:View;',
           render[render.index('fn sunR('):render.index('fn lightAt(')],
           flora[:flora.index('fn breezeAt(')]]
    for token in ['fn sat(', 'fn sq(', 'fn safeN(', 'fn corner(']:
        pre.append(next(line for line in (render+'\n'+distance).splitlines() if line.startswith(token)))
    # Strip only the entry-point arguments. Keep all output attributes.
    blade = re.sub(r'@vertex fn blade\(.*?->', lambda m: re.sub(
        r'@vertex |@location\(\d+\)|@builtin\(vertex_index\)', '', m[0]), blade)
    return '\n'.join(pre + [blade, PROBE])


def run():
    adapter = wgpu.gpu.request_adapter_sync()
    device = adapter.request_device_sync()
    cases = np.array([[d, w, t, k] for d in DIST for w in WIND for t in TIME
                      for k in range(COUNT*2)], dtype='<f4')
    module = device.create_shader_module(code=source())
    pipe = device.create_compute_pipeline(layout='auto', compute=dict(module=module, entry_point='probe'))
    usage = wgpu.BufferUsage
    inputs = device.create_buffer_with_data(data=cases, usage=usage.STORAGE)
    results = device.create_buffer(size=cases.nbytes*60*4, usage=usage.STORAGE | usage.COPY_SRC)
    group = device.create_bind_group(layout=pipe.get_bind_group_layout(0), entries=[
        dict(binding=i, resource=dict(buffer=b)) for i, b in enumerate([inputs, results])])
    enc = device.create_command_encoder()
    p = enc.begin_compute_pass()
    p.set_pipeline(pipe)
    p.set_bind_group(0, group)
    p.dispatch_workgroups(1, len(cases))
    p.end()
    device.queue.submit([enc.finish()])
    shape = (len(DIST), len(WIND), len(TIME), COUNT, 2)
    data = np.frombuffer(device.queue.read_buffer(results), '<f4').reshape(*shape, 60, 16)
    assert np.isfinite(data).all()
    far = data[..., :20, :].reshape(*shape, 5, 2, 2, 16)
    near = data[..., 20:, :].reshape(*shape, 5, 4, 2, 16)
    leaf = near[..., 1, :, :, :, :]
    seam = leaf[..., [0, 2], -1, :, :] - leaf[..., [1, 3], 0, :, :]
    # At 4.85 m and beyond, each edge follows the old quad exactly.
    t = np.linspace(0., 1., 4)[:, None, None]
    line = far[..., :1, :, :3]*(1.-t) + far[..., 1:, :, :3]*t
    error = np.linalg.norm(near[..., :3]-line, axis=-1)
    # Strand zero begins at a root in both species. Leaf one completes it.
    root = near[..., 0, 0, :, :3]
    tip = np.stack([near[..., s, s, -1, :, :3] for s in (0, 1)], axis=4)
    motion = tip[:, 1]-tip[:, 1].mean(axis=1, keepdims=True)
    rms = np.sqrt(np.mean((motion**2).sum(axis=-1), axis=(1, 2, 4)))
    report = dict(adapter=adapter.info['device'], distances_m=DIST, wind_m_s=WIND, time_s=TIME,
        vertices=int(len(cases)*60), max_leaf_join_gap_m=float(np.linalg.norm(seam[..., :3], axis=-1).max()),
        max_join_attribute_error=float(np.abs(seam[..., 3:]).max()),
        max_edge_error_4_85_to_5_m=float(error[2:].max()), max_curve_at_1_m=float(error[0].max()),
        max_root_motion_m=float(np.linalg.norm(root-root[:, :1, :1], axis=-1).max()),
        min_rms_tip_motion_m=dict(grass=float(rms[:, 0].min()), leaf=float(rms[:, 1].min())))
    checks = dict(finite=True, joins=bool(np.abs(seam).max()<5.e-6),
        morph=bool(error[2:].max()<5.e-6 and error[0].max()>.005),
        rooted=report['max_root_motion_m']<5.e-6, wind=bool(rms.min()>.003),
        calm=bool(np.all(near[:, 0]==near[:, 0, :1])))
    print(json.dumps(dict(**report, checks=checks, passed=all(checks.values())), indent=2, allow_nan=False))
    if not all(checks.values()):
        raise SystemExit(1)


if __name__ == '__main__':
    run()
