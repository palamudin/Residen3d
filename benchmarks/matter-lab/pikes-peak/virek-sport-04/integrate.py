"""Integrate revised Sport geometry onto the exact Sport 03 gameplay builds.
Retain authoring source, calibrated contact stations & paint/material pipeline.
No change to physics tuning. Prior fit fixes preserved. """
import pathlib,hashlib,base64,json,re,sys
root=pathlib.Path(__file__).resolve().parent
src,dest=map(pathlib.Path,sys.argv[1:3])
assert hashlib.sha256(src.read_bytes()).hexdigest() in {'5d3eec8cc272cc5594e427fd16e854bc0416c5bf88cd87f09910f4b8a9f3c822','c367395e657668ef78027663ef53b70c50ca71257bda8f99c28341e28326cad9'}
s=src.read_text()
def rep(a,b):
 global s
 assert s.count(a)==1,(a[:70],s.count(a))
 s=s.replace(a,b)
def sub(pattern,value):
 global s
 s,n=re.subn(pattern,lambda m:m[1]+value+m[2],s,count=1)
 assert n==1,pattern
sub(r'("car":")[A-Za-z0-9+/=]+(")',base64.b64encode((root/'sport-car.bin.gz').read_bytes()).decode())
sub(r'(const sportIslands=)\[.*?\](;\n)',(root/'islands.json').read_text())
# Retarget actual glass aperture UVs. This source revision's atlas happens to match.
sub(r'(const glassAtlas=\(\(\)=>\{\s*const panes=)\[.*?\](;)',json.dumps(json.loads((root/'atlas.json').read_text()),separators=(',',':')))
# Proven local brace correction from Sport03 clearance: after revised dimensions are checked,
# retain measured inboard carrier mounting, rather than intersecting either front tyre.
rep('pin(T(s*836,0,-273),T(s*656,0,-538),23,edge);','pin(T(s*836,0,-273),f>0?[s*472,439,2002]:T(s*656,0,-538),23,edge);')
# New car packet changes the deterministic damage shape; disallow mixed version rooms.
assert s.count('upper-gears-sport3:')==3
s=s.replace('upper-gears-sport3:','upper-gears-sport4:')
dest.write_text(s)
