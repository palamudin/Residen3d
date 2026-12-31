import numpy as np,json,math
from pathlib import Path
src=Path('wheel-eval-template.py').read_text()
src=src[:src.index("p=np.fromfile('base.bin'")]
src=src.replace("../sport3/Pikes-Peak-Sport-03.html","PP-geometry.html")
exec(src)
p=np.fromfile('after-base.bin',np.float32).reshape(-1,10); t=np.fromfile('after-detail.bin',np.uint32).reshape(-1,3)
tag=np.floor(p[t[:,0],9]).astype(int);wheel=np.isin(tag,[18,26,34,42]);v,inv=np.unique(t[wheel].ravel(),return_inverse=True)
np.c_[p[v,:3],p[v,9],p[v,3:6],np.zeros(len(v))].astype(np.float32).tofile('tyre-vertices.bin');inv.reshape(-1,3).astype('uint32').tofile('tyre-indices.bin')
source=np.fromfile('after-source.bin',np.uint32); rows=np.fromfile('after-rows.bin',np.uint32).reshape(-1,16)
tri=t[(tag<18)|(tag>=50)]
for f,a in [('body',tri)]+[('kit'+str(k),np.fromfile('after-kit'+str(k)+'.bin',np.uint32).reshape(-1,3)) for k in range(6)]:
 tv=p[a,:3]
 mask=(np.max(tv[:,:,0],axis=1)>.28)|(np.min(tv[:,:,0],axis=1)<-.28)
 mask&=(np.max(tv[:,:,1],axis=1)>-.32)&(np.min(tv[:,:,1],axis=1)<1.0)
 mask&=((np.max(tv[:,:,2],axis=1)>.70)&(np.min(tv[:,:,2],axis=1)<2.02))|((np.max(tv[:,:,2],axis=1)>-2.02)&(np.min(tv[:,:,2],axis=1)<-.70))
 a=a[mask];v1,inv1=np.unique(a.ravel(),return_inverse=True)
 np.savez(f+'.npz',v=p[v1,:3],t=inv1.reshape(-1,3),parts=rows[source[a[:,0]],3],tags=p[a[:,0],9])
# Values match actual shipped tyreKits/equip table. Verify with fitment extraction below separately.
spec=[('default',6,0,.338,-.026,1.08,0),('race',0,0,.338,-.026,1.08,0),('rally',1,2,.325,.039,.77,0),('wet',2,1,.338,-.012,1,0),('mud',3,8,.366,.087,.63,.059),('chains',4,7,.355,.076,.66,0),('studs',5,6,.325,.012,.91,0)]
allposes=[]
for typ,kit,tid,r,lift,spring,wide in spec:
 seat=r-.348-.035-lift;damp=math.sqrt(spring)
 poses=[];meta=[]
 for rack in [-1.035,-.7,-.35,0,.35,.7,1.035]:
  for travel in [-.08/damp,0,.0565/damp,.113/damp]:
   poses.append([rack,seat+travel,tid,wide,3250.,1.,0.,0.])
   meta.append(dict(variant=typ,kit=kit,rack=rack,travel=travel,compression=seat+travel))
 np.array(poses,np.float32).tofile(f'poses-{typ}.bin');Path(f'poses-{typ}.json').write_text(json.dumps(meta));allposes+=meta
Path('poses-all.json').write_text(json.dumps(allposes))
