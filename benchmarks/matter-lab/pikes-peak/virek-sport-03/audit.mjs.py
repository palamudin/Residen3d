from pathlib import Path
import re,json,sys
p=Path(sys.argv[1]).read_text()
q=Path(sys.argv[2]).read_text()
for name,s in [('old',p),('new',q)]:
 def seg(a,b):return s[s.index(a):s.index(b,s.index(a))]
 js='const fs=require("fs"),zlib=require("zlib");\n'+seg('const Vadd=','const END=')
 if name=='old':
  js+=seg('function restoreBody','// Build each aggregate plane')
  js+=seg('function virekFit22','// One rest mesh')
  js+='\nconst driveCarBytes=restoreBody(new Uint8Array(zlib.gunzipSync(Buffer.from('+json.dumps(re.search(r'"car":"([A-Za-z0-9+/=]+)"',s)[1])+',"base64"))));\n'
 else:
  js+=seg('function buildCar','// One rest mesh')
  js+='\nconst driveCarBytes=new Uint8Array(zlib.gunzipSync(Buffer.from('+json.dumps(re.search(r'"car":"([A-Za-z0-9+/=]+)"',s)[1])+',"base64")));\n'
 js+='const rows=[];buildCar((a,b,c,col,m,w,part)=>{rows.push(...[a,b,c].flatMap(v=>[...v.slice(0,3),part,m,w]))});fs.writeFileSync("'+name+'-model.f32",Buffer.from(new Float32Array(rows).buffer));'
 Path(name+'.cjs').write_text(js)
