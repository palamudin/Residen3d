from pathlib import Path
import re,hashlib,json,gzip,base64,subprocess
from PIL import Image
from io import BytesIO
import numpy as np
manifest=json.load(open('model-manifest.json'))
before=Path('../sport5/Pikes-Peak-Sport-05.html').read_text()
report={}
for file in ['Pikes-Peak-Sport-06.html','Crash-Roulette-Sport-06.html']:
 s=Path(file).read_text()
 car=base64.b64decode(re.search(r'"car":"([A-Za-z0-9+/=]+)"',s)[1]);raw=gzip.decompress(car)
 assert hashlib.sha256(car).hexdigest()==manifest['packedSHA256'] and len(raw)==manifest['rawBytes']
 atlas=base64.b64decode(re.search(r'const liteURL="data:image/webp;base64,([^"]+)"',s)[1])
 assert hashlib.sha256(atlas).hexdigest()==manifest['atlasSHA256']
 i=Image.open(BytesIO(atlas));assert i.size==(2048,3072)
 for n in range(32):
  x=n%4*512;y=n//4*384;tile=i.crop((x,y,x+512,y+384))
  assert tile.getchannel('A').getbbox() is not None
 assert not re.search(r'data:image/avif;base64,',s)
 images=list(re.finditer(r'data:image/webp;base64,([A-Za-z0-9+/=]+)',s))
 assert len(images)==5
 for n in range(4):
  assert base64.b64decode(images[n][1])==Path('scenery-'+str(n)+'.webp').read_bytes()
 assert s.count('function buildCar(tri)')==1 and s.count('buildCar(bodyPanel)')==2
 assert 'restoreBody(' not in s
 assert 'verifySportBody(driveCarBytes);' in s
 assert 'cam.mode===1||cam.mode===5||cam.mode===6||car.hubMask' in s
 assert 'ctx.createLinearGradient(0,H*.86,0,H)' not in s
 assert 'let index=high?13:0;' in s and 'ctx.drawImage(sprites,index%4*512' in s and 'ctx.drawImage(sprites,idx%4*512' in s
 assert 'const mesh=createBodyMesh();' in s and 'createBodyMesh(true)' in s
 assert 'if(quickTuneKey(e))return;' in s
 # Use exact shipped verifier on real bytes, reject a single changed byte.
 a=s.index('const sportBuild=');b=s.index('\n',s.index('function verifySportBody(bytes)',a))
 js=s[a:b]+"\nconst fs=require('fs'),zlib=require('zlib');const b=zlib.gunzipSync(fs.readFileSync('../sport5/sport-car.bin.gz'));verifySportBody(b);if(!peakVehicleBuild.verified)throw Error('verify did not mark');b[0]^=1;let rejected=false;try{verifySportBody(b)}catch{rejected=true}if(!rejected)throw Error('corrupt packet accepted');console.log('identity gate passed');"
 Path('gate.cjs').write_text(js);subprocess.run(['node','gate.cjs'],check=True)
 report[file]=dict(model=manifest['packedSHA256'],atlas=manifest['atlasSHA256'],all32AtlasAngles=True,oldPlatesAbsent=True,hoodMesh=True,nearWheelMesh=True,packetGuardPassed=True,bytes=Path(file).stat().st_size,sha256=hashlib.sha256(Path(file).read_bytes()).hexdigest())
Path('visual-check.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report,indent=2))
