"""Build the current standalone games, or use --legacy or --full for Surface Shift 17."""
from pathlib import Path
import argparse, base64, gzip, hashlib, json, re, struct

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--full', action='store_true', help='Include the precomputed road textures and original body stream')
parser.add_argument('--legacy', action='store_true', help='Build Surface Shift 17 instead of Crash Roulette')
parser.add_argument('--check', action='store_true', help='Verify current Sport 07 payload or archived R37 when requested')
parser.add_argument('--archived-r37', action='store_true', help='Build archived R37 rather than the current Sport 07')
args = parser.parse_args()
if args.check and (args.full or args.legacy):
    parser.error('--check applies only to the current release')
compact = not args.full
root = Path(__file__).resolve().parent
if not (args.legacy or args.full or args.archived_r37):
    import subprocess, sys
    command = [sys.executable, str(root/'sport07-payload'/'assemble.py'), '--output', str(root/'dist')]
    if args.check: command.append('--check')
    subprocess.run(command, check=True)
    sys.exit(0)
if not (args.legacy or args.full):
    import shutil, subprocess, sys, tempfile
    kit = root/'crash-roulette'
    hashes = {name: digest for digest, name in
              (line.split() for line in (kit/'SHA256.txt').read_text('utf-8').splitlines())}
    with tempfile.TemporaryDirectory() as work:
        src_copy = Path(work)/'Source'
        shutil.copytree(kit/'Source', src_copy, ignore=shutil.ignore_patterns('__pycache__', 'debug.js', 'debug33.js', 'debug34.js', 'debug35.js', 'debug36.js', 'debug37.js', 'Crash-Roulette.html', 'Pikes-Peak-Residen3d*.html'))
        subprocess.run([sys.executable, '-B', '-X', 'utf8', 'mp/assemble.py'], cwd=src_copy, check=True)
        pages = {}
        for name, target in [('Pikes-Peak-Residen3d.html', 'index.html'),
                             ('Pikes-Peak-Residen3d-R32.html', 'Pikes-Peak-Residen3d-R32.html'),
                             ('Pikes-Peak-Residen3d-R33.html', 'Pikes-Peak-Residen3d-R33.html'),
                             ('Crash-Roulette.html', 'Crash-Roulette.html')]:
            page = (src_copy/'mp'/name).read_bytes().replace(b'\r\n', b'\n')
            digest = hashlib.sha256(page).hexdigest()
            print(target, len(page), 'bytes', digest)
            if len(page) >= 10_000_000:
                raise SystemExit(f'{name} exceeds the browser size limit')
            if args.check and hashes[name] != digest:
                raise SystemExit(f'{name} differs from the published release')
            pages[target] = page
    (root/'dist').mkdir(exist_ok=True)
    for target, page in pages.items():
        (root/'dist'/target).write_bytes(page)
    sys.exit(0)

src = root/'source'

def text(name):
    return (src/name).read_text(encoding='utf-8')

def encode(data):
    return base64.b64encode(data).decode('ascii')

def compress(data):
    return encode(gzip.compress(data,compresslevel=6,mtime=0))

def asset(name):
    b=(src/name).read_bytes()
    if name.endswith('.b64'):
        b=base64.b64decode(b)
    return compress(b)

def group_car(model):
    """Lossless byte transposition of the HT15 body and sparse skin weights."""
    steps=(8,6,3,5,10)
    stripes=[bytearray() for _ in steps]
    sizes=bytearray()
    i=0
    while i<len(model):
        mesh,points,vertices,faces=struct.unpack_from('<HHHH',model,i)
        start=i+8+6*points
        pos=start
        if mesh not in (338,340,359,361):
            for _ in range(points):
                total=0
                while total<4095:
                    total+=(model[pos+1]>>4)|(model[pos+2]<<4)
                    pos+=3
                assert total==4095
        lengths=(8,6*points,pos-start,5*vertices,10*faces)
        sizes.extend(struct.pack('<5I',*lengths))
        for stripe,n in zip(stripes,lengths):
            stripe.extend(model[i:i+n])
            i+=n
    assert i==len(model)
    data=bytearray(struct.pack('<I',len(sizes)//20))+sizes
    for stripe,step in zip(stripes,steps):
        for column in range(step):
            data.extend(stripe[column::step])
    return compress(data)

assets={k:asset(n) for k,n in [('sim','sim.b64'),('trees','trees.rgba'),('sky','sky'),('puffs','puffs')]}
car=text('car.js')
boot=''
if compact:
    raw=re.search(r'const packed = atob\("([a-zA-Z0-9+/=]+)"\);',car)
    assert raw and 'return packed.charCodeAt(cursor++);' in car
    assets['car']=group_car(base64.b64decode(raw.group(1),validate=True))
    car=car[:raw.start()]+'const packed = driveCarBytes;'+car[raw.end():]
    car=car.replace('return packed.charCodeAt(cursor++);','return packed[cursor++];')
    generator,sep,_=text('aggregate.cjs').partition('// Node-only entry point')
    assert sep and 'prepareDriveAssets(' in text('game.js')
    key=hashlib.sha256(generator.encode()).hexdigest()
    boot=generator+text('compact.js').replace('%%ROAD_KEY%%',key)
else:
    assets['pavement']=asset('pavement')

shader=(text('main.wgsl')+'\n'+text('pines.wgsl')+'\n'+text('impostors.wgsl')+'\n'+text('bounce.wgsl')+'\n'+text('instruments.wgsl')+'\n'+text('reflections.wgsl')+'\n'+text('aa.wgsl')+'\n'+text('meadow.wgsl')).replace('// WAKE',text('wake.wgsl')).replace('// ATMOSPHERE',text('clouds.wgsl')).replace('// GRADE',text('grade.wgsl'))
css=text('hud.css')+'\n'+text('menu.css')+'\n'+text('telemetry.css')
for key,name in [('H','h.woff2'),('B','b.woff2'),('POSTER','pass.jpg')]:
    css=css.replace('%%'+key+'%%',encode((src/name).read_bytes()))
scripts=['route','dem','table','world','car','trim','skin','frame','structure','physics','pilot','roadend','overview','audio','frustum','memory','relief','sun-cache','pines','impostors','bounce','renderer','lite-cockpit','lite','telemetry','game']
if (src/'pacing.js').exists():
    scripts.insert(scripts.index('renderer'),'pacing')
js='const packed='+json.dumps(assets)+';\nconst shader='+json.dumps(shader)+';\nconst liteURL="data:image/png;base64,'+encode((src/'lite-car.png').read_bytes())+'";\n'
worker='const terrainWorker=true;\n'+';\n'.join(text(s+'.js') for s in ['route','dem','table','world'])
worker+="\nonmessage=()=>{const w=worldData(true),buffers=[];for(let a of Object.values(w))for(let m of a){buffers.push(m.buf.buffer);if(m.ind)buffers.push(m.ind.buffer)}postMessage(w,buffers)}"
js+='const worldWorkerSource='+json.dumps(worker,ensure_ascii=False)+';\n'
js+=boot+';\n'.join(car if s=='car' else text(s+'.js') for s in scripts)
assert '</script' not in js.lower()
notice='\n\n'.join(p.read_text(encoding='utf-8') for p in sorted(root.glob('*.txt')))
out=text('shell.html').replace('%%CSS%%',css).replace('%%CODE%%',js).replace('%%NOTICES%%',notice.replace('-->', '-- >'))
blob=out.encode('utf-8')
if compact and len(blob)>=10_000_000:
    raise SystemExit(f'Browser build exceeds the 10 MB limit ({len(blob):,} bytes)')
(root/'dist').mkdir(exist_ok=True)
path=root/'dist/index.html'
path.write_bytes(blob)
print('Wrote',path.name,len(blob),'bytes', '(compact)' if compact else '(full)')
