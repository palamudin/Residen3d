# Matter Lab 0.3

Double-click **Start-Matter-Lab.cmd** on Windows. On other systems, run `node serve.cjs` from this folder. The server binds to the loopback interface and opens your browser. Both work offline. The standalone HTML also works in current browsers with WebAssembly SIMD. Use the local server for WebGPU.

## Pikes Peak

[Download Crash Roulette](https://github.com/palamudin/Residen3d/raw/refs/heads/main/benchmarks/matter-lab/pikes-peak/crash-roulette/Crash-Roulette.html) · **R37** is the standalone arcade game. Each wheel responds to local road relief and compaction. Press **Z** for the cockpit or **J** to set the driver’s eye position and lens. Drag the loading screen splitter to compare mud, deep snow, dry gravel and wet tarmac in the same WebGPU shot. Listen for a rising sweep when you collect a road change and a double clack for a car kit. **Q** sends the wave out from your car. **E** fits the kit. Add throttle to pull through a slide.

[Download Crash Roulette Arcade R33](https://github.com/palamudin/Residen3d/raw/refs/heads/main/benchmarks/matter-lab/pikes-peak/crash-roulette/Pikes-Peak-Residen3d-R33.html) for a dedicated race menu, top-down driving and extra grip under power. Press **T** to switch between overhead and chase, or **C** to cycle cameras. Watch mode keeps the broadcast director.

[Download Crash Roulette R32](https://github.com/palamudin/Residen3d/raw/refs/heads/main/benchmarks/matter-lab/pikes-peak/crash-roulette/Pikes-Peak-Residen3d-R32.html) to race six rivals or watch seven bots with an automatic camera director. On WebGPU, watch the old livery peel away as kits change and weather spread out from the driver who triggers it. Each kit handles dry tarmac, gravel, rain, mud, deep snow and ice differently. [Compare the kits](pikes-peak/crash-roulette/Research/Virek-R13.png) and see the [handling tests](pikes-peak/crash-roulette/RESULTS.md).

On WebGPU, tyre releases feed a continuous wake. Choose **Benchmark / Tune your rig → Wake A/B** to compare the old and grouped effects under a seven-car load.

[Download the full menu](https://github.com/palamudin/Residen3d/raw/refs/heads/main/benchmarks/matter-lab/pikes-peak/index.html) for free drive, named rooms, photo studio and benchmarking. In free drive, **Ctrl** switches the base road and **Y** changes the covering. See the [driver guide](pikes-peak/crash-roulette/), [build instructions](pikes-peak/#run-or-rebuild-r28), [mountain comparisons](pikes-peak/#mountain-comparisons) and [resident grass measurements](pikes-peak/#resident-grass).

## Halb & Halv 3D

[Download the standalone game](https://github.com/palamudin/Residen3d/raw/refs/heads/main/benchmarks/matter-lab/halb-und-halv/Halb-und-Halv-3D-v4.html) and open it locally in a WebGL 2 browser. Inspect one of eight pastries, choose your stance and saw along the blade to split it by weight. The cut exposes the same dough and filling used to weigh each piece.

Drag to position the knife and scroll to angle it. Press **V** to see through the blade, then **Space** to start cutting. See the [controls and build instructions](halb-und-halv/) and [pastry research](halb-und-halv/study/Baking.md).

## Camp Mlaska

[Camp Mlaska 12](mlaska/) brings [Ground 01](ground-01/), [aerated water](aeration/) and the Residen3d renderer together on the coast of Hvar. Open [Start-Mlaska.cmd](mlaska/Start-Mlaska.cmd) on Windows or run `node mlaska/serve.cjs`. Use `node mlaska/serve.cjs --pack` to make a single offline HTML file. Press **6** for a breaker, **L** for the bubble film, **K** for a rock wake and **I** for the wind in the distant grove. Switch between Golden hour and Passing squall. The same weather drives five FFT bands in the bay and the 200 Hz Counterflow inlet on shore.

Open **Settings → Foam view** to compare suspended air, wet froth and the drained lattice at a paused tick. Set **Air capture** to zero and resume to see how trapped air continues feeding the film. See the [measured weather cases](mlaska/qa/sea-state.json) and [foam checks](mlaska/qa/foam.json). The [motion tests](mlaska/qa/foam-motion.json) follow the foam around five stones. Touching patches form [one connected film](mlaska/qa/film-union.json). [Vegetation tests](mlaska/qa/grove-motion.json) check the wind response of anchored impostors and grass. The [fixed-camera canopy tests](mlaska/qa/NOTES.md#fixed-camera-canopy) check depth ordering and brightness as the crowns sway. The [water and grass walkthrough](mlaska/#check-the-water-and-grass) covers shoreline reflections, underwater shafts and meadow shadows.

## Dalmatian ground

[Ground 01](ground-01/) generates packed earth, pine litter, gravel and karst for Camp Mlaska. The reusable WebGPU sampler blends material projections in world space. The shadow comparison corrects the receiver depth at each filter tap to suppress stripes under oblique sunlight. The directory includes the bake, shader, upload helper and checks.

## Surface relief

[Relief 01](relief/) renders eight Ground materials directly from solver heights. Use [Start-Relief.cmd](relief/Start-Relief.cmd) or open [the standalone WebGPU lab](relief/index.html). Try the depth probe, compare a single screen triangle with the 74,490-triangle reference and [check the replay results](relief/qa/press.csv).

## Aerated water

[Water 04 and Foam 0.13](aeration/) run as separate WebGPU experiments. Open **[Start-Water.cmd](aeration/Start-Water.cmd)** for the liquid simulation or **[Start-Bubble-Bench.cmd](aeration/Start-Bubble-Bench.cmd)** for the high-count bubble study. See the [impact test and model notes](aeration/water/) for the controls and measurement units.

## Fracture lab

Pick an experiment to run it. Each one sets a material, a shape, a seed and boundary conditions. There is no stored fracture animation. Adjusting the controls repeats the experiment from its initial state and seeks back to the selected tick. The six presets share a single solver.

| Experiment | What to try |
| --- | --- |
| Deep freeze | Pin the trace, then select the 20 °C shortcut. Check both the first broken bond and the final fragment count. |
| Rock crush | Watch material detach under the press. Try zero aeration to remove internal voids. |
| Buckling | Track lateral offset in the middle of a thin alloy column with guided ends. |
| Implosion | Pin a run at tick 100, then swap the pressure inputs on the same shell. Compare mean radius. |
| Burst | Examine a ceramic shell under internal pressure. Zoom out to follow the fragments. |
| Thermal cycle | Compare the volume and damage curves as the ceramic returns to room temperature. |

Drag to orbit, right-drag or Shift-drag to pan, and scroll to zoom. **L** changes drag to light rotation. **0** resets the camera. Use **Section** for a cut through the initial geometry. Space controls playback when the viewport has focus. The arrow keys step one tick, or ten with Shift. The chart and **First break** jump to recorded states. The dashed line shows the pinned run.

**Export run** saves a ZIP with the current view and the numerical data. The archive contains the settings, camera and material table in `run.json`, snapshots of the selected tick in `cells.csv`, a failure tick for every interface in `bonds.csv`, and all 301 states in `history.csv`. The optional `reference.csv` follows the pinned experiment. A failure tick of zero means the bond survived the full run. The PNG uses the software renderer. The solver runs independently of playback speed.

## Opposing strains

Open **Event matrix** and choose **Load 68% saturation test** at the bottom. This sets the seed to 218, ambient temperature to −155 °C, aeration to 26%, water saturation to 68% and press travel to zero. A stationary press can still constrain expansion. Use **Volume** to see cells that prefer to expand in orange and cells that prefer to contract in blue. Compare **Damage** on the same frame.

At tick 300 the mean free volume change is −0.037%, with 617 cells contracting and 588 expanding beyond a 0.01% volume threshold. Two more cells fall within that tolerance. The specimen lost 3,959 of 7,132 bonds and has 47 connected pieces. The average hides the opposing changes across neighbouring cells. Free volume measures what the cells would do without constraints. The shape and the volume of the space occupied by debris are separate quantities.

The [moisture sweep](moisture.csv) uses the same 1,207 cells under 21 different water saturations. To repeat it with Node.js, run the following from this folder.

```sh
node sweep.cjs 0 10 20 30 40 50 60 61 62 63 64 65 66 67 68 69 70 80 90 92 100 > repeat.csv
```

## What the model computes

- A seeded three-dimensional Voronoi construction defines the cells, their shared area and the load-bearing bonds. Timber beams use elongated cells and fibre-dependent strength. Aeration changes local porosity and omits some interior cells. Comparing different aeration settings can change the number of cells and bonds.
- Each material has 1,025 interpolated temperature rows for free strain, stiffness, failure strain and equilibrium ice fraction. Heat diffuses across intact faces. Surface exposure, pore air, moisture and permanent pore collapse affect each cell’s free size. Linear strain components are reported separately. The free volume metric averages the cubed linear scales minus one.
- Eight substeps per tick update translation and rotation. Displacements at the bond midpoint produce opening, compression and shear. Overload accumulates damage until a bond breaks. Area-weighted damage appears in the **Damage** view. The **Stress** view shows the highest local combined failure index for the tick. Connected components include single-cell fragments.
- The shell assumes sealed ends. The pressure difference acts on the exposed wall and decays when a path of failed bonds connects the cavity to the outside. The contact model uses sphere proxies, so visible facets can overlap. The calculation omits fluid dynamics, shock waves, combustion and molecular dynamics.
- The coefficients exaggerate some responses for inspection. Temperatures label the illustrative table. Loads, times and lengths use model units. The default gravity scale is lower in the beam fixture. Treat these results as experiments in a game model. They cannot predict real failure loads, material dimensions or safety thresholds.
- A worker solves the initial value problem and sends pose snapshots. WebGPU keeps the triangles and grain field resident and streams changed poses. The CPU renderer shades only the visible sample at each pixel. The timer in **Event matrix** covers the GPU draw pass when hardware timestamps are available. Simulation, shadow preparation, uploads and presentation take additional time.

Run `node checks.cjs` for the 20 mechanics runs. Run `node studio-check/events.mjs` after installing the optional Linux test dependencies described below for the 30 comparisons of the five display modes against the SIMD renderer. The mechanics inputs live in [src/events.js](src/events.js) and [src/cells.js](src/cells.js). The integrator is in [src/mechanics.c](src/mechanics.c) and both rendering paths share [src/optics.k](src/optics.k).

## Surface studio

Select **Surface studio** to open the separate mineral and lava simulation. Return with **Fracture lab**. The two views retain their state in the current tab.


Grow a mineral slab, cut through the grains, then heat a patch of basalt and watch its surface change as it cools. The 160 × 160 × 84 lattice drives the material. A 160 × 160 film handles heat, flow and crust formation. Lighting uses a separate cache of surface interactions.

![Granite under studio lighting and molten basalt under the Ember rig](preview.jpg)

1. Pick **Basalt**, select **Heat** and drag across the top. Select **Cool** to quench a section. Use **Run** to let the film evolve or step it once.
2. Press **L** for the studio controls. Select **Light** and drag to change the key light. Press **G** to see indirect diffuse light at 3× gain.
3. Pause flow for a still. **Export maps** saves either a material ZIP, a selected channel or a lit viewport PNG up to 4,096 pixels on its long edge. Export painted edits before reloading.

## Bake maps for another renderer

Use Node.js 24 to generate the same six raw material maps offline. Run these examples from this folder. The arguments select the recipe, seed, output width and optional number of lava steps.

```sh
node bake.cjs basalt 218 1024
node bake.cjs lava 218 2048 20
node bake.cjs all 218 1024 20
```

Recipes are `granite`, `basalt`, `porphyry`, `lava` and `all`. Choose a seed from 0 through 999999 and a size of 512, 1024 or 2048. Each recipe writes its maps and a small `Material.json` manifest to `materials/<Recipe>-<seed>-<size>-s<steps>/` in this directory. Repeating a command replaces that recipe's outputs. The step count affects only lava. Use the browser ZIP for hand-painted variants and custom cooling histories.

| File | Sampling | Interpretation |
| --- | --- | --- |
| Basecolor.png | sRGB | Diffuse colour before lighting |
| Normal.png | Linear | Tangent space, +Y. Remap RGB to −1 through +1 and normalize. |
| Height.png | Linear | Multiply normalized red by 6 and subtract 3 for displacement in lattice cells. |
| Roughness.png | Linear | Red is roughness. Invert for smoothness. |
| Occlusion.png | Linear | White is unoccluded. Apply to ambient light. |
| Emission.png | sRGB | Glowing material colour. Set radiance scale in the receiving renderer. |

Use repeat addressing and generate mipmaps for distant surfaces. Normalize filtered normals before shading. Keep studio lighting out of the base colour so the receiving scene can light the material. The manifest records generation settings and surface statistics. The PNGs hold the baked state.

## Performance and scope

The WebGPU renderer keeps a 30 MiB mineral field on the device. Each of 98,304 surface samples caches 16 neighbour weights. A lamp change can reuse these weights for both diffuse bounces. Camera changes upload a 256-byte packet. Crossing to another visible side refreshes lighting. A changed thermal film adds 400 KiB and invalidates the transfer table. Static views stop submitting work after refinement.

**Cloudsurf integration target** — Reserve 0.20 ms for material work and 0.80 ms for the rest of a 1 ms GPU frame. Measure the incremental cost on the same camera path, resolution and hardware with materials enabled and disabled. This is a proposed budget. The lab timer reports an asynchronous GPU sample from the compute passes through the fullscreen resolve. CPU simulation, staging uploads and display presentation fall outside that interval. The integrated flight scene needs its own measurements.

The height-field renderer uses GGX highlights, soft shadows, two local diffuse bounces per face, filtered emission and an approximate floor reflection. The side glow extrapolates the film. The model uses illustrative coefficients and omits full-scene path tracing. Browsers without WebGPU can use the SIMD WebAssembly renderer.

## Build and check

Run the following from this folder with Node.js 24.

- `node build.cjs` bundles the UI, simulation, WebGPU shader and precompiled WebAssembly into the standalone page.
- `node build.cjs --check` verifies that the page matches the source files.
- `node build.cjs --compile` rebuilds the kernels and page with Zig 0.14.1 on PATH. Alternatively set `ZIG` to the executable. The shared numeric source is [src/studio.k](src/studio.k). [src/compile.cjs](src/compile.cjs) emits C and WGSL using the language-specific wrappers.
- `node bench.cjs` verifies cached vs full relighting and strip vs full-frame captures, measures SIMD kernel medians and writes local test fixtures.
- On Linux x64, after generating fixtures, run `npm ci --prefix studio-check` then `node studio-check/validate.mjs`. Fifteen cases compare Dawn with SwiftShader against a full SIMD recomputation. The checks cover GPU uploads, cache states and RGB mean absolute error with a 0.05 threshold on an 8-bit scale. Software Vulkan timings are only useful for validation.

The [Residen3d renderer](https://github.com/palamudin/Residen3d) supplies the staging ring and timer in [src/resident.js](src/resident.js). The [MIT notice](LICENSE-Resident.txt) is also included in the standalone page.
