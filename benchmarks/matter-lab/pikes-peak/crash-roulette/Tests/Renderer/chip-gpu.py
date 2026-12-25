"""Probe road fragment stability, footprint filtering and historical gravel masks.
Requires wgpu-py and NumPy. Accepts the standalone HTML or extracted WGSL.
"""
import json
import sys
from pathlib import Path
import numpy as np
import wgpu

source = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[2] / 'Pikes-Peak-Residen3d.html'
w = source.read_text(encoding='utf8')
if source.suffix.lower() == '.html':
    lookup = w.split('const roadLookupWGSL=`',1)[1].split('`;',1)[0]
    w = json.JSONDecoder().raw_decode(w.split('const shader=',1)[1])[0].replace('// LOOKUP',lookup)
w += """
@group(0) @binding(119) var<storage,read> fixture:array<vec4f>;
@group(0) @binding(120) var<storage,read_write> results:array<vec4f>;
@compute @workgroup_size(64)
fn probeChips(@builtin(global_invocation_id) id:vec3u){
 let j=id.x;
 let p=fixture[j];
 // Form the same relative coordinate used by the road vertices.
 let q=p.xy+vec2f(0.,C.extra.y-roadOrigin());
 results[3u*j]=splitGrit(q,vec2f(9,-7),p.z,.1);
 results[3u*j+1u]=splitGrit(q,vec2f(-23,39),p.z,.1);
 let b=frostPatch(C.extra.y+p.y);
 results[3u*j+2u]=vec4f(oldBed(C.extra.y+p.y),b.xy,b.z);
}
"""
adapter = wgpu.gpu.request_adapter_sync()
device = adapter.request_device_sync()
print(adapter.info['device'])
pipe = device.create_compute_pipeline(layout='auto',compute={'module':device.create_shader_module(code=w),'entry_point':'probeChips'})
flags = wgpu.BufferUsage
N = 16384
uni = device.create_buffer(size=2048,usage=flags.UNIFORM|flags.COPY_DST)
points = device.create_buffer(size=N*16,usage=flags.STORAGE|flags.COPY_DST)
result = device.create_buffer(size=N*48,usage=flags.STORAGE|flags.COPY_SRC)
resources = {0:{'buffer':uni},119:{'buffer':points},120:{'buffer':result}}
group = device.create_bind_group(layout=pipe.get_bind_group_layout(0),entries=[dict(binding=k,resource=v) for k,v in resources.items()])

def sample(x,s,anchor=19456,cam=None,foot=(.001,.0015),distance=3,mode=4):
    x,s = np.broadcast_arrays(x,s)
    n = x.size
    assert n<=N
    q = np.empty((n,4),'f')
    q[:,0],q[:,1],q[:,2:] = x.ravel(),s.ravel(),foot
    u = np.zeros(512,'f')
    u[108:112] = (cam if cam is not None else anchor,anchor,0,distance)
    u[176] = mode
    device.queue.write_buffer(uni,0,u)
    device.queue.write_buffer(points,0,q)
    enc = device.create_command_encoder()
    cp = enc.begin_compute_pass()
    cp.set_pipeline(pipe)
    cp.set_bind_group(0,group)
    cp.dispatch_workgroups((n+63)//64,1,1)
    cp.end()
    device.queue.submit([enc.finish()])
    raw = device.queue.read_buffer(result,0,n*48)
    out = np.frombuffer(raw,'f').reshape(n,12).copy()
    assert np.isfinite(out).all()
    return out


x,z=np.meshgrid(np.arange(-64,64)/32,np.arange(-64,64)/256)
a=sample(x,z,19520,19519.875)
b=sample(x,z,19520,19520.125)
print('Max origin delta over 16384 samples',np.max(abs(a-b)),np.std(a,axis=0))
assert np.max(abs(a-b))<1e-4 and np.std(a[:,0])>.03
assert np.max(abs(sample(x,z,foot=(.05,.05))[:,:8]))==0
m=np.array([4980,5290,5655,5760,6590,7010,7655,12470,14435,15360,15755])
u=np.array([4.56,2.83,3.32,-4.78,1.23,.59,1.54,-2.71,.03,21.05,-1.91])
r=sample(0,m,0,0)[:,8]
np.testing.assert_allclose(r,u/(2.1+abs(u)),atol=3.e-6)
assert np.max(abs(sample(0,m+29,0,0)[:,8]))==0
print('USDA eleven profile anchors, fade, rebase, tiny chip fade pass')
