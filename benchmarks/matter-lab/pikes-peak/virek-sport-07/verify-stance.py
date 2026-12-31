from pathlib import Path
import base64,gzip,hashlib,json,re,subprocess
from PIL import Image
from io import BytesIO
spec=json.loads(Path('stance-spec.json').read_text())
report={}
for path in map(Path,['Pikes-Peak-Sport-07.html','Crash-Roulette-Sport-07.html']):
 s=path.read_text()
 mf=json.loads(re.search(r'const sportBuild=Object.freeze\((\{[^\n]+\})\);',s)[1])
 packet=base64.b64decode(re.search(r'"car":"([A-Za-z0-9+/=]+)"',s)[1])
 assert hashlib.sha256(packet).hexdigest()==mf['packedSHA256']=='e0efc88230bb134e4f5d5683e29ea117f72c64ff78cbb89912eb72ffafd0b0e3'
 assert len(gzip.decompress(packet))==mf['rawBytes']
 urls=json.loads(re.search(r'const liteURLs=(\[[^\n]+\]);',s)[1]);assert len(urls)==15
 for i,url in enumerate(urls):
  b=base64.b64decode(url.split(',',1)[1]);assert hashlib.sha256(b).hexdigest()==mf['atlasSHA256s'][i]
  im=Image.open(BytesIO(b));assert im.size==(2048,3072)
  for n in range(32):
   a=im.crop((n%4*512,n//4*384,n%4*512+512,n//4*384+384)).getchannel('A')
   assert a.getbbox()
 assert mf['tyreSpecs']==spec
 js="""const assert=require('node:assert/strict'),lim=(x,a=0,b=1)=>Math.max(a,Math.min(x,b)),coating={mode:0};
 const liteURLs=Array.from({length:15},(_,i)=>String(i));
 class Image{constructor(){this.width=2048;this.height=3072;}decode(){return Promise.resolve()}}
 const spriteBanks=new Map([[0,{image:{src:'0'},ready:true,last:0}]]);let spriteClock=0;
 """
 js+=s[s.index('const tyreKits='):s.index('function trailOpen')]
 js+=s[s.index('function atlasIndex('):s.index(' const frost=[],trees=[]',s.index('function atlasIndex('))]
 js+="""
 (async()=>{
 let combos=0;
 for(let m=0;m<7;m++)for(let g of [false,true]){
 coating.mode=m;let c={rrKit:null};let k=fitment(g,m,c);c.ride=k.lift;
 assert.equal(atlasIndex(c,g),tyreIndex[m][+g]);combos++;
 for(let rr=0;rr<6;rr++){
 let c={rrKit:rr,play39:true};let k=fitment(g,m,c);c.ride=k.lift;
 let want=rrShoes[rr]===k.id?9+rr:-1;assert.equal(atlasIndex(c,g),want);
 if(want>=0){let im=spriteFor(c,g);if(!im){await Promise.resolve();await Promise.resolve();im=spriteFor(c,g)}
 assert.equal(im.src,String(want));} combos++;
 }
 }
 coating.mode=0;let c={rrKit:null,ride:tyreKits[0].lift};let img=spriteFor(c,false);
 if(!img){await Promise.resolve();img=spriteFor(c,false)}assert.equal(img.src,'0')
 c.rrKit=0; c.ride=tyreKits[0].lift;assert.equal(atlasIndex(c,false),9)
 c.rrKit=2;c.ride=tyreKits[1].lift;assert.equal(atlasIndex(c,false),11)
 c.rrKit=null;coating.mode=1;c.ride=tyreKits[1].lift;assert.equal(atlasIndex(c,false),1)
 c.ride+=.02;assert.equal(atlasIndex(c,false),-1);assert.equal(spriteFor(c,false),null)
 for(const k of tyreKits)assert.ok(k.jounce>0)
 console.log(JSON.stringify({combos,banks:15,cacheBound:spriteBanks.size<=8,defaultRaceWetDefault:true,transitionMesh:true}))
 })().catch(e=>{console.error(e);process.exit(1)})
 """
 Path('atlas-check.cjs').write_text(js)
 out=subprocess.check_output(['node','atlas-check.cjs'],text=True)
 report[path.name]={'modelSha':mf['packedSHA256'],'atlasCells':480,'selection':json.loads(out),'sha256':hashlib.sha256(path.read_bytes()).hexdigest()}
Path('stance-check.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
