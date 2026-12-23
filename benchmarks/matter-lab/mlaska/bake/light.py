"""Two periodic seabed irradiance fields from refracted parallel rays, plus soil debris."""
import numpy as np
from scipy.ndimage import gaussian_filter
from pathlib import Path
root=Path(__file__).resolve().parents[1]
r=np.random.default_rng(47047)
N=512
def lens(k):
    # Three-metre square, band-limited height field with rms slope ~.14.
    # Splats 4 x 4 rays per receiver texel using water IOR 1.333.
    n=N*4
    m=np.arange(n,dtype=np.float32)/n
    y,x=np.meshgrid(m,m,indexing='ij')
    height=np.zeros_like(x)
    for _ in range(32):
        i,j=r.integers(-k,k+1,2)
        if i==0 and j==0:continue
        height+=np.sin(2*np.pi*(i*x+j*y+r.random()))/(i*i+j*j)**.55
    sx,sy=[(np.roll(height,1,a)-np.roll(height,-1,a))*n/6 for a in (1,0)]
    gain=.118/np.std(sx)
    sx*=gain;sy*=gain
    a=1/np.sqrt(1+sx*sx+sy*sy)
    eta=1/1.333
    fac=(np.sqrt(1-eta*eta*(1-a*a))-eta*a)*a
    depth=2.42
    den=3*(eta+fac)
    dx=(x-depth*sx*fac/den)%1
    dy=(y-depth*sy*fac/den)%1
    hit=(np.floor(dx*N).astype(int)+N*np.floor(dy*N).astype(int))%(N*N)
    density=np.bincount(hit.ravel(),minlength=N*N).reshape(N,N)/16
    return np.sqrt(gaussian_filter(density,1.43,mode='wrap'))*.42
def litter():
    # Pine needles with short shadows, twig and leaf fragments on 1.8 m repeat.
    a=np.full((N,N),.48)
    for j in range(6700):
        x,y=r.uniform(0,N,2);angle=r.uniform(0,6.28)
        n=r.integers(4,23);u=np.arange(n)
        p=(x+u*np.cos(angle)-u*u*.011*np.sin(angle)).astype(int)%N
        q=(y+u*np.sin(angle)+u*u*.011*np.cos(angle)).astype(int)%N
        a[(q+1)%N,p]=.06
        a[q,p]=r.uniform(.17,.97)
    return gaussian_filter(a,.4,mode='wrap')
def fractal():
    a=np.zeros((N,N))
    for k in (1,2,4,10,17,44):
        v=gaussian_filter(r.standard_normal((N,N)),k,mode='wrap')
        a+=(v-v.mean())/v.std()
    return .5+.19*a/a.std()
np.clip(np.stack([lens(10),lens(16),litter(),fractal()],axis=-1)*255+.5,0,255).astype('u1').tofile(root/'assets/focus')
