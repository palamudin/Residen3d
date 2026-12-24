"""Check the production raftFilm shader with python qa/film-union.py.

Requires NumPy and wgpu-py. Synthetic material carriers isolate contact,
separation and seam behaviour from wave motion. Positions are in metres.
"""
import json
from pathlib import Path
import runpy

import numpy as np
import wgpu

ROOT = Path(__file__).resolve().parents[1]
W, H, PX = 448, 256, .002
X, Z = np.meshgrid((np.arange(W)-W//2)*PX, (np.arange(H)-H//2)*PX)
RADIUS = .24
FROTH, LACE = (.87, .67), (.07, .55)
CHANNELS = ['alpha', 'brightness', 'sheen', 'drained']

# Use exactly the same lighting, eye and optical entry point as the live
# worker motion test. The closer footprint also resolves individual caps.
motion = runpy.run_path(str(ROOT/'qa/foam-motion.py'))
CODE = (motion['PREFIX'] + (ROOT/'cells.wgsl').read_text() + (ROOT/'foam.wgsl').read_text()
        + motion['TEST'].replace(str(motion['PX']), str(PX)))


def pair(distance):
    # Equal radii and strengths put the material hand-off exactly at x=0.
    return [(-distance/2, 0, RADIUS, 1, 1, 0, 0, 1, .274, .3, .19, -.23),
            (distance/2, 0, RADIUS, 1, .8, .6, -.6, .8, .813, .6, -.15, .32)]


def packet(nodes):
    buf = bytearray(motion['PACKET_BYTES'])
    bins = np.ndarray((56, 96, 16), '<u2', buf)
    records = np.ndarray((3072, 12), '<f4', buf, offset=bins.nbytes)
    # Deliberately include every candidate. An actual spatial bin can
    # also contain carriers whose support ends inside that bin.
    bins[..., :len(nodes)] = np.arange(1, 1+len(nodes))
    records[:len(nodes)] = nodes
    return buf


def probe(device):
    shader = device.create_shader_module(code=CODE)
    pipe = device.create_compute_pipeline(layout='auto', compute=dict(module=shader, entry_point='probe'))
    usage = wgpu.BufferUsage
    samples = device.create_buffer(size=W*H*16, usage=usage.STORAGE | usage.COPY_DST)
    carriers = device.create_buffer(size=motion['PACKET_BYTES'], usage=usage.STORAGE | usage.COPY_DST)
    out = device.create_buffer(size=W*H*16, usage=usage.STORAGE | usage.COPY_SRC)
    group = device.create_bind_group(layout=pipe.get_bind_group_layout(0), entries=[
        dict(binding=b, resource=dict(buffer=v)) for b, v in [(1,samples), (2,out), (32,carriers)]])

    def draw(nodes, stocks, x=X, z=Z):
        points = np.empty((H, W, 4), dtype='<f4')
        points[..., 0], points[..., 1], points[..., 2:] = x, z, stocks
        device.queue.write_buffer(samples, 0, points)
        device.queue.write_buffer(carriers, 0, packet(nodes))
        cmd = device.create_command_encoder()
        p = cmd.begin_compute_pass()
        p.set_pipeline(pipe)
        p.set_bind_group(0, group)
        p.dispatch_workgroups(W*H//64)
        p.end()
        device.queue.submit([cmd.finish()])
        a = np.frombuffer(device.queue.read_buffer(out), '<f4').reshape(points.shape).astype(float)
        if not np.isfinite(a).all() or a[...,0].min() < -1.e-6 or a[...,0].max() > 1.000001:
            raise ValueError('Invalid film response')
        return a

    return draw


def connected(alpha, distance):
    # Four-neighbour flood from one centre to the other through the actual
    # alpha mask. A single bright pixel on the midline is insufficient.
    extent = round(distance/(2*PX))
    mask = alpha[:, W//2-extent:W//2+extent+1] > .3
    reach = np.zeros_like(mask)
    reach[:, 0] = mask[:, 0]
    for _ in range(mask.size):
        grown = reach.copy()
        grown[:, 1:] |= reach[:, :-1]
        grown[:, :-1] |= reach[:, 1:]
        grown[1:] |= reach[:-1]
        grown[:-1] |= reach[1:]
        grown &= mask
        if grown[:, -1].any():
            return True
        if np.array_equal(reach, grown):
            return False
        reach = grown
    return False


def seam(draw, nodes):
    # Evaluate a narrow transect at the same world points with reversed
    # enumeration, and measure convergence from both sides of the tie.
    offsets = np.array([-.00025, -.000002, 0., .000002, .00025])
    x = np.resize(offsets, (H*W,))
    z = np.repeat(np.linspace(-.12,.12,H*W//5+1),5)[:H*W]
    n = H*W//5
    stocks = np.where((z>0.)[:,None], FROTH, LACE).reshape(H,W,2)
    a = draw(nodes, stocks, x.reshape(H,W), z.reshape(H,W))
    b = draw(nodes[::-1], stocks, x.reshape(H,W), z.reshape(H,W))
    # At exact ties, averaging already shaded charts would give the
    # arithmetic mean. Evaluate both charts in isolation as a control.
    left = draw(nodes[:1], stocks, x.reshape(H,W), z.reshape(H,W))
    right = draw(nodes[1:], stocks, x.reshape(H,W), z.reshape(H,W))
    linear = .5*(left[...,0]+right[...,0])
    change = np.abs(a[...,0]-linear)[x.reshape(H,W)==0.]
    rows = a.reshape(-1,4)[:n*5].reshape(n,5,4).copy()
    # Unlit gaps have no visible colour. Only their coverage contributes.
    rows[:,:,1:3] *= rows[:,:,:1]
    near = np.abs(rows[:,1]-rows[:,3])
    far = np.abs(rows[:,0]-rows[:,4])
    return dict(order_max_abs=np.max(np.abs(a-b)),
                mean_alpha_difference_from_crossfade=change.mean(),
                mean_visible_jump_4um=dict(zip(CHANNELS, near.mean(axis=0))),
                mean_visible_jump_500um=dict(zip(CHANNELS, far.mean(axis=0))),
                p99_visible_jump_4um=np.quantile(near.max(axis=1), .99))


def run():
    adapter = wgpu.gpu.request_adapter_sync()
    draw = probe(adapter.request_device_sync())
    identical = pair(0.)[:1]
    stocks = np.where((Z>0.)[...,None], FROTH, LACE)
    single = draw(identical, stocks)
    duplicate = draw(identical*2, stocks)
    error = np.abs(single-duplicate).max(axis=(0,1))
    joined = draw(pair(.32), FROTH)[...,0]
    separated = draw(pair(.60), FROTH)[...,0]
    dry = draw(pair(.32), (0.,0.))
    bridge = connected(joined, .32)
    split = not connected(separated, .60)
    gap = separated[np.abs(X) < .059].max()
    neck = joined[np.abs(Z[:,0]) < .1, W//2].mean()
    tie = seam(draw, pair(.32))
    checks = dict(active=bool(single[...,0].max() > .5 and single[...,2].max() > .01),
                  idempotent=bool(error.max() < 1.e-5), connected=bool(bridge and neck > .2),
                  separated=bool(split and gap == 0.), empty_stock=bool(np.abs(dry).max() == 0.),
                  order_independent=bool(tie['order_max_abs'] < 1.e-5),
                  nonlinear_contact=bool(tie['mean_alpha_difference_from_crossfade'] > .005),
                  continuous=bool(tie['p99_visible_jump_4um'] < .05 and all(
                    tie['mean_visible_jump_4um'][k] < .2*tie['mean_visible_jump_500um'][k]+.001
                    for k in CHANNELS)))
    print(json.dumps(dict(adapter=adapter.info['device'], samples_per_grid=W*H, footprint_m=PX,
        radius_m=RADIUS, overlap_m=.16, gap_m=.12, wet_and_drained=[FROTH,LACE],
        duplicate_max_abs=dict(zip(CHANNELS,error)), neck_mean_alpha=neck,
        gap_max_alpha_with_stock=gap, waist_connected=bridge, separated=split,
        equal_support_line=tie, checks=checks, passed=all(checks.values())), indent=2, allow_nan=False))
    if not all(checks.values()):
        raise SystemExit(1)


if __name__ == '__main__':
    run()
