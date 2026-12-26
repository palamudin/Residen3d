"""Bake the uploaded SLT1 silt loop into four 256² RGBA8 texture-array layers.

    python3 qa/silt_pack.py [opus/tpl/silt.wasm] [src/silt.bin]

The source has a gzip wrapper. Its payload is data and requires no WASM runtime.
Rebuilds need NumPy. Runtime uploads use the raw output bytes directly.
"""
import argparse
import gzip
import hashlib
import struct
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
HEADER = struct.Struct('<4s3I5f7I')
N, F, Q = 256, 32, 63
SIDE = 64
PITCH = SIDE + 2


def decode(planes):
    # Reverse the mixed x/y spatial delta in each frame independently.
    fields = planes.cumsum(-1, dtype=np.uint32).cumsum(-2, dtype=np.uint32) & 255
    if fields.max() > Q:
        raise ValueError('SLT1 delta reconstruction exceeded the quantizer range')
    return fields


def reduce(planes):
    # Box filtering is centred on the destination sample in both dimensions.
    factor = planes.shape[-1] // SIDE
    return planes.reshape(*planes.shape[:-2], SIDE, factor, SIDE, factor).mean((-3, -1))


def load(path):
    payload = gzip.decompress(path.read_bytes())
    if len(payload) != HEADER.size + F * (N * N + 2 * (N // 2)**2):
        raise ValueError('Incorrect SLT1 size')
    if payload[:HEADER.size] != HEADER.pack(
            b'SLT1', N, F, Q, 16., 16., .08, .96, 1.5, *([0] * 7)):
        raise ValueError('Unsupported SLT1 dimensions, timing or scale')
    raw = np.frombuffer(payload, dtype=np.uint8, offset=HEADER.size)
    up = reduce(decode(raw[:F*N*N].reshape(F, N, N)))
    shift = reduce(decode(raw[F*N*N:].reshape(F, 2, N//2, N//2)))
    frames = np.empty((F, SIDE, SIDE, 4), dtype=np.uint8)
    frames[..., 0] = np.rint(up * 255. / Q)
    frames[..., 1:3] = np.rint(128. + 254. * (np.moveaxis(shift, 1, -1) / Q - .5))
    frames[..., 3] = 255
    return frames


def bake(frames):
    # A 4 x 4 packing would bleed across frames at the domain boundaries.
    # Lay out nine 66² blocks per layer with a wrapped one-texel apron.
    atlas = np.zeros((4, N, N, 4), dtype=np.uint8)
    for i, frame in enumerate(frames):
        j, tile = divmod(i, 9)
        y, x = divmod(tile, 3)
        x *= PITCH
        y *= PITCH
        atlas[j, y:y+PITCH, x:x+PITCH] = np.pad(frame, ((1, 1), (1, 1), (0, 0)), mode='wrap')
    return atlas


def validate(frames, atlas):
    # Compare all four bilinear taps against direct periodic addressing.
    edge = (np.arange(PITCH) - 1) % SIDE
    for i, frame in enumerate(frames):
        layer, tile = divmod(i, 9)
        x = (tile % 3) * PITCH
        y = (tile // 3) * PITCH
        block = atlas[layer, y:y+PITCH, x:x+PITCH]
        np.testing.assert_array_equal(block, frame[edge[:, None], edge])
    # Keep these constants paired with src/silt.wgsl after quantization.
    uptake = (frames[..., 0] / 255. - .627897) * 6.076317
    if abs(uptake.mean()) > .00001 or abs(uptake.std() - 1.) > .00001:
        raise ValueError('Recalibrate siltSwirl uptake for this source')
    distance = np.abs(np.roll(uptake, -1, axis=0) - uptake).mean((1, 2))
    if distance[-1] > 1.15 * distance[:-1].mean():
        raise ValueError('SLT1 loop discontinuity')
    print(f'uptake mean {uptake.mean():.8f}, deviation {uptake.std():.8f}, '
          f'frame change {distance[:-1].mean():.5f}, wrap change {distance[-1]:.5f}')


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('source', nargs='?', type=Path, default=ROOT / 'opus/tpl/silt.wasm')
    ap.add_argument('output', nargs='?', type=Path, default=ROOT / 'src/silt.bin')
    args = ap.parse_args()
    frames = load(args.source)
    atlas = bake(frames)
    validate(frames, atlas)
    raw = atlas.tobytes()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_bytes(raw)
    print(f'{args.output.name} {len(raw)} bytes, SHA256 {hashlib.sha256(raw).hexdigest()}')


if __name__ == '__main__':
    main()
