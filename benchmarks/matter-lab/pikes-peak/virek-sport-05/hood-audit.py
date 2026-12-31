from pathlib import Path
from mathutils.bvhtree import BVHTree
import json,numpy as np,collections
def bv(t):return BVHTree.FromPolygons(t.reshape(-1,3).tolist(),np.arange(t.size//3).reshape(-1,3).tolist(),all_triangles=True)
def read(folder,obs,i):
 o=obs[i];q=np.load(folder/f'o{i:04}.npz')
 p=np.rint(q['p']*10000)*.0001;f=q['f'];xyz=p[f[:,:3]]
 valid=np.linalg.norm(np.cross(xyz[:,1]-xyz[:,0],xyz[:,2]-xyz[:,0]),axis=1)>0
 return xyz[valid],np.array([m[0].split('/')[-1].strip() for m in o['materials']])[f[valid,6]]
pairs=[('Exterior.Hood.Skin','Exterior.FrontFenderL.Skin'),('Exterior.Hood.Skin','Exterior.FrontFenderR.Skin'),('Exterior.Hood.Skin','Exterior.Nose.Skin'),('Exterior.Hood.Hem','Exterior.FrontFenderL.Skin'),('Exterior.Hood.Hem','Exterior.FrontFenderR.Skin'),('Exterior.Hood.Hem','Exterior.Nose.Skin')]
report={}
for label,folder in [('previous',Path('../sport4')),('revised',Path('.'))]:
 obs=json.loads((folder/'objects.json').read_text());ids={o['name']:i for i,o in enumerate(obs)}
 data={}
 for a,b in pairs:
  trees=[]
  for n in [a,b]:
   t,m=read(folder,obs,ids[n]);trees.append(bv(t[m=='Pearl']))
  data[a+' / '+b]=len(trees[0].overlap(trees[1]))
 t,m=read(folder,obs,ids['Exterior.Hood.Skin']);outer=bv(t[m=='Pearl'])
 # Measure actual upper skin at fixed body-frame positions.
 # This is the real fitted/exported surface, not a relit image.
 def height(x,z):
  p,*_=outer.ray_cast((x,2,z),(0,-1,0),1.4)
  return None if p is None else float(p.y)
 sections={}
 for z in np.linspace(1.15,2.1,20):
  xx=np.linspace(-.68,.68,137)
  sections[round(float(z),4)]=[height(float(x),float(z)) for x in xx]
 # Which changed bonnet/cowl parts overlap other objects, compared to prior.
 # Filter strictly by AABB; allow authorial hem/liner/seal contact and document.
 names=[o['name'] for o in obs if o['name'].startswith(('Exterior.Hood.','Exterior.Cowl.','Shell.Hood.'))]
 mdata={};bounds={}
 for i,o in enumerate(obs):
  if o['name'].startswith(('Exterior.','Glazing.','Optics.','Shell.','Power.')):
   q=np.load(folder/f'o{i:04}.npz');p=np.rint(q['p']*10000)*.0001
   bounds[o['name']]=(p.min(0),p.max(0))
 cache={}
 def tree(n):
  if n not in cache:cache[n]=bv(read(folder,obs,ids[n])[0])
  return cache[n]
 contacts={}
 for a in names:
  lo,hi=bounds[a]
  for b,(blo,bhi) in bounds.items():
   if a==b or np.any(hi<blo) or np.any(bhi<lo):continue
   # Duplicate pairs are retained only once.
   key=' / '.join(sorted([a,b]))
   if key in contacts:continue
   n=len(tree(a).overlap(tree(b)))
   if n:contacts[key]=n
 report[label]={'paintedCrossings':data,'hoodSpans':sections,'xSamples':xx.tolist(),'contactPairs':contacts}
 print(label,'painted crossings',data,'contact pairs',len(contacts),flush=True)
prev=report['previous']['contactPairs'];now=report['revised']['contactPairs'];report['newContactPairs']={a:b for a,b in now.items() if a not in prev};report['removedContactPairs']={a:b for a,b in prev.items() if a not in now}
Path('hood-audit.json').write_text(json.dumps(report,indent=2))
print('NEW',report['newContactPairs'])
print('REMOVED',report['removedContactPairs'])
