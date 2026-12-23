"""One square metre of periodic pine bark, encoded as linear RGBA8 mip levels.
RG tangent slopes, B relief (0..10 mm), A plate colour and lichen variation.
"""
from pathlib import Path
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree

N=1024
rng=np.random.default_rng(912073)
y,x=np.indices((N,N),dtype='f')
def blur(t,r):
    return nd.gaussian_filter(t,r,mode='wrap')
def grain(ry,rx):
    t=blur(rng.standard_normal((N,N),dtype='f'),(ry,rx))
    return (t-t.mean())/t.std()
def sat(v):
    return np.clip(v,0,1)
def cellular(n,sx,sy,warp,v):
    # Project wrinkles into the cambium before splitting the scale plates.
    box=[N/sx,N/sy]
    seeds=rng.uniform(size=(n,2))*box
    uv=np.stack([((x+warp)/sx)%box[0],((y+v)/sy)%box[1]],-1)%np.array(box)
    d,idx=cKDTree(seeds,boxsize=box).query(uv,k=2,workers=2)
    ridge=(d[...,1]-d[...,0]).astype('f')
    t=rng.uniform(-1.,1.,n).astype('f')[idx[...,0]]
    return ridge,t
fine=grain(.31,.32)
fibres=grain(7.,.72)
curl=grain(17.,5.)
growth=grain(40.,12.)
warp=growth*4.7+curl*2.5+fibres*.56+.43*grain(1.,1.)
rise=7.*grain(11.,18.)+grain(1.2,2.)+1.4*curl
plates,shade=cellular(240,39.,101.,warp,rise)
split,rust=cellular(1900,11.,57.,warp*.8+1.2*grain(8.,3.),rise*.54)
cortex=1-np.exp(-plates*10.5)
fissure=np.exp(-split*13.)*sat(.56+.35*grain(22.,7.))
erosion=grain(3.,1.2)
flakes=np.tanh(1.73*grain(9.,1.76)-.36*growth)
dust=grain(.71,.87)
lichen=sat((grain(11.,13.)+.44*erosion+.28*fine-1.27)*1.5)
# Thicker curled edges border each deep fissure. Secondary cracks are
# interrupted, with stripped strands climbing the smooth plate interior.
edge=plates*13.3*np.exp(-plates*11.)
h=.085+cortex*(.504+.083*shade+.066*growth+.033*rust+.021*erosion-.253*fissure+.047*flakes)
h+=.067*edge+.017*fibres+.016*dust+.009*fine+.036*lichen
h=sat(blur(h,.51))
tone=sat(.49+.127*shade+.077*rust+.055*growth+.061*flakes+.056*erosion+.051*fine+.032*dust+.058*fibres+.31*lichen-.089*fissure)
dx=(np.roll(h,1,axis=1)-np.roll(h,-1,axis=1))*4.85
dy=(np.roll(h,1,axis=0)-np.roll(h,-1,axis=0))*4.85
norm=np.sqrt(1+dx**2+dy**2)
data=np.stack([.5+.5*dx/norm,.5+.5*dy/norm,h,tone],-1)
out=Path(__file__).resolve().parents[1]/'assets/rind'
with out.open('wb') as f:
    for level in range(11):
        np.rint(sat(data)*255).astype('u1').tofile(f)
        if level<10:
            data=.25*(data[::2,::2]+data[1::2,::2]+data[::2,1::2]+data[1::2,1::2])
assert out.stat().st_size==4*sum((N>>level)**2 for level in range(11))
print(out.name,out.stat().st_size,'bytes, height p5/p95 mm',np.round(np.percentile(h,[5,95])*10,2))
