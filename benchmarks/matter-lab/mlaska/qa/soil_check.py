"""Test soil mip order, reflectance, blend seams and tilted shadow receivers.
Optional arguments: two isolated lighting renders at 1344 x 756 (04 and 05).
"""
from pathlib import Path
import sys
import numpy as np


def material():
    raw = np.fromfile(Path(__file__).resolve().parents[1] / 'assets' / 'soil', 'u1')
    cursor = 0
    for lod in range(10):
        n = 512 >> lod
        size = 6*n*n*4
        a = raw[cursor:cursor+size].reshape(6, n, n, 4).astype(float)/255
        cursor += size
        energy = np.mean(a[::2, ..., :3]**2, axis=(1, 2))
        if lod == 0:
            original = energy
            assert (energy[:, 0] > energy[:, 1]).all()
            assert (energy[:, 1] > energy[:, 2]).all()
            assert np.max(np.abs(a[1::2, ..., :2].mean((1, 2)) - .5)) < .001
            assert np.min(a[1::2, ..., 2:].std((1, 2))) > .05
        assert np.max(np.abs(energy-original)) < .0046
    assert cursor == raw.size == 8388600
    print('Material · 6 × 10 maps, reflectance and relief OK')


def seams():
    # At an edge the same two world projections must retain their weights,
    # even as the third world projection switches to an unrelated sample.
    def blend(x, y):
        upper = x+y > 1
        b, c = (1-y, 1-x) if upper else (x, y)
        weights = np.array([1-b-c, b, c])**3
        heights = np.array([.89 if upper else .21, .41, .65])
        weights *= .096+3.42*heights**2
        return weights.dot(heights)/weights.sum()
    t = np.arange(1, 1000)/1000
    error = max(abs(blend(x, 1-x+.000001)-blend(x, 1-x-.000001)) for x in t)
    assert error < .000003
    print('Triangle split · max height difference %.8f' % error)


def receiver():
    # Reconstruct four bilinear PCF taps on continuous planar receivers.
    # Tangent coordinates are measured in shadow texels, depth in metres.
    rng = np.random.default_rng(50)
    count = 16384
    theta = rng.uniform(-np.pi, np.pi, count)
    ndl = rng.uniform(.16, 1., count)
    slope = (176/3072 * np.sqrt(1-ndl**2)/ndl)[:, None] * np.stack([np.sin(theta), np.cos(theta)], 1)
    phase = rng.random((count, 2))
    old = new = 0.
    bias = .009+1.035*np.abs(slope).sum(1)
    for u, v in ((.584, .178), (.178, -.584), (-.584, -.178), (-.178, .584)):
        tap = np.array([u, v])
        frac = (phase + tap) % 1
        for corner in ((0, 0), (1, 0), (0, 1), (1, 1)):
            delta = corner-frac
            weight = np.prod(1-abs(delta), axis=1)*.25
            dz = (slope*delta).sum(1)
            old += np.mean(weight*((dz+slope@tap) < -.00025*270.))
            new += np.mean(weight*(dz < -bias))
    assert old > .02 and new == 0.
    print('PCF · %.2f%% vs %.2f%% spurious occlusion on %d planar receivers' % (100*old, 100*new, count))


def patch(file):
    from PIL import Image
    image = Image.open(file).convert('L')
    assert image.size == (1344, 756)
    roi = np.asarray(image, float)[634:746, 930:1280]
    return np.mean(np.abs(np.diff(roi, axis=0)))


if __name__ == '__main__':
    material()
    seams()
    receiver()
    if len(sys.argv) == 3:
        old, new = map(patch, sys.argv[1:])
        print('Offscreen diagnostic · average absolute vertical luma change %.3f vs %.3f' % (old, new))
        assert new < .4*old

