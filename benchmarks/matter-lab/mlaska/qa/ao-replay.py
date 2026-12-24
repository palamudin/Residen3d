"""Replay identical HDR/depth inputs through a selected build's AO shaders.

Capture with AO_DUMP=1 node qa/render.cjs . 1024 3:1. Requires wgpu-py
and NumPy. Optional --panels DIR saves raw visibility and retained light
side by side (Pillow). Measurements precede bounce, bloom and grading.
"""
import argparse
import json
from pathlib import Path

import numpy as np
import wgpu

ROOT = Path(__file__).resolve().parents[1]
LEGACY = """
fn ambientLoss(rgb:vec3f,ao:f32,strength:f32)->f32{
 let indirectFraction=1./(1.+dot(max(rgb,vec3f(0.)),vec3f(.35,1.35,.25)));
 return min(.77,strength*indirectFraction*ao);
}
"""


def shader(root):
    render, distance, post, visibility = [
        (root / (name + '.wgsl')).read_text()
        for name in ('render', 'distance', 'post', 'visibility')]
    src = '\n'.join(line for line in (render + '\n' + distance + '\n' + post).splitlines()
                    if line.startswith(('struct View{', 'struct SkyV{', 'fn safeN(',
                                        'fn sq(', 'fn sat(', 'fn viewZ(',
                                        '@group(0) @binding(0) var<uniform> C:',
                                        '@group(0) @binding(8) var painted:')))
    loss = LEGACY
    if 'fn ambientLoss(' in post:
        start = post.index('fn ambientLoss(')
        loss = post[start:post.index('\n}', start)+2]
    # Include the production neighbourhood/sharpen filter before attenuation.
    start = post.index('@fragment fn finish(')
    finish = post[start:post.index(' let grain=', start)]
    return src + '\nconst PI=3.141592654;\n' + visibility + loss + """
@vertex fn screen(@builtin(vertex_index) id:u32)->SkyV{
 let xy=vec2f(f32((id<<1u)&2u),f32(id&2u))*2.-1.;
 return SkyV(vec4f(xy,0.,1.),C.fwd.xyz+C.up.xyz*xy.y*C.up.w+C.right.xyz*xy.x*C.right.w);
}
""" + finish + """
 if(C.quality.x<.5||d>=192.){return vec4f(0.);}
 let ao=resolveAO(uv,d).w;
 let strength=C.quality.y*(1.-smoothstep(105.,192.,d));
 return vec4f(ao,ambientLoss(rgb,ao,strength),0.,1.);
}
"""


def replay(device, module, filename, mode):
    data = filename.read_bytes()
    view = np.frombuffer(data, '<f4', 68).copy()
    if mode is not None:
        view[56] = mode
    width, height = map(int, view[32:34])
    stride = (width + 31)//32 * 256
    assert width % 2 == height % 2 == 0 and len(data) == view.nbytes + stride*height
    uniform = device.create_buffer_with_data(data=view, usage=wgpu.BufferUsage.UNIFORM)
    fmt = 'rgba16float'
    T = wgpu.TextureUsage
    size = (width, height, 1)
    paint = device.create_texture(size=size, format=fmt, usage=T.TEXTURE_BINDING | T.COPY_DST)
    device.queue.write_texture(dict(texture=paint), data[view.nbytes:], dict(bytes_per_row=stride), size)
    entries = [dict(binding=0, resource=dict(buffer=uniform)), dict(binding=8, resource=paint.create_view())]
    encoder = device.create_command_encoder()
    for name, divisor in [('occlusion', 2), ('finish', 1)]:
        dest = device.create_texture(size=(width//divisor, height//divisor, 1), format=fmt,
                                     usage=T.RENDER_ATTACHMENT | T.TEXTURE_BINDING | T.COPY_SRC)
        pipeline = device.create_render_pipeline(layout='auto',
            vertex=dict(module=module, entry_point='screen'),
            fragment=dict(module=module, entry_point=name, targets=[dict(format=fmt)]))
        group = device.create_bind_group(layout=pipeline.get_bind_group_layout(0), entries=entries)
        attachment = dest.create_view()
        render = encoder.begin_render_pass(color_attachments=[dict(
            view=attachment, load_op='clear', clear_value=(0, 0, 0, 0), store_op='store')])
        render.set_pipeline(pipeline)
        render.set_bind_group(0, group)
        render.draw(3)
        render.end()
        entries.append(dict(binding=20, resource=attachment))
    device.queue.submit([encoder.finish()])
    raw = device.queue.read_texture(dict(texture=dest), dict(bytes_per_row=stride), size)
    values = np.frombuffer(raw, '<f2').reshape(height, stride//8, 4)[:, :width, :2].astype('f')
    assert np.isfinite(values).all()
    return values, int(view[56])


def metrics(x, row):
    # Two full pixels are one AO texel. Report both absolute and mean-relative
    # deviations so simply reducing all the shadow strength is detectable.
    neighbours = (x[:-4, 2:-2] + x[4:, 2:-2] + x[2:-2, :-4] + x[2:-2, 4:]) * .25
    residual = x[2:-2, 2:-2] - neighbours
    mean = float(x.mean())
    mad = float(np.abs(residual).mean())
    # Even/even is the original AO grid. Odd/odd is between four taps.
    spikes = residual > .15
    even, odd = row % 2, 1-row % 2
    return {key: round(float(v), 6) for key, v in dict(
        mean=mean, p99=np.percentile(x, 99), local_abs_mean=mad,
        local_relative=mad/max(mean, 1e-6), local_abs_p99=np.percentile(np.abs(residual), 99),
        dark_spike_pct=100*spikes.mean(), over_half_pct=100*np.mean(x > .5),
        spike_even_even_pct=100*spikes[even::2, ::2].mean(),
        spike_odd_odd_pct=100*spikes[odd::2, 1::2].mean()).items()}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('captures', nargs='+', type=Path)
    parser.add_argument('--source', type=Path, default=ROOT)
    parser.add_argument('--mode', type=int, choices=range(6), help='Override the captured AO mode')
    parser.add_argument('--bottom', type=float, help='Bottom percentage, default 35 for shot 3, 100 otherwise')
    parser.add_argument('--panels', type=Path)
    args = parser.parse_args()
    adapter = wgpu.gpu.request_adapter_sync()
    gpu = adapter.request_device_sync()
    code = gpu.create_shader_module(code=shader(args.source))
    results = {}
    for path in args.captures:
        pixels, mode = replay(gpu, code, path, args.mode)
        h, w = pixels.shape[:2]
        bottom = args.bottom if args.bottom is not None else (35 if '-3-' in path.name else 100)
        row = round(h*(1-bottom/100))
        assert 0 <= row <= h-6
        a, b = pixels[row:, :, 0], pixels[row:, :, 1]
        results[path.name] = dict(width=w, height=h, first_row=row, mode=mode,
                                  occlusion=metrics(a, row), loss=metrics(b, row))
        if args.panels:
            from PIL import Image
            args.panels.mkdir(parents=True, exist_ok=True)
            panel = np.clip(1-np.hstack([a, b]), 0, 1)
            Image.fromarray(np.rint(panel*255).astype('u1')).save(args.panels / (path.stem+'.ao.png'))
    print(json.dumps(dict(adapter=adapter.info['device'], results=results), indent=2))
