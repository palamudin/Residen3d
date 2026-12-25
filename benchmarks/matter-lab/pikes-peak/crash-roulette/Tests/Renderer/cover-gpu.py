"""Probe the release pressure, bank and print helpers with a 256 x 4096 ledger.
Requires wgpu-py and NumPy. Accepts the standalone HTML or extracted WGSL.
These are synthetic signed pressure fixtures, independent of terrain and shadows.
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
fn probeCover(@builtin(global_invocation_id) id:vec3u){
 let j=id.x;
 let p=fixture[j];
 // Form the same relative coordinate used by the road vertices.
 let q=p.xy+vec2f(0.,C.extra.y-roadOrigin());
 let profile=pressProfile(q,p.zw);
 let relief=readRut(q,vec2f(p.z,0.),vec2f(0.,p.w),C.extra.w,vec4f(.52,0.,0.,.56),C.wx.x==3.);
 results[3u*j]=vec4f(profile,relief.pack);
 results[3u*j+1u]=vec4f(skinPrint(q,p.zw,profile.x,C.extra.w,0.),relief.bank);
 results[3u*j+2u]=vec4f(relief.normal,relief.wall,relief.rim);
}
"""
adapter = wgpu.gpu.request_adapter_sync()
device = adapter.request_device_sync()
print(adapter.info['device'])
pipe = device.create_compute_pipeline(layout='auto',compute={'module':device.create_shader_module(code=w),'entry_point':'probeCover'})
flags = wgpu.BufferUsage
N = 16384
uni = device.create_buffer(size=2048,usage=flags.UNIFORM|flags.COPY_DST)
points = device.create_buffer(size=N*16,usage=flags.STORAGE|flags.COPY_DST)
result = device.create_buffer(size=N*48,usage=flags.STORAGE|flags.COPY_SRC)
tex = device.create_texture(size=(256,4096,1),format='r8unorm',usage=wgpu.TextureUsage.TEXTURE_BINDING|wgpu.TextureUsage.COPY_DST)
sam = device.create_sampler(address_mode_u='repeat',address_mode_v='repeat',min_filter='linear',mag_filter='linear')
resources = {0:{'buffer':uni},1:sam,59:tex.create_view(),119:{'buffer':points},120:{'buffer':result}}
group = device.create_bind_group(layout=pipe.get_bind_group_layout(0),entries=[dict(binding=k,resource=v) for k,v in resources.items()])
def upload(data):
    assert data.shape == (4096,256) and data.dtype == np.uint8
    device.queue.write_texture({'texture':tex},data,{'bytes_per_row':256,'rows_per_image':4096},(256,4096,1))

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

# At 19,456 m station*12 is exactly row zero, including the row wrap.
ledger = np.full((4096,256),128,np.uint8)
i,j = np.meshgrid(np.arange(-17,18),np.arange(-21,22))
ledger[j%4096,i+128] = 128+3*i-2*j
upload(ledger)
i,j = np.meshgrid(np.arange(-14,14.25,.25),np.arange(-17,17.25,.25))
o = sample(i/20,j/12)
expected = np.stack([3*i-2*j,np.full_like(i,60),np.full_like(j,-24)],-1).reshape(-1,3)/127
np.testing.assert_allclose(o[:,:3],expected,atol=4e-5,rtol=0)
print('Ramp, centres and row wrap',len(o),'max pressure / gradient errors',np.max(np.abs(o[:,:3]-expected),axis=0))

# A deliberately jagged signed signal tests cubic overshoot suppression.
rng = np.random.default_rng(10)
ledger[:,:] = rng.choice(np.uint8([39,128,255]),size=ledger.shape)
upload(ledger)
signed = sample(i/20,j/12)
# Every fourth point in each dimension coincides with a true pressure site.
centres = np.logical_and(i==np.floor(i),j==np.floor(j))
actual = signed[centres.ravel(),0]
sites = ledger[j[centres].astype(int)%4096,i[centres].astype(int)+128]
np.testing.assert_allclose(actual,(sites.astype(float)-128)/127,atol=2e-5,rtol=0)
x,z = rng.uniform(-12,12,(2,8000))
a,b = np.floor(x).astype(int)+128,np.floor(z).astype(int)
neighbors = np.stack([ledger[(b+v)%4096,a+u] for v in (0,1) for u in (0,1)]).astype(float)
h = sample(x/20,z/12)[:,0]*127+128
assert (h>=neighbors.min(0)-.001).all() and (h<=neighbors.max(0)+.001).all()
assert np.allclose(sample(x/20,z/12,cam=19625)[:,:3],0)
far = sample(x/20,z/12,foot=(.20,.20))[:,0]
u,v = x-np.floor(x),z-np.floor(z)
linear = (1-v)*((1-u)*neighbors[0]+u*neighbors[1])+v*((1-u)*neighbors[2]+u*neighbors[3])
np.testing.assert_allclose(far,(linear-128)/127,atol=4e-5,rtol=0)
print('Bounded pressure, exact sites, distant bilinear and no stale pages',len(h),'samples')

# Use exact binary fractions of a metre across a camera origin change at
# 19,520 m. This isolates changes caused by rebasing, including clod IDs.
x,z = np.meshgrid(np.arange(-61,62)/256,np.arange(-64,64)/256)
for fill in (128,208):
    ledger.fill(fill)
    upload(ledger)
    blank = sample(x,z)
    assert np.max(np.abs(blank[:,4:7])) < 1e-5, 'printed on clear ground or on a broad slide'
ledger.fill(128)
ledger[:,124:133] = [110,122,177,211,218,211,177,122,110]
upload(ledger)
for mode in (3,4):
    o = sample(x,z,19520,19519.875,mode=mode)
    after = sample(x,z,19520,19520.125,mode=mode)
    np.testing.assert_allclose(o[:,:8],after[:,:8],atol=2e-4,rtol=0)
    assert np.max(np.abs(o[:,8:]-after[:,8:]))<.006,'visible discontinuity at rebase'
    assert np.ptp(o[:,6])>.05 and np.std(o[:,6])>.01,'missing tread signal'
    assert np.max(o[:,10])>.01 and np.max(o[:,7])>.01,'missing rut wall or raised bank'
    print('Mode',mode,'max rebase change',np.max(np.abs(o-after)),'tread std dev',np.std(o[:,6]))
for options in [dict(foot=(.18,.18)),dict(distance=100)]:
    assert np.max(np.abs(sample(x,z,**options)[:,4:7]))<1e-5,'unresolved tread should fade'
# Translate the stored track two texels, keeping its shape and tread phase.
ref = sample(x,z)
upload(np.roll(ledger,2,axis=1))
shifted = sample(x+.1,z)
np.testing.assert_allclose(ref[:,4:7],shifted[:,4:7],atol=.001,rtol=0)
print('PASS. Stationary tread follows recorded pressure and fades at distance and coarse pixel footprints.')
