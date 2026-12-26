"""Check the local impact bake and plot the tracks from two directions.

The blue background and additive droplet density are diagnostic. The render
atlas uses its own optical model and runs separately.
"""
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont


src = Path(sys.argv[1] if len(sys.argv) > 1 else 'impact.f32')
bank = np.fromfile(src, '<f4').reshape(32, 8192, 4)
xyz, radius = bank[:, :, :3], bank[:, :, 3]
assert np.isfinite(bank).all()
assert not radius[[0, -1]].any()
assert (radius >= 0).all()
assert np.abs(xyz[:, :, [0, 2]]).max() < 0.70
assert xyz[:, :, 1].min() >= 0 and xyz[:, :, 1].max() < 0.75

# This guard catches bad indexing, interpolating across the tank on birth
# or death, and interpolating between unrelated tracks when a slot recycles.
step = np.linalg.norm(np.diff(xyz, axis=0), axis=2)
assert step.max() < 0.155, f'Position jump of {step.max():.3f} m'
area = (radius ** 2).sum(axis=1)
assert np.all(area[1:-1] > 0), 'Missing frame during burst'
peak = int(area.argmax())
assert 2 <= peak <= 18 and area[-2] < .05 * area[peak]
print(f'{(radius > 0).any(axis=0).sum()} occupied tracks, '
      f'max step {step.max():.4f} m, peak coverage frame {peak}')


def font(size, bold=False):
    try:
        return ImageFont.truetype('DejaVuSans' + ('-Bold' if bold else '') + '.ttf', size)
    except OSError:
        return ImageFont.load_default()


def projected_density(drops, axis):
    px = 186 + drops[:, axis % 3] * 265
    py = 205 - drops[:, 1] * 265
    if axis == 3:
        py = 155 - drops[:, 2] * 265
    r = drops[:, 3] * 265
    density = np.zeros((209, 372), np.float32)
    for u in range(-4, 5):
        for v in range(-4, 5):
            x = px.astype(int) + u
            y = py.astype(int) + v
            kernel = np.maximum(0, 1 - ((x - px) ** 2 + (y - py) ** 2) / (0.35 + r ** 2))
            np.add.at(density, (y.clip(0, 208), x.clip(0, 371)), kernel * np.minimum(1, r / .54))
    alpha = (1 - np.exp(-density * .7))[:, :, None]
    return Image.fromarray(np.uint8([7, 32, 42] + alpha * [233, 217, 210]))


# A misplaced obstacle can leave the first profile sliding over the rock
# or leave the second stationary. Check a real trajectory statistic.
shingle = src.stem == 'spill' or (src.stem != 'impact' and xyz[:, :, 1].max() < .35)
z0 = np.median(xyz[3, radius[3] > 0, 2])
z1 = np.median(xyz[17, radius[17] > 0, 2])
if shingle:
    assert .20 <= xyz[:, :, 1].max() <= .34 and z1 > z0 + .15
else:
    assert .5 <= xyz[:, :, 1].max() <= .75 and z1 < z0 - .07
label = 'Shingle spill' if shingle else 'Rock impact'
views = [('X / Y', 0), ('Z / Y', 2)] + ([('X / Z', 3)] if shingle else [])
row_height = 494 + 222 * (len(views) - 2)
out = Image.new('RGB', (1578, row_height * 2 + 74), '#051923')
draw = ImageDraw.Draw(out)
draw.text((26, 15), 'Camp Mlaska   /   ' + label, font=font(25, True), fill='#f1f9fa')
draw.text((1548, 20), f'PARTICLE DENSITY      /      {len(views)} ORTHOGRAPHIC VIEWS      /      40 Hz',
          font=font(16), fill='#84c9cb', anchor='ra')
for k, j in enumerate([2, 4, 7, 10, 13, 17, 22, 27]):
    wet = bank[j, radius[j] > 0]
    print(f'{25*j:3d} ms    {len(wet):4d} tracks    '
          f'median height {np.median(wet[:, 1]):.3f} m    median Z {np.median(wet[:, 2]):+.3f} m')
    x, y = 26 + 384 * (k % 4), 58 + row_height * (k // 4)
    draw.text((x, y), f'{25*j:03d} ms', font=font(18, True), fill='#e6f5f8')
    draw.text((x + 372, y + 1), f'{len(wet):,} tracks', font=font(15), anchor='ra', fill='#87bac4')
    for r, (label, axis) in enumerate(views):
        top = y + 28 + r * 222
        out.paste(projected_density(wet, axis), (x, top))
        draw.text((x + 9, top + 8), label, fill='#7cb2be', font=font(13))
        draw.line((x, top + 205, x + 372, top + 205), fill='#336674')
        for dx in (54, 186, 319):
            draw.line((x + dx, top + 201, x + dx, top + 208), fill='#6096a0')
draw.text((26, out.height - 33), 'Y up   /   +Z toward shore   /   Horizontal ticks every 0.5 m   /   Density shown before shading',
          font=font(16), fill='#92c5cb')
out.save(src.with_suffix('.png'))
