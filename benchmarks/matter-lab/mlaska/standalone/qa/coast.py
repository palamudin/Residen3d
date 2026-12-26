"""Exercise the shipped shoreline compute shader at a controlled rock wall.

Usage: python coasttest.py ready/Camp-Mlaska-25.html
Needs wgpu 0.33, NumPy and a WebGPU adapter. All times are simulated.
"""
import json, math, re, sys
from pathlib import Path
import numpy as np
import wgpu

path=Path(sys.argv[1])
if path.suffix=='.html':
    shader=json.loads(re.search(r'^const wgsl=(.*);$',path.read_text(),re.M)[1])
else:
    shader='\n'.join(Path(p).read_text() for p in sys.argv[1:])
adapter=wgpu.gpu.request_adapter_sync()
print('Adapter',adapter.info['device'],adapter.info['backend_type'])
dev=adapter.request_device_sync()
q=dev.queue
B,T=wgpu.BufferUsage,wgpu.TextureUsage
module=dev.create_shader_module(label='Coastal contact test',code=shader)
pipe=dev.create_compute_pipeline(layout='auto',compute={'module':module,'entry_point':'coastStep'})
def buffer(n,kind=B.STORAGE):
    return dev.create_buffer(size=n,usage=kind|B.COPY_DST|B.COPY_SRC)
def download(buf,width):
    arr=np.frombuffer(q.read_buffer(buf),np.float32).reshape(-1,width).copy()
    assert np.isfinite(arr).all()
    assert not arr[0].any(), 'empty slot was written'
    return arr[1:]

# A rock wall along +x, water on its seaward (-z) side. Centre the indices
# consistently on the sparse atlas and reserve slot 0 for unmapped water.
W,H=24,16
N=W*H
pitch=.1875
x,z=np.meshgrid(np.arange(W)-W//2,np.arange(H)-12)
slots=np.arange(1,N+1,dtype=np.uint32).reshape(H,W)
gap=np.maximum(1-z,0)*pitch
wet=z<=0
dry=~wet
near=wet&(gap<.6)&(abs(x)<8)
away=wet&(gap>1.5)&(abs(x)<8)
view=buffer(76*4,B.UNIFORM)
frame=buffer(16,B.UNIFORM)
waves=buffer(40*320*4)
idx=buffer(2048*1024*4)
sites=buffer((N+1)*12*4)
states=[buffer((N+1)*4*4) for _ in range(2)]
jets=buffer((N+1)*8*4)
wind=dev.create_texture(size=(4,4,10),format='rgba16float',usage=T.TEXTURE_BINDING|T.COPY_DST)
# All FFT layers begin at zero. The final control drives only the long-wave orbit.
sampler=dev.create_sampler(address_mode_u='repeat',address_mode_v='repeat',min_filter='linear',mag_filter='linear')
def bind(side):
    bs={0:view,40:frame,41:waves,48:idx,49:states[side],50:sites,51:states[1-side],52:jets}
    entries=[{'binding':i,'resource':{'buffer':b}} for i,b in bs.items()]
    entries.extend([dict(binding=2,resource=sampler),dict(binding=23,resource=wind.create_view(dimension='2d-array'))])
    return dev.create_bind_group(layout=pipe.get_bind_group_layout(0),entries=entries)
groups=[bind(s) for s in (0,1)]
def wall(exposure,shingle):
    i=x+round(((0 if shingle else -40)+192)/pitch)
    j=z+round(((0 if shingle else -60)+150)/pitch)
    table=np.zeros((1024,2048),np.uint32)
    table[j,i]=slots
    q.write_buffer(idx,0,table)
    info=np.zeros((N+1,12),np.float32)
    rows=info[1:].reshape(H,W,12)
    rows[:,:,0]=(i+.5)*pitch-192
    rows[:,:,1]=(j+.5)*pitch-150
    rows[:,:,2]=np.where(dry,.9,-.42)
    rows[:,:,3]=-.42
    rows[:,:,4:6]=(0,1)
    rows[:,:,6]=exposure
    rows[:,:,7]=1
    rows[:,:,8]=gap
    rows[:,:,9:11]=(1,.9)
    rows[:,:,11]=np.where(near&(gap<.397),slots,0)
    q.write_buffer(sites,0,info)
def pulse(t):
    # 0.5 s rise and 0.5 s retreat followed by a flat sea.
    return -.06+.28*math.sin(math.pi*t)**2 if 0<t<1 else -.06
def run(label,exposure=.96,shingle=False,forcing=pulse,hz=60,seconds=1.,capture=1.,mode='uniform'):
    wall(exposure,shingle)
    clock=np.zeros(76,np.float32)
    clock[16:19]=[0,1,-3] if shingle else [-40,1,-63]
    clock[41]=6.8
    clock[66]=5.8
    q.write_buffer(jets,0,np.zeros((N+1,8),np.float32))
    for s in states:q.write_buffer(s,0,np.zeros((N+1,4),np.float32))
    results={}
    for k in range(round(seconds*hz)+1):
        t=k/hz
        clock[19]=10+t if mode!='paused' else 10.
        q.write_buffer(view,0,clock)
        q.write_buffer(frame,0,np.array([1/hz if mode!='paused' else 0,k==0,capture,0],np.float32))
        if mode=='spectrum':
            # Supply a moving elevation on the 600 m band, chart held at zero.
            b=np.zeros((4,4,4),np.float16)
            b[:,:,0]=forcing(t)/.34
            q.write_texture({'texture':wind,'origin':(0,0,5)},b,{'bytes_per_row':32},(4,4,1))
            if k==0:q.write_buffer(waves,0,np.zeros(40*320,np.float32))
        elif mode=='travelling':
            # Broadcast a wave packet over the worker's 10 Hz time samples.
            # It crosses the offshore probes first, then reaches the wall.
            col=np.array([forcing(t+.1*(i-89)-11.43) for i in range(320)],np.float32)
            q.write_buffer(waves,0,np.repeat(col,40))
        else:q.write_buffer(waves,0,np.full(40*320,forcing(t),np.float32))
        enc=dev.create_command_encoder()
        c=enc.begin_compute_pass()
        c.set_pipeline(pipe)
        c.set_bind_group(0,groups[k%2])
        c.dispatch_workgroups((N+63)//64)
        c.end()
        q.submit([enc.finish()])
        if k%(hz//10):continue
        f=download(states[1-k%2],4).reshape(H,W,4)
        drops=download(jets,8).reshape(H,W,8)
        assert f[:,:,1:3].min()>=-1e-6 and f[:,:,1:3].sum(axis=2).max()<=1.0001
        assert abs(f[dry,1:3]).max()<1e-6, 'underlying solid rock emitted foam'
        results[t]=(f,drops)
    print(label,'at',hz,'Hz. Simulated time, elevation, fresh, residue, offshore stock, stored launches')
    for t,(f,drops) in results.items():
        if t>1 and t%1:continue
        if t<=1 and (round(10*t)%2) and t!=.5:continue
        print('%4.1f'%t,np.round(f[near,:3].mean(axis=0),4),
              '%.4f'%f[away,1:3].sum(axis=1).mean(),int(np.count_nonzero(drops[:,:,7]>0)))
    return results
def stock(R,k):
    return np.array([f[near,k].mean() for f,jets in R.values()])
def maxjet(R):
    return max(d[:,:,7].max() for f,d in R.values())

hold=run('Paused change',mode='paused',seconds=.5)
assert stock(hold,0).max()>.02 and stock(hold,1).max()==0 and maxjet(hold)==0
print('PASS. Changed input elevation while frozen without introducing a surge.')
flat=run('Flat',forcing=lambda t:0.,seconds=.4)
fall=run('Falling',forcing=lambda t:-.1*t,seconds=.4)
still=run('High but motionless',forcing=lambda t:.2,seconds=.4)
open60=run('Exposed',seconds=5)
open120=run('Exposed',hz=120,seconds=1)
cove=run('Sheltered',exposure=.04)
shingle=run('Shingle',shingle=True)
airless=run('Air capture off',capture=0.)
wave=run('Offshore to wall',seconds=1.5,mode='travelling')
fft=run('Spectrum only',mode='spectrum')
for label,R in [('flat',flat),('high steady',still),('falling',fall),('Shingle',shingle),('airless',airless)]:
    assert all(abs(f[:,:,1:3]).max()<1e-6 for f,d in R.values()), label+' unexpectedly emitted foam'
for R in (flat,fall,shingle,still): assert maxjet(R)==0
for R in (fft,wave):
    assert stock(R,1).max()>.05 and maxjet(R)>0, 'wave failed to excite the coast'
def peak_time(R,mask):
    return max(R,key=lambda t:R[t][0][mask,0].mean())
print('Wave chart crest at offshore and near-wall probes',peak_time(wave,away),peak_time(wave,near))
assert peak_time(wave,away)<peak_time(wave,near), 'crest did not propagate towards land'
assert stock(open60,0).max()>.02, 'incoming crest lost before colliding with rock'
assert maxjet(open60)>0, 'no spray along the exposed wall'
assert stock(open60,1).max()>.05, 'no aeration at wave impact'
assert 0<stock(cove,1).max()<stock(open60,1).max(), 'no attenuation in the cove'
for R in (open60,cove):
    assert maxjet(R)>0
    assert max(d[:,:,3].max() for f,d in R.values())<=10.51, 'falling current launched more jets'
    assert max(d[:,:,5].max() for f,d in R.values())>0, 'missing upward launch'
assert 0<=stock(open60,2)[-1]<stock(open60,2)[10], 'drained foam failed to persist and decay'
assert stock(open60,1)[-1]<.001, 'flat sea sustained fresh froth'
diff=np.stack([abs(open60[t][0][near,:3]-f[near,:3]) for t,(f,d) in open120.items()])
print('60 vs 120 Hz mean absolute differences for elevation (m), fresh and drained foam',diff.mean(axis=(0,1)))
assert np.all(diff.mean(axis=(0,1))<np.array([.01,.06,.06]))
print('PASS. Exposed and sheltered wall, crest arrival, residual foam, spray, dry and quiet controls, central strip exclusion, timestep.')
