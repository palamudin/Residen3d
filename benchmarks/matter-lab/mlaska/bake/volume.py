# Signed voxel distances for secondary rays. Raster primaries retain all fine detail.
import numpy as np
import scipy.ndimage as nd
import os
from pathlib import Path
os.chdir(Path(__file__).resolve().parent.parent)
rand=np.random.default_rng(321)
def fbm(sigmas):
 r=0
 for scale,weight in sigmas:
  a=nd.gaussian_filter(rand.standard_normal((64,64,64)),scale,mode='wrap')
  r+=weight*(a-a.mean())/a.std()
 return r
a=fbm([(5,.72),(2.4,.34),(1,.17),(.38,.073)])
b=fbm([(3,.7),(1.3,.39),(.62,.22)])
np.clip(np.stack([a,b],axis=3)*52+128,0,255).astype('u1').tofile('assets/puffs')
mesh=np.fromfile('work/mesh','f').reshape(-1,12)
idx=np.fromfile('work/indices',np.uint32).reshape(-1,3)
idx=idx[(mesh[idx[:,0],9]>0)&(mesh[idx[:,0],9]<6)&(mesh[idx[:,0],9]!=np.float32(3.3))]
leaves=np.fromfile('work/trees','f').reshape(-1,8)
stones=np.fromfile('work/stones','f').reshape(-1,8)
for key,X,Y,Z,pitch,x0,y0,z0 in [('island',256,72,256,2.,-256,-12,-256),('near',192,64,144,.16,-15.36,-2.56,-11.52),('far',256,80,256,.625,-80,-10,-112)]:
 if os.getenv('BAKE_ONLY') and os.getenv('BAKE_ONLY')!=key:continue
 origin=np.array([x0,y0,z0])
 floor=np.fromfile('work/'+key,'f').reshape(Z,X)
 coords=(np.arange(Y)+.5)*pitch+y0
 solid=coords[None,:,None]<=floor[:,None,:]
 rgb=np.zeros((Z,Y,X,3),np.uint8)
 rgb[solid]=[189,162,122]
 rgb[solid&(floor[:,None,:]>2)]=[89,94,53]
 def mark(q,col):
  i=q.astype(int);x,y,z=i[:,0],i[:,1],i[:,2]
  valid=(x>=0)&(x<X)&(y>=0)&(y<Y)&(z>=0)&(z<Z)
  s=z[valid],y[valid],x[valid];solid[s]=True;rgb[s]=col[valid]
 pts=(mesh[:,:3]-origin)/pitch
 bounds=np.array([X,Y,Z])
 tris=pts[idx];valid=np.all((tris.max(1)>0)&(tris.min(1)<bounds),axis=1)
 tris=tris[valid];color=np.clip(255*mesh[idx[valid,0],6:9],10,255).astype('u1')
 length=np.linalg.norm(tris-np.roll(tris,1,axis=1),axis=2).max(1)
 for j in range(0,8):
  which=np.ceil(np.log2(np.maximum(1,length*1.36))).clip(0,7)==j
  if not np.any(which):continue
  n=2**j
  u,v=np.triu_indices(n+1);w=np.stack([u,v-u,n-v],1)/n
  block=tris[which];col=color[which]
  for i in range(0,len(block),256):
   mark((w@block[i:i+256]).reshape(-1,3),np.repeat(col[i:i+256],len(w),axis=0))
 def sphere(xyz,rad,c):
  center=(xyz-origin)/pitch-.5
  r=rad/pitch
  if max(r)<.31 or np.any(center+r<0) or np.any(center-r>=bounds):return
  lo=np.maximum(0,np.ceil(center-r).astype(int));hi=np.minimum(bounds,np.floor(center+r).astype(int)+1)
  if (lo>=hi).any():return
  x,y,z=[(np.arange(l,h)-a)/b for l,h,a,b in zip(lo,hi,center,r)]
  m=(z[:,None,None]**2+y[None,:,None]**2+x[None,None,:]**2)<1
  box=tuple(slice(a,b) for a,b in zip(lo[::-1],hi[::-1]))
  solid[box][m]=True;rgb[box][m]=c
 # Sample each crown's own 3D spray field, rotated using its placement seed.
 templates=np.fromfile('work/sprays','u1').reshape(4,96,96,96)
 for row in leaves:
  x,y,z,w,h,kind,brightness,yaw=row
  center=(row[:3]-origin)/pitch-.5
  size=np.array([w,h,w])/pitch
  low=np.maximum(0,np.ceil(center-size*.53).astype(int))
  high=np.minimum(bounds,np.floor(center+size*.53).astype(int)+1)
  if (low>=high).any():continue
  Xs,Ys,Zs=[(np.arange(l,r)-a)/b for l,r,a,b in zip(low,high,center,size)]
  a=2*np.pi*yaw;u=np.cos(a);v=np.sin(a)
  def ix(q):return np.clip(((q+.5)*96).astype(int),0,95)
  xx=ix(Xs[None,:]*u+Zs[:,None]*v);zz=ix(Zs[:,None]*u-Xs[None,:]*v)
  d=templates[int(kind),zz[:,None,:],ix(Ys)[None,:,None],xx[:,None,:]]
  occupied=d<(128+min(25,205/max(size)))
  box=tuple(slice(a,b) for a,b in zip(low[::-1],high[::-1]))
  solid[box][occupied]=True;rgb[box][occupied]=np.array([94,116,59])*brightness
 for row in stones:
  if row[3]<.31*pitch:continue
  sphere(row[:3],np.array([.81,row[5]*.84,row[4]*.83])*row[3],[157,144,120])
 dist=nd.distance_transform_edt(~solid)-nd.distance_transform_edt(solid)
 dist-=np.sign(dist)*.5
 # Small positive and negative distances use a quarter of a voxel per code.
 vol=np.zeros((*solid.shape,4),'u1')
 vol[:,:,:,:3]=rgb
 vol[:,:,:,3]=np.clip(128+np.rint(dist*4),0,255)
 vol.tofile('assets/'+key)
 print(key,vol.shape,solid.mean(),dist.min(),dist.max())
