from mathutils.bvhtree import BVHTree
import numpy as np,json,collections,sys
from pathlib import Path
def BV(v,t):return BVHTree.FromPolygons(v.tolist(),t.tolist(),all_triangles=True,epsilon=0)
def submesh(v,t):
 u,inv=np.unique(t.ravel(),return_inverse=True);return v[u,:3],inv.reshape(-1,3),u
tags=np.fromfile('tyre-vertices.bin',np.float32).reshape(-1,8)[:,3].astype(int)
t=np.fromfile('tyre-indices.bin',np.uint32).reshape(-1,3)
d=np.load('body.npz')
out=[]
for variant,kit in [('default',6),('race',0),('rally',1),('wet',2),('mud',3),('chains',4),('studs',5)]:
 D=[d]+([] if kit==6 else [np.load('kit'+str(kit)+'.npz')])
 poses=json.load(open('poses-'+variant+'.json'))
 verts=np.fromfile('tyre-poses-'+variant+'.bin',np.float32).reshape(-1,len(tags),4)
 geom={}
 for i,tag in enumerate([18,26,34,42]):
  side=(-1 if i%2==0 else 1);z=1.365 if i<2 else -1.365;tyre=t[tags[t[:,0]]==tag]
  own=np.concatenate([o['v'] for o in D]);offset=0;arrays=[];part=[];group=[]
  for a,ob in enumerate(D):
   tv=ob['v'][ob['t']]
   mask=(np.max(side*tv[:,:,0],axis=1)>.28)&(np.min(tv[:,:,1],axis=1)<1.0)&(np.max(tv[:,:,1],axis=1)>-.32)&(np.max(tv[:,:,2]-z,axis=1)>-.68)&(np.min(tv[:,:,2]-z,axis=1)<.68)
   arrays.append(ob['t'][mask]+offset);part.extend(ob['parts'][mask].tolist());group.extend([a]*np.sum(mask));offset+=len(ob['v'])
  vv,tt,_=submesh(own,np.concatenate(arrays))
  geom[i]={'body':BV(vv,tt),'bodyV':vv,'bodyT':tt,'parts':np.array(part),'group':np.array(group),'tyre':tyre}
 for j,pose in enumerate(poses):
  for i in range(4):
   rec=geom[i];V,T,_=submesh(verts[j],rec['tyre']);hit=rec['body'].overlap(BV(V,T))
   groups=collections.Counter((int(rec['group'][a]),int(rec['parts'][a])) for a,b in hit)
   witness=None if not hit else [rec['bodyV'][rec['bodyT'][hit[0][0]]].tolist(),V[T[hit[0][1]]].tolist()]
   out.append(dict(**pose,corner=i,intersections=len(hit),groups=[(*k,n) for k,n in groups.most_common()],witness=witness))
 print(variant,len(out),'nominal straight intersections',sum(x['intersections'] for x in out if x['variant']==variant and not x['rack'] and not x['travel']),flush=True)
 Path('overlap-all.json').write_text(json.dumps(out))
