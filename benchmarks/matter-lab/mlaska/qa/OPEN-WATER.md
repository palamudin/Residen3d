# Mlaska 14 · Offshore crests and whitecaps

Use **N** to look across a crest and **O** to look down at the same patch. Start with Broken cumulus at 6.8 m/s. Set Wind to 13 m/s without changing cloud cover or rain. Look for a narrow crest with clear gaps between its white sections. Press Space as one forms, change views and check that the remaining bubbles stay with the water. Resume, turn Air capture down and watch the fresh caps drain. The beach solver and its rollover model are unchanged.

## Why the old bay stayed smooth

In Mlaska 13 a representative close view at (4.2, 0.48, −18.4) had cells roughly 30 by 83 cm. The geometry filter cut off by 7.67 radians per metre, so wavelengths below 82 cm could affect shading while contributing no geometric crest. A separate issue prevented offshore foam from appearing in moderate wind. At 6.8 m/s, even the maximum of the previous wind term multiplied by 0.87 was below the 0.008 drawing threshold.

## What shapes the wave

The FFT reconstructs the height and horizontal orbital displacement from the same five directional spectra. For a material coordinate q the horizontal point is X(q) = q + D(q). When neighbouring samples approach one another, a given vertical difference occupies less horizontal distance. The face steepens and the other side of the wave opens up. Two intersecting wave trains can concentrate the squeeze in a small part of a long ridge.

- Two extra inverse transforms reconstruct the 12 m and 2.1 m bands for nearby geometry. The high-detail 12 m reconstruction replaces the filtered version as it fades in. The shortest admitted geometric wavelength approaches 14.6 cm at the filter cutoff. Shorter optical waves remain in the slope field. The ten layers use the same two GPU dispatches.
- The renderer refines existing cells and stitches neighbouring edges. It preserves the cutout for the 200 Hz beach. Close-range tests measured a median 4.62 cm spacing inside 3.5 m. Short displacements fade with range and near the strip boundary.
- The shader transports the gradient from the material chart using the inverse transpose of the local horizontal map. It blends the correction down for nearly singular projections. Optical shading still uses filtered short waves and a tuned transmission response.
- This is a nonlinear displacement of a spectral sea. The offshore model does not solve overturning sheets or transfer energy among Fourier modes through a nonlinear fluid solver.

## Which tips whiten

The 768 × 768 simulation covers 96 m of the bay on each axis in material space. Its 12.5 cm cells retain history through camera movement and resolution changes. The physical support spans x from −48 to 48 and z from −88 to 8. Approaching the boundary, the shader blends to instantaneous distant caps. The atlas uses representative depth and masks the result against the local water column during drawing. It cannot model an obstacle wake by itself.

1. Sample the two horizontal displacements and height in the same moving wave field as the geometry. Evaluate the centred differences of D. The two eigenvalues of −sym(∇D) give the principal contractions. A secondary squeeze reinforces a tip. Lateral extension reduces the response.
2. The source score uses 0.69 times major contraction, 0.23 times minor contraction and 0.31 times spectral convergence. Apply a smooth threshold from 0.286 to 0.455, then check for upward convexity using the negative height Laplacian and favour rising compression. Wind and Air capture control entrainment. These coefficients are calibrated for this spectrum, filter and spacing. They are a visual breaking proxy.
3. Backtrace the film in material coordinates. The orbital motion is already in X(q). Relative transport adds wind drift, a cross-current and a local deformation term. The fresh population relaxes exponentially at 4.7 per second and transfers a share to the residual film. The residual half-life is 0.305 times the beach half-life control. Fresh and drained fractions share a coverage budget of one.
4. Render fresh clusters, perforated strands and underwater scattering separately. Pore noise modulates existing material. It cannot create a whitecap on its own. The shader samples the current chart to narrow the bright part towards a ridge. Subcell bubbles are procedural.
5. The FFT, source, film and water draw use the same simulation time. Two history textures alternate. Still frames leave history untouched. Startup, rewinds and gaps above half a second seed one 150 ms source estimate.

## Checks

At 4.5 m uniform depth the following paired probes use the same spectra, seeds and positions. Height is four standard deviations. The slope is the 99th percentile of physical gradient magnitude. The comparison is between the original displacement and the full close-range map, before distance fading.

| Wind | Height before → after | Slope before → after | Peak compression, p99 before → after |
|---|---|---|---|
| 3.3 m/s | 7.67 → 8.11 cm | 0.0568 → 0.1383 | 0.0533 → 0.2354 |
| 6.8 m/s | 19.61 → 19.86 cm | 0.1241 → 0.2125 | 0.1157 → 0.3334 |
| 13 m/s | 55.20 → 55.33 cm | 0.2234 → 0.3470 | 0.2028 → 0.4402 |

The dry and rain probes sampled 122,880 and 983,040 positions respectively. Zero sampled horizontal Jacobian determinants reached zero or became negative. The lowest value in the storm run was 0.103. Finite sampling leaves the possibility of folds elsewhere.

The film test runs a 24 m crop with the production cell spacing. After four seconds the source is switched off for one second. These are spatial means of simulated fractions before shading. They measure model response and do not estimate photographed whitecap coverage.

| Wind | Fresh at 4 s, 60 steps/s | Fresh at 4 s, 120 steps/s | Drained at 4 s, 120 steps/s | Fresh at 5 s, 120 steps/s | Drained at 5 s, 120 steps/s |
|---|---:|---:|---:|---:|---:|
| 1.1 m/s | 0 | 0 | 0 | 0 | 0 |
| 6.8 m/s | 0.82% | 0.76% | 2.78% | 0.007% | 1.83% |
| 13 m/s | 2.46% | 2.30% | 9.31% | 0.021% | 5.91% |

The 60 and 120 step results differ slightly. The backtrace, rising gate and source sampling depend on the step size. The regression tests check that the rough case entrains more air, the calm case stays clear and the film persists after the source stops.

Use Node 24 with the webgpu package for the GPU checks. Set DAWN_BACKEND=opengl for a compatible software stack. To compare time steps, run the whitecap test with the HZ environment variable set to 60 and then 120.

- `node qa/crest.cjs` and `node qa/crest.cjs --storm` measure geometry.
- `node qa/whitecaps.cjs` measures the two film populations.
- `node qa/sea-grid.cjs` checks topology, worker parity, stale replies and fallback.
- `node qa/boot-pool.cjs` checks every bank and all wind coefficients against serial data.
- `node qa/validate.mjs` and `node qa/validate.mjs wall` validate GPU commands, camera switches, clock pairing and paused history on Dawn's null backend.

The reference cutouts use 960 × 540 direct colour readback from Dawn with software OpenGL, single sampling and the compatibility interpolation path. Both builds use Broken cumulus, the same camera poses and wave phases, and wind of 6.8 or 13 m/s. The new film had 60 preceding steps of 1/30 s. The overhead shot follows the low shot by one draw. These are inspection renders. Hardware frame time at 2560 × 1440 remains unmeasured.

## CPU and GPU cost

The browser queues 15 compressed banks and four independent spectrum jobs. It reserves capacity for the main thread, scene builder and water solver and uses up to the remaining reported logical CPU count, capped at 19 jobs. Startup workers stop when the queue drains. A separate worker predicts the next camera cell, builds the connected grid and transfers its changed buffers. The renderer accepts matching results only. First views, hard camera cuts and missed predictions can rebuild synchronously. The CPU solver preserves its ordered 5 ms steps. The GPU owns the FFT and both offshore passes.

The persistent GPU cost includes three 768² RGBA16F targets (13.5 MiB), two extra FFT slices and scratch (0.75 MiB), plus the preallocated adaptive grid. The frame report includes startup workers, refined cells, added vertices and separate GPU samples for orbitMap and capStep. The water timer covers the draw. Use total GPU and frame p95, actual display speed, skipped submissions and render size for the 8.33 ms decision.

## Research and December source review

- [Tessendorf, Simulating Ocean Water](https://people.computing.clemson.edu/~jtessen/reports/papers_files/coursenotes2002.pdf) and [Nouguier et al., Choppy wave model](https://doi.org/10.1029/2008JC004984) motivate horizontal displacement. [Three-dimensional wave breaking](https://pmc.ncbi.nlm.nih.gov/articles/PMC11410657/) explains why directional spreading and crossing geometry matter. Its tank results do not supply a universal game threshold.
- [Whitecap Phenomenology for Ocean Surface Simulation](https://people.computing.clemson.edu/~jtessen/gilligan/html/whitecap_fraction.pdf) relates crest concentration to minimum stretch and accumulated whitecap coverage. [Dupuy and Bruneton](https://liris.cnrs.fr/Documents/Liris-5812.pdf) address filtering of unresolved whitecaps. [Air–sea exchange review](https://link.springer.com/chapter/10.1007/978-3-642-25643-1_2) distinguishes microscale breaking without air capture from visible whitecaps.
- [World of Warships graphics update](https://worldofwarships.eu/en/news/general-news/graphics-update-review/) describes FFT waves and dynamic foam. [Kryachko's earlier GDC presentation, page 85](https://media.gdcvault.com/gdc2018/presentations/Kryachko_Yury_SeaUpToHorizon.pdf#page=85) distinguishes surface and submerged effects. [Rare's Sea of Thieves talk](https://history.siggraph.org/wp-content/uploads/2022/09/2018-Talks-Ang_The-Technical-Art-of-Sea-of-Thieves.pdf) covers crest lighting and dispersed foam. These are design references. Mlaska uses its own implementation.
- The December 2026 GitHub review covered ocean, sea, foam, breaking, river, creek and flow projects. A December push may concern older work. [NVIDIA's WaveWorks announcement](https://developer.nvidia.com/blog/whats-new-for-game-developers-directx-shader-model-6-10-and-rtx-mega-geometry) and the [integration guide](https://github.com/NVIDIA-RTX/WaveWorks/blob/main/Doc/Integration.md) separate wind cascades from local disturbances. See the [foam injection](https://github.com/NVIDIA-RTX/WaveWorks-Library/blob/main/Source/Shaders/WindWaves_InjectAndBlurFoam.cs.hlsl) and [gradient and retention](https://github.com/NVIDIA-RTX/WaveWorks-Library/blob/main/Source/Shaders/WindWaves_BlurFoamAndCalculateGradientsAndMoments.cs.hlsl) passes. Their deformation scale differs from Mlaska's.
- [Ocean Simulator](https://github.com/kammerjager7777/ocean-simulator/blob/6dfac56a0edcff36bfc467ca7301fdd9993c1d0a/src/physics/gpuSurface.js#L660-L774) was especially useful for the rising-fold test. [Bevy FFT ocean](https://github.com/0xR9X/bevy_fft_ocean/blob/4ddf44c483d0591c6088493a084c7b63dc9bb8d9/src/spectrum.wesl#L101-L117) and [Sea State](https://github.com/dstewart3919/sea-state-ocean/blob/main/index.html#L2578-L2596) informed the geometry and spectral diagnostics. [WateryJS](https://github.com/maxliebscher/WateryJS/blob/main/docs/rendering.md#foam-in-a-creek) offers a useful distinction between obstacle sources and downstream transport. [H2O](https://github.com/t9t9/H2O) and [Directed Ocean](https://github.com/SamG-Coder/directed-ocean) were additional comparison points.
