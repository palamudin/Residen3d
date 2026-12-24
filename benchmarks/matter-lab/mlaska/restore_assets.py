"""Restore missing baked inputs from the compressed bank or portable edition."""
from pathlib import Path
import gzip, base64, json
root = Path(__file__).resolve().parent

def restore():
    sizes = {
        'arbor':14155776, 'atlas':18874368, 'bed':81920, 'bore':2359296,
        'boughs':22369280, 'far':20971520, 'foam':5941908, 'focus':1048576,
        'island':18874368, 'near':7077888, 'puffs':524288, 'rock':154368,
        'sky':491520, 'soil':8388600, 'rind':5592404
    }
    out = root / 'assets'
    missing = [name for name in sizes if not (out / name).exists()]
    if not missing:
        return
    html = root / 'Camp-Mlaska-12.1.html'
    bank=root/'bank'
    from_bank=[name for name in missing if (bank/(name+'.bin')).is_file()]
    if not html.exists() and len(from_bank)!=len(missing):
        raise SystemExit('Restore Camp-Mlaska-12.1.html from the archive or run python bake-all.py --html.')
    if len(from_bank)!=len(missing):
        with html.open(encoding='utf-8') as stream:
            for line in stream:
                if line.startswith('const assets='):
                    packed = json.loads(line.removeprefix('const assets=').strip().removesuffix(';'))
                    break
            else:
                raise RuntimeError('Missing offline asset bank')
    out.mkdir(exist_ok=True)
    for name in missing:
        data = (bank/(name+'.bin')).read_bytes() if name in from_bank else base64.b64decode(packed[name],validate=True)
        raw = gzip.decompress(data)
        if len(raw) != sizes[name]:
            raise RuntimeError('Unexpected size for '+name)
        with (out/name).open('xb') as dst:
            dst.write(raw)
    print('Recovered', len(missing), 'derived inputs from the included data.')

if __name__ == '__main__':
    restore()
