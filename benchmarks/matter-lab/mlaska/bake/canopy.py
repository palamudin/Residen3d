"""Bake four three-dimensional Mediterranean terminal boughs.
The atlas stores premultiplied pigment/coverage, normals/front depth/thickness.
The independent 96³ voxel field shares the same wood and growing tips for GI.
Run after preparing the ten base layers. Existing mineral layers are preserved.
"""
import os,sys
from pathlib import Path
import numpy as np
from scipy import ndimage as nd
os.chdir(Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(__file__).resolve().parent.parent)
Path('work').mkdir(exist_ok=True)
atlas=np.fromfile('assets/atlas','u1').reshape(-1,512,512,4)
if len(atlas)<14:
 atlas=np.pad(atlas,((0,14-len(atlas)),(0,0),(0,0),(0,0)))
fields=[]
# Tall Aleppo boughs show gaps and upward brushes. Broadleaves vary from
# grey-glaucous undersides to black-green holm oak clumps.
for k in range(4):
 rng=np.random.default_rng(4016+k)
 def unit(q):return q/np.maximum(1e-8,np.linalg.norm(q,axis=1,keepdims=True))
 def directions(n):return unit(rng.standard_normal((n,3)))
 branches=[]
 n=[22,19,23,27][k]
 angle=np.arange(n)*2.39996+rng.random(n)*.65
 r=rng.uniform(.13,.35,n)
 lift=rng.uniform(.035,.391,n)-r*.31
 if k==0:lift=.05+lift*.83
 if k==1:lift+=np.cos(angle)*.085
 if k==2:lift+=.015
 if k==3:lift+=.025
 v=np.column_stack([r*np.cos(angle),lift,r*np.sin(angle)])
 o=np.zeros_like(v);o[:,1]=-.233
 for m,size in [(6,.102),(5,.052),(6,.026)]:
  t=np.linspace(0,1,75)
  branches.append((o[:,None,:]+v[:,None,:]*t[None,:,None]).reshape(-1,3))
  o=np.repeat(o,m,axis=0)+np.repeat(v,m,axis=0)*rng.uniform(.53,1.11,(len(v)*m,1))
  v=np.repeat(v,m,axis=0)
  v=(unit(v)*.63+directions(len(o)))*size
  v[:,1]+=[.20,.36,.15,.17][k]*size
 tips=o+v
 branches.append((o[:,None,:]+v[:,None,:]*np.linspace(0,1,12)[None,:,None]).reshape(-1,3))
 # Avoid shaving off narrow shoots at the atlas border.
 def coord(a):
  return np.clip((a-np.array([.0,.052,.0]))*np.array([.96,1.13,.96]),-.495,.495)+.5
 vol=np.zeros((96,96,96),bool)
 for p in branches:
  q=(coord(p)*96).astype(int)
  vol[q[:,2],q[:,1],q[:,0]]=True
 vol=nd.binary_dilation(vol)
 front=np.full((512,512),-1.)
 back=np.full_like(front,2.)
 intensity=np.zeros_like(front)
 offset=np.zeros((512,512,2))
 def project(xyz,c,flank=0.):
  q=coord(xyz)
  x=(q[:,0]*512).astype(int);y=511-(q[:,1]*512).astype(int);z=q[:,2]
  np.maximum.at(front,(y,x),z)
  np.minimum.at(back,(y,x),z)
  ok=(front[y,x]==z)
  intensity[y[ok],x[ok]]=np.broadcast_to(c,(len(q),))[ok]
  if not np.isscalar(flank):offset[y[ok],x[ok]]=flank[ok]
 for j,p in enumerate(branches):
  project(p,.412)
  if j==0: project(p+[.0019,0,0],.414)
 n=len(tips)
 # Each terminal has its own needle axis. Silver leaves are lanceolate,
 # and the darker oak uses a short, wider convex lamina.
 axis=unit(v+[0,.012,0])
 twigTone=rng.uniform(.72,1.17,n)*(.91+.48*tips[:,1])
 for j in range([12,11,6,5][k]):
  base=tips-v*rng.uniform(.01,.98,(n,1))
  if k<2:
   d=unit(axis*.85+directions(n)+[0,.42,0])
   leaf=d*rng.uniform(.008,.033,(n,1))
   flank=d[:,:2]*.23
   c=twigTone*rng.uniform(.72,1.22,n)
   for u in np.linspace(0,1,9):
    project(base+leaf*u,c*(.86+.21*u),flank)
  else:
   d=unit(axis*.51+directions(n)+[0,.15,0])
   leaf=d*rng.uniform(.012,.034 if k==2 else .028,(n,1))
   normal=unit(np.cross(d,directions(n)))
   normal[normal[:,2]<0]*=-1
   wing=unit(np.cross(normal,d))
   breadth=rng.uniform(.0013,.0032,(n,1)) if k==2 else rng.uniform(.0023,.0049,(n,1))
   c=twigTone*rng.uniform(.66,1.18,n)
   c*=1.+(.16 if k==2 else .07)*normal[:,1]
   for u in np.linspace(.12,.98,9):
    span=np.sin(u*np.pi)**(.93 if k==2 else .53)
    for jx in [-1.,0.,1.]:
     project(base+leaf*u+wing*breadth*span*jx,c*(1.02+.14*jx),(normal[:,:2]+wing[:,:2]*jx*.36)*.53)
  q=(coord(base+leaf)*96).astype(int)
  vol[q[:,2],q[:,1],q[:,0]]=True
 dist=nd.distance_transform_edt(~vol)-nd.distance_transform_edt(vol)
 dist-=.5*np.sign(dist)
 fields.append(np.clip(np.round(128+dist*8),0,255).astype('u1'))
 mask=front>=0
 density=nd.gaussian_filter(vol.astype('f'),3.4)
 shape=nd.gaussian_filter(dist,1.4)-density*14
 grad=np.stack(np.gradient(shape),-1)
 y,x=np.where(mask);uz=(front[mask]*96).astype(int)
 g=grad[uz,95-(y*96//512),x*96//512,::-1]
 g[:,2]=abs(g[:,2])+.38
 g=unit(g)
 g[:,:2]+=offset[mask]
 g=unit(g)
 thick=np.maximum(0,front-back)
 coverage=nd.gaussian_filter(mask.astype('f'),11)
 fill=np.clip(.20+coverage*.45+thick*.84,0,1)
 profile=np.zeros_like(atlas[0])
 profile[mask]=np.clip(np.column_stack([g[:,:2]*.5+.5,front[mask],fill[mask]])*255,0,255).astype('u1')
 atlas[10+k]=profile
 palette=np.array([[93,111,59],[88,107,61],[126,133,93],[85,100,62]][k])
 hue=rng.random((512,512))
 a=np.zeros_like(atlas[0]);a[:,:,:3]=np.clip(palette*intensity[:,:,None]*(.89+.22*hue[:,:,None])*(1.22-.41*fill[:,:,None]),0,255)
 a[:,:,3]=mask*255
 atlas[5+k]=a
 print(k,'coverage',round(mask.mean(),3),'occupancy',round(vol.mean(),3),'pigment',np.round(a[mask,:3].mean(axis=0),1))
np.stack(fields).tofile('work/sprays')
atlas.tofile('assets/atlas')
