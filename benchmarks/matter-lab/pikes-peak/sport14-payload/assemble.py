"""Rebuild exact GT 14 HTMLs from immutable GT 13 and a verified compact delta."""
import argparse,base64,gzip,hashlib,json,re,runpy
from pathlib import Path
root=Path(__file__).resolve().parent
def sha(b):return hashlib.sha256(b).hexdigest()
def assemble():
 m=json.loads((root/'manifest.json').read_text())
 base=runpy.run_path(str(root.parent/'sport13-payload'/'assemble.py'))['assemble']()[0]
 if sha(base)!=m['basePP']:raise ValueError('GT 13 base checksum mismatch')
 parts=[]
 for i in range(m['chunks']):
  s=(root/f'part{i:02}.js').read_text()
  match=re.fullmatch(r'globalThis\.__sport14Parts\['+str(i)+r'\]="([A-Za-z0-9+/=]+)";\s*',s)
  if not match:raise ValueError(f'GT 14 invalid chunk {i}')
  parts.append(base64.b64decode(match[1],validate=True))
 data=b''.join(parts)
 if len(data)!=m['gzipBytes'] or sha(data)!=m['gzipSHA256']:raise ValueError('GT 14 patch checksum mismatch')
 lines=base.decode('utf8').split('\n')
 update=json.loads(gzip.decompress(data))
 idx=next(i for i,l in enumerate(lines) if l.startswith('const liteURLs='))
 atlas=json.loads(lines[idx][len('const liteURLs='):-1])
 for k,url in update['atlases'].items():atlas[int(k)]=url
 lines[idx]='const liteURLs='+json.dumps(atlas,separators=(',',':'))+';'
 for i,j,new in reversed(update['patch']):
  lines[i:j]=new
 pp='\n'.join(lines).encode()
 cr=pp.replace(b'<title>Pikes Peak',b'<title>Crash Roulette',1).replace(b"const rrLanding='home';",b"const rrLanding='roulette';",1)
 if sha(pp)!=m['ppSHA256'] or sha(cr)!=m['crSHA256']:raise ValueError('GT 14 standalone digest mismatch')
 return pp,cr
if __name__=='__main__':
 parser=argparse.ArgumentParser(description=__doc__)
 parser.add_argument('--output',type=Path,default=root.parent/'dist')
 parser.add_argument('--check',action='store_true')
 args=parser.parse_args()
 pp,cr=assemble()
 if not args.check:
  args.output.mkdir(parents=True,exist_ok=True)
  for name,b in [('index.html',pp),('Crash-Roulette.html',cr)]:
   tmp=args.output/(name+'.tmp');tmp.write_bytes(b);tmp.replace(args.output/name)
 print('GT 14 verified:',len(pp),sha(pp),len(cr),sha(cr))
