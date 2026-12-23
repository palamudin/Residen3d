"""Assemble the self-contained distribution. Python 3.9 or later, no dependencies."""
from pathlib import Path
import gzip, base64, json
root = Path(__file__).resolve().parent
src = root/'source'
def text(name):
    return (src/name).read_text(encoding='utf-8')
def encode(data):
    return base64.b64encode(data).decode('ascii')
def asset(name):
    b=(src/name).read_bytes()
    if name.endswith('.b64'):
        b=base64.b64decode(b)
    return encode(gzip.compress(b,compresslevel=6,mtime=0))
assets={k:asset(n) for k,n in [('sim','sim.b64'),('trees','trees.rgba'),('pavement','pavement'),('sky','sky'),('puffs','puffs')]}
shader=text('main.wgsl').replace('// WAKE',text('wake.wgsl')).replace('// ATMOSPHERE',text('clouds.wgsl')).replace('// GRADE',text('grade.wgsl'))
css=text('hud.css')
for key,name in [('H','h.woff2'),('B','b.woff2'),('POSTER','pass.jpg')]:
    css=css.replace('%%'+key+'%%',encode((src/name).read_bytes()))
scripts=['route','dem','table','world','car','skin','frame','structure','physics','pilot','audio','frustum','memory','relief','renderer','lite','game']
js='const packed='+json.dumps(assets)+';\nconst shader='+json.dumps(shader)+';\nconst liteURL="data:image/png;base64,'+encode((src/'lite-car.png').read_bytes())+'";\n'
worker='const terrainWorker=true;\n'+';\n'.join(text(s+'.js') for s in ['route','dem','table','world'])
worker+="\nonmessage=()=>{const w=worldData(),buffers=[];for(let a of Object.values(w))for(let m of a){buffers.push(m.buf.buffer);if(m.ind)buffers.push(m.ind.buffer)}postMessage(w,buffers)}"
js+='const worldWorkerSource='+json.dumps(worker,ensure_ascii=False)+';\n'
js+=';\n'.join(text(s+'.js') for s in scripts)
assert '</script' not in js.lower()
notice='\n\n'.join(p.read_text(encoding='utf-8') for p in sorted(root.glob('*.txt')))
out=text('shell.html').replace('%%CSS%%',css).replace('%%CODE%%',js).replace('%%NOTICES%%',notice.replace('-->', '-- >'))
(root/'dist').mkdir(exist_ok=True)
path=root/'dist/index.html'
path.write_bytes(out.encode('utf-8'))
print('Wrote',path.name,path.stat().st_size,'bytes')

