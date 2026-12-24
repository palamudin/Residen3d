"""Run python qa/grove-motion.py with NumPy and wgpu-py.

Call the production tree and blade vertex bodies as compute functions.
These motion tests use representative packed instances and fixed eyes.
They do not test page culling, shadow updates, raster coverage or speed.
"""
import json
from pathlib import Path
import re

import numpy as np
import wgpu

ROOT = Path(__file__).resolve().parents[1]
DISTANCES = [30.99, 31.01, 35., 41., 49.99, 50.01, 52., 80., 140.]
CLOCKS = [0., .125, .25, .5, 1., 1.5, 2., 3., 4., 4.]
WINDS = [0., 13.]
COUNT = 24

PROBE = """
@group(0) @binding(0) var<storage,read> cases:array<vec4f>;
@group(0) @binding(1) var<storage,read_write> output:array<vec4f>;
@compute @workgroup_size(32)
fn probe(@builtin(global_invocation_id) id:vec3u){
 let v=cases[id.x];
 let dist=v.x;
 let speed=v.y;
 let time=v.z;
 let k=v.w;
 let phi=k*2.39996;
 let yaw=fract(.381*k+.13);
 let aim=vec3f(cos(phi),0.,sin(phi));
 let ground=vec3f(8.*sin(1.6*phi),1.8,14.*cos(.83*phi));
 let height=4.+.32*k;
 // scene.js encodes the ground pivot in 1/128 units of plant height.
 let units=32.+(k%5.)*8.;
 let h=units/128.;
 let a=vec4f(ground+vec3f(0.,height*h,0.),height*.69);
 let b=vec4f(height,k%4.,1.,yaw-units);
 C.eye=vec4f(a.xyz+aim*dist,time);
 C.right=vec4f(-aim.z,0.,aim.x,1.);
 C.opt.w=1.;
 C.surf.y=speed;
 C.surf.w=time*speed;
 C.beam.w=time;
 let c=tree(a,b,0u);
 let ga=vec4f(ground,.18);
 let gb=vec4f(.35,.1,yaw,(k%3.)+.2);
 let j=id.x*7u;
 output[j]=vec4f(rootPoint(c,vec3f(0.,-h,0.))-ground,0.);
 output[j+1u]=vec4f(rootPoint(c,vec3f(0.,.5,0.))-(a.xyz+vec3f(0.,height*.5,0.)),0.);
 output[j+2u]=vec4f(c.axis0.w,c.axis1.w,c.axis2.w,0.);
 output[j+3u]=vec4f(c.weights,0.);
 output[j+4u]=vec4f(blade(ga,gb,0u).p,0.);
 output[j+5u]=vec4f(blade(ga,gb,select(2u,6u,k%3.==1.)).p,0.);
 let halfway=(.5-h)*.5;
 output[j+6u]=vec4f(rootPoint(c,vec3f(0.,halfway,0.))-(a.xyz+vec3f(0.,height*halfway,0.)),0.);
}
"""


def source():
    render = (ROOT/'render.wgsl').read_text()
    flora = (ROOT/'flora.wgsl').read_text()
    blade = (ROOT/'blade.wgsl').read_text()
    distance = (ROOT/'distance.wgsl').read_text()
    # Keep the actual proxy assembly, view selection, curve and position
    # reconstruction. Only strip entry point annotations on arguments.
    pre = [render.splitlines()[0], 'var<private> C:View;',
           render[render.index('fn sunR('):render.index('fn lightAt(')]]
    for token in ('fn sat(', 'fn sq(', 'fn safeN(', 'fn corner(', 'struct V{'):
        pre.append(next(l for l in (render+distance).splitlines() if l.startswith(token)))
    src = '\n'.join(pre) + '\n' + flora[:flora.index('struct Tip{')]
    src += flora[flora.index('fn rootPoint('):flora.index('fn leafField(')] + blade
    def callable_vertex(match):
        return re.sub(r'@vertex |@location\(\d+\)|@builtin\(vertex_index\)', '', match[0])
    return re.sub(r'@vertex fn (tree|blade)\(.*?->', callable_vertex, src) + PROBE


def run():
    adapter = wgpu.gpu.request_adapter_sync()
    device = adapter.request_device_sync()
    cases = np.array([[d, w, t, k] for d in DISTANCES for w in WINDS
                      for t in CLOCKS for k in range(COUNT)], dtype='<f4')
    module = device.create_shader_module(code=source())
    pipeline = device.create_compute_pipeline(layout='auto', compute=dict(module=module, entry_point='probe'))
    usage = wgpu.BufferUsage
    inputs = device.create_buffer_with_data(data=cases, usage=usage.STORAGE)
    results = device.create_buffer(size=cases.nbytes*7, usage=usage.STORAGE | usage.COPY_SRC)
    group = device.create_bind_group(layout=pipeline.get_bind_group_layout(0), entries=[
        dict(binding=b, resource=dict(buffer=v)) for b, v in enumerate([inputs, results])])
    encoder = device.create_command_encoder()
    p = encoder.begin_compute_pass()
    p.set_pipeline(pipeline)
    p.set_bind_group(0, group)
    p.dispatch_workgroups(len(cases)//32)
    p.end()
    device.queue.submit([encoder.finish()])
    data = np.frombuffer(device.queue.read_buffer(results), '<f4')
    a = data.reshape(len(DISTANCES), len(WINDS), len(CLOCKS), COUNT, 7, 4)[..., :3].astype(float)
    if not np.isfinite(a).all():
        raise ValueError('Nonfinite motion')
    root, tip, frame, weights, foot, grass, mid = np.moveaxis(a, -2, 0)

    def max_length(delta):
        return float(np.linalg.norm(delta, axis=-1).max())

    def sway(field):
        positions = field[:, 1, :-1]
        delta = positions-positions.mean(axis=1, keepdims=True)
        return np.sqrt(np.mean((delta**2).sum(axis=-1), axis=(1, 2)))

    trees = sway(tip)
    tufts = sway(grass)
    report = dict(adapter=adapter.info['device'], instances=COUNT, clocks_s=CLOCKS, winds_m_s=WINDS,
        rms_motion_m=[dict(distance=d, tree=trees[i], grass=tufts[i]) for i,d in enumerate(DISTANCES)],
        tree_root_max_m=max_length(root), grass_root_max_m=max_length(foot-foot[:, :1, :1]),
        mid_curve_error_m=max_length(mid-.25*tip), tree_step_across_50m=max_length(tip[5]-tip[4]),
        grass_step_across_31m=max_length(grass[1]-grass[0]),
        frame_switches=int(np.any(frame!=frame[:, :1, :1], axis=-1).sum()),
        weight_change_max=float(np.abs(weights-weights[:, :1, :1]).max()),
        frozen_ticks_identical=np.array_equal(a[:, :, -1], a[:, :, -2]),
        calm_identical=np.array_equal(a[:, 0], np.broadcast_to(a[:, 0, :1], a[:, 0].shape)),
        calm_tree_max_m=max_length(tip[:, 0]))
    checks = dict(roots=max(report['tree_root_max_m'], report['grass_root_max_m']) < 5.e-6,
        # The halfway point goes through sin/cos rotations in both
        # directions. Allow 0.2 mm for shader transcendental precision.
        quadratic_bend=report['mid_curve_error_m'] < .0002,
        distant_sway=bool(trees[6:].min() > .005 and tufts[2:4].min() > .001),
        smooth_transition=max(report['tree_step_across_50m'],report['grass_step_across_31m']) < .001,
        fixed_rest_views=report['frame_switches']==0 and report['weight_change_max'] < 1.e-6,
        frozen=report['frozen_ticks_identical'], calm=report['calm_identical'] and report['calm_tree_max_m'] < 5.e-6)
    print(json.dumps(dict(**report, checks=checks, passed=all(checks.values())), indent=2, allow_nan=False))
    if not all(checks.values()):
        raise SystemExit(1)


if __name__ == '__main__':
    run()
