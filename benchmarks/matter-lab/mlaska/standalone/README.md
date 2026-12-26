# Mlaska 34 · Foam born at contact

Standalone WebGPU review. Build with `python3 src/build.py` and open
Camp-Mlaska-34.html. **P** views impact; **L** views retreat. Under
**M → Foam layers → Fresh contact / carried foam**, orange is recently
born surface foam, cyan is existing film. Orange is a short-lived,
advected subset of wet foam, not an instantaneous emission rate and not
additional gas. Mode 17 remains contact drive, not gas birth.

V33's forward whitening could use old wet gas when a moving impact
signal passed over it. V34 instead routes a share of newly trapped roller
gas to a narrow wet receiving footprint. Toe and opposing-flow capture
also tag their accepted gas, and the outer shingle contact tags its own
births. The cap is shaped at the actual receiver, and this tag flows with
the liquid and drains/ages into the ordinary film. The same packet width
is retained; the high byte now carries recent contact film rather than
the v32 shingle-only birth activity. V33 strand wear is unchanged.
This is an engineering approximation, not a calibrated bubble solver.

```sh
node qa/contact34.cjs Camp-Mlaska-34.html
node qa/layers32.cjs Camp-Mlaska-34.html
node qa/arrival31.cjs Camp-Mlaska-34.html
node qa/foam-front.cjs Camp-Mlaska-34.html
node qa/lifetime33.cjs Camp-Mlaska-34.html
```

References for the separation of birth and transport: [Tethys WebGPU
implementation](https://github.com/siliconjungle/inkwell-webgpu-water/blob/main/src/lib/webgpu-water-engine.ts#L365-L379),
[Li et al. on impact and air entrainment](https://doi.org/10.1016/j.coastaleng.2026.105147),
and [Hu et al. on individual bubble histories](https://doi.org/10.1016/j.oceaneng.2026.128855).
See [v32 notes](README-32.md) for the original shingle study and [v31
notes](README-31.md) for previous controls and credits.
