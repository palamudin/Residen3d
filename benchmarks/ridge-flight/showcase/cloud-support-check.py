"""Optional WebGPU check. Run with Python, wgpu 0.31.1, numpy and Node 22+.

Compare actual f32 cloud transport before composition, separate from CPU
work counts. No display, external world assets, or timing claims.
"""
import json
from pathlib import Path
import subprocess

import numpy as np
import wgpu

root = Path(__file__).resolve().parent
source = (root / "cloud-kernel.wgsl").read_text()
data = subprocess.check_output(["node", "--input-type=module", "-e", """
import {CLOUD,cloudTextures,cloudRatio,cloudSun} from './cloud-field.mjs'
import {prepareCloudSupport} from './cloud-support.mjs'
const raw=cloudTextures()
const modes=[0,1,2,1].map((preset,i)=>({preset,fold:i===3,...cloudRatio(preset)}))
console.log(JSON.stringify({modes,sun:cloudSun(),erosion:CLOUD.erosion,
    width:raw.weatherSize,sizes:raw.volume.map(m=>m.size)}))
const out=bytes=>process.stdout.write(bytes)
for(const mip of raw.volume)out(mip.data)
out(raw.weather)
for(const m of modes)out(await prepareCloudSupport(raw,m.preset,m))
"""], cwd=root)
header, data = data.split(b"\n", 1)
cfg = json.loads(header)
adapter = wgpu.gpu.request_adapter_sync()
print(adapter.info)
device = adapter.request_device_sync()
queue = device.queue
# Invoke the production integrator without a scene/depth attachment.
# Direct probes exercise near-horizontal, upward and downward rays, then a
# second output tests densities over wrap boundaries and both altitude bands.
shader = device.create_shader_module(code=source + """
@group(0) @binding(8) var<storage,read_write> testData:array<vec4f>;
@compute @workgroup_size(8,8)
fn check(@builtin(global_invocation_id) id:vec3u){
  let u=f32(id.x)/128.;
  let v=(f32(id.y)-32.)/32.;
  let theta=u*6.2831853;
  let ray=normalize(vec3f(cos(theta),v,sin(theta)));
  let at=id.x+128u*id.y;
  let eye=cfg.eyeTime.xyz;
  testData[at]=cloudRay(eye,ray,select(36000.,20395.,id.x%3u==1u));
  let p=vec3f((u-.5)*96000.,600.+f32(id.y)*66.,-32000.+u*60000.);
  testData[8192u+at]=vec4f(
    cloudDensityAt(p,eye,cfg.eyeTime.w,-1.,60.),
    cloudDensityAt(vec3f(p.z,p.y,p.x),eye,cfg.eyeTime.w,.75,0.),
    cloudDensityAt(vec3f(p.z,p.y,-p.x),eye,cfg.eyeTime.w,-1.,500.),
    cloudDensityAt(p+vec3f(0.,5.,14520.),eye,cfg.eyeTime.w,-1.,0.));
}
""")
usage = wgpu.TextureUsage.TEXTURE_BINDING | wgpu.TextureUsage.COPY_DST


def upload(tex, mip, n, depth=1):
    global data
    length = n*n*depth*4
    queue.write_texture({"texture": tex, "mip_level": mip}, data[:length],
                        {"bytes_per_row": n*4, "rows_per_image": n}, (n, n, depth))
    data = data[length:]


sizes = cfg["sizes"]
volume = device.create_texture(size=(sizes[0],)*3, dimension="3d", mip_level_count=len(sizes),
                               format="rgba8unorm", usage=usage)
for i, n in enumerate(sizes):
    upload(volume, i, n, n)
width = cfg["width"]
normal = device.create_texture(size=(width, width, 1), format="rgba8unorm", usage=usage)
sdf = device.create_texture(size=(width*2, width*2, 1), format="rgba8unorm", usage=usage, mip_level_count=2)
weather = data
upload(normal, 0, width)
data = weather
upload(sdf, 1, width)
del weather
sampler = device.create_sampler(address_mode_u="repeat", address_mode_v="repeat", address_mode_w="repeat",
                                min_filter="linear", mag_filter="linear", mipmap_filter="linear")
buf = wgpu.BufferUsage
uniform = device.create_buffer(size=128, usage=buf.UNIFORM | buf.COPY_DST)
result = device.create_buffer(size=16384*16, usage=buf.STORAGE | buf.COPY_SRC)


def run(enabled, fold):
    constants = {"CLOUD_SUPPORT_SDF": int(enabled), "CLOUD_SKIP_EMPTY_SUPPORT": 1,
                 "CLOUD_BASE_SHAPE": int(fold), "CLOUD_BASE_LIGHT": int(fold)}
    pipeline = device.create_compute_pipeline(layout="auto", compute={
        "module": shader, "entry_point": "check", "constants": constants})
    bindings = {0: {"buffer": uniform}, 1: sampler, 2: (sdf if enabled else normal).create_view(),
                3: volume.create_view(), 8: {"buffer": result}}
    group = device.create_bind_group(layout=pipeline.get_bind_group_layout(0), entries=[
        {"binding": i, "resource": r} for i, r in bindings.items()])
    encoder = device.create_command_encoder()
    work = encoder.begin_compute_pass()
    work.set_pipeline(pipeline)
    work.set_bind_group(0, group)
    work.dispatch_workgroups(16, 8)
    work.end()
    queue.submit([encoder.finish()])
    return np.frombuffer(queue.read_buffer(result), dtype="float32").reshape(2, 8192, 4)


for mode in cfg["modes"]:
    upload(sdf, 0, width*2)
    for eye in [[0, 0, 0, 0], [250, 740, 970, 13], [-735, 3910, 4000, 125]]:
        values = [0]*16 + eye + cfg["sun"] + [mode["cover"], mode["flatness"], cfg["erosion"],
                                              int(mode["preset"] == 1), eye[3], 8, -1.6, .5, 0]
        queue.write_buffer(uniform, 0, np.asarray(values, dtype="float32"))
        before, after = [run(active, mode["fold"]) for active in [False, True]]
        assert np.isfinite(before).all() and before[0, :, 0].max() > 0 and before[1].max() > 0
        print(mode["preset"], mode["fold"], eye, "changed f32 values", np.count_nonzero(before != after))
        np.testing.assert_array_equal(before, after)
assert not data

# Negative control. Replacing every interval with an empty one must remove
# all cloud on the last Cloudy view. This catches disabled specialization.
queue.write_texture({"texture": sdf}, bytes((2*width)**2*4),
                    {"bytes_per_row": width*8}, (width*2, width*2, 1))
empty = run(True, True)
assert np.all(empty[0, :, :3] == 0) and np.all(empty[0, :, 3] == 1) and np.all(empty[1] == 0)
