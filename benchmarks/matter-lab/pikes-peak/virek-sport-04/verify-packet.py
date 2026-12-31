import gzip,struct,pathlib,collections,json,numpy as np,hashlib
root=pathlib.Path(__file__).resolve().parent
def read(p,mapping):
 a=gzip.decompress(p.read_bytes()); off=0
 for ob in mapping:
  start=off;part,np_,nv,nf=struct.unpack_from('<4H',a,off);off+=8
  assert part==ob['part'] and nf==ob['triangles']
  off+=np_*6
  for _ in range(np_):
   w=0;n=0
   while w<4095:
    v=int.from_bytes(a[off:off+3],'little');off+=3;assert v>>12 and (v&4095)<4096;w+=v>>12;n+=1
   assert w==4095 and n<=4
  off+=nv*5
  f=np.frombuffer(a[off:off+nf*10],dtype=np.uint8).reshape(-1,10)
  off+=nf*10
  ids=f[:,:6].copy().view('<u2').reshape(-1,3)
  assert ids.max()<nv
  yield ob['name'],part,a[start:off],f
 assert off==len(a)
def mapping(p):return json.load(open(p/'mapping.json'))['objectsMapping']
old=root.parent/'sport2'
o={n:(part,b,f) for n,part,b,f in read(old/'sport-car.bin.gz',mapping(old))}
n={n:(part,b,f) for n,part,b,f in read(root/'sport-car.bin.gz',mapping(root))}
assert not set(o)-set(n)
paint=0;counts=collections.Counter();same=[];new=[];changed=[];wheel=0
for name,(part,b,f) in n.items():
 if name in o:
  assert o[name][0]==part
  (same if o[name][1]==b else changed).append(name)
 else:new.append(name)
 yes=f[:,9]==1; assert np.all(f[yes,6:9]==[230,43,20]);paint+=int(yes.sum());counts.update(map(int,f[:,9]))
 if name.startswith('Wheels.'):
  assert o[name][1]==b;wheel+=len(f)
 if name.startswith(('Cabin.Tachometer.','Cabin.Speedometer.','Cabin.Navigation.','Cabin.Binnacle.','Cabin.Climate.')):
  assert o[name][1]==b,name
assert counts[65]>0 and counts[70]>0 and counts[71]>0
assert counts[1]==paint>100000
r=dict(chunks=len(n),triangles=sum(counts.values()),paintFaces=paint,unalteredWheelFaces=wheel,unchangedChunks=len(same),changedChunks=len(changed),addedChunks=len(new),removedChunks=0,materialCounts=dict(counts),identicalAtlas=(old/'atlas.json').read_bytes()==(root/'atlas.json').read_bytes(),packetSHA256=hashlib.sha256((root/'sport-car.bin.gz').read_bytes()).hexdigest(),newObjectNames=new,changedObjectNames=changed)
(root/'packet-check.json').write_text(json.dumps(r,indent=2));print({k:v for k,v in r.items() if not k.endswith('Names')})
