"""Rebuild all derived Mlaska assets in an empty staging folder.

Run python bake-all.py --html for a complete offline build, or --check to
compare a fresh bake against an existing one. Keep vendor/, audio/ and
assets/sim.b64 from the source kit. No npm dependencies are needed.
Tested with Python 3.12.16, NumPy 2.3.5, SciPy 1.17.0, Pillow 13.0.0 and
Node.js 24.24.0 on x86-64 Linux. Numerical libraries on other platforms
can round pixels differently, so --check compares local builds only.
"""
import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time

ROOT=Path(__file__).resolve().parent
SIZES={
    'arbor':14155776,'atlas':18874368,'bed':81920,'bore':2359296,
    'boughs':22369280,'far':20971520,'foam':5941908,'focus':1048576,
    'island':18874368,'near':7077888,'puffs':524288,'rock':154368,
    'sky':491520,'soil':8388600,'rind':5592404,
}
STEPS=[
    ('materials.py',), ('bake/air.mjs',), ('bake/relief.cjs',),
    ('bake/canopy.py',), ('bake/surfaces.py',), ('bake/trees5.py',),
    ('bake/soil.py',), ('bake/rind.py',), ('bake/light.py',), ('bake/rollover.py',),
    ('bore4.py','vendor/rollover/bore.wasm','assets/bore'),
    ('bake/export.cjs',), ('bake/volume.py',),
]

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    mode=parser.add_mutually_exclusive_group()
    mode.add_argument('--check',action='store_true',help='Compare generated assets and leave the tree unchanged')
    mode.add_argument('--html',action='store_true',help='Also run build.py after replacing derived assets')
    parser.add_argument('--keep-work',action='store_true',help='Keep intermediate fields in work/ for individual bake steps')
    args=parser.parse_args()
    if args.check and args.keep_work:
        parser.error('--check cannot write intermediate files')
    if sys.byteorder!='little':
        parser.error('The field generators use little-endian buffers')
    node=shutil.which('node')
    if not node:
        parser.error('Node.js is required on PATH')
    assets=ROOT/'assets'
    if not (assets/'sim.b64').is_file():
        parser.error('Keep assets/sim.b64 from the source kit, which contains the resident frustum module')
    started=time.monotonic()
    env=dict(os.environ, PYTHONUTF8='1')
    env.pop('BAKE_ONLY',None)
    # Staging beside assets permits single-file atomic replace after all bakes succeed.
    with tempfile.TemporaryDirectory(dir=ROOT,prefix='.baking-') as tmp:
        cwd=Path(tmp)
        generated=cwd/'assets'
        generated.mkdir()
        for name in ['bake','vendor']:
            shutil.copytree(ROOT/name,cwd/name,ignore=shutil.ignore_patterns('__pycache__'))
        for name in ['materials.py','bore4.py','pines.js','scene.js']:
            shutil.copyfile(ROOT/name,cwd/name)
        for i,(filename,*argv) in enumerate(STEPS,1):
            tool=sys.executable if filename.endswith('.py') else node
            print(f'[{i}/{len(STEPS)}] {filename}',flush=True)
            subprocess.run([tool,filename,*argv],cwd=cwd,env=env,check=True)
        for name,expected in SIZES.items():
            size=(generated/name).stat().st_size
            if size!=expected:
                raise SystemExit(f'{name} produced {size} bytes, expected {expected}')
        if args.check:
            differs=[name for name in SIZES if not (assets/name).exists() or
                     (generated/name).read_bytes()!=(assets/name).read_bytes()]
            if differs:
                raise SystemExit('Different or missing assets: '+', '.join(differs))
            print('All generated assets match the local build.')
        else:
            for name in SIZES:
                os.replace(generated/name,assets/name)
            if args.keep_work:
                (ROOT/'work').mkdir(exist_ok=True)
                for item in (cwd/'work').iterdir():
                    os.replace(item,ROOT/'work'/item.name)
    if args.html:
        subprocess.run([sys.executable,'build.py'],cwd=ROOT,env=env,check=True)
    print(f'Completed {len(SIZES)} assets in {time.monotonic()-started:.1f} s')

if __name__=='__main__':
    main()
