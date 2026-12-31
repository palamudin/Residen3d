"""Recreate exact Sport 06 standalone HTMLs without network or Blender."""
import argparse,base64,gzip,hashlib,json,re
from pathlib import Path
root=Path(__file__).resolve().parent
def sha(a):return hashlib.sha256(a).hexdigest()
def assemble():
 m=json.loads((root/'manifest.json').read_text())
 chunks=[]
 for i in range(m['chunks']):
  blob=(root/f'part{i:02}.js').read_text()
  match=re.fullmatch(r'globalThis\.__sport06Parts\['+str(i)+r'\]="([A-Za-z0-9+/=]+)";\s*',blob)
  if not match:raise ValueError(f'Missing/invalid Sport 06 chunk {i}')
  chunks.append(base64.b64decode(match[1],validate=True))
 data=b''.join(chunks)
 if len(data)!=m['gzipBytes'] or sha(data)!=m['gzipSHA256']:raise ValueError('Sport 06 payload checksum mismatch')
 pp=gzip.decompress(data)
 cr=pp.replace(b'<title>Pikes Peak',b'<title>Crash Roulette',1).replace(b"const rrLanding='home';",b"const rrLanding='roulette';",1)
 if sha(pp)!=m['ppSHA256'] or sha(cr)!=m['crSHA256']:raise ValueError('Sport 06 standalone digest mismatch')
 return pp,cr
if __name__=='__main__':
 parser=argparse.ArgumentParser(description=__doc__)
 parser.add_argument('--output',type=Path,default=root.parent/'dist')
 parser.add_argument('--check',action='store_true',help='Validate checksums; do not rewrite files')
 args=parser.parse_args()
 pp,cr=assemble()
 if not args.check:
  args.output.mkdir(parents=True,exist_ok=True)
  for name,b in [('index.html',pp),('Crash-Roulette.html',cr)]:
   tmp=args.output/(name+'.tmp');tmp.write_bytes(b);tmp.replace(args.output/name)
 print('Sport 06 verified:',len(pp),sha(pp),len(cr),sha(cr))
