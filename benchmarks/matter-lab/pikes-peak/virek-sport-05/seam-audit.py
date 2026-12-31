from mathutils.bvhtree import BVHTree
import numpy as np,json,collections
from pathlib import Path
def BV(v,t):return BVHTree.FromPolygons(v.tolist(),t.tolist(),all_triangles=True,epsilon=0)
pairs=[]
for side in 'LR':
 for a,b in [('FrontFender','FrontDoor'),('FrontDoor','RearDoor'),('RearDoor','RearFender'),('FrontDoor','Apillar'),('FrontDoor','CantRail'),('RearDoor','CantRail'),('RearDoor','QuarterSail')]:
  pairs.append((f'Exterior.{a}{side}.Skin',f'Exterior.{b}{side}.Skin'))
 for a in ['FrontDoor','RearDoor']:
  pairs.append((f'Exterior.{a}{side}.Skin',f'Exterior.Sill{side}.Rocker'))
result={}
for label,folder in [('previous',Path('../sport4')),('revised',Path('.'))]:
 objs=json.loads((folder/'objects.json').read_text());m={o['name']:(i,o) for i,o in enumerate(objs)}
 trees={};triangles={}
 def obj(name):
  if name in trees:return trees[name]
  if name not in m:return None
  i,o=m[name];q=np.load(folder/f'o{i:04}.npz');v=np.rint(q['p']*10000).astype(float)*.0001;f=q['f'];isPaint=[i for i,x in enumerate(o['materials']) if x[0].split('/')[-1].strip()=='Pearl']
  f=f[np.isin(f[:,6],isPaint)];tri=f[:,:3];xyz=v[tri];valid=np.linalg.norm(np.cross(xyz[:,1]-xyz[:,0],xyz[:,2]-xyz[:,0]),axis=1)>0
  tri=tri[valid];triangles[name]=v[tri]
  if len(tri):trees[name]=BV(v,tri)
  else:trees[name]=None
  return trees[name]
 rec=[]
 for a,b in pairs:
  A,B=obj(a),obj(b)
  if A is None or B is None:continue
  hits=A.overlap(B);counts=len(hits);witness=None
  if hits:
   i,j=hits[0];witness=[triangles[a][i].tolist(),triangles[b][j].tolist()]
  rec.append(dict(a=a,b=b,intersections=counts,witness=witness))
 result[label]=rec
 print(label,[(x['a'],x['b'],x['intersections']) for x in rec],flush=True)
Path('seam-audit.json').write_text(json.dumps(result,indent=2))
