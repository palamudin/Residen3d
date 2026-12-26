"""Exercise the shipped stone raster, split, advection and foam WGSL on a controlled bed."""
import sys, wgpu, numpy as np
from native import sources, snake
shader, descs, registry=sources(sys.argv[1],None)
a=wgpu.gpu.request_adapter_sync()
print(a.info['device'],a.info['backend_type'])
d=a.request_device_sync()
q=d.queue
module=d.create_shader_module(code=shader)
P={}
for desc in descs:
    name=desc['label']
    if name not in ('shoalStones','splitFlow','carryRun','foldFoam'): continue
    opts=snake(desc)
    for stage in ['vertex','fragment']: opts[stage]['module']=module
    P[name]=d.create_render_pipeline(**opts)
T=wgpu.TextureUsage
B=wgpu.BufferUsage
def tex(fmt='rgba16float',w=2048,h=512):
    return d.create_texture(size=(w,h,1),format=fmt,usage=T.RENDER_ATTACHMENT|T.TEXTURE_BINDING|T.COPY_SRC|T.COPY_DST)
def buf(n,kind=B.UNIFORM):
    return d.create_buffer(size=n,usage=B.COPY_DST|kind)
view=buf(2048)
phase=buf(16)
mesh=buf(41*513*32,B.STORAGE)
form=buf(16,B.VERTEX)
poses=[buf(4,B.VERTEX) for _ in range(2)]
idx=buf(24,B.INDEX)
q.write_buffer(idx,0,np.array([0,1,2,2,1,3],np.uint32))
x,y=1024,256
clock=np.zeros(128,np.float32)
# One 90 mm stone at x=0, u=1. The other bed is flat.
q.write_buffer(form,0,np.array([0,1,.045,.931],np.float32))
q.write_buffer(poses[1],0,np.array([int(32767*.125/.18),0],np.int16))
bank=tex('rgba8unorm',4096,1024)
states=[tex(),tex()]
foams=[tex(),tex()]
stones=tex('r8unorm')
flux=tex()
res={0:{'buffer':view},7:d.create_sampler(min_filter='linear',mag_filter='linear'),25:bank.create_view(),35:{'buffer':mesh},43:{'buffer':phase},45:stones.create_view(),46:flux.create_view()}
def group(key,s=0):
    res[44]=states[s].create_view()
    res[47]=foams[s].create_view()
    return d.create_bind_group(layout=P[key].get_bind_group_layout(0),entries=[dict(binding=k,resource=res[k]) for k in registry[key]])
g0=group('shoalStones')
g1=group('splitFlow')
g2=[group('carryRun',i) for i in range(2)]
g3=[group('foldFoam',i) for i in range(2)]
def attach(enc,t):
    return enc.begin_render_pass(color_attachments=[dict(view=t.create_view(),load_op='clear',store_op='store',clear_value=(0,0,0,0))])
def draw(enc,key,t,g):
    p=attach(enc,t)
    p.set_pipeline(P[key]);p.set_bind_group(0,g)
    p.set_scissor_rect(x-48,y-48,96,96)
    if key=='shoalStones':
        p.set_index_buffer(idx,'uint32')
        for j,b in enumerate([form]+poses): p.set_vertex_buffer(j,b)
        p.draw_indexed(6,1)
    else: p.draw(3)
    p.end()
def download(t):
    raw=q.read_texture({'texture':t,'origin':(x-32,y-32,0)},{'bytes_per_row':512},(64,64,1))
    z=np.frombuffer(raw,np.float16).astype(np.float32).reshape(64,64,4)
    assert np.isfinite(z).all()
    return z
def run(speed=-.51,h=.007,air=.0,pose=0.,obstacle=True,hz=120,n=48,lace=0.,record=None):
    # Prior river and foam reads must use the same side in both passes.
    # Air is the suspended source. Lace is the drained surface inventory.
    m=np.zeros((41,513,8),np.float32)
    m[:,:,3]=air;m[:,:,4]=h;m[:,:,5]=round(lace*255)*256;m[:,:,6]=speed
    q.write_buffer(mesh,0,m)
    q.write_buffer(phase,0,np.array([pose,1,1/hz,1],np.float32))
    enc=d.create_command_encoder()
    attach(enc,states[0]).end()
    attach(enc,foams[0]).end()
    if obstacle: draw(enc,'shoalStones',stones,g0)
    else: attach(enc,stones).end()
    draw(enc,'splitFlow',flux,g1)
    q.submit([enc.finish()])
    for j in range(n):
        clock[19]=2+j/hz
        q.write_buffer(view,0,clock)
        enc=d.create_command_encoder()
        draw(enc,'carryRun',states[1-j%2],g2[j%2])
        draw(enc,'foldFoam',foams[1-j%2],g3[j%2])
        q.submit([enc.finish()])
        if record is not None and (j==0 or (j+1)%4==0):
            record.append((j+1,download(foams[1-j%2])))
    return download(states[n%2]),download(foams[n%2])
def peak(field):
    z=field[21:41,14:50,0]
    return round(float(z.min()),4),round(float(z.max()),4)
def probe(field):
    # x profile immediately upstream, at stone and past the lee.
    print('cross-sections of relative flux')
    for i in [36,33,31,27,22,16,10]:
        print(i-32,np.round(field[i,25:39,0],2))
def extent(v):
    return tuple(round(float(i),4) for i in (v.min(),v.mean(),v.max()))
def reference_rock():
    # A low dome in the packed static channel. The shape and test regions
    # are independent of the shader. Heights are quantised in 2 mm steps.
    radius=.124
    xu=(np.arange(128)+.5-64)/128.
    rise=.112*np.sqrt(np.maximum(0,1-(xu[:,None]**2+xu[None,:]**2)/radius**2))
    rgba=np.zeros((128,128,4),np.uint8)
    rgba[:,:,2]=np.rint(rise*500).astype(np.uint8)
    # Same 45 mm footprint and 60 mm saturation as bakeShoreRocks().
    kernel=np.exp(-.5*(np.arange(-23,24)/(.045*128))**2)
    kernel/=kernel.sum()
    occ=np.minimum(1,rgba[:,:,2]/30.)
    for axis in (0,1):
        occ=np.apply_along_axis(np.convolve,axis,occ,kernel,'same')
    rgba[:,:,3]=np.rint(occ*255).astype(np.uint8)
    q.write_texture({'texture':bank,'origin':(x*2-64,y*2-64,0)},rgba,{'bytes_per_row':512},(128,128,1))
    return radius

quiet,_=run(obstacle=False,n=24)
print('No stone',peak(quiet))
r,skin=run()
print('Mobile stone',peak(r))
probe(r)
print('Airless mobile stone, surface elevation mm (min/mean/max)',extent(skin[:,:,3]*1000))
assert not r[:,:,3].any() and not skin[:,:,2].any()
assert r[31:35,25:32,0].max()>.15 and r[31:35,32:39,0].max()>.15
assert r[31:34,31:33,0].mean()<-.35
assert r[11:14,31:33,0].mean()>r[28:31,31:33,0].mean()+.15
assert abs(quiet[22:39,17:43,0]).max()<.04
m,shifted=run(pose=1.)
dx=np.argmin(m[31:34,:,0].mean(axis=0))-np.argmin(r[31:34,:,0].mean(axis=0))
print('Live stone displacement in cells',dx)
assert abs(dx-8)<=1
for key,params in [('incoming',{'speed':.41}),('dry',{'h':.00005,'lace':.5}),('standing',{'speed':0.})]:
    control,returning=run(n=2,**params)
    print(key,'max abs transport, deformation and stock',float(abs(control).max()),float(abs(returning).max()))
    assert not control.any() and not returning.any()
sub,skinSub=run(air=.25,n=4)
assert not sub[:,:,3].any() and not skinSub[:,:,2].any(), 'subsurface gas created a second foam field'
plain,dryTrace=run(air=0.,n=4)
assert np.array_equal(sub,plain) and np.array_equal(skinSub,dryTrace), 'air leaked into the liquid pass' 
fast,fastskin=run(hz=240,n=96)
e=np.abs(fast[18:42,15:49,0]-r[18:42,15:49,0]).mean()
print('120 vs 240 Hz mean absolute difference, concentration',float(e))
print('120 vs 240 Hz mean absolute difference, offset and lift mm',np.round(1000*abs(fastskin[18:42,15:49]-skin[18:42,15:49]).mean((0,1))[[0,1,3]],4))
assert e<.04

# The return is along negative u. Positive backtrace y means that the
# source was further up the beach than the unperturbed bulk prediction.
rad=reference_rock()
_,first=run(speed=-.71,h=.03,lace=.58,obstacle=False,n=1)
frames=[]
runoff,film=run(speed=-.71,h=.03,lace=.58,obstacle=False,record=frames)
ax=(np.arange(64)+.5-32)/64.
u=ax[:,None]
l=ax[None,:]
dist=np.sqrt(l*l+u*u)
exterior=(dist>=rad)&(dist<.39)
lee=exterior&(abs(l)<.065)&(u<-.125)&(u>-.28)
jets=exterior&(abs(l)<.235)&(abs(l)>.123)&(abs(u)<.115)
left=jets&(l<0)
right=jets&(l>0)
nose=exterior&(abs(l)<.078)&(u>.122)&(u<.21)
# On the first step there is no inherited distortion. Use a far-field
# reference to cancel the prescribed parent-raft transport and estimate the
# physical velocity. The weak strain limiter makes this an approximation.
far=(abs(l)>.407)&(abs(u)<.15)
seaward0=first[:,:,1][far].mean()
vel_y=-.71-120*(first[:,:,1]-seaward0)
vel_x=-120*first[:,:,0]
print('First-step inferred velocity m/s, min/mean/max, +u is uphill')
for name,mask in [('Lee',lee),('Left jet',left),('Right jet',right)]:
    print(name,'x',extent(vel_x[mask]),'u',extent(vel_y[mask]))
def diagnostic(label,where):
    print(label,'min/mean/max',dict(zip(['across_mm','uphill_mm','stock','lift_mm'],
        [extent(film[:,:,j][where]*gain) for j,gain in enumerate((1000,1000,1,1000))])))
for name,mask in [('Exposed rim',exterior),('Lee',lee),('Left jet',left),('Right jet',right),('Uphill nose',nose)]:
    diagnostic(name,mask)
ux,uy,air,rise=film.transpose(2,0,1)
print('Backtrace y in mm at fixed downstream stations, from x -25 to +25 cm')
for i in [40,34,29,24,20,16,12]:
    print(round(ax[i]*100),np.rint(1000*uy[i,16:48:2]).astype(int))
print('Air variation, uplift peak mm, lateral variation mm',float(air[exterior].std()),1000*float(rise[exterior].max()),1000*float(ux[exterior].std()))
assert vel_y[lee].max()>.01, 'no true uphill motion in the wake'
assert vel_y[left].min()<-.72 and vel_y[right].min()<-.72, 'side jets did not outrun bulk flow'
assert ux[left].mean()>.0001 and ux[right].mean()<-.0001, 'missing opposing transverse shifts'
assert uy[lee].mean()<-.0001, 'no net slowdown in the lee'
assert uy[left].mean()>.0001 and uy[right].mean()>.0001, 'missing side acceleration'
assert ux[exterior].std()>.0001, 'no sideways deformation'
assert rise[exterior].max()>.0001, 'no raised liquid around the stone'
assert not air.any() and not runoff[:,:,3].any(), 'extra return foam detected'
assert len(frames)==13 and np.array_equal(frames[-1][1],film)
assert all(not frame[:,:,2].any() for _,frame in frames)
noGas,unseeded=run(speed=-.71,h=.03,lace=0.,obstacle=False)
assert np.array_equal(noGas,runoff) and np.array_equal(unseeded,film), 'old foam fed back into the water'
print('PASS split, lee refill, stone, dry and incoming suppression, timestep and lift. No secondary gas or bead history.')
