from pathlib import Path
import sys,json,re,hashlib
root=Path(__file__).resolve().parent
spec=json.load(open(root/'stance-spec.json'));src,dest=map(Path,sys.argv[1:3])
assert hashlib.sha256(src.read_bytes()).hexdigest() in {'38decf3199839d63a9cfebdcb0fecbd19e04e80b54a02a7e6a9015aa562e86fc','e29d15c6bb8b55f4cd4da915dd3ec9c1cb479896d9ce8becc49b1d03121e4718'}
s=src.read_text()
old=[
 (338,265,19,225,-26,1.08,1.09),(338,245,18,220,-12,1,1),(325,220,15,205,39,.77,.72),(325,220,15,205,39,.77,.72),
 (338,205,16,210,47,.74,.69),(325,202,15,210,28,.81,.75),(325,202,15,215,12,.91,.83),(355,225,16,195,76,.66,.63),(366,255,16,178,87,.63,.55)]
pat=r"(const tyreKits=\[\n)([\s\S]*?)(\n\]\.map\()"
m=re.search(pat,s);assert m
lines=m[2].splitlines();assert len(lines)==9
for i,t in enumerate(spec):
 line=lines[i];m1=re.match(r"(\s*\['[^']+',)([^\]]+)(\],?)",line);assert m1
 vals=m1[2].split(',');assert tuple(float(x) for x in vals[:7])==old[i]
 expected=t['rim']*12.7+t['width']*t['aspect']/100+t.get('chainEnvelope',0)
 assert abs(t['radius']-expected)<=.51,(i,expected,t['radius'])
 vals[:7]=[str(t['radius']),str(t['width']),str(t['rim']),vals[3],str(t['lift']),str(t['spring']),str(t['bar'])]
 lines[i]=m1[1]+','.join(vals)+m1[3]
s=s[:m.start(2)]+'\n'.join(lines)+s[m.end(2):]
# Update the exact GPU shader dimension table from the same spec, not a
# second independent guess. Group identification stays unchanged.
a=s.index('fn tyreKit()->vec4f{');b=s.index('fn treadRepeat(',a)
oldShader=s[a:b];assert r'\n' in oldShader
f=lambda x:f'{x/1000:.3f}'
rows=['fn tyreKit()->vec4f{','let kit=C.info.x;']
for t in reversed(spec[1:]):rows.append(f"if(kit=={t['id']}.){{return vec4f({f(t['radius'])},{f(t['width'])},{t['rim']}.,{t['kind']}.);}}")
t=spec[0];rows+=[f"return vec4f({f(t['radius'])},{f(t['width'])},{t['rim']}.,{t['kind']}.);","}"]
s=s[:a]+r'\n'.join(rows)+r'\n'+s[b:]

def rep(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b,1)
# The nominal tyre marking is explicit. Existing kit IDs and tread kinds
# are retained. Give each physical strut a measured jounce limiter.
a="].map(([name,r,w,rim,kPa,mm,spring,bar,drive,brake,lat,deg,sx,sb,drop,loss,lag,rr],id)=>{"
b=a+"\n const aspect="+json.dumps([t['aspect'] for t in spec],separators=(',',':'))+"[id],jounce="+json.dumps([t['jounce'] for t in spec],separators=(',',':'))+"[id];"
# Convert the literal backslash-n in the replacement to the JS newline.
rep(a,b.replace("\n","\n"))
rep('return {id,name,radius:r*.001,width:w*.001,rim,kPa,lift:mm*.001,spring,bar,damp:Math.sqrt(spring),','return {id,name,radius:r*.001,width:w*.001,rim,aspect,kPa,jounce,lift:mm*.001,spring,bar,damp:Math.sqrt(spring),')
rep('const {id,name,radius,width,rim,kPa}=tyre;','const {id,name,radius,width,rim,aspect,kPa}=tyre;')
rep('return fitCache[index]={...road,id,name,radius,width,rim,kPa,spring,bar,damp,\n  lift:strut.lift+(radius-strut.radius),','return fitCache[index]={...road,id,name,radius,width,rim,aspect,kPa,spring,bar,damp,jounce:Math.min(strut.jounce,tyre.jounce),\n  lift:strut.lift+(radius-strut.radius)+Math.max(0,radius-strut.radius),')
# Lowering puts the same authored arches closer to the wheels. Stop at the
# geometric envelope, with the progressive stop beginning earlier.
rep('const lo=-.08/kit.damp*(1-.62*d*d),hi=.113/kit.damp;','const lo=-.08/kit.damp*(1-.62*d*d),hi=kit.jounce;')
rep('const stroke=cap(travel,-.08/tires.damp,.113/tires.damp);','const stroke=cap(travel,-.08/tires.damp,tires.jounce);')
rep('const bump=max(0,w.travel-.066/tires.damp); // progressive bump stop, last 47 mm','const endStop=tires.jounce,onset=Math.min(.066/tires.damp,endStop*.58),bump=max(0,w.travel-onset); // geometry-limited progressive bump stop')
rep('+bump*bump*2250000-setup.damper*tires.damp*normalSpeed;','+bump*bump*2250000*(.047/tires.damp/Math.max(.012,endStop-onset))**2-setup.damper*tires.damp*normalSpeed;')
rep("label('tyreFit',Math.round(k.width*1000)+' mm / R'+k.rim+'  ·  '+k.kPa+' kPa  ·  Ride '", "label('tyreFit',Math.round(k.width*1000)+'/'+k.aspect+' R'+k.rim+'  ·  '+k.kPa+' kPa  ·  Ride '")
# New dynamic contact/gear sizes require peers on the same revision.
assert s.count('upper-gears-sport5:')==3
s=s.replace('upper-gears-sport5:','upper-gears-sport7:')
# Version label. No packet/model changes: retain identity gate and atlas hash
# until rebaked silhouette is installed in final build.
dest.write_text(s)
