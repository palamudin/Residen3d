# Cloudsurf and the Residen3d Ridge benchmark

## Cloudsurf title

The title uses the selected real world as its scenery. With the existing
`/wingsuit.html?showcase=1&terrain=rocky` link this is the 20 × 20 km coast;
the plain URL still selects authored Ridge. **Free Flight** keeps the selected
world/launch settings. **Fly the Thermals** starts at an existing rising
pocket in the selected world. On Ridge it approaches a native over-land
thermal without loading the 20 km coast. **Coast Review** is a playable
coastline view, not a comparison or a
timed run. Use **Settings** for launch setup, replay, benchmark, renderer
settings or credits. The existing `?menu=benchmark`, `?menu=tech` and other
menu links still open their panels directly. All four settings tabs sit in one
flight desk over the scene. **Back to title** stays visible as settings scroll.
Escape returns to the title from setup, or returns to the paused Flight tab
from a paused submenu; **Resume flight** is always explicit.

The title displays immediately while resources warm without depending on tab
focus. A first populated canvas submission replaces the gradient. One staged
world is handed to matching gameplay without setting up its renderer again.
Title motion stops behind Settings, in a hidden tab, and with reduced motion
enabled. It advances neither pilot simulation nor recorded FFT ticks; the
benchmark always starts its own fresh, fixed workload. The touch prompt is
menu navigation, not touch flight controls.

The only imported artwork is the supplied `art/cloudsurf-lockup.svg`; menu
labels are real text with a local system typeface. No preview screenshot,
external font, or button image is shipped.

## Review Cloudsurf's integrated Ridge

From the Residen3d checkout, run:

```powershell
node .\benchmarks\ridge-flight\run.mjs --showcase-fft
```

Open the local address printed by the launcher and choose **Free Flight**. The title and subordinate Settings share the same live scene, logo and controls. Direct bookmarks to **`/wingsuit.html`** still work. The separate 20 km worlds are still
available in the World selector or at `/wingsuit.html?showcase=1`. The first
Ridge launch prepares five original crown atlases and the initial light page
before revealing the scene; later runs can use the local atlas cache. Hold
Ctrl for thermal vision, press H for live performance data, and Escape for
the menu, settings and credits.

Ridge · Cloudsurf runs the real SamG-Coder coastline, authored geometry,
original material layers, placements, five tree recipes, and seeded meadow
instead of using the author's standalone renderer. The original fifteen
terrain maps retain texel dimensions and separate linear mip chains in two
texture arrays. Geometry, including authored props, contributes to actual sun
depth. Cloudsurf combines depth-aware near contact shading, two-bounce terrain
irradiance, live shadowed crowns and grass, its optical Tarmac cloud density
and sky, linear reflection/refraction, and one shared display transform.
`--showcase-fft` adds the native three-cascade Clearwater FFT, foam and caustic
history, not shore rollover. All these effects use the same frame inputs
regardless of which frame graph is selected in Tech. None of the original
benchmark timings below applies to this integrated workload.

The [FFT visibility comparison](showcase/ocean/VISIBILITY.md) covers paired pixels and GPU timings for two water paths on one machine. The pinned author reference and earlier matched frame-graph tool at **`/ridge-bench.html`** remain historical and separate from the Cloudsurf menu.

## Target 120 FPS at 1080p

Run `node benchmarks/ridge-flight/run.mjs --target-120` from the repo root.
Add `--benchmark` to open the timed menu. The same profile is available
under **Flight renderer** in Free Flight and Benchmark. Standard remains
the default on an unqualified URL. Use **Run Ridge → Coast** and **Save
benchmark JSON**. Keep the tab visible on a display running at 120 Hz or
faster. A 75 Hz browser callback cap prevents measuring 120 submissions/s.

Compare the same two routes at the same sampling rate on the same device.

- Standard at every pilot tick — `/wingsuit.html?menu=benchmark&benchhz=120`
- Optimized at every pilot tick — `/wingsuit.html?menu=benchmark&profile=120`

The profile retains 1920×1080, MSAA, vegetation, two-bounce lighting,
shadows and FFT water. A conservative vertical signed distance to each
advected cloud layer's occupied interval rejects empty samples. The
remaining ray positions are unchanged. Both coastlines use adaptive [Matter Lab sand](showcase/surface/MATTER.md). Rocky also uses Matter Lab rock and bounded grid prefetch for terrain changes. Both routes reuse
packed waves within the same simulation step and solve visibility again
for each camera. Existing visibility culling and shared ocean rays are on.
Isolate features by appending one of `&cloudsdf=0`, `&renderopt=0`,
`&seavis=0`, `&tilereuse=0`, `&crownsdf=0`, `&crownpack=0`, `&ridgelod=0`,
`&stones=0`, `&matter=0` or `&matter=full`. See [preflight and streaming](PREFLIGHT.md)
for launch options, memory use and measured frame times.

The `crownsdf` option uses signed distances from each block of trees to
the camera, reflection and sunlight planes. Only planes crossing the block
need individual sphere tests. Nearby pages retain their transform views
and identities, with idle pages released after 120 to 150 prepared frames.
For animated meshes, the renderer bounds lean, twist, sway and flutter once per level and tests each transformed instance against both cameras. Adjacent visible instances use the same buffer. The far sunlight pass skips colour LOD work. `crownpack` puts premultiplied
depth in the spare blue channel of the tree material texture. The depth pass
then needs two texture samples per parallax tap instead of four.
The colour pass checks coverage first, so uncovered fragments skip pigment
and normal lookups. Both passes retain the three angular samples and the
original coverage test. `ridgelod` simplifies distant Ridge props by projected
size in the main view and its reflection. It leaves near detail and shadow
geometry intact.

To compare tree packets run
`node --experimental-loader ./graph/wgsl-loader.mjs showcase/crown-check.mjs`
from this directory. It checks 480 poses, including a 360° turn, against
the earlier block test. Both versions must submit the same ordered draw
and instance bytes for colour and both sun bands. The time comparison
covers CPU planning with mock queue copies. The recorded flight includes
the actual device uploads, drawing and presentation.

For a close view, select **Sand beach · waterline**, **Ground launch** and **Free Flight**. Direct links open the [Ridge cove](http://127.0.0.1:8765/wingsuit.html?profile=120&menu=flight&site=beach&start=ground) or [Rocky beach](http://127.0.0.1:8765/wingsuit.html?profile=120&menu=flight&showcase=1&terrain=rocky&site=beach&start=ground) on port 8765. Add `&flora=0` for a quicker first load. This switch applies to free flight. Timed runs always include vegetation.

At 120 Hz each complete route exports `budget120`. A pass requires zero
retries or skips and no submission interval, CPU frame wall time or GPU
pass sum above 1000/120 ms. Incomplete hardware or timestamp coverage cannot
pass. The eight longest submission intervals include the pilot tick and
nearby work. Intervals of at least 12.5 ms are counted separately to help
distinguish large gaps from small clock variations. CPU and GPU overlap.
Submission timing does not measure display presentation.

From this directory after FFT setup, run `npm test` and `npm run test:showcase`.
Use `node showcase/ridge-cull-proof.mjs 120` for the CPU visibility check
across 11,160 Ridge poses. Run `node showcase/terrain-120-check.mjs 120`
to compare both CPU terrain planners with sample reuse on, check draw order
and compare generated geometry across all 10,800 Rocky poses. Prefetch trades
up to 12.38 MiB of extra CPU storage and more initial preparation for
shorter typical in-flight stalls. The optional WebGPU checks
`python showcase/cloud-support-check.py` and
`python showcase/surface/matter-sample-check.py` use NumPy and wgpu.
Pass `--baseline` and the prior checkout's `showcase/surface` directory
to the material check for the earlier shader comparison.

## Benchmark the integrated game

Use the same `--showcase-fft` launch above. Open **Settings → Benchmark** or
`/wingsuit.html?menu=benchmark` (also linked from the archived Ridge tool).
**Run Ridge → Coast** runs the full 93-second Ridge tape, tears down that
renderer, and follows it with the 90-second Rocky coast tape. You can run
either separately. Ridge's optional 30-second diagnostic is a short prefix,
not another comparable score. Escape or hiding the tab during measurement
discards the current run; if Ridge finished first, you can still save it.
**Save benchmark JSON** exports each route separately in one file for a
complete two-route session. There is no audio, Three.js comparison, or
standalone Sam renderer in this workflow.

Both use the playable Residen3d C/Wasm scene with 60 untimed stationary
frames at the starting pose. Internal resolution is 1920×1080; Cloudy,
woodland, native meadow, live light/shadows, contact, atmosphere and FFT water
are required. Flight presets, cloud diagnostics and worker-count controls do not change that profile. The optional **FFT water → Shared ray per pixel** setting (`seavis=1`), Matter, Headroom and sun filter options do affect rendering. Keep the other options fixed when comparing two exports. The [water comparison guide](showcase/ocean/VISIBILITY.md) includes a tool for checking both reports.

**Coast terrain → Reuse samples** (`tilereuse=1`) keeps up to 16 MiB of CPU vertex samples across changes in detail and edge stitching on the generated coast. The [terrain replay and timing comparison](showcase/surface/TERRAIN-SAMPLES.md) checks the exact terrain outputs for the whole route. Ridge uses separate terrain. Rocky preloads all plant
species, then uses the ordinary terrain/foliage streams and four meadow
workers. The continuous Rocky route is divided into a low wooded approach,
a high ridge survey, a low valley crossing and a second high pass. The route
flies part of the 20 × 20 km world, not every tile. Evidence includes actual
clearance, travel distance, native meadow draws and streaming counters per run.

Input tapes drive the real 120 Hz pilot. Standard 60 Hz sampling supplies
one pose per two ticks, giving 5,580 poses for Ridge and 5,400 for Rocky.
Every-tick sampling submits 11,160 and 10,800 respectively.
Timing uses the interactive two-slot queue rather than waiting on GPU
completion each frame. Slower browsers take longer than the simulated
flight duration. Only the original 60 Hz schedule adds a deliberate cap.

The compact export ties each submission to the actual render callback, pose
tick, per-pass GPU query and app phase. It includes source/asset/route hashes,
adapter, exact extents/profile, worker compute and request latency separately,
submission interval average/P50/P95/P99/P99.9 and slowest-tail 1%/0.1% lows.
The receipt fingerprints actual submitted geometry and active GI pages as well as the planned poses. Streamer completion may vary by machine; use those hashes to detect different observed work rather than treating the input tape alone as parity. GPU timing includes the measured render/compute passes; it does not include
uploads, idle gaps, desktop processes or hardware occupancy. Time is marked
partial or unavailable if query coverage is incomplete or unsupported, never
filled with CPU intervals. Residen3d and the original experimental benchmark
below are different workloads. Hardware measurements come from the actual
browser run, not these host tests.

## Archived matched Ridge frame-graph benchmark

First matched slice of the Residen3d world program. It is **not** the planned 20 × 20 km showcase or a standalone replacement for every Ridge renderer subsystem.

### Run the archived frame graph experiment

In a Residen3d checkout, with Git and Node.js 24 LTS:

```powershell
node .\benchmarks\ridge-flight\run.mjs
```

Open the URL printed by Vite in a WebGPU-enabled browser. Without an explicit port, Vite can choose the next free port. Use `--port=8766` to request a specific port. The first run uses the pinned clean upstream tree and installs the locked packages. Nothing needs to be copied into the checkout. Start with **Explore untouched Ridge**, which runs the original interactive scene and author defaults: the generated page relocates only the entry-module URL. The stock renderer and its imports from that page are never rewritten.

1. **Preview selected** shows the same full-quality scene under the selected frame graph.
2. **Verify pixels and draws** checks the two implementations at route checkpoints (no benchmark timings).
3. **Verify and run both** on the **93 s · full pose stream** option runs the local checkpoint gate, continuous full-route gate and then four complete timed passes, stock / Residen3d / Residen3d / stock. Use the shorter routes for function checks only. Save the JSON. A software adapter is valid for correctness but never for hardware timing.

For portable static hosting: `node benchmarks/ridge-flight/run.mjs --build`. Serve the resulting `dist` directory through localhost or HTTPS. Do not open the HTML through a `file:` URL.

## What is held equal

Pinned SamG-Coder Ridge [30f8c61](https://github.com/SamG-Coder/Ridge/tree/30f8c61b7792fc2c0132566a1474a122bf1fc036). The harness uses the original glTF, baked diffuse and sky-visibility grids, weather, wind, fog, water, original mesh/detail/terrain draws, original tree seed/recipe, crown lighting, original grass population and draw path, 4× MSAA, half-resolution reflection and its original mip chain, and temporal AA. No WebGL substitute, no reduced shaders or geometry, no quality knob changed between lanes. Output is pinned to 1920×1080 in both bench lanes; the explorer still sizes to the user's display. The launcher verifies the exact upstream commit and refuses modified tracked files; the export identifies the pinned source/assets and exact pose schedule.

| Boundary | Original JS | Residen3d C/Wasm |
|---|---|---|
| Asset decoding, authored tree generation, grass tile streaming/order, draw callbacks, WebGPU/shaders | Original Ridge | Same original Ridge |
| Author forest sphere tests and visible static instance payload | Original Three.js frustum and JS pack | `graph/forest.c`; doubles for author plane math, exact f32 instance bytes |
| Reflection transform, previous-frame uniforms, TAA ping-pong, reflection/mip/opaque/weather/resolve order | Original JS schedule | `graph/graph.c` compiled to Wasm; host maps opcodes to WebGPU handles |
| Author grass blade and flower candidate generation and f32 packing | Original JavaScript growTile | `graph/grass.c`; same 25² author height lattice, Mulberry32 sequence/count and device-native JS math primitives |
| Camera transform, projection, culling matrix and eye data | Original Three.js camera at deterministic route pose | `graph/camera.c`: exact author f64/f32 view inputs from the same route |
| Exposure, weather/simulation time and pass clock | Identical deterministic route inputs | Same |

This is a **real frame-graph, camera and vegetation preparation port**, not a comparison of whole independent renderers. Residen3d constructs the full view/projection packet, including Three.js's scale removal, in C. It also owns whole-tree frustum selection and writes exact instance packets into persistent Wasm views; it preserves the author's negative-clip convention and order. Grass still streams the original tiles in the original order, but the C generator packs real authored blades/flowers for newly loaded tiles without per-tile JavaScript placement arrays. Browser uploads, stock tree assets, GPU draw routines, particles and shaders remain shared. This is an incremental ownership change, not a zero-GPU-copy claim or a measured speedup.

## Validation and timing

- The ordered proof poses are the eight authored landmarks plus the last pose. Each cut plays up to four exact predecessor samples to establish matching temporal state; output readback is not timed. The report includes SHA-256 for every checked pixel buffer, the ordered pass/draw trace with bound vertex/index/instance content digests, the three uniform blocks, route bytes/selection, asset tree manifest and adapter. If a captured buffer is uniform, any hashes disagree, or the adapter changes, the run cannot produce a qualified comparison. Local checkpoint proof is not sufficient for a timing comparison. The continuous gate follows the full route twice with the same 60-frame warmup and uninterrupted temporal/vegetation history as the timed runs. It compares the ordered workload and input uniforms on every pose and exact final pixels at each landmark in that uninterrupted replay. It does not claim every pixel along the flight was compared.
- The offline C graph test checks 5,580 pose-driven schedules and all three uniform blocks against upstream JS **with scripted draw callbacks**. It is not rendering or geometry evidence. The separate full-workload test runs the original scene/resource callbacks against both graphs without rasterizing; it checks the complete 5,580-pose command/resource trace, the actual 360 authored trees, and that C builds their payload on every pose and regenerates the exact 454 actual grass/flower tiles. Whole-route camera checks compare every f64 clip and every f32 render input as well. A separate earlier browser smoke compared a real Harbour Finish frame on SwiftShader at 128×72 and returned identical pixels, draws and uniforms. That is not a full-resolution route check or hardware performance evidence. Each hardware host needs to qualify its own run.
- A timed pass warms up the same first 60 stationary frames, invalidates temporal history and renders every selected pose, in order. The scheduler requests up to one new pose per visible browser animation frame, anchored at 60 poses/s. Slow systems take longer; the route never drops poses. Hidden tabs abort and discard the report. Do not change GPU/browser settings or load competing 3D apps between passes.
- **GPU time** uses WebGPU timestamp queries from beginning of reflection to end of temporal resolve, when permitted; it excludes proof-only readback. **CPU encode** measures synchronous JS/Wasm and command staging. **Serialized completion** includes CPU and queue wait; **wall time** also includes browser pacing. A 60 fps refresh cap is not evidence of GPU speed. No claimed renderer or end-to-end speedup; compare repeat distributions and order stability on the same rig.
- If optional GPU timestamps are absent or invalid, GPU timing is marked unavailable, not estimated from queue completion. Browser/driver may quantize timestamps or redact device metadata. The shortest replay is an untimed 900-pose smoke test, not a ranked result.

## Dense vegetation worker scaling

Open **Dense vegetation worker scaling** from Wingsuit or append `/stream.html` to the local URL. It runs a separate four-versus-eight **Web Worker** comparison, not an engine or GPU comparison. The local dev server sets COOP `same-origin` and COEP `require-corp`. To serve the built package locally, run the same launcher with `--build` first, then `--preview`; for a different static host, set those two headers and serve the files from one origin. If isolation or SharedArrayBuffer is missing, the test refuses to run. No Node server runs rendering or uses the network after local assets have loaded.

The pinned 21-second meadow segment requests 454 unique 3 m terrain tiles. It uses the original exported triangles, original terrain/slope/height masks, author RNG and tile positions. Both worker counts reproduce the exact JS reference blade and flower packets for all 4,012,241 instances before the timer runs. The test prepares the same height lattices once, runs one full warm-up before each trial, then times CPU dispatch, native blade/flower placement and packing into disjoint shared result slots. Each worker owns one slot; each slot contains one job at a time. Tile output is copied once from each worker's private Wasm memory into the shared slot. No claim of zero-copy from Wasm or the GPU. The JSON saves runtime, pin, cells and output hashes, full run order, startup cost, per-worker real jobs, instance counts and queue occupancy for each run.

Times are **dense-preparation throughput**, not interactive streaming latency, draw time, stutter measurements, frame rate, world-wide placement, or predicted scaling at 20 km. The interactive flight still uses the original frame-local vegetation scheduler; it is not switching worker count behind the scenes. Reference and worker output checks do not run inside measured batches. Other running applications, cooling, CPU count and browser timer precision can change the result. Use `npm run test:stream` for the native/shared-memory correctness test using actual Node WorkerThreads.

## Expanded coast: development flight

The **20 km coast (development)** profile in Wingsuit has an actual 20,000 × 20,000 m region, not a resized Ridge model. The immutable seed and absolute coordinates govern a tile grid of 1,600 500 m cells. Five terrain detail levels share the same edge vertices and blend fine edge vertices onto the adjacent coarser plane. The close collision lookup uses the same triangulation as the geometry. The physics, control bindings and input recording code are shared with Ridge, with region-sized bounds and separate deterministic wind, terrain and tape identity. An original Ridge recording cannot silently replay on the new coast.

Both selectable frame-graph lanes receive the same authored terrain resource files, terrain cell packets, reflection/depth passes and atmosphere. JS and Residen3d here are scheduler/camera ownership modes, not two visually distinct engines. This profile is not qualified for performance comparison. Elevation, material masks, streaming transitions and replay are validated with non-raster tests. The default profile shows terrain and cloud transport. The optional Author-grown woodland mode stages original plant geometry and author depth-atlas baking as described below. The Tarmac cloud shape and optical ambient also run on integrated Ridge. The author's original reference remains untouched and is separate from the Cloudsurf menu. The cloud selector keeps coverage .37/.525/.75 (with broader holes in Cloudy) and erosion 1.40 on both frame graphs. A 192² weather field and true 56³ two-channel 3D density volume use fixed author-noise inputs. View and water-reflection transport use 200 view/5 sun samples at half resolution, with depth-aware reconstruction; direct sunlight uses the same density sources, integrated into a world-space transmittance map. The default launch keeps the reference standing water; use the optional FFT launch below for the integrated open ocean.

Cloud source/texture data, host command parity and coverage math are checked without rasterizing. `npm run test:showcase` executes the real host renderer submissions on mock WebGPU interfaces at 1920×1080, including uploaded noise/mips and compute ordering. It is not a driver compile, screenshot, performance measurement, or approval of the in-browser appearance.

## Author-grown woodland development mode

The expanded biome profile uses the ProcThreeTree 2.14.0 species and mesh LOD rules. The original Ridge reference is unchanged. Global candidate placement separates native coastal, wet forest and upland species, shrubs and flowers. Standard submits one packed blade batch and one seed-head batch per landscape pass. The 120 FPS target reuses nearby grass tiles across frames. Root height uses the same triangulation as close terrain. The original Ridge blade bending, flutter and pigment shader runs with adapted cloud illumination and a wider close fade. The distant trees use the author’s default 5×5 hemisphere bake (192 pixels per view, 2× supersampled), premultiplied colour/coverage and relightable normal/depth/roughness with triangle interpolation and one parallax correction. A missing atlas is reported as pending, not claimed as loaded. The original author WebGL bake is run on the player’s machine by the feature when explicitly selected; later launches can reuse the completed local IndexedDB atlas. The expanded JS and Residen3d schedulers run the same shared shader, atlas, geometry and stream.

Tree identity now extends across the actual world instead of ending at a camera-centred 1.4 km circle. The planting stays the same: the whole index is the existing seeded planting lattice and seven author-grown tree roles, partitioned into immutable 1 km culling pages. Near crowns pick their original screen-height mesh LOD; the same transform falls back to its depth impostor. The far camera/reflection sees the same atlas objects wherever the populated page intersects a frustum. Neither sun map submits whole offscreen colour pages; its caster subsets are tested against the actual cascade. The 510 m cascade uses the same reconstructed depth impostors, while the 44 m cascade keeps up to 1.6 M real mesh triangles for its closest useful silhouettes, falling back to reconstructed depth for the rest without dropping their casters. Colour impostors use tile-aligned coverage/normal/depth mips for distant footprints; mip 0 and the dedicated shadow sample are untouched.

The first Start stages the whole tree index plus all seven author atlases before starting the flight clock. This trades a longer first load for no advancing loading edge; exact authored 4K inputs can take time. Atlas captures remain cached in the launched browser, and no private textures are bundled. The original coast reference uses 792,209 tree records over 214 populated pages and 825 static role batches (48.35 MiB of tree-instance GPU buffers, not total VRAM). The watershed profile uses 751,684 records over 209 populated pages and 810 batches (45.88 MiB of instance buffers). Crown placement, flowers and grass use the same water/road/parcel exclusions as their terrain source. Run `npm run test:forest` from this directory for the CPU-only low/high/rapid pan submission receipts. It does not measure browser/GPU frame cost, appearance or complete occlusion.

CPU checks verify four full geometry hashes, exact author LOD triangle counts and all 25 atlas view directions, seven distinct tree recipes placed in the region, stable overlap of dense grass and true planting heights. The [hardware comparison](PREFLIGHT.md) covers the integrated Cloudsurf benchmark and selected forest views. The standalone author reference and the separate frame-graph parity tool have their own validation requirements.

## Shared showcase lighting

The expanded scene keeps scene colour, reflection and temporal history in linear HDR. The presentation pass applies one neutral sRGB transform with a soft highlight knee and no per-effect colour filter. Aerial perspective uses height- and range-dependent extinction with a directional sun term. These are shared by both schedulers and do not change the original Ridge render.

The world-space diffuse stage uses asynchronously prepared 512 m pages. They encode visible terrain patch exchanges and, with authored vegetation enabled, real planted-tree transforms as compact diffuse crown contributors. It injects sun, attenuated by the same Tarmac cloud map, and sky, then propagates two bounces. World-space sampling is independent of camera angle; it deliberately attenuates local data near the edge of the active page. Terrain, near meshes, distant depth impostors and grass sample the same page. The GPU path is a bounded radiosity/terrain approximation rather than full voxel RT or screen-space AO. A depth-reconstructed short-range ambient visibility pass reads actual opaque geometry and only dims the tracked local ambient contribution of each material. It does not darken direct sun, world bounce, water transmission or the sky. Screen-hidden contacts and reflection-only AO are not inferred. Cross-page lighting handoff, foliage motion, captured pixels and GPU cost still need driver validation. The expanded profile additionally rasterizes real terrain, alpha-cut tree/shrub meshes, reconstructed atlas depth and wind-bent near grass into stable near and distant sunlight maps. In coverage, these maps replace the coarse sun-horizon visibility rather than multiplying it. Receivers use one shader path and the same cloud attenuation. Host traces and projection math are verified, not captured pixels or GPU cost.

The design review used [BakedVoxelLighting](https://github.com/SamG-Coder/BakedVoxelLighting/tree/22f3dc468c951707ef46e07113758336e98257d5) for stable prepared occupancy and live sun, [Solstice](https://github.com/SamG-Coder/solstice/tree/7f12a9e7e22088c67099092ba39b46b3bca509d1) for world-space radiance and short-range detail separation, and [pmndrs/gi](https://github.com/pmndrs/gi/tree/1f05d5dc21c6294c942d0856490b8575136ddf5a) as a later matched Three.js candidate. No claim that these renderers are running in Residen3d.

## Expanded meadow workers

In **20 km coast** with **Author-grown woodland**, **Meadow prep** selects four or eight persistent workers for the actual grass you fly past. Standard splits the globally seeded 48 m patches across the workers. The 120 FPS target instead prepares 16 m tiles from the same seed and keeps them until the pilot leaves the area. Each worker owns a distinct row range. Changing worker count preserves placement, blade density and the grass shader. The local launcher supplies COOP and COEP for shared-buffer access. The free-flight JSON includes worker ownership, row ranges, candidate and blade counts and CPU preparation time. GPU timing is recorded separately. The untimed visual proof locks one selected count in both frame-graph lanes.

No comparison result comes from empty ocean. Run `node --test showcase/meadow-pool-test.mjs` to verify exact serial/4/8 blade and seed-head bytes at four actual close woodland flight positions. This test uses real Node workers and no graphics. Live browser pacing and full-scene scaling still need a matched flight on the review machine.

## Open-ocean FFT development profile

Launch from the repository root. No ZIPs or project-local assets are needed:

```powershell
node .\benchmarks\ridge-flight\run.mjs --showcase-fft
```

Open **Cloudsurf → Ridge · Cloudsurf** or pick a 20 km world. **Author-grown woodland** enables the full forest/grass profile. The original standalone Ridge remains archived and untouched. The first FFT launch downloads pinned sources and compiles [Clearwater 2D at 3bfdafc](https://github.com/SamG-Coder/clearwater/tree/3bfdafc15ccc47ab664b67d14ebabb4e04ba8a07) by Aurélien/Lumaris and its pinned SamG CUDA WebShader compiler. The static bundle carries the original Clearwater/ChromiumRTXCuda, Three.js, ProcThreeTree and Ridge notices. The same launch with `--build` makes a static bundle.

Residen3d uses all three author FFT cascades (4.6, 37 and 293 m), including horizontal displacement, the real history-dependent foam solver and colour photon caustics. One ocean shading path refracts against the real terrain depth buffer, absorbs light by path length and reflects the shared volumetric sky and opaque scene. The caustic source uses the same sun direction as the land and cloud lighting; geometry and optical estimates use the integrated scene rather than a composited copy of the upstream demo. This is open-ocean FFT, not a physical beach rollover, backwash or shore simulation. See the [measured sharing experiment](showcase/ocean/VISIBILITY.md) for comparisons against the original per-sample FFT shader.

## Archived coast visual parity method

A hardware WebGPU browser and WebGL2 (for the author's atlas bake) are required for the full visual review. First-time tree generation and atlas preparation can take a while; the page shows species and progress. On a later run the browser can reuse its local atlas cache. Do not close the tab or change quality while collecting the receipt.

With the optional FFT command above, open `/wingsuit.html?showcase=1` on the printed local port. It preselects the expanded coast and authored trees. **Free Flight** is interactive. The archived **Compare coast visuals** tool used the actual flight controls for three repeatable motion cuts (uplands, woodland/grass, sea). It shows nine matched native 1080p image pairs and offers full-size PNGs and one JSON receipt. The comparison waits for matching terrain, grass, author atlas and indirect-light resources before rendering each step; a missing required field fails rather than becoming a lower-quality result.

The recording runs at 120 Hz, the review renders a fixed sparse sequence at 15 poses/s of simulated flight, and the water advances all intervening 60 Hz steps. It records the rendered draw/geometry and view-uniform hashes, material/stream/shadow state, exact pixels at the nine stations, original source pin and adapter. This is an untimed proof for the two shared-quality frame graphs, not a complete visual benchmark, independent Three.js port, or 20 km frame-rate result. The full untouched Ridge and original standalone Mud, SandDune and Clearwater references remain separate. Mud, original SandDune deformation and forest fire are **not** part of this expanded coast visual pass. Live flight does not block on preparation and keeps its own late-frame record.

## Watershed terrain review

From the repository root, run `node .\benchmarks\ridge-flight\run.mjs --showcase-fft` on Windows (or `node benchmarks/ridge-flight/run.mjs --showcase-fft` elsewhere), then open the printed localhost address with **`/wingsuit.html?showcase=1`**. Choose **Free Flight**. **Terrain start** has Upland skyline, Basin lake and tributary, and Dry corridor and grading. Add `&site=lake` or `&site=road` to open one of those stations directly. Author-grown woodland is selected initially. Use `&flora=0` or the Vegetation selector for Terrain only; the terrain is identical. To launch the previous coast with its existing controls and scenery, use **`?showcase=1&terrain=original`** or pick **20 km coast · previous**. The unmodified SamG explorer remains separate.

This version introduces a 62.5 m directed drainage grid, a preserved natural inland lake, analytic stream banks, a 5.95 km dry graded corridor (≤5.8% planned grade), three level parcels, and one reserved bridge crossing without a built deck. The catchment is one example inside the 20 km world, not global urban content. No shore dynamics changed. The one surface profile supplies mesh, wing contact, plant/grass exclusion and world-space irradiance; bed and water stage are separately queryable. The previous profile and its recordings are not repurposed as evidence for the new one. Rock and road use an original 256² colour and a 256² packed normal/roughness/AO atlas; no private materials or building meshes. Nearby mesh/contact still use the exact same Float32 corners and triangle diagonal.

Numerical skyline checks over 121 azimuths at the same 1080p and camera: p95 fine-surface error **12.90 → 0.34 px** at the original overlook, and **9.21 → 0.40 px** at the outer ridge. These are triangle geometry checks, not screenshots. 1,096–1,149 of the 1,600 cells still use the coarsest level in those two tests. Full-world triangle plans cost 1.83–2.21× the previous plan; GPU cost and hardware appearance remain unmeasured. See `npm run test:terrain` and `npm run test:showcase` from this benchmark directory. The scene is shared by Free Flight and the matched visual review. This is not yet a qualified timed Three.js engine A/B.

Design references: [Génevaux et al., Terrain Generation Using Procedural Models Based on Hydrology](https://www.cs.purdue.edu/cgvlab/www/publications/Genevaux13ToG/), and [Barnes et al., Priority-Flood](https://doi.org/10.1016/j.cageo.2013.04.024). Implementation and material data here are original to this project.

## Source and tests

```sh
node benchmarks/ridge-flight/run.mjs --setup-only
cd benchmarks/ridge-flight
npm test
node --loader ./graph/wgsl-loader.mjs ./graph/graph-check.mjs ./vendor/ridge ./ridge-route-1.f64le
node --loader ./graph/wgsl-loader.mjs ./graph/full-workload-check.mjs
# Optional isolated CPU tile-generation diagnostic, not route FPS:
node --expose-gc --loader ./graph/wgsl-loader.mjs ./graph/grass-cpu-check.mjs
```

`graph/build.sh` rebuilds the graph, camera, forest and grass modules from C using Clang with a wasm32 linker; compiled modules are included for normal use. See [the scoped upstream inventory](./UPSTREAM_REFERENCES.md) for the rest of the requested program. Those separate references are not passed off as Residen3d ports.

Ridge is by SamG-Coder and contributors, under [MIT](./SamG-Ridge-LICENSE.txt); original [asset notices](./upstream-notices.txt) apply. The camera arithmetic derivative retains the project’s [Three.js MIT notice](./graph/Three-Math-LICENSE.txt). Trees are generated with the exact original [ProcThreeTree v2.14.0](https://github.com/SamG-Coder/ProcThreeTree/releases/tag/v2.14.0); no upgrade or model substitution is silently baked into Ridge.

### Rock relief review

Launch the same FFT showcase, then open
`/wingsuit.html?showcase=1&terrain=rocky`. Its initial **Incised ridge and
tributary** station faces a cut from across the flank. Choose the existing lake,
road, or ridge stations to compare another part of the map; remove
`&terrain=rocky` for the previous watershed. The different profile IDs keep
flight tapes from certifying the wrong terrain.

This first shape pass derives seeded asymmetric gullies and coherent bedrock
bands from the existing relief. Its dry incisions are not a second water
simulation and may have local hollows. Actual wet channels, lake levels, road
grades, pads and shore are still authored by the previous watershed. Geometry,
normals, plant eligibility and wing contact consume the shared surface; the
material atlas is unchanged. No reference image or heightmap is included. The
CPU terrain suite checks cross-sections, protected samples and safe scripted
routes; the visual look still needs hardware review. This is not a timed
benchmark.

### Fly the thermals

Run the same local FFT launcher, then open
`/wingsuit.html?showcase=1&terrain=rocky&site=thermal` and choose **Free Flight**.
This starts near the lower cloud layer in a strong rising pocket. Hold **Ctrl**
for thermal vision; the ordinary scene desaturates and rising air appears
warm. The fixed scale reaches red at 4 m/s, orange at 14, amber at 28, yellow
at 43 and white at 55+. Bright flecks move upward at the air speed sampled
there. Mouse remains steering and **right mouse** remains independent look.
Boost is still a short pulse with finite charge: tap **Shift**, release it and
only then tap it again. Three full pulses are available.

The original coastal thermal controls use the v5 gameplay profile. The lift is a
seeded play-tuned field that tapers above the cloud base, not a real weather
solver. The same field drives the flight dynamics, view aid and local m/s
readout. Ctrl does not enter the flight recording or change forces. Terrain
and sea occlude the view aid; it is added after the temporal history, so
release does not leave warm trails there. The original Ridge, earlier tapes,
and untimed visual review retain their existing controller versions and
do not require thermal vision. GPU pixels and cost still need a hardware run.

### Cloudsurf controls and loading

The same `wingsuit.html` links now open **Cloudsurf** edge to edge; the renderer
does not stretch the camera to fill narrow screens. Pick **Free Flight** to
load the selected world. Launch downloads, author atlas batches, worker jobs
and initial terrain/ocean preparation continue when the tab loses focus.
A browser can still suspend or discard a background tab; this build cannot
override that policy. Hidden intervals never advance or fast-forward the
suit, sky or ocean when you return.

Press **Escape** to freeze time and open the menu. If your browser handles
Escape by dropping pointer lock, that also pauses flight. **Resume flight**
is explicit. Click the sky again to lock the mouse. **Benchmark** offers
the timed Ridge and Rocky Coast routes separately or together. **Tech**
contains the frame-graph selector, original Ridge explorer and the worker scaling test.

**Settings → Flight** and the pause menu share two sliders. **Mouse sensitivity**
steers on foot or moves the target bearing and pitch in flight. **View sensitivity**
rotates the head while you hold the right mouse button. The defaults are 1×
and 2× respectively. Both go from 0.25× to 4× and persist locally when browser
storage is available. **Reset both** restores these defaults.

The input handler rotates the target by the distance moved on each event.
It selects [raw pointer updates](https://www.w3.org/TR/pointerevents3/#the-pointerrawupdate-event)
where available, then pointer or mouse motion as fallbacks. Coalesced samples
are consumed in order. A left click requests [unadjusted pointer lock](https://www.w3.org/TR/pointerlock-2/#pointerlockoptions-dictionary).
Browsers can fall back to ordinary lock or dragging. At 2×, 100 horizontal
movement units turn the view by 0.315 radians (about 18°). Actual device units
depend on the browser, mouse and platform.

Free look, the on-foot camera and the aim marker can respond on a display
frame between solver updates. The aerodynamic model still runs at 120 Hz.
New coast v13 and Ridge ridge-pitch-v6 recordings snapshot absolute targets in
radians in control slots 4–7 (steering yaw and pitch, head yaw and pitch).
A null slot means no new target. Replays ignore local sensitivity settings.
Older recordings, including both timed routes, keep their original axis math.

Press **H** to profile live frames. When you move the mouse, the panel
and JSON show the age of the latest motion event at handling, pose selection
and scene submission. Each interval between consecutive submissions with
new motion contributes one observation. Multiple events can contribute to
one pose. GPU pass times are listed separately when available. The input
timings exclude physical device polling, GPU completion and display scanout.
**Delivered motion** counts nonzero motion samples per second over the
latest second of pose timestamps, including idle time. The peak shows
how many samples contributed between two scene submissions. The browser
may group samples or limit delivery. This measures what reached the game.

Free Flight and the **120 FPS target** benchmarks render six views at the
launch tick, then require two settled draws at the opening pose. The pilot
clock stays still until the opening checks pass. The **120 FPS target**
also schedules uploads after scene submission. On the expanded coast it
loads all 1,600 terrain pages at the launch detail levels, including those
behind the pilot. Turning in place reuses the same pages. Moving prepares
the next detail levels in a worker. Press **H** or save the JSON to inspect
the opening and distance counters. See [preflight and streaming](PREFLIGHT.md)
for the switches and the full route comparison.

Run `node showcase/turn-check.mjs` for the repeatable 720-pose turn.
On this Windows host, staging prepared 34.34 MiB of vertex data and
32.0 MiB of cached CPU samples. The launch plus checksum work took
2.27 s versus 1.61 s. Compulsory builds during the pan fell from 549 to
zero. The 99th percentile of CPU terrain work fell from 14.84 to 0.405 ms
with identical ordered geometry in all views. These CPU measurements
exclude GPU uploads and drawing.

The live viewport stays covered until the GPU finishes the final opening
view at the launch tick with terrain, lighting and configured water ready.
On Rocky, woodland mode also checks the seven saved tree roles, local
vegetation jobs, visible near/far crown batches, and the meadow draw commands.
A terrain-only launch skips vegetation. The receipt records completed scene
work. Browser presentation time is outside its scope.

### Take off on foot

Choose **Ground launch** from an expanded coastal scene or add
`&start=ground`, for example
`/wingsuit.html?showcase=1&terrain=rocky&start=ground`. The coastal v8
controller starts on a dry cleared pad (a dry meadow on the previous coast).
Run with WASD, steer with the mouse, and press Space while running to jump.
**Pitch inversion** is visible next to Launch mode before taking off and
again directly on the Escape pause menu. The two selectors stay in sync and work in live
Original Ridge and the coast. Original Ridge's authored benchmark is
unchanged. **None** keeps normal mouse look; **Flight only** makes a physical
mouse push dive and a pull climb without changing walking or RMB look;
**All** also flips vertical on-foot aim and RMB free look. W/S always run
forward/back on foot and lower/raise the nose in flight. The setting is kept
on this browser and recorded per tick in new flights, so changing it mid-run
does not change the result of a replay.
On foot, Q/E do not jump; after liftoff, Space applies both airbrakes and Q/E
remain independent. A Space key held through liftoff is not reinterpreted as
an airbrake until you release it. RMB still looks without steering.

Tap **Shift** for jetpack power from the ground or in the air. Holding it
does not repeat a pulse. Wherever you are, recharge starts 1.85 s after
thrust stops; a full 0.8 s burst refills in another 2.0 s while gliding or
1.6 s on foot. A partial charge can power a shorter burst without waiting
for a full cell. The three-segment Jetpack HUD shows actual charge, the
recharge countdown, available bursts and whether Shift needs releasing.
Charge, movement and gusts all stop with the simulation. Safe terrain
landings settle back into walking/running without a respawn. Ground stride
adds a small camera-only bob; coherent horizontal flight gusts perturb the
aerodynamics rather than the camera. Existing v3–v7 tapes and the pinned
Ridge/benchmark controller retain their original inputs and timing.

### Cloud motion review

Cloudsurf keeps the Tarmac optical-depth lighting and working 3D-noise shapes.
The new volume march gives the near field smaller cells, filters unresolved
distant pores by cell footprint, and clips these cells at terrain without
resampling the whole ray. Cloudy uses the same optical response but leaves
larger weather-cell openings; Partly and Overcast keep their prior density.
The sea reflection and terrain cloud shadow use the same field.

To isolate any remaining camera-motion artifact, use the same flight recording
and plot the same ticks on the same hardware. Start with the default. Append
one parameter at a time to the wingsuit launch URL: `&cloudmarch=old` selects
the previous aligned march and coverage, `&cloudres=full` isolates the
half-resolution reconstruction, and `&cloudhistory=off` disables sky history
without changing opaque reprojection. **H** identifies the active settings.
These are diagnostic Free Flight/replay options, not benchmark changes.

For a same-pose underside check on an actual WebGPU adapter, launch the usual
`node ./benchmarks/ridge-flight/run.mjs --showcase-fft` and use its URL:

- Stock: `/wingsuit.html?cloudview=underside&cloudpreset=overcast`
- Candidate: `/wingsuit.html?cloudview=underside&cloudpreset=overcast&cloudbase=both`

On both links select **Air launch** and **Free Flight** at the default
station. Gameplay opens at 1,220 m in the same heading and weather. The
title's introductory camera and the **Fly the Thermals** launch remain their
own views. Use the same elapsed clock or save the first
flight and replay it on the second link for a frame-matched check. Keep the
same viewport and render settings; **H** identifies the treatment, and the
performance JSON includes exact cloud settings. `cloudbase=shape` and
`cloudbase=light` isolate the two changes. `cloudpreset=partly` or `cloudy` tests
clear gaps; `cloudres=full&cloudhistory=off` can diagnose contribution from
reconstruction using the same settings in both views. Do not add
`cloudmarch=old` to this comparison: its legacy mode also changes Cloudy
coverage. The default and timed benchmark do not enable this candidate.

The candidate bends density only inside the established lower layer and
preserves its vertical extinction integral, instead of filling a new lower
slab. The same density feeds view, water reflection and sunlight transmission.
Local diffuse contrast reuses the closest of the five existing sun samples;
it does not change cloud alpha, sun direct light, terrain shade or night
ambient on its own. There are no extra passes or ray steps. Shape adds a
weather-map lookup inside the modified altitude band. CPU ray and source tests
are not captured-pixel or GPU cost evidence.

### Live woodland relighting

Close meshes and depth impostors share the same scene-linear crown lighting,
including current cloud/shadow, sky visibility and world-space diffuse
bounce. SamG-Coder's depth atlas retains its source geometry, capture
directions and supersampling. The additional attachment contains leaf/bark
fraction and intrinsic occlusion, not a baked sun or sky gradient. Mesh and
impostor exchange complementary MSAA samples in a short handoff band; tree
identity, underlying position, and the two sunlight caster budgets do not
change.

This revises the local impostor cache. The first woodland launch rebakes the
seven biome roles before revealing the first frame; later launches can reuse
that browser-local cache. The additional 960×960 attachment is 3.52 MiB per
role at level zero, or about 4.69 MiB with its WebGPU mip chain. No baked atlas
is distributed with the repository.

### Live performance in Free Flight

Press **H** to collect diagnostics in either authored Ridge or the 20 km coast.
It separates actual scene submissions from browser callbacks. Average FPS and
P50/P95/P99/P99.9 frame times are derived from consecutive main scene GPU
submissions within one uninterrupted segment (not presentation or refresh).
The 1% and 0.1% lows are 1000 divided by the mean of the slowest floor(0.01 × N)
or floor(0.001 × N) submit intervals. They stay blank until 100 or 1000
intervals respectively. Queue rejections and other skipped submissions count
as callbacks, not rendered frames. Pause, hide, renderer changes and switching
H off start a new segment. Up to 2048 recent callbacks are retained.

CPU phases are wall-clock app markers, not operating-system process readings.
Nested phases are not additive, and elapsed worker/FFT waits are named as
such. GPU timestamps cover existing passes; terrain and vegetation in the
same opaque pass are intentionally not split. Below-resolution pairs,
missing/invalid pairs and capped or busy banks are counted separately.
GPU-pass share and busy queue slots are labeled proxies; WebGPU does not
expose hardware occupancy. Only timed render/compute passes are included;
uploads, instrumentation copies, time waiting on the device and actual
display presentation are not included. Fallback adapters or browsers without
timestamps still provide CPU, workload and submission data.

**Save performance samples** exports the current window using actual frame,
pass and submission identifiers. **Save flight / evidence** also includes
the bounded telemetry journal when the flight ends. It is a live diagnostic,
not a parity-qualified benchmark or a guarantee of GPU timings. With H off
there are no live timestamp allocations, copies or mapping calls.

### Residen3d headroom test (current Cloudsurf, 1080p)

Start the regular FFT launcher. **Benchmark → Run Ridge** with the 93 s
route, then repeat from a fresh tab using the optimized link. The same switch
also applies to **Run Rocky coast** and **Run Ridge → Coast**.

- Reference: `/wingsuit.html?menu=benchmark`
- Optimization: `/wingsuit.html?menu=benchmark&renderopt=1`

Use the same browser, machine, and display mode; close each tab after
exporting its JSON. The export identifies the selected treatment under
`graphics.optimization`, publishes per-pass GPU and CPU data, and counts
submitted terrain triangles by view, reflection and sun cascade. Compare
the two runs' route, pose hashes, driver/adapter and native extent before
attributing a difference. Route draw counts can change because out-of-view
work was skipped, not because meshes or LOD rules were lowered.

The target is 2.78 ms for 3× headroom at 120 Hz, **not 360 presented
FPS**. A pass sum above 2.78 ms identifies a miss for that sample; a lower
sum is not proof of end-to-end headroom. The pass sums exclude copies,
uploads, gaps, and presentation. The benchmark defaults to 60 poses/s.
Select 120 Hz to submit every pilot tick. Both report timestamp coverage.
