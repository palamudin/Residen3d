# Matter Lab Water 04

The flume carries a gas inventory through the existing 3D water simulation. Choose **Impact** for a drop, **Breaker** for shoreline flow, or **Still water** for a quiet pool. Controls work on a local WebGPU device. Run **Start-Wide-Flume.cmd** in this folder or run `node serve.cjs`.

## Reproduce the delayed foam test

1. Let the initial impact reach step 75. Keep the default settings until it pauses. Record **Copy stats**.
2. Compare **Water · SDF**, **Aeration**, **Bubble mix** and **Surface foam**. The first shows the lit surface. Aeration integrates submerged gas on the first connected light path. Cyan and amber distinguish fine and coarse gas in Bubble mix. Mint and white show increasingly thick surface gas in Surface foam. The **Show foam cells** switch controls the surface layer only.
3. Select **Pulse without new air · 35 steps**. This disables entrainment, applies a brief downward push to the water at the camera target and pauses again. Inspect the same quantities. New foam can appear as already trapped gas reaches the free surface.
4. **Impact** or **Breaker** restores a zeroed entrainment slider to 1. Other experiments keep its value. To try an unforced decay set entrainment to zero and press **Play** without a pulse.

Use **Stir water** and drag for a moving downward push where the mouse ray meets the still-water plane. It is an approximate picking plane. Pulse and stir apply momentum to water only, with a smooth footprint of a few grid cells. Very shallow banks can be out of reach. Right-drag pans, drag orbits, the wheel zooms and P pauses. The period key advances one step. Some controls are disabled for the dry plate and zero-gravity tests. Legacy sheet replay has no 3D air field.

## Model and units

The liquid is the MLS-MPM solver with the original bulk, shoreline film and spray inventory. Four nonnegative gas fields store ambient-equivalent gas volume per grid volume. Their sum is independent of the water ledger. Each tick uses the existing grid velocity and liquid fill, including free surfaces inside the flume. No foam texture is seeded.

- **Capture.** The symmetric part of the local velocity gradient and the strongest closing velocity estimate agitation. A free-surface mask suppresses production in buried water, isolated unsupported cells and at solid boundaries. The source is weighted by grid-scale Weber and Froude numbers and limited by available room. A uniform boost drops out of the velocity differences.
- **Transport.** A bounded first-order donor-cell scheme transports four volumes with the water. It wraps across the width and closes the two ends. Slip adds 0.045 and 0.205 m/s vertically to the fine and coarse class at the default rise setting. These speeds and the two representative diameters of 0.35 and 1.8 mm are modelling choices. They do not define a universal upper limit on a water bubble.
- **Breakup.** A scale-adjusted Weber estimate converts stressed coarse bubbles to fine gas while preserving gas volume. Near the interface, suspended gas supplies wet foam. Draining transfers gas to an older film population. Burial can put foam back into suspension. Released gas includes decay, rupture and gas left behind when the water retreats. The half-life slider for foam applies to the drained class at low agitation.
- **Optics.** The signed water surface and gas fields share a GPU staging buffer. The renderer caches the two volumes across camera changes. It samples a short normal stencil for film thickness and integrates submerged bubble cross section along a refracted ray. At close range it reconstructs bubbles statistically and uses signed distances to weighted cell borders. Nominal surface spacing is 0.85 mm. Wetness changes cell roundness and film appearance. Iridescence remains adjustable. Distant views use averaged scattering.
- **Accounting.** GPU reductions return 32 bytes of gas totals per sampled frame. The balance is cumulative generation minus cumulative losses minus the four current stocks. Surfacing, fragmentation, drainage and re-entry are internal transfers. The water check still counts liquid only. The air/water ratio excludes foam. Exported airField rows contain indices and volume per grid volume. Multiply by the cubed pitch in metres and by 1,000,000 to obtain mL. The exported concentration is dimensionless.

The gas model is one-way. Gas follows the water, and its displacement and drag do not feed back into the liquid momentum solve. Film geometry and bubble positions are optical reconstructions. First-order transport can broaden a plume. Local turbulence, coalescence, dissolution and water chemistry are not fully resolved. Gas volumes are predictions of the chosen closures and have not been calibrated to a measured tank. The input water scale matters when comparing resolutions.

## References and checks

The use of separate impact and fragmentation processes is informed by Deane & Stokes, [Scale dependence of bubble creation mechanisms in breaking waves](https://doi.org/10.1038/nature00967). Rise rates vary with the interface condition and size, as discussed by [the bubble contamination study](https://www.sciencedirect.com/science/article/abs/pii/S0009250904004919). The coefficients in this prototype are adjustable. The cited studies do not validate this numerical implementation.

See `checks/` for the measured solver outputs and images rendered on a software Vulkan device. The small test uses synthetic velocities and fills. The full impact test uses the actual solver. Pipeline validation alone supplies no physical results. The long breaker preset was checked for command validity and remains a hardware run for the local machine.

Rebuild from this folder with Python 3.10+ and the sibling `../src/cells.wgsl`. Use Node.js with Dawn for optional checks. The following commands use a POSIX shell for the Vulkan test.

```sh
python -B src/build.py
npm install --no-save webgpu@0.6.2
node tests/app-check.mjs
node tests/air-check.mjs
DAWN_BACKEND=vulkan FOAM_PIXELS=1 FOAM_CAPTURE=impact node tests/app-check.mjs
```

Based on Matter Lab Wide Water 03 and Foam 0.12. See LICENSE-Resident.txt.
