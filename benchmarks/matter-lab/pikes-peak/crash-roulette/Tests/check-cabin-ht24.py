import json,sys,collections
import numpy as np
a,b=[json.load(open(p)) for p in sys.argv[1:]]
assert set(a)==set(b)
assert {k for k in a if a[k]!=b[k]}=={'2','3','83','87'}
for k in ('2','3','87'):
 p,q=[np.array([r[2:] for r in z[k]])[:,:,:3] for z in (a,b)]
 u=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0]);v=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0])
 assert not np.any(np.sum(u*v,axis=1)<-1e-13),k
F=np.array([r[2:] for r in b['83']])
old=np.array([r[2:] for r in a['83']])
n=len(F)-(len(old)-322)
assert n>0 and len(F)>len(old)
for h in (F[:n],):
 P=h[:,:,:3]
 G=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0])
 assert (np.linalg.norm(G,axis=1)>1e-9).all()
 V=np.sum(P[:,0]*np.cross(P[:,1],P[:,2]),axis=1)
 assert np.sum(V)>0,np.sum(V)
 keys=collections.Counter()
 for t in P:
  for v,w in zip(t,np.roll(t,1,axis=0)):keys[tuple(sorted([tuple(v),tuple(w)]))]+=1
 assert set(keys.values())=={2},collections.Counter(keys.values())
 print('Closed outward-wound loft triangles:',len(h))
print('No changed exterior, glass, interior controls or other packed parts')
