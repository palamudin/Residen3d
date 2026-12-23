# Build render data from numerical fields. No photos are used.
import struct,gzip,math,numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter as blur
from scipy.spatial import ConvexHull
from pathlib import Path
from io import BytesIO
from PIL import Image
p=Path(__file__).resolve().parent/"assets"
b=(p.parent/"vendor/rollover/rock.wasm").read_bytes()
h=struct.unpack_from('<16I',b);o=64+h[10];r=gzip.decompress(b[64:o])
q=4*(24*8+5+6+12);n=24*64000
d=np.frombuffer(r,np.uint8,n*2,q).reshape(2,n)
field=(d[0]+d[1].astype(np.uint16)*256).reshape(-1,40).cumsum(1).astype(np.int16).reshape(24,40,40,40)
# Sample the actual worn signed-distance isosurface radially for each instanced LOD.
records=[]
for age in [0,1,2]:
 for k in range(8):
  f=field[3*k+age]
  L=[78,42,20][age];i=np.arange(L)+.5;z=1-i*2/L;u=np.sqrt(1-z*z);dirs=np.array([u*np.sin(i*2.39996),z,u*np.cos(i*2.39996)])
  a=np.zeros(L);c=a+1.55
  for _ in range(14):
   v=(a+c)/2;ins=map_coordinates(f,19.5+20*v*dirs,order=1,mode='nearest')<0
   a=np.where(ins,v,a);c=np.where(ins,c,v)
  xyz=(a*dirs).T[:,::-1].copy();hull=ConvexHull(dirs.T)
  norm=np.stack([map_coordinates(g,19.5+20*a*dirs,order=1,mode='nearest') for g in np.gradient(f.astype(float))],1)[:,::-1]
  norm/=np.maximum(1e-7,np.linalg.norm(norm,axis=1)[:,None])
  records.append(np.c_[xyz,norm][hull.simplices].astype('f').tobytes())
(p/'rock').write_bytes(b''.join(records))
relief=np.frombuffer(gzip.decompress((p.parent/"vendor/rollover/sand.wasm").read_bytes()),'<i2',40960,64).reshape(256,160).cumsum(0)
relief.astype('<i2').tofile(p/'bed')
N=512
rng=np.random.default_rng(2046)
def noise(s): 
 x=blur(rng.normal(size=(N,N)),s,mode='wrap');return x/x.std()
out=[]
def add(*v):
 a=np.stack(np.broadcast_arrays(*v),2)
 out.append(np.clip(a,0,255).astype(np.uint8))
# Multi-frequency terrain and mineral lookup
m=noise(20)*.62+noise(8)*.45+noise(3)*.28+noise(1)*.15+noise(.2)*.06
add(128+53*m,128+45*noise(4),128+48*noise(0),128+49*noise(1))
# Slopes of a short wave spectrum, foam field and focused rays
v=noise((6,11))+.32*noise((2.9,5))+.14*noise((1.3,2))
a,bx=np.gradient(v);a/=a.std();bx/=bx.std()
ix,iy=np.indices((N,N))
hits=np.zeros_like(a)
for s in np.arange(2,6,.4):np.add.at(hits,((ix+s*a).round().astype(int)%N,(iy+s*bx).round().astype(int)%N),1.)
add(128+48*bx,128+48*a,100*blur(hits/10,.75,mode="wrap"),125+49*(noise(10)*.7+noise(3)*.55+noise(.6)*.46))
for size in h[12:15]:
 raw=np.asarray(Image.open(BytesIO(b[o:o+size])));o+=size
 # Slabs of 3D granite, basalt and porphyry
 tex=raw.reshape(6,128,8,128,3).transpose(0,2,1,3,4).reshape(48,128,128,3)
 col=tex[8+(5*np.sin(ix*.049087)+3*np.cos(iy*.049087)).astype(int),ix%128,iy%128,:].astype(float)
 add(*col.transpose(2,0,1),255)
# Fractal populations of leaf sprays on a crown with occlusion in depth.
for tree in range(4):
 Z=np.full((N,N),-10.);pix=np.zeros((N,N,4))
 def balls(n):
  x=rng.normal(size=(n,3));return x/np.linalg.norm(x,axis=1)[:,None]*rng.random((n,1))**.4
 q=balls(29)*.63
 for n,s in [(9,.255),(9,.118),(11,.049)]:
  q=np.repeat(q,n,0);q+=balls(len(q))*s
 q=q[np.argsort(q[:,2])]
 for x,y,z in q:
  cx=int(256+x*222);cy=int(256-y*218);l=rng.integers(2,6);vv=rng.random()
  shade=(.22+.66*max(0,.46+.52*y+.23*z-.12*x)+.13*vv)*(.68+rng.random()*.64)
  col=np.array([[112,134,62],[97,129,69],[139,146,75],[109,124,63]][tree])*shade
  dx=rng.uniform(-1,1)
  for j in range(-l,l+1):
   xx=cx+int(dx*j);yy=cy+j
   if 3<xx<N-3 and 3<yy<N-3:
    w=1+int(abs(j)<l*.75 and tree>1)
    pix[yy,xx-w:xx+w,:3]=col
    pix[yy,xx-w:xx+w,3]=255
 out.append(np.clip(pix,0,255).astype('u1'))
# Tarmac weather-profile approximation integrated in 52 slices. Optical thickness,
# directional sky scattering and fine erosion are cached in a drifting atlas.
def smooth(a,b,x):
 t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def layer(s):return noise(s)
sky=layer(29)*.61+layer(13)*.31+layer(6)*.08
wind=layer(21);s=0;light=0;shade=np.zeros_like(sky);trans=1
def shape(l):
 return np.array([noise(l) for i in range(7)])
a=shape(6);c=shape(1.7)
for j in range(52):
 h=1-j/52
 base=(1-smooth(0,.16,h)+smooth(.17,1,h)**1.33)
 cover=sky*.26-.21+wind*.045-.59*base
 k=j/10;f=k%1;k=int(k)
 v=a[k]*(1-f)+a[k+1]*f
 k=j/4;f=k%1;k=int(k)%6
 v+=.4*(c[k]*(1-f)+c[k+1]*f)
 rho=smooth(-.05,.20,cover+.09*v)*.208
 shade=np.roll(np.roll(shade,1,1),-1,0)*.96+rho
 light=light*np.exp(-rho)+(.43+.85*np.exp(-shade*1.4))*(1-np.exp(-rho))
 trans*=np.exp(-rho)
add(190*light,255*(1-trans),128+50*sky,255)
np.stack(out).tofile(p/'atlas')
