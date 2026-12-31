from pathlib import Path
import json,hashlib,re,base64
load=lambda f:json.loads(Path(f).read_text())
q={}
packet=load('packet-check.json');q['packet']={k:v for k,v in packet.items() if not k.endswith('Names')}
q['mountsIdentical']=load('mounts.json')==load('../sport4/mount-report.json')
assert q['mountsIdentical']
seams=load('seam-audit.json')
q['seams']={k:{'pairs':len(v),'crossingPairs':sum(bool(i['intersections']) for i in v)} for k,v in seams.items()}
hood=load('hood-audit.json');q['hood']={'paintedCrossings':{k:hood[k]['paintedCrossings'] for k in ('previous','revised')},'contactPairCounts':[len(hood[k]['contactPairs']) for k in ('previous','revised')],'newContactPairs':hood['newContactPairs'],'removedContactPairs':hood['removedContactPairs']}
bind=load('hood-binding.json');q['binding']={k:bind[k] for k in ('bonnetObjects','fixedCowlObjects','changedComponents')}
before=load('../sport4/islands.json');after=load('islands.json')
assert [i for i in range(10) if before[i]!=after[i]]==[2]
q['binding'].update(hoodHullHalfBefore=before[2]['half'],hoodHullHalfAfter=after[2]['half'],otherNineUnchanged=True,hoodHullPoints=len(after[2]['points']))
q['hoodImpacts']=load('hood-impact.json')
a=load('../sport4/overlap-dome-verified.json');b=load('overlap-all.json')
q['sweep']={'cornerPoses':len(b),'generatedPairs':sum(n for x in b for g,p,n in x['groups'] if g),'clearCornerPoses':sum(not x['intersections'] for x in b),'nominalStraight':sum(not x['intersections'] for x in b if not x['rack'] and not x['travel']),'moderateSeatHalfBump':sum(not x['intersections'] for x in b if abs(x['rack'])<=.35 and 0<=x['travel']<.1),'stressContactCornerPoses':sum(bool(x['intersections']) for x in b),'changedPoseContactCounts':sum(x['intersections']!=y['intersections'] for x,y in zip(a,b)),'exactTyreInputsUnchanged':all(Path(f).read_bytes()==Path('../sport4',f).read_bytes() for f in ['tyre-vertices.bin','tyre-indices.bin','wheel-eval.wgsl','poses-all.json'])}
assert q['sweep']['changedPoseContactCounts']==0 and q['sweep']['exactTyreInputsUnchanged'] and q['sweep']['generatedPairs']==0
q['paint']=load('paint-check.json')
q['builds']={}
def canonical(s):
 s=re.sub(r'("car":")[A-Za-z0-9+/=]+(")',r'\1PACKET\2',s)
 s=re.sub(r'(const sportIslands=)\[.*?\](;\n)',r'\1ISLANDS\2',s)
 s=re.sub(r'(const glassAtlas=\(\(\)=>\{\s*const panes=)\[.*?\](;)',r'\1ATLAS\2',s,count=1)
 return s.replace('upper-gears-sport4:','upper-gears-sport5:')
for f,k in [('Pikes-Peak','pp'),('Crash-Roulette','cr')]:
 p=Path(f+'-Sport-05.html');s=p.read_text();prev=Path('../sport4/'+f+'-Sport-04.html').read_text()
 assert canonical(s)==canonical(prev)
 assert hashlib.sha256(base64.b64decode(re.search(r'"car":"([A-Za-z0-9+/=]+)"',s)[1])).hexdigest()==packet['packetSHA256']
 d=load(k+'-deformation.json')
 q['builds'][p.name]=dict(bytes=p.stat().st_size,sha256=hashlib.sha256(p.read_bytes()).hexdigest(),gameplayAndShaderIdenticalExceptModelAtlasIslandsProtocol=True,imported=d['imported'],syntheticStrikes=sum(len(d[l]['results']) for l in ['liteMesh','gpuMesh']),detachTests=sum(len(d[l]['detach']) for l in ['liteMesh','gpuMesh']))
q['courseDispatch']=[json.loads(x[x.index('{'):]) for x in Path('course-check.log').read_text().splitlines() if '{' in x]
assert len(q['courseDispatch'])==2 and all(all(y for k,y in z.items() if k!='labels') for z in q['courseDispatch'])
q['limitations']='Isolated synthetic tests and actual software WebGPU renders; native track driving, remote room, and hosted version unverified.'
Path('qa-summary.json').write_text(json.dumps(q,indent=2));print(q['builds'],q['sweep'])
