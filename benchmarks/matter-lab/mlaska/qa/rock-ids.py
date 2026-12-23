"""Check rock material IDs under perspective and camera motion, without a window.
Run python qa/rock-ids.py with NumPy and wgpu-py. Results are adapter specific.
The old path may legitimately pass on drivers that preserve constant values.

Observed with wgpu-py 0.31.1 on llvmpipe LLVM 19.1.7, OpenGL via Mesa 25.0.7.
The old shader selected the wrong slice on 78,867 of 1,188,314 covered pixels.
All errors were exactly one float32 step below material ID 1 or 2. Across
1,147,689 same-face pixel transitions, 125,636 changed slice. IDs 0 and 3
retained the expected slice after clamping. The flat path had zero wrong
slices and zero switches. The static repeat was identical, including bits.
These are synthetic shader checks and do not measure an in-game error rate.
"""
import numpy as np
import wgpu

width, height, frames = 384, 256, 41
adapter = wgpu.gpu.request_adapter_sync()
gpu = adapter.request_device_sync()
print(adapter.info["device"], adapter.info["backend_type"])
shader = gpu.create_shader_module(code="""
struct V{
 @builtin(position) clip:vec4f,
 @location(0) color:vec3f,
 @location(1) @interpolate(flat) d:vec3f,
 @location(2) @interpolate(flat) face:u32
}
@group(0) @binding(0) var<uniform> eye:vec4f;
@vertex fn vs(@location(0) p:vec3f,@location(1) packed:f32,
 @builtin(vertex_index) idx:u32)->V{
 let q=p-eye.xyz;
 let clip=vec4f(q.xy,q.z-.1,q.z);
 return V(clip,vec3f(fract(packed),floor(packed),.5),vec3f(7.,packed,0.),idx/3u+1u);
}
@fragment fn fs(in:V)->@location(0) vec4u{
 let old=2+clamp(i32(floor(in.color.y)),0,2);
 let fixed=2+clamp(i32(floor(in.d.y)),0,2);
 return vec4u(in.face,u32(old),u32(fixed),bitcast<u32>(in.color.y));
}
""")
# Each face carries one packed float with a stable integer ID and seed.
# At rest, projected triangles lie in separate screen cells. Unequal depths
# introduce perspective correction as the camera translates through the arc.
rng = np.random.default_rng(5004)
ids = np.tile([0, 1, 2, 3], 6)
vertices = []
for i, material in enumerate(ids):
    x = ((i % 6)+.5)/3 - 1
    y = ((i // 6)+.5)/2 - 1
    packed = material+rng.uniform(.04, .96)
    for u, v in [(-.132, -.18), (.136, -.162), (.014, .192)]:
        z = rng.uniform(.8, 3.2)
        vertices.append([(x+u)*z, (y+v)*z, z, packed])
buf = gpu.create_buffer_with_data(data=np.array(vertices, '<f4'), usage=wgpu.BufferUsage.VERTEX)
cam = gpu.create_buffer(size=16, usage=wgpu.BufferUsage.UNIFORM | wgpu.BufferUsage.COPY_DST)
size = (width, height, 1)
image = gpu.create_texture(size=size, format='rgba32uint',
                           usage=wgpu.TextureUsage.RENDER_ATTACHMENT | wgpu.TextureUsage.COPY_SRC)
pipeline = gpu.create_render_pipeline(
    layout='auto',
    vertex=dict(module=shader, entry_point='vs', buffers=[
        dict(array_stride=16, attributes=[dict(shader_location=0, offset=0, format='float32x3'),
                                         dict(shader_location=1, offset=12, format='float32')])]),
    fragment=dict(module=shader, entry_point='fs', targets=[dict(format='rgba32uint')]))
group = gpu.create_bind_group(layout=pipeline.get_bind_group_layout(0),
                              entries=[dict(binding=0, resource=dict(buffer=cam))])


def draw(angle):
    eye = [.018*np.sin(angle), .014*np.cos(angle), .015*np.sin(angle*.5), 0]
    gpu.queue.write_buffer(cam, 0, np.array(eye, '<f4'))
    enc = gpu.create_command_encoder()
    render = enc.begin_render_pass(color_attachments=[
        dict(view=image.create_view(), clear_value=(0, 0, 0, 0), load_op='clear', store_op='store')])
    render.set_pipeline(pipeline)
    render.set_vertex_buffer(0, buf)
    render.set_bind_group(0, group)
    render.draw(len(vertices))
    render.end()
    gpu.queue.submit([enc.finish()])
    raw = gpu.queue.read_texture(dict(texture=image),
                                 dict(bytes_per_row=width*16, rows_per_image=height), size)
    return np.frombuffer(raw, '<u4').reshape(height, width, 4).copy()


# The static repeat rules out readback noise. Compare only pixels remaining
# on the same triangle, which must have one ID even as barycentrics change.
previous = draw(0.)
assert np.array_equal(previous, draw(0.)), "Static control was unstable"
counts = np.zeros((len(ids), 6), dtype=np.int64)
ulp_histogram = {}
for frame, angle in enumerate(np.linspace(0, 2*np.pi, frames)):
    now = draw(angle)
    face, old, fixed, bits = now.transpose(2, 0, 1)
    valid = face > 0
    assert face.max() <= len(ids)
    slot = face[valid]-1
    expected = 2+ids[slot].clip(0, 2)
    wrong = old[valid] != expected
    if np.any(wrong):
        # Positive float32 values have monotonically ordered unsigned bits.
        # Count how far below the exact integer boundary each error landed.
        boundary = ids[slot[wrong]].astype('<f4').view('<u4')
        ulps = boundary.astype(np.int64) - bits[valid][wrong].astype(np.int64)
        for delta, count in zip(*np.unique(ulps, return_counts=True)):
            ulp_histogram[int(delta)] = ulp_histogram.get(int(delta), 0)+int(count)
    same = valid & (face == previous[..., 0])
    for k, (index, weight) in enumerate([
            (slot, None), (slot, wrong), (slot, fixed[valid] != expected),
            (face[same]-1, None), (face[same]-1, old[same] != previous[..., 1][same]),
            (face[same]-1, fixed[same] != previous[..., 2][same])]):
        if frame == 0 and k >= 3:
            continue
        counts[:, k] += np.bincount(index, weights=weight, minlength=len(ids)).astype(np.int64)
    previous = now
print(frames, 'views,', len(ids), 'static faces. Identical stationary control.')
print('ID   pixels   old_wrong   flat_wrong   same_face   old_switches   flat_switches')
for material in np.unique(ids):
    print(material, *counts[ids == material].sum(0))
print('all', *counts.sum(0))
print('Wrong samples by float32 steps below ID', ulp_histogram)
assert np.all(counts[:, 0] > 0)
assert np.all(counts[:, [2, 5]] == 0), "Flat material IDs were unstable"

