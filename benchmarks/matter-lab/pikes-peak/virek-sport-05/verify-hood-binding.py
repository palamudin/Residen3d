"""Check actual packed weights, not just semantic names. No new physics."""
import base64,gzip,struct,collections,json,re
from pathlib import Path
import numpy as np
s=Path('Pikes-Peak-Sport-05.html').read_text()
rig=s[s.index('const VIREK_RIG='):]
names=json.loads(re.search(r'const groups=(\[.*?\]);',rig)[1])
ids=np.frombuffer(base64.b64decode(re.search(r'const id=bytes\("([^"]+)',rig)[1]),np.uint8)
G=np.array(names)[ids]
tear=['front_bumper','rear_bumper','rear_valance','bonnet','boot','door_L','door_R','door_rear_L','door_rear_R','door_card_FL','door_card_FR','door_card_RL','door_card_RR','mirror_L','mirror_R','front_wing_L','front_wing_R']
raw=gzip.decompress(Path('sport-car.bin.gz').read_bytes())
mapping=json.load(open('mapping.json'))['objectsMapping'];changed=set(json.load(open('packet-check.json'))['changedObjectNames'])
off=0;record={}
for o in mapping:
 p,n,v,f=struct.unpack_from('<4H',raw,off);off+=8
 assert p==o['part'] and f==o['triangles']
 pos=np.frombuffer(raw[off:off+6*n],'<i2').reshape(-1,3);off+=6*n
 count=collections.Counter()
 for i in range(n):
  weight=0
  while weight<4095:
   w=int.from_bytes(raw[off:off+3],'little');off+=3
   ix=w&4095
   assert ix<len(ids)
   count[str(G[ix])]+=1;weight+=w>>12
  assert weight==4095
 off+=5*v
 faces=np.frombuffer(raw[off:off+f*10],np.uint8).reshape(-1,10)
 off+=f*10
 if o['parent']=='Bonnet':
  assert p==333 and set(count)=={'bonnet'},(o['name'],p,count)
 elif o['name'].startswith('Exterior.Cowl.'):
  assert p==329 and not set(count).intersection(tear), (o['name'],p,count)
 else:continue
 record[o['name']]={'changed':o['name'] in changed,'part':p,'points':n,'triangles':f,'groups':dict(count)}
assert off==len(raw)
islands=json.load(open('islands.json'));i=islands[2]
for p in i['points']:
 assert all(G[int(node)]=='bonnet' for node,w in zip(p[3:7],p[7:11]) if w)
report={'bonnetObjects':sum(x['part']==333 for x in record.values()),'fixedCowlObjects':sum(x['part']==329 for x in record.values()),'changedComponents':sum(x['changed'] for x in record.values()),'boneBindings':record,'hoodIsland':i}
assert report['changedComponents']==len(changed)
Path('hood-binding.json').write_text(json.dumps(report,indent=2))
print({k:v for k,v in report.items() if k not in ['boneBindings','hoodIsland']})
