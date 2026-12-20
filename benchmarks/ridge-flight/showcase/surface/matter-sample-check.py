"""Optional shader regression. Requires Node, NumPy, wgpu and the pinned Ridge checkout.

Render the production material on orthographic Rocky cells and an adversarial tile
sheet. Keep synthetic light and texture inputs fixed. Count WGSL calls with a
separate instrumented variant. Neither the sample counts nor software GPU times
are a performance measurement for the flight.
"""

import argparse
import base64
import json
from pathlib import Path
import subprocess

import numpy as np
import wgpu


ROOT = Path(__file__).resolve().parent
N = 512
T = wgpu.TextureUsage
# Generate the actual per-vertex attributes and reuse the production JS shader
# composer. An optional clean baseline folder supplies only its material pair.
ASSEMBLE = r"""
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {makeSurfaceAtlas} from './material-atlas.mjs'
import {createRegion} from '../region.mjs'
import {terrainSite} from '../world-flight.mjs'
import {cellMesh,cellAt} from '../cells.mjs'
const read=file=>readFileSync(file,'utf8')
const bytes=data=>Buffer.from(data.buffer,data.byteOffset,data.byteLength).toString('base64')
const region=createRegion(undefined,'rocky')
const atlas=makeSurfaceAtlas(region.seed,readFileSync('matter-rocks.bin'))
const prefix=['../../vendor/ridge/src/coast/shared.wgsl','../lighting/sample.wgsl',
  '../lighting/sun-sample.wgsl','../lighting/contact-out.wgsl'].map(read).join('\n')+'\n'
const source=read('../terrain.wgsl'),shaders={},cells={}
async function variants(name,root) {
  const {matterTerrain}=await import(pathToFileURL(join(root,'material-shader.mjs')))
  const code=read(join(root,'matter.wgsl'))
  for(const adaptive of [false,true])
    shaders[name+(adaptive?'Adaptive':'Full')]=prefix+matterTerrain(source,code,adaptive)
}
if(process.argv[1])await variants('baseline',process.argv[1])
await variants('current',process.cwd())
for(const key of ['rock','road','lake','ridge','sea','beach']){
  const {x,y,z}=key==='sea'?{x:2180,y:90,z:-245}:terrainSite(region,key)
  const [i,j]=cellAt(x,z),mesh=cellMesh(region,i,j,0)
  cells[key]={eye:[x,y,z],vertices:bytes(mesh.float),indices:bytes(mesh.index)}
}
console.log(JSON.stringify({shaders,cells,colour:bytes(atlas.colour),material:bytes(atlas.material)}))
"""


def scenes(data, rng):
    # Each 8×8 patch stresses one combination. Some vary across a threshold,
    # including out-of-range centre interpolation at MSAA triangle boundaries.
    pick = rng.choice
    vertices = []
    for j in range(64):
        for i in range(64):
            masks = np.array([pick([.8, .1, 0, .3]), pick([0, .4, 1]), pick([0, .3, 1]),
                              pick([0, .2, .5]), .6, 0, pick([0, .6, 1, 0]),
                              pick([0, 0, 0, .4, 1]), pick([0, .5]), pick([0, 0, 0, 0, .08, .5])])
            height = pick([-.84, 1., 20., 85.])
            normal = [pick([0., .57, .96]), 1., pick([0., .4, .73])]
            for u, v in [(0, 0), (0, 1), (1, 1), (1, 1), (1, 0), (0, 0)]:
                x, z = 1440 * np.array([i+u, j+v]) / 64 - 720
                shift = .02 * (u+v-1) if (i+j) % 3 == 0 else 0
                vertices.append([x, height+shift, z, *normal, *(masks+shift)])
    yield 'stress', [15, 130, -38], np.array(vertices, dtype=np.float32)
    for name, cell in data['cells'].items():
        vertices = np.frombuffer(base64.b64decode(cell['vertices']), '<f4').reshape(-1, 16)
        indices = np.frombuffer(base64.b64decode(cell['indices']), '<u2')
        yield name, cell['eye'], vertices[indices]


def instrument(source):
    # Instrument only the material section. Lighting and shadow fetches are
    # outside the count. Per-fragment counters resolve with the colour.
    prefix, part = source.split('struct Layer')
    body, tail = part.split('  // Shared water')
    prefix = prefix.replace('ambientShare:vec4f }', 'ambientShare:vec4f, @location(2) stat:vec4f }')
    prefix = prefix.replace('vec3f(1.)),1.));', 'vec3f(1.)),1.),vec4f(taps,0.,0.,1.));')
    hooks = """
fn countField(p:vec2f)->vec4f {
  taps+=1.;
  return field(p);
}
fn levelSample(tex:texture_2d<f32>,s:sampler,st:vec2f,l:f32)->vec4f {
  taps+=1.;
  return textureSampleLevel(tex,s,st,l);
}
fn gradSample(tex:texture_2d<f32>,s:sampler,st:vec2f,x:vec2f,y:vec2f)->vec4f {
  taps+=1.;
  return textureSampleGrad(tex,s,st,x,y);
}
"""
    body = body.replace('textureSampleGrad(', 'gradSample(').replace('textureSampleLevel(', 'levelSample(')
    return ('var<private> taps: f32;\n' + prefix + hooks + 'struct Layer'
            + body.replace('field(', 'countField(') + '  // Shared water' + tail)


def inputs(device, data, rng):
    def texture(pixels):
        h, w = pixels.shape[:2]
        t = device.create_texture(size=(w, h, 1), format='rgba8unorm', usage=T.TEXTURE_BINDING | T.COPY_DST)
        device.queue.write_texture({'texture': t}, pixels, {'bytes_per_row': w*4}, (w, h, 1))
        return t.create_view()

    def random_texture():
        return texture(rng.integers(0, 256, size=(128, 128, 4), dtype=np.uint8))

    sampler = device.create_sampler(address_mode_u='repeat', address_mode_v='repeat',
                                    mag_filter='linear', min_filter='linear', mipmap_filter='linear')
    compare = device.create_sampler(compare='less-equal', mag_filter='linear', min_filter='linear')
    light = device.create_texture(size=(8, 8, 2), format='rgba16float', usage=T.TEXTURE_BINDING | T.COPY_DST)
    pixels = np.array([[[[.07, .09, .2, .78]]*8]*8, [[[.78, 10, 0., 0.]]*8]*8], dtype=np.float16)
    device.queue.write_texture({'texture': light}, pixels, {'bytes_per_row': 64, 'rows_per_image': 8}, (8, 8, 2))
    shadows = device.create_texture(size=(64, 64, 2), format='depth32float', usage=T.TEXTURE_BINDING | T.RENDER_ATTACHMENT)
    encoder = device.create_command_encoder()
    for i in range(2):
        view = shadows.create_view(dimension='2d', base_array_layer=i, array_layer_count=1)
        encoder.begin_render_pass(color_attachments=[], depth_stencil_attachment={
            'view': view, 'depth_load_op': 'clear', 'depth_store_op': 'store', 'depth_clear_value': .6}).end()
    device.queue.submit([encoder.finish()])
    common = {1: sampler, 2: random_texture(), 6: light.create_view(dimension='2d-array'),
              12: shadows.create_view(dimension='2d-array'), 13: compare}
    maps = {i: random_texture() for i in range(5)}
    for i, key in enumerate(['colour', 'material'], 5):
        maps[i] = texture(np.frombuffer(base64.b64decode(data[key]), np.uint8).reshape(256, 256, 4))
    sand = np.frombuffer((ROOT / 'matter-sand.bin').read_bytes(), np.uint8).reshape(2, 512, 512, 4)
    maps.update({7: texture(sand[0]), 8: texture(sand[1])})
    return common, maps


def frame(device, common, vertices, eye):
    def uniform(values):
        return {'buffer': device.create_buffer_with_data(data=np.asarray(values, dtype=np.float32),
                                                         usage=wgpu.BufferUsage.UNIFORM)}

    xz = vertices[:, [0, 2]]
    x, z = (xz.min(axis=0) + xz.max(axis=0)) / 2
    half = np.ptp(xz[:, 0]) / 2
    f = np.zeros(40, dtype=np.float32)
    f[[0, 9]] = 1/half
    f[12:16] = [-x/half, -z/half, .4, 1.]
    f[32:] = [*eye, 25, N, N, 1, .92]
    sun = np.zeros(40, dtype=np.float32)
    sun[[0, 9, 16, 25]] = 1/970
    sun[[12, 28]], sun[[13, 29]], sun[[14, 30]] = -x/970, -z/970, .5
    sun[35:] = [1., 50., 120., 1/64, 0.]
    return common | {0: uniform(f), 5: uniform([x-780, z-780, 1560, 120]), 14: uniform(sun)}


def pipeline(device, source, count):
    shader = device.create_shader_module(code=instrument(source) if count else source)
    formats = ['rgba16float', 'rgba8unorm'] + (['rgba16float'] if count else [])
    attrs = [{'format': f'float32x{n}', 'offset': 12*i, 'shader_location': i}
             for i, n in enumerate([3, 3, 3, 3, 4])]
    program = device.create_render_pipeline(
        layout='auto', multisample={'count': 4},
        vertex={'module': shader, 'entry_point': 'vertex', 'buffers': [{'array_stride': 64, 'attributes': attrs}]},
        fragment={'module': shader, 'entry_point': 'pixel', 'targets': [{'format': f} for f in formats]})
    return program, formats


def render(device, variant, groups, vertices, count):
    program, formats = variant
    size = (N, N, 1)
    outputs = [device.create_texture(size=size, format=f, usage=T.RENDER_ATTACHMENT | T.COPY_SRC) for f in formats]
    attachments = []
    for target in outputs:
        ms = device.create_texture(size=size, format=target.format, sample_count=4, usage=T.RENDER_ATTACHMENT)
        attachments.append(dict(view=ms.create_view(), resolve_target=target.create_view(),
                                load_op='clear', store_op='discard', clear_value=(0, 0, 0, 0)))
    encoder = device.create_command_encoder()
    draw = encoder.begin_render_pass(color_attachments=attachments)
    draw.set_pipeline(program)
    for i, group in enumerate(groups):
        entries = [{'binding': k, 'resource': resource} for k, resource in group.items()]
        draw.set_bind_group(i, device.create_bind_group(layout=program.get_bind_group_layout(i), entries=entries))
    draw.set_vertex_buffer(0, vertices)
    draw.draw(count)
    draw.end()
    device.queue.submit([encoder.finish()])
    result = []
    for target in outputs:
        half = target.format == 'rgba16float'
        raw = device.queue.read_texture({'texture': target}, {'bytes_per_row': N*(8 if half else 4)}, size)
        pixels = np.frombuffer(raw, dtype=np.float16 if half else np.uint8).reshape(N, N, 4)
        if not np.isfinite(pixels).all() or not (pixels[:, :, 3] == (1 if half else 255)).all():
            raise ValueError('Nonfinite values or incomplete coverage')
        result.append(pixels.astype(np.float32))
    return result


def compare(actual, expected, *, same_material=True):
    # One representable step per output channel. Use half-width codes for
    # the linear target so the tolerance scales with radiance. Both targets
    # are nonnegative for this fixture.
    changed = []
    for index, pixels in enumerate(actual[:2]):
        a, b = pixels, expected[index]
        if index == 0:
            if min(a.min(), b.min()) < 0:
                raise ValueError('Negative scene radiance')
            a, b = [np.abs(arr).astype(np.float16).view(np.uint16).astype(np.int32) for arr in (a, b)]
        delta = np.abs(a-b)
        changed.append(int(np.count_nonzero(np.any(delta, axis=-1))))
        if same_material and delta.max() > 1:
            raise ValueError(f'Target {index} differs by {delta.max()} storage steps')
    return {'colour': changed[0], 'contact': changed[1]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--baseline', type=Path, help='Trusted prior showcase/surface folder')
    baseline = parser.parse_args().baseline
    args = ['node', '--input-type=module', '-e', ASSEMBLE] + ([str(baseline.resolve())] if baseline else [])
    data = json.loads(subprocess.check_output(args, cwd=ROOT))
    adapter = wgpu.gpu.request_adapter_sync()
    print(adapter.info)
    device = adapter.request_device_sync()
    rng = np.random.default_rng(218)
    common, maps = inputs(device, data, rng)
    programs = {key: [pipeline(device, src, count) for count in [False, True]]
                for key, src in data['shaders'].items()}
    for name, eye, mesh in scenes(data, rng):
        uniforms = frame(device, common, mesh, eye)
        vertices = device.create_buffer_with_data(data=mesh, usage=wgpu.BufferUsage.VERTEX)
        outputs, calls = {}, {}
        for key, variants in programs.items():
            materials = maps if 'sandColour' in data['shaders'][key] else {k: v for k, v in maps.items() if k < 7}
            groups = [uniforms, materials]
            output, counted = [render(device, p, groups, vertices, len(mesh)) for p in variants]
            outputs[key] = output
            if any(compare(output, counted).values()):
                raise ValueError(f'{name}/{key}: sample instrumentation affected output')
            calls[key] = float(counted[2][:, :, 0].mean(dtype=np.float64))
        if not 0 < calls['currentAdaptive'] < calls['currentFull']:
            raise ValueError(f'{name}: no layer reduction {calls}')
        # A pre-sediment baseline does not render the beach material.
        same_material = baseline and 'sandColour' in data['shaders']['baselineAdaptive']
        if same_material and calls['currentAdaptive'] > calls['baselineAdaptive']:
            raise ValueError(f'{name}: exceeded baseline {calls}')
        result = {'scene': name, 'pixels': N*N, 'meanMaterialCalls': calls,
                  'changedVsFull': compare(outputs['currentAdaptive'], outputs['currentFull'])}
        if baseline:
            result['sameMaterialAsBaseline'] = same_material
            result['changedVsPriorAdaptive'] = compare(outputs['currentAdaptive'], outputs['baselineAdaptive'],
                                                       same_material=same_material)
            result['fullVsPriorFull'] = compare(outputs['currentFull'], outputs['baselineFull'],
                                                same_material=same_material)
        print(json.dumps(result))


if __name__ == '__main__':
    main()
