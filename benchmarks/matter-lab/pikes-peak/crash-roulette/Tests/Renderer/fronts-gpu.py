"""Run the release weather and foliage functions on a software adapter.
Usage: python fronts-gpu.py Pikes-Peak-Residen3d.html (requires wgpu-py).
"""
import json, struct, sys
from pathlib import Path
import wgpu

html = Path(sys.argv[1]).read_text(encoding='utf8')
lookup = html.split('const roadLookupWGSL=`',1)[1].split('`;',1)[0]
code = json.JSONDecoder().raw_decode(html.split('const shader=',1)[1])[0].replace('// LOOKUP',lookup)
code += """
@group(0) @binding(120) var<storage,read_write> probes:array<vec4f>;
@compute @workgroup_size(1)
fn checkFront(@builtin(global_invocation_id) id:vec3u){
 let i=id.x;
 let offsets=array<vec3f,6>(vec3f(0.), vec3f(0,0,15), vec3f(0,0,-25),
                             vec3f(16,0,16), vec3f(62,0,0), vec3f(100,0,0));
 let p=vec3f(340.,3071.,-78.)+offsets[i];
 let f=frontAt(p,true);
 probes[2u*i]=vec4f(f.wx.x,f.g,f.band,f.edge);
 probes[2u*i+1u]=vec4f(treeSkin(vec3f(.04,.12,.06),p,1.,.8,1.),f.wx.w);
}
"""
adapter = wgpu.gpu.request_adapter_sync(force_fallback_adapter=True)
d = adapter.request_device_sync()
pipe = d.create_compute_pipeline(layout='auto', compute=dict(module=d.create_shader_module(code=code),entry_point='checkFront'))
flags = wgpu.BufferUsage
frame = d.create_buffer(size=428*4,usage=flags.UNIFORM|flags.COPY_DST)
out = d.create_buffer(size=6*32,usage=flags.STORAGE|flags.COPY_SRC)
group = d.create_bind_group(layout=pipe.get_bind_group_layout(0),
    entries=[dict(binding=k,resource=dict(buffer=b)) for k,b in ((0,frame),(120,out))])

def sample(radius=0,prior=0,winter=True):
    # Constants.up.w, wx and the same 20-float pulse uploaded after corners.
    u = [0.]*428
    if winter:
        u[176:180] = [3,.9,0,1]
    u[408:] = [340,3071,-78,radius, 375,3071,-78,prior,
               4,.3,.65,0, 0,0,0,0, 1,0,0,0]
    d.queue.write_buffer(frame,0,struct.pack('428f',*u))
    enc = d.create_command_encoder()
    cp = enc.begin_compute_pass()
    cp.set_pipeline(pipe)
    cp.set_bind_group(0,group)
    cp.dispatch_workgroups(6)
    cp.end()
    d.queue.submit([enc.finish()])
    return list(struct.iter_unpack('8f',d.queue.read_buffer(out)))

snow, mud, dry = (3,0,0), (4,1,1), (0,0,2)
plain, settled = sample(winter=False), sample()
assert all(p[:3]==(0,0,0) for p in plain)
assert all(p[:3]==snow for p in settled)
one, two = sample(20), sample(20,45)
assert [p[:3] for p in one] == [snow,snow,mud,mud,mud,mud]
assert [p[:3] for p in two] == [snow,snow,mud,mud,mud,dry]
assert one[0][3]==20 and one[1][3]==5 and one[2][3]==-5
assert two[0][4:7]==settled[0][4:7] and two[-1][4:7]==plain[0][4:7]
assert min(two[0][4:7]) > max(plain[0][4:7])+.25
print(adapter.info['device'], 'PASS: 24 samples, settled dry/snow, radial coverage, overlapping fronts and tree snow')
