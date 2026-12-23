"""Prepare periodic relief and material detail at native atlas resolution."""
from pathlib import Path
import numpy as np, scipy.ndimage as nd,os
os.chdir(Path(__file__).resolve().parent.parent)
r=np.random.default_rng(30425)
base=np.fromfile('assets/atlas','u1').reshape(-1,512,512,4)[:14].copy()
def tile(a):
 t=np.arange(512)*a.shape[0]/512
 return nd.map_coordinates(a,np.meshgrid(t,t,indexing='ij'),order=1,mode='grid-wrap')
def band(s):
 a=nd.gaussian_filter(r.normal(size=(512,512)),s,mode='wrap')
 return a/a.std()
def pack(*args):
 return np.uint8(np.clip(np.stack(args,axis=2)*255+.5,0,255))
def centered(a):
 return a-nd.gaussian_filter(a,6,mode='reflect')
for k in [0,3]:
 f=np.fromfile('work/field'+str(k),'f').reshape(192,192,8)
 h=nd.gaussian_filter(centered(f[:,:,0]),.65)
 g=np.fromfile('work/grain'+str(k),'f').reshape(768,768,4)
 if k==0:
  # Remove only the long waves already represented by the curved beach.
  height=np.clip(tile(h)*.44+.5,0,1)
  base[9]=pack(height,np.roll(height,-1,1),np.roll(height,-1,0),np.roll(height,(-1,-1),(0,1)))
  grain=pack(.5+tile(g[:,:,1])*1.66,.5+tile(g[:,:,2])*1.66,tile(g[:,:,3]),tile(f[:,:,6]))
 else:
  gravel=pack(.5+tile(g[:,:,1])*.22,.5+tile(g[:,:,2])*.22,tile(g[:,:,3]),tile(g[:,:,0])*.68+.31)
# Nonuniform bed of fine gravel, ground litter and twigs.
N=512
y,x=np.indices((N,N))
stones=np.zeros((N,N,4));stones[:,:,:2]=.5;stones[:,:,2]=.49;stones[:,:,3]=.02
for j in range(7400):
 u,v=r.integers(0,N,2);a=r.uniform(0,6.28)
 sx=1.1+7*r.random()**5;sy=sx*r.uniform(.36,.95)
 c,s=np.cos(a),np.sin(a)
 L=int(sx*1.4)+2;ax=np.arange(-L,L+1)
 X,Y=np.meshgrid(ax,ax)
 i=(v+Y)%N,(u+X)%N
 A=(X*c+Y*s)/sx;B=(Y*c-X*s)/sy
 z=np.maximum(0,1.-A*A-B*B)**.55
 patch=stones[i]
 value=r.uniform(.1,.87)
 edge=np.exp(-((A*A+B*B-1)/.37)**2)
 patch[:,:,2]*=(1-.42*edge)
 mask=z>.05
 patch[mask,0]=.5+(A*c-B*s)[mask]*.42
 patch[mask,1]=.5+(B*c+A*s)[mask]*.42
 patch[mask,2]=value
 patch[mask,3]=.23+.61*z[mask]
 stones[i]=patch
# Weathered pine bark. Carve elongated cellular cracks and build slopes.
from scipy.spatial import cKDTree
seeds=r.random((1490,2))*[512,154]
d,_=cKDTree(seeds,boxsize=[512,154]).query(np.stack([(x+2.15*band((26,6))+.43*band(1.4))%512,((y+4*band(10)+band(2.1))*.3)%154],2),k=2)
plates=1-np.exp(-(d[:,:,1]-d[:,:,0])*.93)
high=band((4.8,.82));chip=band((16,3));ash=band(.4)
rel=nd.gaussian_filter(plates,.53)+high*.15+chip*.18+ash*.077
dy,dx=np.gradient(rel)
bark=pack(.5+.69*dx,.5+.69*dy,plates*.48+.21+.12*high+.105*chip+.07*ash,.51+.17*band(12)+.17*band(1))
np.concatenate([base,np.stack([grain,gravel,np.uint8(stones*255),bark])]).tofile('assets/atlas')
