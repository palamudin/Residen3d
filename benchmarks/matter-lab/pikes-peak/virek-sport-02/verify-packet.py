import gzip,struct,pathlib,collections,json,numpy as np
root=pathlib.Path(__file__).resolve().parent
def read(p):
 a=gzip.decompress(p.read_bytes()); off=0
 while off<len(a):
  i=off;part,np_,nv,nf=struct.unpack_from('<4H',a,off);off+=8
  off+=np_*6
  for _ in range(np_):
   w=0
   while w<4095:
    v=int.from_bytes(a[off:off+3],'little');off+=3;w+=v>>12
   assert w==4095
  off+=nv*5
  prefix=a[i:off]
  f=np.frombuffer(a[off:off+nf*10],dtype=np.uint8).reshape(-1,10)
  off+=nf*10
  yield part,prefix,f
 assert off==len(a)
counts=collections.Counter();paint=0;materialchanges=0;faces=0;chunks=0;wheel=0;lod=[];unchanged=0
objects=json.loads((root/'old-object-order.json').read_text())
from itertools import zip_longest
for a,b in zip_longest(read(root.parent/'sport-car.bin.gz'),read(root/'sport-car.bin.gz')):
 assert a is not None and b is not None
 assert a[0]==b[0]
 name=objects[chunks]['name']
 f0=a[2];f=b[2]
 same=a[1]==b[1] and np.array_equal(f0[:,:6],f[:,:6])
 if same:
  unchanged+=1;materialchanges+=np.count_nonzero(np.any(f0[:,6:]!=f[:,6:],axis=1))
 else:
  assert name.startswith(('Cabin.Tachometer.','Cabin.Speedometer.','Cabin.Navigation.','Cabin.Binnacle.','Cabin.Climate.')),name
  lod.append(dict(object=name,oldFaces=len(f0),newFaces=len(f)))
 chunks+=1;faces+=len(f)
 for code,c in zip(*np.unique(f[:,9],return_counts=True)):counts[int(code)]+=int(c)
 yes=f[:,9]==1;assert np.all(f[yes,6:9]==[230,43,20]);paint+=np.count_nonzero(yes)
 if a[0] in (338,340,359,361):
  assert np.array_equal(f0,f);wheel+=len(f)
assert paint>30000
assert sum(counts[t] for t in [66,67,68])>0
assert counts[65]>0 and counts[70]>0 and counts[71]>0
assert (root.parent/'atlas.json').read_bytes()==(root/'atlas.json').read_bytes()
assert (root.parent/'islands.json').read_bytes()==(root/'islands.json').read_bytes()
report=dict(chunks=chunks,triangles=faces,changedFaceMaterials=int(materialchanges),paintFaces=int(paint),unalteredWheelFaces=wheel,materialCounts=dict(counts),unchangedGeometryAndWeights=unchanged,restoredCockpitDetails=lod,atlasIdentical=True,islandsIdentical=True)
(root/'packet-check.json').write_text(json.dumps(report,indent=2)); print(report)
