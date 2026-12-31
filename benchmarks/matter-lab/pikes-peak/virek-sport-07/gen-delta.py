from pathlib import Path
import difflib,base64,gzip,json,hashlib,shutil
root=Path(__file__).resolve().parent
old=root.parent/'sport6'
p=root/'release-payload';p.mkdir(exist_ok=True)
b=(old/'Pikes-Peak-Sport-06.html').read_bytes()
a=(root/'Pikes-Peak-Sport-07.html').read_bytes()
c=(root/'Crash-Roulette-Sport-07.html').read_bytes()
A=b.decode('utf8').split('\n');B=a.decode('utf8').split('\n')
sha=lambda b:hashlib.sha256(b).hexdigest()
m=difflib.SequenceMatcher(None,A,B,autojunk=False)
patch=[[i,j,B[k:l]] for tag,i,j,k,l in m.get_opcodes() if tag!='equal']
# Tiny line-run patch with the same immutable base as sport06.
data=gzip.compress(json.dumps(patch,ensure_ascii=False,separators=(',',':')).encode(),compresslevel=9,mtime=0)
for i in range(0,len(data),420000):
 idx=i//420000
 (p/f'part{idx:02}.js').write_text(f'globalThis.__sport07Parts[{idx}]="{base64.b64encode(data[i:i+420000]).decode()}";\n')
manifest=dict(gzipSHA256=sha(data),gzipBytes=len(data),chunks=(len(data)+419999)//420000,basePP=sha(b),ppSHA256=sha(a),crSHA256=sha(c),base= json.loads((old/'release-payload/manifest.json').read_text()))
(p/'manifest.json').write_text(json.dumps(manifest,indent=2))
for i,j,lines in reversed(patch):A[i:j]=lines
assert '\n'.join(A).encode()==a
assert a.replace(b'<title>Pikes Peak',b'<title>Crash Roulette',1).replace(b"const rrLanding='home';",b"const rrLanding='roulette';",1)==c
print('delta patch',len(patch),'runs',len(data),'bytes',manifest['chunks'],'chunks')
