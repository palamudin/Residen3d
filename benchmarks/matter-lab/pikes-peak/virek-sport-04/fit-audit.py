import numpy as np, json
from pathlib import Path
# Triangle intersections parallel to axes. Only authored exterior faces
# are used as authority; accessory triangles never feed their own fit.
class Mesh:
 def __init__(self,name):
  a=np.fromfile(name+'-model.f32',np.float32).reshape(-1,3,6)
  self.xyz=a[:,:,:3].astype(float)
  self.part=a[:,0,3].astype(int)
  self.mat=a[:,0,4].astype(int)
  self.wheel=a[:,0,5].astype(int)
 def surface(self,axis,sign,a,b,parts):
  t=self.xyz[np.isin(self.part,parts)&(self.wheel==0)]
  i,j=[i for i in range(3) if i!=axis]
  q=t[:,0]; u=t[:,1]-q; v=t[:,2]-q
  a,b=a-q[:,i],b-q[:,j]
  det=u[:,i]*v[:,j]-u[:,j]*v[:,i]
  with np.errstate(divide='ignore',invalid='ignore'):
   U=(a*v[:,j]-b*v[:,i])/det; V=(u[:,i]*b-u[:,j]*a)/det
  valid=(U>=-1e-6)&(V>=-1e-6)&(U+V<=1+1e-6)&(abs(det)>1e-10)
  val=q[:,axis]+u[:,axis]*U+v[:,axis]*V
  return float(val[valid][np.argmax(sign*val[valid])]) if np.any(valid) else None
old,new=Mesh('old'),Mesh('new')
P=[329,330,333,334,337,339,344,345,356,357,358,360,362,366,367,369,370,380,381,341,350,351,372]
def probe(label,axis,sign,a,b,parts):
 o=old.surface(axis,sign,a,b,parts); n=new.surface(axis,sign,a,b,parts)
 print(label,axis,a,b,'old',o,'new',n,'delta',None if o is None or n is None else round((n-o)*1000))
# forward profiles at old fittings. Note y,z coordinate depending on axes.
for y in [.17,.214,.26,.309,.36,.393,.43,.474,.51,.538,.68,.74]:
 for x in [0,.105,.291,.369,.448,.53,.704,.83]:
  probe('nose',2,1,x,y,[329,330,341,380,381,333,350,351])
for y in [.17,.219,.285,.36,.427,.51,.68,.85,.98,1.069]:
 for x in [0,.23,.427,.479,.524,.595,.7,.83]:
  probe('rear',2,-1,x,y,[329,330,334,356,357,362,372])
for x,z in [(0,-2.112),(.427,-2.112),(.479,-2.112),(.524,-2.112),(.595,-2.112),(.427,-2.0),(.524,-2.0),(.595,-2.0),(.595,-1.95),(.0,.054),(.15,.054),(.15,-.15),(.19,.054)]:
 probe('top',1,1,x,z,[329,330,334,356,357,366,367])
for y,z in [(.21,1.04),(.82,.7),(.24,-1.23),(.23,0),(.26,0),(.30,1.78),(.30,-1.78),(.65,1.365),(.65,-1.365),(.79,1.88),(.87,-2.14),(.87,-2.02),(.9,-.88),(1.17,.93),(1.30,-1.94),(1.38,-2.21)]:
 probe('side',0,1,y,z,P)
for x,z in [(.69,-.88),(.66,.28),(.72,-1.94),(.59,-2.21),(.72,.93),(.53,2.29),(.53,2.14),(.55,-2.04),(.59,-1.82)]:
 probe('roof',1,1,x,z,P+[90,97])
