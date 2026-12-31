"""Integrate revised Sport geometry onto the exact Sport 04 gameplay builds.
Retain authoring source, calibrated contact stations & paint/material pipeline.
No change to physics tuning. Prior fit fixes preserved. """
import pathlib,hashlib,base64,json,re,sys
root=pathlib.Path(__file__).resolve().parent
src,dest=map(pathlib.Path,sys.argv[1:3])
assert hashlib.sha256(src.read_bytes()).hexdigest() in {'6452cbf265230251b9596893a726ab28e590a79c0f5e54ea08acee8345c1cd24','7292ddab56ef3c77b46abcfe94588918d1e2bae6a29140aeb3a52c80fe33074d'}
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
# Retarget actual glass aperture UVs. 
sub(r'(const glassAtlas=\(\(\)=>\{\s*const panes=)\[.*?\](;)',json.dumps(json.loads((root/'atlas.json').read_text()),separators=(',',':')))
# New car packet changes the deterministic damage shape; disallow mixed version rooms.
assert s.count('upper-gears-sport4:')==3
s=s.replace('upper-gears-sport4:','upper-gears-sport5:')
dest.write_text(s)
