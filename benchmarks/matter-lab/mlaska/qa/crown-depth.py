"""Rasterize pairs of real Mlaska crowns under a fixed Windward camera.

Run python qa/crown-depth.py from the demo root with NumPy and wgpu-py.
Optional --source points to another build's shader directory for comparison.
Only foliage is drawn. ID colour isolates depth and coverage from lighting,
terrain visibility, post effects and camera movement. At every tick draw each
crown alone, then both. A pixel whose two isolated draws always have full
coverage must not exchange ownership when the wind bends the impostors.
"""
import argparse
import json
from pathlib import Path

import numpy as np
import wgpu

ROOT = Path(__file__).resolve().parents[1]
SIZE = 128
TIMES = np.arange(33) / 8
# Packed pairs captured from scene().trees, in the original vertex order.
PAIRS = {
    '4131+16711': [
        [-15.61953, 25.85399, 60.767952, 5.243645, 4.7549872, 3.0, 0.784128, -45.834408],
        [-15.87382, 25.543257, 60.679203, 5.097346, 4.6556387, 3.0, 1.061125, -42.95525],
    ],
    '2409+16439': [
        [-37.3919, 22.06627, 43.58024, 9.391636, 8.485805, 3.0, 0.9434977, -30.825607],
        [-38.019806, 22.391914, 43.305584, 8.933418, 9.714235, 3.0, 0.9187373, -23.516356],
    ],
    '2962+2964': [
        [-32.88039, 6.9436026, 15.686446, 6.1518364, 4.5526314, 0.0, 1.1577665, -50.517387],
        [-33.570244, 6.660936, 15.411859, 5.750615, 4.229859, 0.0, 1.1577665, -45.567364],
    ],
    '8355+16739': [
        [-20.159628, 27.796635, 66.05875, 9.607845, 9.08145, 3.0, 1.0851864, -41.19966],
        [-20.703697, 27.417488, 65.85909, 10.424719, 8.240497, 3.0, 1.031777, -28.312962],
    ],
    '15371+15372': [
        [-51.502712, 30.907091, 59.60721, 6.021383, 7.0106025, 1.0, 0.885045, -26.073875],
        [-51.696934, 31.344776, 59.490547, 8.162427, 7.1184664, 1.0, 0.885045, -33.195534],
    ],
}
EYE = np.array([8.32, 4.2, -56.35])
FWD = np.array([-18., 7.1, 7.7]) - EYE
FWD /= np.linalg.norm(FWD)
RIGHT = np.cross(FWD, [0., 1., 0.])
RIGHT /= np.linalg.norm(RIGHT)
UP = np.cross(RIGHT, FWD)
FOV = .391


def shader(root):
    render = (root/'render.wgsl').read_text()
    flora = (root/'flora.wgsl').read_text()
    other = (root/'distance.wgsl').read_text()
    base = ['const PHONE=false;', *render.splitlines()[:2], '@group(0) @binding(2) var sm:sampler;',
            render[render.index('fn sunR('):render.index('fn lightAt(')]]
    for fn in ('fn sat(', 'fn sq(', 'fn safeN(', 'fn corner('):
        base.append(next(s for s in (render+other).splitlines() if s.startswith(fn)))
    # Use the production tree vertex, material projection and far fragment
    # mask. Replace the lighting section by a front-owner ID diagnostic.
    src = '\n'.join(base)+'\n'+flora[:flora.index('fn leafField(')]
    src += flora[flora.index('struct NeedlePixel'):flora.index(' let q=i.q+v*tip.t;')]
    src += """
 let red=select(0.,1.,i.style.w<C.opts.w);
 return NeedlePixel(vec4f(red,1.-red,0.,1.),mask,i.clip.z);
}
"""
    return src+flora[flora.index('@fragment fn farNeedles'):]


def camera(pair, samples):
    # Crop a 1280 x 720 Windward frame in clip xy. Do not alter Z or W.
    f = 1/np.tan(.5*FOV)
    z = 4800/(4800-.038)
    m = np.array([RIGHT*f*9/16, UP*f, FWD*z, FWD])
    vp = np.column_stack([m, -m@EYE])
    vp[2, 3] -= .038*z
    ctr = vp@np.r_[pair[:, :3].mean(axis=0), 1.]
    res = np.array([1280, 720])
    shift = 2*np.round(.5*res*ctr[:2]/ctr[3])/res
    vp[:2] = (vp[:2]-shift[:, None]*vp[3])*res[:, None]/SIZE
    view = np.zeros(68, '<f4')
    view[:16] = vp.T.ravel()
    view[16:19] = EYE
    view[20:23] = RIGHT
    view[23] = 16/(9*f)
    view[24:27] = UP
    view[27] = 1/f
    view[28:31] = FWD
    view[32:36] = [*res, 1., FOV]
    yaw = pair[:, 7] % 1.
    assert abs(yaw[0]-yaw[1]) > .001
    view[47] = yaw.mean()
    view[59] = 0 if samples == 4 else 2
    return view


def atlas(d, root):
    data = (root/'assets/boughs').read_bytes()
    T = wgpu.TextureUsage
    tex = d.create_texture(size=(128, 128, 256), format='rgba8unorm', mip_level_count=8,
                           usage=T.COPY_DST | T.TEXTURE_BINDING)
    offset = 0
    for level in range(8):
        w = 128 >> level
        d.queue.write_texture(dict(texture=tex, mip_level=level), data,
                              dict(offset=offset, bytes_per_row=w*4, rows_per_image=w),
                              (w, w, 256))
        offset += w*w*4*256
    assert offset == len(data)
    return tex.create_view(dimension='2d-array')


def make_probe(d, module, leaves, samples):
    B, T = wgpu.BufferUsage, wgpu.TextureUsage
    fmt = 'rgba8unorm'
    target_size = (3*SIZE, SIZE, 1)
    output = d.create_texture(size=target_size, format=fmt,
            usage=T.RENDER_ATTACHMENT | T.COPY_SRC)
    aa = d.create_texture(size=target_size, format=fmt, sample_count=samples,
            usage=T.RENDER_ATTACHMENT) if samples > 1 else None
    depth = d.create_texture(size=target_size, format='depth24plus',
            sample_count=samples, usage=T.RENDER_ATTACHMENT)
    vbo = d.create_buffer(size=64, usage=B.VERTEX | B.COPY_DST)
    idx = d.create_buffer_with_data(data=np.array([0,1,2,2,1,3],'<u4'), usage=B.INDEX)
    uni = d.create_buffer(size=272, usage=B.UNIFORM | B.COPY_DST)
    sampler = d.create_sampler(address_mode_u='repeat', address_mode_v='repeat',
        min_filter='linear', mag_filter='linear', mipmap_filter='linear')
    attr = [dict(shader_location=i, offset=i*16, format='float32x4') for i in range(2)]
    pipe = d.create_render_pipeline(layout='auto',
        vertex=dict(module=module,entry_point='tree',
            buffers=[dict(array_stride=32,step_mode='instance',attributes=attr)]),
        primitive=dict(topology='triangle-list'),
        multisample=dict(count=samples),
        depth_stencil=dict(format='depth24plus',depth_write_enabled=True,depth_compare='less-equal'),
        fragment=dict(module=module, entry_point='farNeedles', targets=[dict(format=fmt)]))
    group=d.create_bind_group(layout=pipe.get_bind_group_layout(0), entries=[
        dict(binding=0, resource=dict(buffer=uni)),
        dict(binding=2, resource=sampler),dict(binding=29, resource=leaves)])

    def run(pair, wind):
        d.queue.write_buffer(vbo, 0, pair)
        view = camera(pair, samples)
        frames = []
        for t in TIMES:
            view[19] = view[51] = t
            view[41] = view[65] = wind
            view[67] = wind*t
            d.queue.write_buffer(uni, 0, view)
            enc = d.create_command_encoder()
            render = enc.begin_render_pass(color_attachments=[
                dict(view=(aa if aa else output).create_view(),
                     resolve_target=output.create_view() if aa else None,
                     load_op='clear', clear_value=(0.,0.,0.,0.), store_op='store')],
                depth_stencil_attachment=dict(view=depth.create_view(),
                    depth_clear_value=1., depth_load_op='clear', depth_store_op='store'))
            render.set_pipeline(pipe)
            render.set_bind_group(0, group)
            render.set_index_buffer(idx, 'uint32')
            render.set_vertex_buffer(0, vbo)
            for window,(first,count) in enumerate(((0,1),(1,1),(0,2))):
                render.set_viewport(window*SIZE,0,SIZE,SIZE,0.,1.)
                render.set_scissor_rect(window*SIZE,0,SIZE,SIZE)
                render.draw_indexed(6,count,0,0,first)
            render.end()
            d.queue.submit([enc.finish()])
            img = d.queue.read_texture(dict(texture=output),
                dict(bytes_per_row=3*SIZE*4,rows_per_image=SIZE), target_size)
            frames.append(np.frombuffer(img, np.uint8).reshape(SIZE,3,SIZE,4))
        a,b,together = np.moveaxis(np.array(frames),2,0)
        core = ((a[...,3] == 255) & (b[...,3] == 255)).all(axis=0)
        owner = together[...,0][:,core]
        changes = owner[:-1] != owner[1:]
        silhouette = int(np.count_nonzero(np.ptp(a[...,3],axis=0))+
                         np.count_nonzero(np.ptp(b[...,3],axis=0)))
        return dict(samples=samples, wind_m_s=wind, shared_pixels=int(core.sum()),
                    owner_swaps=int(changes.sum()), affected_pixels=int(changes.any(axis=0).sum()),
                    max_swaps_in_one_step=int(changes.sum(axis=1).max()),
                    varying_silhouette_pixels=silhouette)
    return run


def main(root):
    adapter=wgpu.gpu.request_adapter_sync()
    d=adapter.request_device_sync()
    module=d.create_shader_module(code=shader(root))
    leaves=atlas(d,ROOT)
    results = {}
    for n in [1,4]:
        probe = make_probe(d,module,leaves,n)
        for label,raw in PAIRS.items():
            pair=np.array(raw,'<f4')
            depths = (pair[:,:3]-EYE)@FWD
            result=results.setdefault(label,dict(forward_depth_m=depths.tolist(), rows=[]))
            for wind in (0,6.8,13):
                row=probe(pair,wind)
                result['rows'].append(row)
    rows=[r for v in results.values() for r in v['rows']]
    totals = {}
    for n in (1,4):
        for w in (0,6.8,13):
            selected=[r for r in rows if r['samples']==n and r['wind_m_s']==w]
            keys=('shared_pixels','owner_swaps','affected_pixels','varying_silhouette_pixels')
            totals[f'{n}x at {w} m/s']={k:sum(r[k] for r in selected) for k in keys}
    checks = dict(overlap=all(r['shared_pixels']>50 for r in rows),
        still=all(r['varying_silhouette_pixels']==0 for r in rows if not r['wind_m_s']),
        swaying=all(r['varying_silhouette_pixels']>0 for r in rows if r['wind_m_s']),
        stable_ownership=all(r['owner_swaps']==0 for r in rows))
    print(json.dumps(dict(adapter=adapter.info['device'],ticks=len(TIMES),
        interval_s=float(TIMES[1]), totals=totals, cases=results, checks=checks,
        passed=all(checks.values())), indent=2, allow_nan=False))
    if not all(checks.values()):
        raise SystemExit(1)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',type=Path,default=ROOT)
    main(parser.parse_args().source)
