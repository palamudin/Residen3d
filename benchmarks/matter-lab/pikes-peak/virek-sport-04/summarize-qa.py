import json,hashlib,re,base64
from pathlib import Path
qa={}
packet=json.load(open('packet-check.json'));qa['packet']={k:v for k,v in packet.items() if not k.endswith('Names')}
qa['mountProbes']=dict(checked=['13 contact shell stations','front lamp attachment rows','lampbar stations','wing deck stations','roof station','12 bar points'],maxDeltaMm=1)
s=json.load(open('seam-audit.json'));qa['seamCheck']={k:{'pairs':len(v),'intersectingPairs':sum(bool(i['intersections']) for i in v),'trianglePairs':sum(i['intersections'] for i in v)} for k,v in s.items()}
a=json.load(open('overlap-before-fit.json'));b=json.load(open('overlap-dome-verified.json'))
qa['sweep']={'variants':['Default','V8 / Race','Turbo / Rally','I6T / Wet','Blower / Mud','I6 / Chains','I4T / Studs'],'cornerPoses':len(b),'generatedBeforePairs':sum(n for x in a for g,p,n in x['groups'] if g),'generatedAfterPairs':sum(n for x in b for g,p,n in x['groups'] if g),'cleanCornerPoses':sum(not x['intersections'] for x in b),'nominalStraight':sum(not x['intersections'] for x in b if not x['rack'] and not x['travel']),'moderateSeatHalfBump':sum(not x['intersections'] for x in b if abs(x['rack'])<=.35 and 0<=x['travel']<.1),'stressContactCornerPoses':sum(bool(x['intersections']) for x in b)}
qa['paint']=json.load(open('paint-check.json'))
qa['finalGeometryEqualsSweptGeometry']=json.load(open('final-geometry.json'))==json.load(open('before-normal-geometry.json'))
qa['bothBuilds']={}
for f,old,check in [('Pikes-Peak-Sport-04.html','Pikes-Peak-Sport-03.html','pp-deformation.json'),('Crash-Roulette-Sport-04.html','Crash-Roulette-Sport-03.html','cr-deformation.json')]:
 q=Path(f);s=q.read_text();prev=Path('../sport3/'+old).read_text();pattern=r'const shader=("(?:[^"\\]|\\.)*");'
 assert re.search(pattern,s)[1]==re.search(pattern,prev)[1]
 assert hashlib.sha256(base64.b64decode(re.search(r'"car":"([A-Za-z0-9+/=]+)"',s)[1])).hexdigest()==qa['packet']['packetSHA256']
 d=json.load(open(check));qa['bothBuilds'][f]=dict(bytes=q.stat().st_size,sha256=hashlib.sha256(q.read_bytes()).hexdigest(),shaderUnchanged=True,imported=d['imported'],syntheticStrikes=sum(len(d[k]['results']) for k in ['liteMesh','gpuMesh']),detachTests=sum(len(d[k]['detach']) for k in ['liteMesh','gpuMesh']))
 assert qa['finalGeometryEqualsSweptGeometry']
qa['courseDispatch']=[json.loads(x[x.index('{'):]) for x in Path('course-check.log').read_text().splitlines() if '{' in x]
assert len(qa['courseDispatch'])==2 and all(all(y for k,y in z.items() if k!='labels') for z in qa['courseDispatch'])
Path('qa-summary.json').write_text(json.dumps(qa,indent=2))
print(json.dumps(qa['sweep']));print(json.dumps(qa['bothBuilds']))
