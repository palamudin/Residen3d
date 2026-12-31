from pathlib import Path
import base64,hashlib,json,re,sys
root=Path(__file__).resolve().parent
src,dest=map(Path,sys.argv[1:3]);s=src.read_text()
spec=json.load(open(root/'stance-spec.json'))
def rep(a,b):
 global s
 assert s.count(a)==1,(a[:100],s.count(a))
 s=s.replace(a,b,1)
files=[root/f'atlas-{i}.webp' for i in range(15)]
assert all(p.exists() for p in files)
atlas=[p.read_bytes() for p in files]
urls=['data:image/webp;base64,'+base64.b64encode(a).decode() for a in atlas]
rep(re.search(r'const liteURL="data:image/webp;base64,[A-Za-z0-9+/=]+";',s)[0],'const liteURLs='+json.dumps(urls,separators=(',',':'))+';\nconst liteURL=liteURLs[0];')
m=re.search(r'const sportBuild=Object\.freeze\((\{[^\n]+\})\);',s);assert m
data=json.loads(m[1]);data['revision']='Sport 07';data['atlasSHA256']=hashlib.sha256(atlas[0]).hexdigest()
data['atlasSHA256s']=[hashlib.sha256(x).hexdigest() for x in atlas]
data['atlasTyreIds']=list(range(9))+[0,2,1,8,7,6]
data['tyreSpecs']=spec
rep(m[0],'const sportBuild=Object.freeze('+json.dumps(data,separators=(',',':'))+');')
# One lazy-decoded atlas per actual configuration. For a transient live
# suspension pose or custom mixed strut, use the real mesh until it settles.
# No stale or wrong-size fallback card is used while an image decodes.
old="const sprites=new Image();sprites.src=carURL;await sprites.decode();\n if(sprites.width!==2048||sprites.height!==3072)throw Error('Sport 06 sprite atlas mismatch');"
new="""const firstSprite=new Image();firstSprite.src=carURL;await firstSprite.decode();
 if(firstSprite.width!==2048||firstSprite.height!==3072)throw Error('Sport 07 sprite atlas mismatch');
 const spriteBanks=new Map([[0,{image:firstSprite,ready:true,last:0}]]);let spriteClock=0;
 function atlasIndex(c,g){
  const k=fitment(g,coating.mode,c),rr=c.rrKit;
  if(!k||!Number.isInteger(k.id)||!tyreKits[k.id])return -1;
  // Body height in transition or mixed custom strut is not represented by
  // a settled card. The live mesh receives the real suspension pose.
  if(Math.abs(k.lift-tyreKits[k.id].lift)>.0005||Math.abs((c.ride??k.lift)-k.lift)>.008)return -1;
  return Number.isInteger(rr)&&rr>=0&&rr<6?(rrShoes[rr]===k.id?9+rr:-1):k.id
 }
 function spriteFor(c,g){
  const k=atlasIndex(c,g);if(k<0)return null;
  let o=spriteBanks.get(k);
  if(!o){
   o={image:new Image(),ready:false,last:++spriteClock};spriteBanks.set(k,o);
   o.image.src=liteURLs[k];o.image.decode().then(()=>{o.ready=o.image.width===2048&&o.image.height===3072}).catch(()=>{o.ready=false});
   // Bound decoded RGBA memory; eight visible variations is the maximum
   // normal race pack. Never return another size as fallback.
   if(spriteBanks.size>8){const victim=[...spriteBanks].filter(([id])=>id!==k).sort((a,b)=>a[1].last-b[1].last)[0];if(victim)spriteBanks.delete(victim[0])}
  }
  o.last=++spriteClock;return o.ready?o.image:null
 }"""
rep(old,new)
# Distant rival: render actual body rather than put the wrong rim/stance on
# screen while a matching card is being decoded.
rep("if(aerial33){roof33(other,pose);continue}\n    const delta=", "if(aerial33){roof33(other,pose);continue}\n    const sprites=spriteFor(other,gravel);if(!sprites){loadBody();if(body){body.mesh.update(other,pose);drawBody(other,cam,sunDir,{...view,...pose},F,gravel)}continue}\n    const delta=")
rep("const meshView=!inside&&!cam.rear&&(cam.mode===1||cam.mode===5||cam.mode===6||car.hubMask||external||","const mainSprites=!inside&&!cam.rear&&!external&&!aerial33?spriteFor(car,gravel):null;\n  const meshView=!inside&&!cam.rear&&(cam.mode===1||cam.mode===5||cam.mode===6||!mainSprites||car.hubMask||external||")
rep("peakVehicleBuild.view=\"Lite Sport 06 sprite\";\n   const toEye=", "peakVehicleBuild.view=\"Lite Sport 07 sprite\";\n   peakVehicleBuild.atlas=atlasIndex(car,gravel);const sprites=mainSprites;\n   const toEye=")
# Standard bumper camera deliberately looks past the nose. Do not force
# mesh in bumper mode solely because a pending sprite card is missing.
rep("const meshView=!inside&&!cam.rear&&(cam.mode===1||cam.mode===5||cam.mode===6||!mainSprites||car.hubMask||external||","const meshView=!inside&&!cam.rear&&(cam.mode===1||cam.mode===5||cam.mode===6||(cam.mode!==2&&!mainSprites)||car.hubMask||external||")
s=s.replace('Sport 06','Sport 07')
# Sport visual ID in source data must match manifest fields; original model
# packet SHA is unchanged.
dest.write_text(s)
(root/'model-manifest.json').write_text(json.dumps(data,indent=2))
