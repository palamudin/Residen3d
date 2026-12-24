"""Run with python qa/check-spectrum.py from the source root.
Requires Node.js 24+, NumPy and wgpu-py. No browser, npm or image files needed.
The adapter may be software. This is a precision check, not a speed test.
"""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import platform
import subprocess

import numpy as np
import wgpu

SOURCE = Path(__file__).resolve().parents[1] / "spectrum.js"
N, BANDS, LAYERS = 128, 5, 10
CARDS = [(2.75, 6.8), (0.75, 3.3), (5., 10.2), (7.5, 13.), (4., 17.5), (10., 20.)]
SHAPE = (LAYERS, N, N, 4)
NODE = """
const fs = require('node:fs'), vm = require('node:vm')
const source = fs.readFileSync(process.argv[1], 'utf8')
const {code,bank,scalar} = vm.runInThisContext(source +
  '\\n;({code:oceanKernel,bank:spectrumBank(),scalar:spectrumPixels})')
const binary = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64')
const cases = JSON.parse(process.argv[2])
process.stdout.write(JSON.stringify({version:process.version, code, seeds:binary(bank),
     expected:cases.map(([t,wind]) => binary(scalar(t,wind)))}))
"""


def numpy_surface(seeds, t, wind):
    """Compute every component separately in double precision without complex packing."""
    speeds = [1.1, 6.8, 13., 20.]
    n = np.clip(np.searchsorted(speeds, wind)-1, 0, len(speeds)-2)
    alpha = np.clip((wind - speeds[n])/(speeds[n+1] - speeds[n]), 0., 1.)
    s = seeds[n]*(1-alpha) + seeds[n+1]*alpha
    dk = (2*np.pi / np.array([600., 85., 12., 2.1, .37]))[:, None, None]
    k = np.fft.fftfreq(N, 1/N)
    kx, kz = dk*k, dk*k[:, None]
    r = np.hypot(kx, kz)
    omega = np.sqrt((9.81*r + 7.28e-5*r**3) * np.tanh(np.minimum(20., 4*r)))
    z = np.exp(-1j*omega*t)
    u = np.clip((omega-131.947)/(188.496-131.947), 0., 1.)
    h = ((s[..., 0] + 1j*s[..., 1])*z + (s[..., 2] + 1j*s[..., 3])*z.conj()) * (1-u*u*(3-2*u))
    # Reference each field directly without the implementation's complex packing.
    def real_fields(zs):
        return np.stack([np.fft.ifft2(x, norm="forward").real for x in zs], axis=-1)
    slopes = real_fields([h, 1j*kx*h, 1j*kz*h, r*h])
    cap = 7.28e-5*r*r
    chop = 1.15*(9.81-cap)/(9.81+cap)
    # Compare the shoreline layers and two close-range layers independently.
    # The two 12 m orbits share seeds and differ only in their passbands.
    layers = [0, 1, 2, 2, 3]
    r, h, chop, kx, kz = (a[layers] for a in (r, h, chop, kx, kz))
    lo = np.array([4.333333] * 3 + [17., 32.])[:, None, None]
    hi = np.array([7.666667] * 3 + [26., 43.])[:, None, None]
    db = np.clip((r-lo)/(hi-lo), 0., 1.)
    eta = h*(1.-db*db*(3.-2.*db))
    horizontal = chop * eta / np.maximum(1.e-6, r)
    orbit = real_fields([eta, 1j*kx*horizontal, 1j*kz*horizontal, r*chop*eta])
    return np.concatenate([slopes,orbit],axis=0)


def compute(device, code, binary_seeds, cards=CARDS):
    shader = device.create_shader_module(code=code)
    u, t = wgpu.BufferUsage, wgpu.TextureUsage
    tex = device.create_texture(size=(N, N, LAYERS), format='rgba16float',
                                usage=t.COPY_SRC | t.STORAGE_BINDING)
    params = device.create_buffer(size=16, usage=u.UNIFORM | u.COPY_DST)
    bank = device.create_buffer_with_data(data=binary_seeds, usage=u.STORAGE)
    temp = device.create_buffer(size=LAYERS*N*N*16, usage=u.STORAGE)
    angles = np.arange(N//2) * 2*np.pi/N
    roots = device.create_buffer_with_data(data=np.stack([np.cos(angles), np.sin(angles)],
                                                        axis=1).astype('f'), usage=u.STORAGE)
    resources = [dict(buffer=params), dict(buffer=bank), dict(buffer=temp),
                 tex.create_view(dimension='2d-array'), dict(buffer=roots)]
    stages = []
    for entry, ids in [('rows', [0, 1, 2, 4]), ('columns', [2, 3, 4])]:
        pipe = device.create_compute_pipeline(layout='auto',
                compute=dict(module=shader, entry_point=entry))
        group = device.create_bind_group(layout=pipe.get_bind_group_layout(0),
                entries=[dict(binding=i, resource=resources[i]) for i in ids])
        stages.append((pipe, group))
    for clock, wind in cards:
        device.queue.write_buffer(params, 0, np.array([clock, wind, 0, 0], np.float32))
        enc = device.create_command_encoder()
        gpu = enc.begin_compute_pass()
        for pipe, group in stages:
            gpu.set_pipeline(pipe)
            gpu.set_bind_group(0, group)
            gpu.dispatch_workgroups(N, LAYERS)
        gpu.end()
        device.queue.submit([enc.finish()])
        pixels = device.queue.read_texture(dict(texture=tex),
                 dict(bytes_per_row=N*8, rows_per_image=N), (N, N, LAYERS))
        yield np.frombuffer(pixels, '<f2').astype(float).reshape(SHAPE)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, help='Optional JSON output path')
    options = parser.parse_args()
    js = json.loads(subprocess.check_output(
        ['node', '-e', NODE, str(SOURCE), json.dumps(CARDS)]))
    binary = base64.b64decode(js['seeds'])
    seeds = np.frombuffer(binary, '<f4').reshape((4, BANDS, N, N, 4)).astype(float)
    adapter = wgpu.gpu.request_adapter_sync()
    device = adapter.request_device_sync()
    report = {
        "check": "Counterflow spectral transform with shared seed bank",
        "versions": dict(python=platform.python_version(), numpy=np.__version__,
                         wgpu=wgpu.__version__, node=js['version']),
        "spectrum_js_sha256": hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
        "adapter": {k: str(adapter.info.get(k)) for k in ('device', 'backend_type', 'adapter_type')},
        "slope_components": ["height", "slope_x", "slope_z", "compression"],
        "orbit_components": ["filtered_height", "displacement_x", "displacement_z", "filtered_compression"],
        "orbital_periods_m": [600, 85, 12, 12, 2.1],
        "layers_m": [600, 85, 12, 2.1, .37],
        "limits": {"max_absolute": .002, "worst_relative_rms_per_layer_channel": .006},
        "cases": [],
    }
    for i, gpu in enumerate(compute(device, js['code'], binary)):
        clock, wind = CARDS[i]
        js_ref = np.frombuffer(base64.b64decode(js['expected'][i]), '<f2').astype(float).reshape(SHAPE)
        ref = numpy_surface(seeds, clock, wind)
        normalization = np.sqrt(np.mean(ref**2, axis=(1, 2)))
        if not np.isfinite(gpu).all() or not np.isfinite(ref).all() or np.any(normalization < 1e-10):
            raise ValueError("Empty or non-finite output")
        max_cpu = float(np.max(np.abs(gpu-js_ref)))
        max_np = float(np.max(np.abs(gpu-ref)))
        relative = float(np.max(np.sqrt(np.mean((gpu-ref)**2, axis=(1, 2))) / normalization))
        ok = (max(max_cpu, max_np) <= report['limits']['max_absolute'] and
              relative <= report['limits']['worst_relative_rms_per_layer_channel'])
        report["cases"].append(dict(seconds=clock, wind_m_s=wind, channel_values=int(gpu.size),
                               max_abs_vs_scalar_fp16=max_cpu, max_abs_vs_numpy_fp64=max_np,
                               worst_relative_rms_layer_channel=relative, passed=ok))
    report['passed'] = len(report['cases']) == len(CARDS) and all(c['passed'] for c in report['cases'])
    text = json.dumps(report, indent=2, allow_nan=False)
    if options.output:
        options.output.write_text(text + '\n', encoding='utf-8')
    print(text)
    if not report['passed']:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
