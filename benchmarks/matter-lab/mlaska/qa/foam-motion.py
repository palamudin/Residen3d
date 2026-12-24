"""Check foam motion with python qa/foam-motion.py (Node, NumPy, wgpu-py).

Optional --frames DIR writes five raw alpha panels per tick (requires Pillow).
These are fixed-light plan views of raftFilm, before scene occlusion, wind
displacement or water shading. They are neither screenshots nor timing tests.
"""
import argparse
import io
import json
from pathlib import Path
import subprocess

import numpy as np
import wgpu

ROOT = Path(__file__).resolve().parents[1]
ROCKS = np.array([[-8., -1.52, .18], [-4., -.77, .145], [-1., -1.184, .20],
                  [1.6, -.66, .124], [5.7, -1.21, .174]])
STARTS = (746, 1220)  # rising and returning flow, 200 Hz
SECONDS = np.array([.44248, .885, 3.62])
VELOCITY = np.array([.239, -.171])
SHIFTS = SECONDS[:, None] * VELOCITY
LAGS = [2, *np.rint(200*SECONDS).astype(int).tolist()]
SIDE, PX = 160, .004
PACKET_BYTES = 96*56*16*2 + 3072*20*4+8192
offsets = (np.arange(SIDE) - (SIDE-1)*.5) * PX
grid = np.stack(np.meshgrid(offsets, offsets), -1)
POS = ROCKS[:, None, None, :2] + grid
# Compare the annuli outside the rocks, excluding their nominal footprints.
MASK = np.linalg.norm(grid, axis=-1)[None] > ROCKS[:, 2, None, None]

PREFIX = """
struct Light { sun:vec4f, met:vec4f }
const C = Light(vec4f(.36,.8,.48,0.), vec4f(0.));
fn sat(x:f32)->f32{return clamp(x,0.,1.);}
fn sq(x:f32)->f32{return x*x;}
fn safeN(v:vec3f)->vec3f{return v*inverseSqrt(max(dot(v,v),1e-10));}
"""
TEST = """
@group(0) @binding(1) var<storage,read> samples:array<vec4f>;
@group(0) @binding(2) var<storage,read_write> out:array<vec4f>;
@compute @workgroup_size(64)
fn probe(@builtin(global_invocation_id) id:vec3u){
 let p=samples[id.x];
 out[id.x]=raftFilm(p.xy,PIXEL,p.z,p.w,vec3f(0.,1.,0.));
}
""".replace('PIXEL', str(PX))


def packets():
    ticks = sorted({t+lag for t in STARTS for lag in [0, *LAGS]})
    req = json.dumps(dict(ticks=ticks, shifts=SHIFTS.tolist()))
    raw = io.BytesIO(subprocess.check_output(['node', ROOT/'qa/foam-trace.cjs', req]))
    meta = json.loads(raw.readline())
    assert meta['DT'] == .005 and meta['raftBytes'] == PACKET_BYTES
    frames = {}
    for t in ticks:
        mesh = np.frombuffer(raw.read(meta['surfaceBytes']), '<f4')
        frames[t] = (mesh.reshape(meta['NZ']+1, meta['PROFILE'], 8), raw.read(meta['raftBytes']))
    moved = [raw.read(meta['raftBytes']) for _ in SHIFTS]
    assert len(moved[-1]) == meta['raftBytes'] and not raw.read()
    return frames, moved, meta['decay']


def sample_stocks(mesh):
    # Decode the wet and drained bytes at each vertex as in breaker().
    # Interpolate on the bent shore grid. Avoid multivalued lip regions.
    lanes = mesh[:, 0, 0]
    z = mesh[:, :, 2] - .008*lanes[:, None]**2
    packed = mesh[:, :, 5].astype(int)
    fields = np.stack([packed & 255, packed >> 8, mesh[:, :, 6]*255], axis=-1)/255
    samples = []
    for view in POS:
        x, y = view[0, :, 0], view[:, 0, 1]
        indices = np.searchsorted(lanes, x)-1
        a, b = indices.min(), indices.max()+1
        stripe = []
        for row in range(a, b+1):
            assert np.all(np.diff(z[row]) >= 0), 'Sample outside the single-valued region'
            stripe.append([np.interp(y, z[row], f) for f in fields[row].T])
        stripe = np.array(stripe).T
        i = indices-a
        f = (x-lanes[indices])/(lanes[indices+1]-lanes[indices])
        samples.append(np.moveaxis(stripe[:, :, i]*(1-f) + stripe[:, :, i+1]*f, 1, 2))
    return np.stack(samples)


def probe(device):
    src = PREFIX + (ROOT/'cells.wgsl').read_text() + (ROOT/'foam.wgsl').read_text() + TEST
    shader = device.create_shader_module(code=src)
    pipeline = device.create_compute_pipeline(layout='auto', compute=dict(module=shader, entry_point='probe'))
    n = MASK.size
    buf = wgpu.BufferUsage
    inputs = device.create_buffer(size=n*16, usage=buf.STORAGE | buf.COPY_DST)
    rafts = device.create_buffer(size=PACKET_BYTES, usage=buf.STORAGE | buf.COPY_DST)
    results = device.create_buffer(size=n*16, usage=buf.STORAGE | buf.COPY_SRC)
    group = device.create_bind_group(layout=pipeline.get_bind_group_layout(0), entries=[
        dict(binding=b, resource=dict(buffer=v)) for b, v in [(1, inputs), (2, results), (32, rafts)]])
    points = np.empty((*MASK.shape, 4), dtype='<f4')

    def draw(packet, stocks, shift=0):
        points[..., :2] = POS + shift
        points[..., 2:] = stocks
        device.queue.write_buffer(inputs, 0, points)
        device.queue.write_buffer(rafts, 0, packet)
        encoder = device.create_command_encoder()
        p = encoder.begin_compute_pass()
        p.set_pipeline(pipeline)
        p.set_bind_group(0, group)
        p.dispatch_workgroups(n//64)
        p.end()
        device.queue.submit([encoder.finish()])
        film = np.frombuffer(device.queue.read_buffer(results), '<f4').reshape(points.shape)
        assert np.isfinite(film).all()
        alpha = film[..., 0].astype(float)
        assert alpha.min() >= -1.e-5 and alpha.max() <= 1.00001
        return alpha
    return draw


def detail(alpha):
    # Suppress broad coverage changes. A recirculating texture can repeat
    # exactly even while the amount of air changes from one frame to another.
    area = np.pad(alpha, ((0,0), (6,5), (6,5)), mode='edge').cumsum(1).cumsum(2)
    blur = (area[:,11:,11:] - area[:,:-11,11:] - area[:,11:,:-11] + area[:,:-11,:-11])/121
    return (alpha-blur)[MASK]


def corr(a, b):
    return float(np.corrcoef(detail(a), detail(b))[0, 1])


def worst_rock(a, b):
    # One recurring wake can disappear in a pooled statistic.
    cuts = MASK.sum(axis=(1, 2)).cumsum()[:-1]
    pairs = zip(np.split(detail(a), cuts), np.split(detail(b), cuts))
    return max(abs(np.corrcoef(x, y)[0, 1]) for x, y in pairs)


def flow_corr(a, b, displacement):
    # The packet reports signed cross-shore speed, in m/s. Compare the
    # next frame along this flow vs the same distance in reverse. We do
    # not fit optical flow or use the material centres as a predictor.
    y = np.clip(np.arange(SIDE)[None, :, None] + displacement/PX, 0, SIDE - 1.001)
    i = y.astype(int)
    lower = np.take_along_axis(b, i, axis=1)
    upper = np.take_along_axis(b, i+1, axis=1)
    return corr(a, lower + (y-i)*(upper-lower))


def run(folder):
    adapter = wgpu.gpu.request_adapter_sync()
    draw = probe(adapter.request_device_sync())
    frames, moved, decay = packets()
    alpha, flow = {}, {}
    for t, (mesh, packet) in frames.items():
        stocks = sample_stocks(mesh)
        flow[t] = stocks[..., 2]
        alpha[t] = draw(packet, stocks[..., :2])
        if folder:
            from PIL import Image
            folder.mkdir(exist_ok=True, parents=True)
            panel = np.hstack(alpha[t])
            Image.fromarray(np.rint(panel*255).astype('u1')).save(folder/f'film-{t}.png')
    # The final packet seeded the translated controls. Both images in a
    # comparison see identical age and air. Only parcel coordinates move.
    last = frames[max(frames)][1]
    film = (0., decay[0]['drained'])
    ref = draw(last, film)
    rigid = []
    for dt, shift, packet in zip(SECONDS, SHIFTS, moved):
        fixed = draw(packet, film)
        tracked = draw(packet, film, shift)
        rigid.append(dict(seconds=dt, fixed=corr(ref, fixed), tracked=corr(ref, tracked),
                          tracked_mae=np.abs(ref-tracked)[MASK].mean()))
    for row in decay:
        row['alpha'] = draw(last, (0., row['drained']))[MASK].mean()
    live = [dict(tick=t, mean_flow_m_s=flow[t][MASK].mean(), alpha=alpha[t][MASK].mean(),
                 predicted_10ms=flow_corr(alpha[t], alpha[t+2], .01*flow[t]),
                 reverse_10ms=flow_corr(alpha[t], alpha[t+2], -.01*flow[t]),
                 fixed=[corr(alpha[t], alpha[t+d]) for d in LAGS],
                 worst_single_rock_abs_corr=max(worst_rock(alpha[t], alpha[t+d]) for d in LAGS[1:]))
            for t in STARTS]
    checks = dict(detail=detail(ref).std() > .01,
                  forward_and_return=live[0]['mean_flow_m_s'] > 0 > live[1]['mean_flow_m_s'],
                  transported=all(r['tracked'] > .99 and r['tracked_mae'] < .005 for r in rigid),
                  no_fixed_replay=all(abs(r['fixed']) < .4 for r in rigid),
                  continuous=all(r['predicted_10ms'] > max(.55, r['reverse_10ms']+.1, r['fixed'][0])
                                 for r in live),
                  no_lag_peak=all(r['worst_single_rock_abs_corr'] < .4 for r in live),
                  fades=all(a['alpha'] > b['alpha'] for a,b in zip(decay, decay[1:])) and decay[-1]['alpha'] == 0.)
    print(json.dumps(dict(adapter=adapter.info['device'], rock_centres_m=ROCKS[:, :2].tolist(),
        displacement_velocity_m_s=VELOCITY.tolist(), rigid_control=rigid, isolated_drained_film=decay,
        worker_lags_s=[d/200 for d in LAGS], worker=live, checks=checks, passed=all(checks.values())),
        indent=2, allow_nan=False, default=bool))
    if not all(checks.values()):
        raise SystemExit(1)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--frames', type=Path)
    run(parser.parse_args().frames)
