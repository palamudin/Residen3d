from pathlib import Path
import base64,gzip,json
root=Path(__file__).resolve().parent
from restore_assets import restore
restore()
def read(p):return (root/p).read_text(encoding='utf-8')
bank=root/'bank'
bank.mkdir(exist_ok=True)
def binary(p):
    raw=(root/'assets'/p).read_bytes()
    path=bank/(p+'.bin')
    data=path.read_bytes() if path.exists() else None
    if data is None or gzip.decompress(data)!=raw:
        data=gzip.compress(raw,compresslevel=5,mtime=0)
        path.write_bytes(data)
    return base64.b64encode(data).decode('ascii')

assets={p:binary(p) for p in ['atlas','bed','rock','near','far','sky','puffs','island','foam','bore','focus','soil','arbor','boughs','rind']}
assets['sim']=read('assets/sim.b64')
world=read('pines.js')+'\n'+read('scene.js')
worker=world+'\n'+read('pages.js')+'''
let relief
self.onmessage=e=>{
 relief=new Int16Array(e.data)
 const m=pageTriangles(scene())
 self.postMessage(m,[m.mesh,m.indices,m.trees,m.wood,m.grass,m.sea,m.wi,m.surf,m.packing,m.shingle,m.pages,...m.rocks].map(a=>a.buffer))
}
'''
js='/*\n'+read('ProcThreeTree-LICENSE.txt')+'\n*/\n'
for k,v in [('worldJS',worker),('assets',assets),('workerJS',read('solver.js')),('wgsl',read('grade.wgsl')+''.join(read(x+'.wgsl') for x in ['soil','render','flora','wood','blade','shingle','bore','relief','chop','optics','cells','foam','offshore','water','atmosphere','distance','irradiance','visibility','post']))]:
 js+='const '+k+'='+json.dumps(v,ensure_ascii=True,separators=(',',':'))+';\n'
js+='const mlaskaClips='+json.dumps({p.stem:base64.b64encode(p.read_bytes()).decode() for p in sorted((root/'audio').glob('*.mp3'))})+';\n'+read('audio.js')+'\n'
from sun import pack
js+='/*\n'+read('vendor/relief/LICENSE-Resident.txt')+'\n*/\n'+pack()+read('spectrum.js')+'\n'+read('boot-pool.js')+'\n'+world+'\n'+read('frustum.js')+'\n'+read('matter-ground.js')+'\n'+read('frame.js')+'\n'+read('pacing.js')+'\n'+read('sea-grid.js')+'\n'+read('drone.js')+'\n'+read('hud.js')+'\n'+read('engine.js')
assert '</script' not in js
page=read('shell.html').replace('/*APP*/',js)
(root/'Camp-Mlaska-18.html').write_bytes(page.encode('utf-8'))
# The repository player streams the same gzipped bytes as the portable edition.
start=page.index('const assets=')
end=page.index(';',start)
refs={k:{'src':'bank/'+k+'.bin'} for k in assets if k!='sim'}
refs['sim']=assets['sim']
web=page[:start]+'const assets='+json.dumps(refs,separators=(',',':'))+page[end:]
(root/'index.html').write_bytes(web.encode('utf-8'))
