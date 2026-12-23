"""Matter Lab · Dalmatian ground | deterministic metre-scale material bake.
Run with python bake/soil.py (numpy and scipy). No downloads or photo inputs.
Each pair is (sqrt linear reflectance RGB, perceptual roughness),
(tangent normal XZ, local relief, cavity visibility). 2.048 m of earth per tile,
4 mm per texel. The limestone plate spans 3.072 m at 6 mm per texel.
"""
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

N = 512
Y, X = np.mgrid[:N, :N]
rng = np.random.default_rng(31415926)


def blur(a, s):
    return gaussian_filter(a, s, mode="wrap")


def field(s=0):
    a = rng.normal(size=X.shape)
    if s:
        a = blur(a, s)
    return (a - a.mean()) / a.std()


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return np.asarray(a) + np.asarray(t)[..., None] * (np.asarray(b) - a)


def cracks(count, warp, width):
    # Drying fronts. Displace the bisector, then break it into short fissures.
    def distort():
        return warp * (.78 * field(6) + .29 * field(1.7) + .13 * field(.4))
    coords = np.stack((X + distort(), Y + distort()), -1)
    tree = cKDTree(rng.uniform(0, N, (count, 2)), boxsize=N)
    d, idx = tree.query(coords % N, k=2)
    dist = d[..., 1] - d[..., 0]
    return np.exp(-dist / width), rng.normal(size=count)[idx[..., 0]]


def inlay(color, height, rough, litter):
    # Local stamps wrap through the border, including tips and contact shadows.
    # Lengths and heights in texels. Stones sit partly buried in the earth.
    count = 2650 if litter else 1740
    colony = field(19) + .4 * field(6)
    for i in range(count + (390 if litter else 0)):
        y, x = rng.integers(0, N, 2)
        if rng.random() < .77 and colony[y, x] < -.16:
            continue
        leaf = i >= count
        r = (3.8 + rng.random()**1.7 * 16 if leaf else
             .65 + rng.random()**5 * (6.4 if litter else 4.15))
        a = rng.random() * np.pi
        u = np.arange(-np.ceil(r + 2), np.ceil(r + 2) + 1, dtype=int)
        px, py = u[None, :], u[:, None]
        rec = ((py + y) % N, (px + x) % N)
        dx, dy = (px*np.cos(a) - py*np.sin(a)), (px*np.sin(a) + py*np.cos(a))
        if leaf:
            # Bowed pine needles, shed oak leaves and thicker fork fragments.
            broad = rng.random() < .2
            thick = rng.uniform(.13, .26) * r if broad else rng.uniform(.25, .65)
            v = dy + rng.uniform(-.19, .19) * r * (1 - (dx/r)**2)
            d = np.maximum(abs(dx) - r, abs(v) - thick * np.maximum(0, 1 - (dx/r)**2)**(.60 if broad else .16))
            tint = mix([.225, .137, .072], [.84, .65, .376], rng.random())
            tint = tint * np.where(v[..., None] < 0, .87, 1.10)
            h = .38 + .11 * np.sin(dx)
            grit = .86
        else:
            b = r * rng.uniform(.44, .97)
            d = r*((np.abs(dx/r)**2.65 + np.abs(dy/b)**2.65)**(1/2.65)-1)
            d += rng.uniform(-.19, .19) * np.minimum(abs(dx), abs(dy)) + .12*np.sin(dx*dy)
            tint = mix([.255, .226, .192], [.91, .87, .78], rng.random())
            h = np.minimum(-.73*d, r*(.34 + rng.uniform(-.14, .14)*dx/r))
            grit = .55 + rng.random()*.28
        mask = smooth(.61, -.52, d)
        color[rec] = mix(color[rec], tint, mask)
        rough[rec] += mask*(grit - rough[rec])
        height[rec] += mask * h - .18*np.exp(-np.abs(d - .44)*1.7)


def bake(index):
    rock = index == 2
    litter = index == 1
    macro, meso, small, grain = field(29), field(8), field(1.75), field(.61)
    dust = .56*macro + .36*meso + .31*small + .24*grain
    pore = smooth(.99, 2.25, field(.82) + .31*small)
    joint, plate = cracks(57 if rock else 392, 3.6 if rock else 1.6, 3.7 if rock else 1.33)
    if rock:
        seam, chips = cracks(235, 2.8, 1.96)
        vein = seam * smooth(-.21, .8, field(14)) * (1 - joint)
        joint *= smooth(-1.42, .62, field(18))
        karst = smooth(.47, 1.57, meso + .62*small + .26*grain)
        c = mix([.434, .418, .385], [.85, .809, .716], smooth(-1.55, 1.31, dust + .23*plate))
        c = mix(c, [.93, .893, .832], .69*vein)
        c *= (1 - .53*joint - .21*karst - .13*pore)[..., None]
        z = .92*plate + .51*macro + .27*meso + .18*small + .08*chips - 3.4*joint - 1.31*karst - .67*pore
        rough = .61 + .088*meso + .14*karst + .17*joint - .1*vein
    else:
        joint *= smooth(-.19, 1.2, field(15)) * (.18 if litter else 1.)
        lime = smooth(.62, 1.81, small*.36 + macro*.74 + field(3)*.32)
        c = mix([.301, .219, .148] if litter else [.426, .306, .233],
                [.676, .526, .367] if litter else [.749, .612, .461],
                smooth(-1.38, 1.36, dust + .17*plate))
        c = mix(c, [.756, .675, .565], .64*lime)
        c *= (1 - .44*joint - .19*pore)[..., None]
        z = .49*macro + .23*meso + .14*small + .24*lime - .96*joint - .41*pore
        rough = .826 - .037*small + .079*pore - .069*lime
        inlay(c, z, rough, litter)
    salt = field()
    z += .106*grain + .068*salt
    c *= (1 + .057*grain + .066*salt)[..., None]
    rough += .045*salt
    # Height gradients in physical units. Store XZ of the unit normal so its
    # unresolved variance can contribute to the roughness of coarser levels.
    def slope(axis):
        return (np.roll(z, 1, axis)-np.roll(z, -1, axis))*.5
    nx, nz = slope(1), slope(0)
    inv = 1 / np.sqrt(1 + nx*nx + nz*nz)
    valley = sum(np.maximum(0, blur(z, s)-z)/s for s in (1.4, 4.6, 12))
    ao = np.exp(-.81 * valley)
    rgba = np.dstack([c, rough])
    topo = np.dstack([.5 + .5*nx*inv, .5 + .5*nz*inv, .5 + z/(12 if rock else 8), ao])
    return np.clip(rgba, 0, 1), np.clip(topo, 0, 1)


def pack():
    layers = np.array([x for i in range(3) for x in bake(i)])
    out = bytearray()
    for n in range(9, -1, -1):
        out += np.rint(layers*255).astype(np.uint8).tobytes()
        if not n:
            break
        # Preserve reflected energy and account for subpixel normal variance.
        h = 2**(n-1)
        def avg(a):
            return a.reshape(3, h, 2, h, 2, -1).mean((2, 4))
        norm = 2*layers[1::2, ..., :2] - 1
        variance = (avg(norm**2)-avg(norm)**2).sum(-1)
        attr = avg(layers[::2]**2)
        attr[..., 3] = np.minimum(1, attr[..., 3] + .43*variance)
        layers = np.stack((np.sqrt(attr), avg(layers[1::2])), 1).reshape(6, h, h, 4)
    return out


if __name__ == "__main__":
    path = Path(__file__).resolve().parents[1] / "assets" / "soil"
    path.parent.mkdir(exist_ok=True)
    size = path.write_bytes(pack())
    print(path, size)

