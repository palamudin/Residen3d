"""Compare centre and centroid interpolation with the shipped five-quad blades.

Run python qa/blade-coverage.py with Node, NumPy and wgpu-py after restoring
the assets. Optional --source points to a previous demo root. At every
distance use blade indices 0 through 19 for this controlled comparison.
Grass alone writes depth. This tests attribute extrapolation in covered
MSAA samples, independent of terrain occlusion, shadows and lighting.
"""
import argparse
import json
from pathlib import Path
import re
import subprocess

import numpy as np
import wgpu

WIDTH, HEIGHT = 1664, 936
SCENE = r"""
const fs=require('node:fs'),vm=require('node:vm')
global.relief=new Int16Array(new Uint8Array(fs.readFileSync('assets/bed')).buffer)
const source=['pines','scene'].map(p=>fs.readFileSync(p+'.js','utf8')).join('\n')
const create=vm.runInThisContext('(()=>{'+source+'\nreturn {shots,camera,norm,sub,scene}})()')
const [,eye,target,fov]=create.shots[2]
const w=+process.argv[1],h=+process.argv[2]
const view=create.camera(eye,create.norm(create.sub(target,eye)),fov,w/h,2.75,w,h)
process.stdout.write(Buffer.from(view.buffer))
process.stdout.write(Buffer.from(create.scene().grass.buffer))
"""
DIAGNOSTIC = """
@fragment fn mark(v:BLADE_TYPE)->@location(0) vec4f{
 let outside=abs(v.rest.xy-.5)-.5;
 let excess=max(outside.x,outside.y);
 let colour=any(v.color>vec3f(1.05))||any(v.color<vec3f(-.05));
 return vec4f(select(0.,1.,excess>.01),select(0.,1.,excess>.5),select(0.,1.,colour),1.);
}
"""


def scene(root):
    data = subprocess.check_output(['node', '-e', SCENE, str(WIDTH), str(HEIGHT)], cwd=root)
    view = np.zeros(68, '<f4')
    view[:36] = np.frombuffer(data, '<f4', 36)
    view[51] = 2.75
    view[41] = view[65] = 6.8
    view[67] = 2.75 * 6.8
    grass = np.frombuffer(data, '<f4', offset=144).reshape(-1, 8)
    pos = grass[:, :3] - view[16:19]
    depth = pos @ view[28:31]
    visible = ((np.abs(pos @ view[20:23]) < depth * view[23] + .6) &
               (np.abs(pos @ view[24:27]) < depth * view[27] + .6) & (depth < 42))
    return view, grass[visible]


def shader(root):
    render = (root / 'render.wgsl').read_text()
    blade = (root / 'blade.wgsl').read_text()
    flora = (root / 'flora.wgsl').read_text()
    distance = (root / 'distance.wgsl').read_text()
    kind = re.search(r'@vertex\s+fn blade\(.*?\)\s*->\s*(\w+)', blade, re.S)[1]
    parts = [render[:render.index('@group(0) @binding(1)')],
             render[render.index('fn sat('):render.index('fn tex(')],
             render[render.index('fn sunR('):render.index('fn lightAt(')],
             flora[:flora.index('fn breezeAt(')]]
    for token in ['fn safeN(', 'fn corner(', 'struct V{']:
        parts.append(next(line for line in (distance+'\n'+render).splitlines() if line.startswith(token)))
    source = '\n'.join(parts + [blade, DIAGNOSTIC.replace('BLADE_TYPE', kind)])
    layout = re.search(r'struct\s+' + kind + r'\s*\{[^}]*\}', source)[0]
    fields = r'@location\(([0124])\)\s*(?:@interpolate\([^)]*\)\s*)?'
    shipped = 'centroid' if 'centroid' in layout else 'center'
    variants = {}
    for mode in ['center', 'centroid']:
        forced, count = re.subn(fields, r'@location(\1) @interpolate(perspective,'+mode+') ', layout)
        assert count == 4
        variants[mode] = source.replace(layout, forced)
    return shipped, variants


def run(root):
    view, grass = scene(root)
    shipped, variants = shader(root)
    adapter = wgpu.gpu.request_adapter_sync()
    d = adapter.request_device_sync()
    B, T = wgpu.BufferUsage, wgpu.TextureUsage
    fmt, size = 'rgba8unorm', (WIDTH, HEIGHT, 1)
    resolved = d.create_texture(size=size, format=fmt, usage=T.RENDER_ATTACHMENT | T.COPY_SRC)
    color = d.create_texture(size=size, format=fmt, sample_count=4, usage=T.RENDER_ATTACHMENT)
    depth = d.create_texture(size=size, format='depth24plus', sample_count=4, usage=T.RENDER_ATTACHMENT)
    triangles = (np.arange(5)[:, None]*4 + np.array([0, 1, 2, 2, 1, 3])).astype('<u4')
    idx = d.create_buffer_with_data(data=triangles, usage=B.INDEX)
    vbuf = d.create_buffer_with_data(data=grass, usage=B.VERTEX)
    uni = d.create_buffer_with_data(data=view, usage=B.UNIFORM)
    coverage, results = [], {}
    for mode, code in variants.items():
        module = d.create_shader_module(code=code)
        attr = [dict(shader_location=i, offset=i*16, format='float32x4') for i in range(2)]
        pipe = d.create_render_pipeline(layout='auto',
            vertex=dict(module=module, entry_point='blade',
                        buffers=[dict(array_stride=32, step_mode='instance', attributes=attr)]),
            primitive=dict(topology='triangle-list'), multisample=dict(count=4),
            depth_stencil=dict(format='depth24plus', depth_write_enabled=True, depth_compare='less-equal'),
            fragment=dict(module=module, entry_point='mark', targets=[dict(format=fmt)]))
        group = d.create_bind_group(layout=pipe.get_bind_group_layout(0),
                                    entries=[dict(binding=0, resource=dict(buffer=uni))])
        enc = d.create_command_encoder()
        rp = enc.begin_render_pass(color_attachments=[dict(view=color.create_view(),
            resolve_target=resolved.create_view(), load_op='clear', clear_value=(0., 0., 0., 0.),
            store_op='store')], depth_stencil_attachment=dict(view=depth.create_view(),
            depth_clear_value=1., depth_load_op='clear', depth_store_op='store'))
        rp.set_pipeline(pipe)
        rp.set_bind_group(0, group)
        rp.set_index_buffer(idx, 'uint32')
        rp.set_vertex_buffer(0, vbuf)
        rp.draw_indexed(30, len(grass))
        rp.end()
        d.queue.submit([enc.finish()])
        buf = d.queue.read_texture(dict(texture=resolved),
                                   dict(bytes_per_row=WIDTH*4, rows_per_image=HEIGHT), size)
        lower = np.frombuffer(buf, np.uint8).reshape(HEIGHT, WIDTH, 4)[HEIGHT//2:]
        coverage.append(lower[..., 3].copy())
        names = ['uv_outside_0_01', 'uv_outside_0_5', 'color_outside_0_05', 'covered']
        results[mode] = dict(zip(names, (lower > 0).sum((0, 1)).tolist()))
    changed = int(np.count_nonzero(coverage[0] != coverage[1]))
    print(json.dumps(dict(adapter=adapter.info['device'], view='Camp shade', width=WIDTH,
                          height=HEIGHT, start_row=HEIGHT//2, samples=4, time_s=2.75,
                          wind_m_s=6.8, records=len(grass), shipped=shipped,
                          results=results, changed_coverage_pixels=changed), indent=2))
    assert changed == 0 and results['center']['covered'] > 1000
    assert results['centroid']['uv_outside_0_01'] < .05*results['center']['uv_outside_0_01']


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=Path(__file__).resolve().parents[1])
    run(parser.parse_args().source)
