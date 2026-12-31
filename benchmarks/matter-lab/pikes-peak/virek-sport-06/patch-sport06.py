from pathlib import Path
import re,sys,base64,hashlib,gzip,json
root=Path(__file__).resolve().parent
src,dest=map(Path,sys.argv[1:3])
assert hashlib.sha256(src.read_bytes()).hexdigest() in {'1004c3b19d41104346ae99320810540fed3ffa8ab162a1f5aebb3b41169f5f1d','ffcd41432bb40258c6dd914a8362b06c3656203017c2647516bbf3338ccda7ae'}
s=src.read_text()
def rep(old,new):
 global s
 if s.count(old)!=1:raise ValueError((old[:110],s.count(old)))
 s=s.replace(old,new,1)
def uri(p):return 'data:image/webp;base64,'+base64.b64encode(p.read_bytes()).decode()
# Replace all four obsolete static car-containing screenshots. Loading/title
# plates are scenery only until the real renderer's live stageShot can draw.
imgs=list(re.finditer(r'data:image/avif;base64,[A-Za-z0-9+/=]+',s))
assert len(imgs)==4
for i,m in reversed(list(enumerate(imgs))):
 s=s[:m.start()]+uri(root/f'scenery-{i}.webp')+s[m.end():]
spr=root/'sport05-lite.webp'
r=re.search(r'const liteURL="data:image/webp;base64,[A-Za-z0-9+/=]+";',s);assert r
packet=base64.b64decode(re.search(r'"car":"([A-Za-z0-9+/=]+)"',s)[1])
assert hashlib.sha256(packet).hexdigest()=='e0efc88230bb134e4f5d5683e29ea117f72c64ff78cbb89912eb72ffafd0b0e3'
model=gzip.decompress(packet)
def fnv(data):
 h=2166136261
 for b in data:h=((h^b)*16777619)&0xffffffff
 return h
manifest=dict(revision='Sport 06',source='Virek 218 - Sport(2).blend',sourceSHA256='f92b88bc8a395585ce8b778ff707307574a19e4de915e325df6a9b1a2104fe75',packedSHA256=hashlib.sha256(packet).hexdigest(),rawBytes=len(model),rawFNV1a=fnv(model),atlasSHA256=hashlib.sha256(spr.read_bytes()).hexdigest())
code='const sportBuild=Object.freeze('+json.dumps(manifest,separators=(',',':'))+');\nglobalThis.peakVehicleBuild={...sportBuild,verified:false,backend:"loading",view:"loading"};\n'
code+='function verifySportBody(bytes){let h=2166136261;for(const b of bytes)h=Math.imul(h^b,16777619);if(bytes.length!==sportBuild.rawBytes||(h>>>0)!==sportBuild.rawFNV1a)throw Error("Sport 06 vehicle packet mismatch");peakVehicleBuild.verified=true;}\n'
s=s[:r.start()]+'const liteURL="'+uri(spr)+'";\n'+code+s[r.end():]
# The old transposition decoder was dead code from HT15. There is no fallback
# to another packet; only the current model passes the startup identity gate.
start=s.index('function restoreBody(src){');end=s.index('// Build each aggregate plane',start);s=s[:start]+s[end:]
rep('driveCarBytes=assets.car;\n delete assets.car;','driveCarBytes=assets.car;\n verifySportBody(driveCarBytes);\n delete assets.car;')
rep("const sprites=new Image();sprites.src=carURL;await sprites.decode();","const sprites=new Image();sprites.src=carURL;await sprites.decode();\n if(sprites.width!==2048||sprites.height!==3072)throw Error('Sport 06 sprite atlas mismatch');")
# Hood and close-wheel views always use the real latest mesh. The former
# gradient hood and hand-drawn legacy wheel fallback cannot render.
rep('const meshView=!inside&&!cam.rear&&(car.hubMask||external||','const meshView=!inside&&!cam.rear&&(cam.mode===1||cam.mode===5||cam.mode===6||car.hubMask||external||')
# Drop the obsolete independent wheel drawing block and the painted-on bonnet.
a=s.index('  }else if((cam.mode===5||cam.mode===6)&&!car.wheels[cam.mode===5?1:3].lost){')
b=s.index('  }else if(cam.mode!==1&&cam.mode!==2&&!cam.rear&&!car.hubMask){',a)
s=s[:a]+s[b:]
a=s.index('  }else if(cam.mode===1){\n   let g=ctx.createLinearGradient(0,H*.86,0,H);')
b=s.index('\n  ctx.globalAlpha=1;',a)
s=s[:a]+'  }'+s[b:]
# Run identity in each actual renderer path, visible via DevTools and the
# build suffix on the ordinary credit line. No per-frame hashing.
rep('const vehicle=await createGpuBody(d,create);','const vehicle=await createGpuBody(d,create);\n peakVehicleBuild.view="WebGPU mesh";')
rep('if(aerial33){roof33(car,view)}\n  else if(meshView&&body){','if(aerial33){peakVehicleBuild.view="Lite overhead from mesh";roof33(car,view)}\n  else if(meshView&&body){\n   peakVehicleBuild.view="Lite mesh";')
rep('  }else if(inside){\n   loadBody();','  }else if(inside){\n   peakVehicleBuild.view="Lite cockpit mesh";\n   loadBody();')
rep('  }else if(cam.mode!==1&&cam.mode!==2&&!cam.rear&&!car.hubMask){\n   const toEye=','  }else if(cam.mode!==1&&cam.mode!==2&&!cam.rear&&!car.hubMask){\n   peakVehicleBuild.view="Lite Sport 06 sprite";\n   const toEye=')
rep("$('liteTag').textContent=hasGPU?'':'  ·  Lite';","peakVehicleBuild.backend=hasGPU?'WebGPU':'Lite';\n  $('liteTag').textContent=' · Sport 06'+(hasGPU?'':' · Lite');")
# Distinct visible build ID. Avoid a claim before the identity check passed.
s=s.replace('<title>Pikes Peak · Residen3d</title>','<title>'+('Crash Roulette' if 'Crash-Roulette' in dest.name else 'Pikes Peak')+' · Sport 06</title>')
rep('Virek 218 Sport<small>Colorado &nbsp; / &nbsp; 19.99 km</small>','Virek 218 Sport<small>Sport 06 &nbsp; / &nbsp; Colorado &nbsp; / &nbsp; 19.99 km</small>')
# Dedicated solo tune shortcut. Existing CR dispatch runs first, so K/E
# remain earned-only in CR, B/Q remain road pickup, timed stages untouched.
rep('if(live&&(!freeDrive||!paused||home||selecting))return false;','if(live&&(!freeDrive||home||selecting||rr.active||rr.menu))return false;')
anchor="   if(!e.ctrlKey&&!cam.drone&&e.code==='KeyJ'&&!e.isComposing"
rep(anchor,"   if(quickTuneKey(e))return;\n"+anchor)
q=" $('quickCar').onclick=()=>cycleQuickCar(false);"
rep(q," function quickTuneKey(e){\n  if(e.code!=='KeyK'||e.ctrlKey||e.altKey||e.metaKey||e.isComposing||e.target?.isContentEditable||e.target?.matches?.('input,textarea,select')||!freeDrive||home||paused||selecting||examining||cam.drone||race.active||race.menu||rr.active||rr.menu)return false;\n  e.preventDefault();if(!e.repeat&&cycleQuickCar(true,e.shiftKey?-1:1))msg('Tune · '+(rr.packs[car.rrKit]??'Default'),true);return true;\n }\n"+q)
rep('title="Cycle Quick Drive cars"','title="Cycle Quick Drive cars (K / Shift+K while driving)"')
rep('title="Cycle and fit the next Quick Drive car"','title="Cycle and fit the next Quick Drive car (K while driving)"')
# Keep the loading crosshairs/view controls; change labels to indicate
# the scenic backgrounds precede the real four-way live comparison.
rep('Preparing the stage</span>','Preparing Sport 06</span>')
rep('Press B to compare the original geometry.','Press B to compare the original geometry. In solo Quick Drive, K cycles car tunes and Shift+K cycles back; CR still requires a pickup.')
dest.write_text(s)
(root/'model-manifest.json').write_text(json.dumps(manifest,indent=2))
