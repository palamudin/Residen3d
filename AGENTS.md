# AGENTS.md

Entry point for coding agents (and for people who like a short map). For results and the reasoning behind each technique, see [README.md](README.md).

## What this is

Resident is two sibling browser benchmarks built the same way: **Resident3d** (3D cubes, against Three.js; `src/index.html`, most of this file) and **Resident2d** (2D sprites, against Canvas 2D and PixiJS; `src/2d/index.html`, see [Resident2d](#resident2d) at the end). Resident3d is a browser 3D benchmark. One deterministic scene of orbiting, spinning cubes is drawn by **18 versions** ("modes", each with a stable `id`) in **5 groups**, from plain Three.js to a WebGPU compute rasterizer, so the cost of each technique can be measured on any machine. Everything runs in one self-contained HTML page.

Grade = expected speed of the technique at 1M+ cubes in the default view, S fastest to F slowest; + and - order versions within a letter. ★ = the best version in its group. Versions tagged "ablation" are their group's best with one technique switched off, to measure what it buys, so they grade lower on purpose. Real results depend on the GPU and the view: zoomed inside the cloud, occlusion culling (Ultra and Raster) matters more.

Best version of each group:

- **1. Three.js Baselines**: Three WebGPU (`twgpu`, D+★). The three.js engine. The CPU moves every cube and uploads a 64-byte matrix per cube every frame.
- **2. Raw WebGPU + CPU Sim**: C/wasm Threads (`gct`, C+★). No engine. The CPU moves the cubes (JavaScript or C/wasm) and uploads a 32 or 16-byte record per cube every frame.
- **3. GPU-Resident & Hybrid**: Hybrid + Cull (`hybrid`, B+★). The cubes live and move in GPU memory. The CPU sends 384 bytes of commands and 80 bytes of view data per frame.
- **4. Resident Ultra**: Ultra (`ultra`, A★). Created on the GPU and never uploaded. Hidden cubes are skipped, and cubes are drawn as 7-vertex hexagons.
- **5. Resident Raster**: Raster (`raster`, S★). A compute shader draws small cubes. Hi-Z can skip hidden cubes. Up to 256M cubes.

## Where things are

| Path | What it is |
|---|---|
| `src/index.html` | The whole app: UI, version catalog, JS and WGSL for every version, benchmark runner, exports, test hooks. Edit this, then build. |
| `src/sim.c` | Freestanding C compiled to WebAssembly (SIMD128): body stepping, f16/snorm16 packing, mat4 expansion, the gameplay "director" and frustum planes. |
| `build.sh` | `clang` → `dist/sim_st.wasm` (single-threaded) and `dist/sim_mt.wasm` (shared memory), then inlines both as base64 into `dist/index.html`. Then runs `build2d.sh`. |
| `src/2d/index.html`, `src/2d/sim2d.c`, `build2d.sh` | Resident2d: the page, its C/wasm core, and its build (→ `dist/2d/index.html`, inlined `dist/2d/sim2d.wasm`). |
| `dist/index.html` | The built page people open. Generated: never edit it by hand. |
| `serve.py` | Serves `dist/` with COOP/COEP headers so Wasm threads work: `python3 serve.py 8080`. |
| `benchmarks/` | Recorded results (`windows-chrome159-120hz-sweep.json`) and the separate Ridge flight bench (`benchmarks/ridge-flight/`, own README). |
| `README.md` | For people: results, techniques, versions table, page guide, glossary. |

## Map of `src/index.html` (search for these names)

- `const MODES` is the **source of truth** for versions: `id`, group (`tier`), `grade`, `best`, `plain` (plain words), `why` (reason for the grade), `needs`, `desc` (technical). Right after it: `TIERS` (groups), `GRADES`, `GRADE_NOTE`, `HUD_HELP`, `OPTIONS_HELP`, `GLOSSARY`, `RESULT_FIELDS`, `AGENT_NOTE`. The page's tooltips, version panel, guide, exports and `__bench.describe()` are all rendered from these. The tables in README.md and below are copies of `describe()`: change them together.
- `capOf`, `gpuCeiling`, `COUNTS`, `SWEEP_COUNTS`: how many cubes each version can hold on this device. The per-buffer limit (`GPU_BIND`) decides it, not GPU memory.
- The versions: `threePath` (group 1), `gpuPath` (groups 2 and 3, with `createStagingRing` for the MAP_WRITE upload), `ultraPath` (group 4), `rasterPath` (group 5).
- WGSL: `GEN_WGSL` (counter-based scene generator shared by every GPU-created version), `ULTRA_COMMON_WGSL` (`advance()` step, frustum test), `ultraRenderWGSL` (hexagon cubes), `RASTER_INIT_WGSL`, `rasterWGSL` (`main`: step, inline raster and queueing; `coop`: cooperative mid-size pass), `rasterClearWGSL`, `rasterHizWGSL` (seven tile levels), `rasterWGSL` entry point `occ` (deferred cubes), `rasterResolveWGSL`.
- Device and pipelines: `getGPU` (requests every feature and the best limits), `getUltraPipes`, `getRasterPipes` (64-bit atomic probe with a 32-bit fallback).
- Runner and UI: `runSingleCountBench`, `bench`, `drawResults`, `reportMarkdown`, `updateEnvUI`, `window.__bench`.

## Versions

| Grade | Group | Button | `id` | What it does | Why this grade |
|:---:|---|---|---|---|---|
| **F** | 1. Three.js Baselines | Mesh | `mesh` | Three.js the usual way: one scene object and one draw call per cube. JavaScript moves every cube and Three.js walks the whole scene graph each frame. | Slowest: one draw call per cube. Capped at 100k cubes to keep the browser responsive (5 fps at 100k on the RTX 4090 machine). |
| **E** | 1. Three.js Baselines | Instanced JS | `inst` | Three.js InstancedMesh: every cube in one draw call. JavaScript still moves every cube and sends a 64-byte matrix per cube to the GPU every frame. | One draw call removes the driver cost; the JavaScript math and 64 B per cube per frame remain (12 fps at 1M). |
| **D** | 1. Three.js Baselines | Instanced + C | `instc` | The same InstancedMesh, but C compiled to WebAssembly moves the cubes (SIMD: 4 cubes per instruction) and writes the matrices straight into the memory Three.js uploads. | C/wasm math is about 5× faster than JavaScript; still 64 B per cube per frame (55 fps at 1M). |
| **D+★** | 1. Three.js Baselines | Three WebGPU | `twgpu` | Instanced + C/wasm, drawn by the Three.js WebGPU renderer instead of WebGL. | Best of group 1 from 500k cubes up (63 fps at 1M against 55 for WebGL); still 64 B per cube per frame. |
| **D-** | 2. Raw WebGPU + CPU Sim | JS Sim | `gjs` | No engine: raw WebGPU draws each cube from a compact 32-byte record, but JavaScript still moves every cube. | Half the upload of Three.js, but the JavaScript math dominates (15 fps at 1M). |
| **C** | 2. Raw WebGPU + CPU Sim | C/wasm 32B | `gc` | Raw WebGPU fed by the C/wasm SIMD simulation: 32 bytes per cube uploaded every frame. | Fast CPU math and half the upload of Three.js; one CPU core still moves every cube (88 fps at 1M). |
| **C** | 2. Raw WebGPU + CPU Sim | C/wasm 16B | `gc16` | Like C/wasm 32B, but each cube is packed into 16 bytes (half-precision numbers), halving the upload. | Half the upload of C/wasm 32B; the packing costs CPU time, so it wins only where the upload is the bottleneck. |
| **C+★** | 2. Raw WebGPU + CPU Sim | C/wasm Threads | `gct` | C/wasm 16B spread over several CPU cores: Web Workers share one WebAssembly memory and each moves its own slice of the cubes. | Best of group 2 (120 fps at 1M on 4 threads); every cube still crosses to the GPU every frame. Needs: WebGPU and a cross-origin isolated page (run python3 serve.py); locked on hosts without COOP/COEP headers, such as the artifact page. |
| **B** | 3. GPU-Resident & Hybrid | Compute 0-Copy | `gpu` | The cubes live in GPU memory and a compute shader moves them. The CPU sends 384 bytes of commands and 80 bytes of view data per frame. | CPU cost falls to about 0.07 ms per frame, but every cube is still drawn, even off-screen ones. |
| **B+★** | 3. GPU-Resident & Hybrid | Hybrid + Cull | `hybrid` | Compute 0-Copy plus culling: the compute shader also drops cubes outside the camera view and draws the rest with one indirect draw. C/wasm still runs the gameplay. | Best of group 3: the same 0.07 ms of CPU, and off-screen cubes cost nothing to draw. |
| **A★** | 4. Resident Ultra | Ultra | `ultra` | Everything on the GPU from the start: no cube data is ever uploaded. Cubes hidden behind nearer cubes are skipped (Hi-Z occlusion culling), and each cube is drawn as a 7-vertex hexagon instead of a 24-vertex box. | Best of group 4: 2.5× less GPU time than Hybrid at 1M, 93 fps at 8M. Occlusion culling pays from about 2M cubes. |
| **A-** | 4. Resident Ultra | Ultra − HiZ | `ultra_nohz` | Ultra with occlusion culling switched off: frustum culling and hexagons only. | Ablation: the gap to Ultra is what occlusion culling buys (23% at 8M, 1.7× at 64M; below 2M it costs a little). |
| **A-** | 4. Resident Ultra | Ultra − Hex | `ultra_box` | Ultra drawing ordinary 24-vertex boxes instead of hexagons. | Ablation: the gap to Ultra is what hexagon cubes buy (9 to 22% of GPU time). |
| **S★** | 5. Resident Raster | Raster | `raster` | Small cubes use a compute shader. Large cubes and cubes near the camera use triangles. A depth pyramid lets the GPU skip hidden cubes. Each cube stores 24 bytes of motion data. | Dense views can save many pixel writes. Compare GPU time with Raster − HiZ to see whether the extra passes pay off on this device. WebGPU. Raster uses 32-bit pixels when atomic-vec2u-min-max is unavailable. |
| **S-** | 5. Resident Raster | Raster 32 | `raster32` | Raster forced onto 32-bit pixels (20-bit depth, 5-bit palette, 7-bit shade) even where 64-bit atomics exist. | Ablation: the gap to Raster is what 64-bit atomics buy. Identical to Raster on GPUs without them. |
| **A+** | 5. Resident Raster | Raster − HiZ | `raster_nohz` | Raster visits every cube in view, including the ones completely hidden by other cubes. | This comparison removes the depth pyramid and second phase. It can run faster in open views with little overlap. |
| **A+** | 5. Resident Raster | Raster − EZ | `raster_noez` | Every covered compute pixel issues an atomic write, even where a nearer cube already covers it. | This isolates the cost of issuing atomic writes for hidden pixels. The depth test still records visibility for the next frame. |
| **A+** | 5. Resident Raster | Raster 32 B | `raster_stored` | Raster reading Ultra's stored 32-byte cubes plus a colour, instead of 24 bytes with everything else recomputed. | The motion update reads and writes 64 B per cube, compared with 48 B for Raster. Drawing can read more data. The largest state buffer needs 32 B per cube. |

## Build, run, test

```sh
sh build.sh              # needs clang >= 15 with the wasm32 target, and lld
python3 serve.py 8091    # http://localhost:8091 (cross-origin isolated, so every version runs)
```

Headless with no GPU (Chromium + SwiftShader WebGPU):

```text
--enable-unsafe-webgpu --enable-features=Vulkan --use-vulkan=swiftshader --use-angle=vulkan --use-webgpu-adapter=swiftshader
```

SwiftShader checks correctness and work counts, not speed. It has no 64-bit atomics (Raster runs 32-bit) and 1 GiB buffers (134M Raster cubes; a 128M frame takes about 2 minutes). The Three.js versions import three@0.170.0 from cdn.jsdelivr.net through the page's import map; without that host they fail to start and show as skipped, with the reason.

```js
// Playwright: describe the page, render one frame of a version, read its stats
await page.goto('http://localhost:8091/');
await page.waitForFunction(() => window.__bench?.describe);
const about = await page.evaluate(() => __bench.describe());
await page.evaluate(async () => { __bench.pause(true); __bench.count(1000000); await __bench.setMode('raster'); });
const png = await page.evaluate(() => __bench.snap('image/png'));
const stats = await page.evaluate(() => __bench.debug());
```

With `pause(true)`, each `snap()` still submits one simulation step. Compare matching snapshot numbers after each mode switch. The first Raster frame seeds the visibility bits. Use the second to exercise both phases.

Run `node tests/raster-smoke.cjs` with Playwright and Chrome installed for a local WebGPU comparison of Raster with and without Hi-Z. Run `node --test tests/gpu-timer.cjs` to exercise timestamp backpressure and failed readbacks without a GPU.

## Hooks: `window.__bench`

| `window.__bench.` | What it does |
|---|---|
| `describe()` | everything this page explains, as JSON: groups, versions with grades, options, live-panel fields, result fields, terms, device |
| `modes()` | every version: id, group, grade, best in group, plain and technical description, needs, and whether it runs on this device |
| `explain(idOrTerm)` | one version (by id) or one term, option or live-panel field (by name), in plain words |
| `count(n)` | choose the object count (one of the Objects options this GPU can hold); true if accepted, false and no change otherwise |
| `setMode(id)` | switch to a version, returning true when ready or false for an invalid or unavailable version |
| `bench()` | run the suite chosen in the page; results then in results |
| `results` | the last finished run, with fields explained (same as Copy JSON) |
| `report()` | the last run as the Markdown report (same as Copy Markdown Report) |
| `info()` | device features and limits as granted, cube ceilings, 64-bit atomics |
| `passes()` | Ultra and Raster pass names with the latest completed GPU timings in ms, or null timings if unavailable |
| `debug()` | Ultra and Raster visibility stats, including Raster pixel coverage, queue lengths, deferred bits, hidden and subpixel counts |
| `snap(type)` | read back the current frame as a data URL |
| `pause(on)` | freeze the animation (render the identical frame in two versions) |
| `zoom(on)` | the Zoom Inside camera |
| `camera({yaw, pitch, dist})` | manual camera, e.g. {yaw: 0.7, pitch: 0.04, dist: 9} is inside the cloud |
| `pulse()` | a C/wasm shockwave |
| `freezeFrustum()` | toggle the frozen culling frustum (Hybrid) |

## Result rows (`__bench.results.results[]`, Copy JSON)

| Field | Meaning |
|---|---|
| `id` | stable version id |
| `name` | version name |
| `grade` | expected speed class of the technique, S fastest to F slowest |
| `best` | true for the best version of its group |
| `group` | group id (three, cpu, gpu, ultra, raster) |
| `plain` | what the version does, in plain words |
| `skipped` | why the version did not run at this count |
| `frames` | frames measured |
| `fps` | frames shown per second (capped by the display refresh) |
| `frameP50` | median time between frames, ms |
| `frameP95` | 95th-percentile time between frames, ms |
| `cpu` | CPU ms per frame (sim + sync + render) |
| `cpuP50` | median CPU ms per frame |
| `cpuP95` | 95th-percentile CPU ms per frame |
| `sim` | CPU ms moving the cubes |
| `sync` | CPU ms handing data to the GPU |
| `render` | CPU ms recording and submitting GPU commands |
| `gpuSamples` | frames with a valid timestamp readback, zero when timing is unavailable |
| `gpu` | GPU ms per frame from timestamp queries (null where unavailable) |
| `uploadMB` | MiB sent CPU to GPU per frame |
| `uploadGBs` | GB/s that upload needs at the measured fps |
| `threads` | CPU threads (C/wasm Threads) |
| `transport` | upload method for group 2: write = queue.writeBuffer, ring = MAP_WRITE ring ×3 |
| `drawn` | cubes drawn after culling (GPU-created versions) |
| `atomics` | Raster pixel format in use: 64 or 32 bit |
| `earlyZ` | Raster early-z on or off |
| `bodyBytes` | bytes of state stored per cube |
| `stateLayout` | how that state is laid out in GPU buffers |
| `hardware` | Raster: big cubes drawn as hardware triangles |
| `coop` | Raster: mid-size cubes drawn by the cooperative pass |
| `fallback` | why 64-bit atomics were not used |
| `occlusion` | Raster occlusion culling on or off |
| `hidden` | Raster cubes rejected by Hi-Z |
| `tiny` | Raster cubes whose projected bounds cover no pixel centre |
| `gpuPasses` | Mean GPU ms per pass for Ultra and Raster, keyed by pass name |

## Rules that keep results comparable

- Every version simulates the same scene: the same generator (`makeScene` on the CPU, `GEN_WGSL` on the GPU), the same step (`stepJS`, `step*` in `src/sim.c`, `advance()` in WGSL) and the same constants (`P`). Changing one means changing all, then re-checking frames with `pause(true)` and `snap()`.
- Grades describe expected performance. The historical RTX 4090 results in README.md predate two-phase Raster. When a technique changes, update its `grade` and `why`, and the README tables, together.
- `benchmarks/ridge-flight/` loads `dist/sim_st.wasm`, pins its hash, and uses the exports `cmd_bytes`, `vp_ptr`, `cmd_ptr` and the 8-argument `build_cmd_frame`. Keep `src/sim.c` and its build flags unchanged unless that bench is updated too.
- `dist/index.html` is generated by `build.sh`; edit `src/index.html`.

## Resident2d

The 2D twin: one deterministic scene of N spinning, pulsing squares orbiting a central mass in a disk of radius 1, drawn by **15 versions in 5 groups**. Open `dist/2d/index.html` (served at `/2d/` by `serve.py`). Same conventions as Resident3d: `const MODES` in `src/2d/index.html` is the source of truth, followed by `TIERS`, `GRADES`, `GRADE_NOTE`, `HUD_HELP`, `OPTIONS_HELP`, `GLOSSARY`, `MAP_3D_2D` (the "3D → 2D" table), `RESULT_FIELDS`, `AGENT_NOTE`, `HOOKS`; the page and `__bench.describe()` render from them, and the tables below are copies of `describe()`.

The rule that makes it work: **draw order = sprite index** (a higher index is on top) in every version. Hardware versions write depth `(i + 1) / 2^24` with compare `greater` (exact up to 16M); Raster2d keeps `atomicMax(pixel, i + 1)`; Canvas 2D and PixiJS draw in index order.

### Map of `src/2d/index.html`

- Scene: `SCENE` constants, `hash2d` / `colorOf` (JS), `init()` / `step16()` / `step8()` in `src/2d/sim2d.c`, `stepJS` (JS twin), and in WGSL `COMMON_WGSL` (`hash2d`, `sizeOf`, `angleOf`, `scaleOf`, `colorOf`, `depthOf`, `advance()`, `onScreen`, `place`), `GEN_WGSL` (GPU-made scene).
- Versions: `canvasPath`, `pixiPath` (group 1; PixiJS 8.24.0 from cdn.jsdelivr.net via the import map), `cpuGpuPath` (group 2; `REC16_WGSL`, `REC8_WGSL`), `residentPath` (group 3; `groupThreeWGSL`, `INST_WGSL`), `ultraPath` (group 4; `ultraCullWGSL`, `ULTRA_DRAW_WGSL`, `ULTRA_BLEND_WGSL`), `rasterPath` (group 5; `rasterWGSL`, `RASTER_CLEAR_WGSL`, `rasterHwWGSL`, `RASTER_RESOLVE_WGSL`).
- Caps: `capOf` (Canvas 2D 100k, Pixi Sprites 250k, CPU versions 1M, GPU-made `GPU_BIND / 8`, and `DEPTH_MAX` = 2^24 − 1 for Ultra2d and Ultra2d − F2B, whose depth keys are exact f32 integers only that far), `COUNTS`, `SWEEP_COUNTS`, `INLINE_MAX` (64 px²: the Raster2d hardware hand-off).
- Runner and UI: `setMode`, `frame`, `measureMode`, `runSuite`, `drawResults`, `reportMarkdown`, `describe`, `window.__bench`.

### 3D → 2D

| Saving | Resident3d (cubes) | Resident2d (sprites) | Versions |
|---|---|---|---|
| **Compiled math** | C/wasm SIMD128 moves 4 cubes per instruction instead of JavaScript. | The same: C/wasm moves 4 sprites per instruction. | `pxc, gc` |
| **Smaller records** | 64 B matrix → 32 B → 16 B (f16 + snorm16) per cube per frame. | 16 B → 8 B (snorm16 position, unorm16 angle and size). PixiJS uploads about 48 to 80 B per sprite. | `gc8` |
| **GPU-resident state** | Cubes live in GPU memory; the CPU sends a 384 B packet. | The same, with a 320 B packet (no frustum planes, just a view rectangle). | `gpu` |
| **Culling + indirect draw** | Frustum culling with workgroup compaction and drawIndexedIndirect. | Viewport culling with the same compaction and drawIndirect. | `hybrid` |
| **Occlusion culling** | Two-phase Hi-Z: draw last frame's visible cubes, build a depth pyramid, test the rest. | Gets simpler: the draw order is the depth (the index), so walking the sprites from the top index down, with an order-preserving compaction, draws exactly front to back and plain early-z rejects hidden pixels. No pyramid, no second phase, no sort. | `ultra vs ultra_b2f` |
| **Fewer vertices** | A cube drawn as a 7-vertex hexagon instead of a 24-vertex box. | Already minimal: a square is a 4-vertex strip with no index buffer. The 2D saving here is dropping blending for a depth test. | `ultra vs ultra_blend` |
| **Procedural attributes** | 24 B of moving state; size, spin, axis and colour from a hash. | 16 B of moving state (position, velocity); size, spin, phase and colour from a hash. | `ultra, raster` |
| **Compute rasterizer** | 64-bit atomicMax packs exact depth and colour; 32-bit fallback quantizes both. | Gets stronger: 32 bits hold the top sprite's index, which is exact painter's order. Colour is recomputed from the index at the end. No optional feature, identical on every GPU. | `raster` |
| **Early-z in the rasterizer** | A separate per-pixel depth hint buffer. | No extra buffer: read the pixel itself; the key is the order. | `raster vs raster_noez` |
| **Big shapes to hardware** | Cooperative pass for mid-size cubes; big ones drawn as hexagons and merged by a resolve pass. | Big sprites go to triangles whose fragment shader does the same atomicMax into the same buffer: no merge. | `raster vs raster_allsw` |

### Versions

- **1. Canvas 2D & PixiJS Baselines**: Pixi + C (`pxc`, D+★). The browser's 2D canvas and the PixiJS engine. The CPU moves every sprite and the engine packs and uploads every sprite every frame.
- **2. Raw WebGPU + CPU Sim**: C/wasm 8B (`gc8`, C+★). No engine. The CPU moves the sprites (JavaScript or C/wasm) and uploads a 16 or 8-byte record per sprite every frame.
- **3. GPU-Resident & Hybrid**: Hybrid + Cull (`hybrid`, B+★). The sprites live and move in GPU memory. The CPU sends a 320-byte command packet per frame.
- **4. Resident Ultra2d**: Ultra2d (`ultra`, A★). Created on the GPU and never uploaded. Visible sprites are drawn front to back so hidden pixels are never coloured.
- **5. Resident Raster2d**: Raster2d (`raster`, S★). Small sprites skip triangles: a compute shader writes their pixels, and each pixel keeps the top sprite's index. Up to 256M sprites.

| Grade | Group | Button | `id` | What it does | Why this grade |
|:---:|---|---|---|---|---|
| **F** | 1. Canvas 2D & PixiJS Baselines | Canvas 2D | `canvas` | The browser's built-in 2D canvas, the usual way: JavaScript moves every sprite, then sets a transform and fills a rectangle for each one. | Slowest: one drawing call per sprite, all on the CPU. Capped at 100k sprites to keep the browser responsive. |
| **E** | 1. Canvas 2D & PixiJS Baselines | Pixi Sprites | `pxsprite` | PixiJS the usual way: one Sprite object per sprite in a scene graph. JavaScript moves every sprite and PixiJS walks the scene and batches the sprites into draw calls every frame. | PixiJS batches well, but every sprite is a JavaScript object whose transform the engine rebuilds every frame. Capped at 250k sprites. Needs: PixiJS from cdn.jsdelivr.net. |
| **D** | 1. Canvas 2D & PixiJS Baselines | Pixi Particles | `pxpart` | PixiJS's fast path for many sprites: a ParticleContainer of light Particle objects. JavaScript still moves every sprite; PixiJS packs only the properties that change. | Best-practice PixiJS: no scene graph per sprite. JavaScript math and the per-frame upload remain. Needs: PixiJS from cdn.jsdelivr.net. |
| **D+★** | 1. Canvas 2D & PixiJS Baselines | Pixi + C | `pxc` | The same ParticleContainer, but C compiled to WebAssembly moves the sprites (SIMD: 4 sprites per instruction). JavaScript only copies the results into the particles. | Best of group 1: the fair engine baseline, with C doing the math. PixiJS still repacks and uploads every sprite every frame. Needs: PixiJS from cdn.jsdelivr.net. |
| **D-** | 2. Raw WebGPU + CPU Sim | JS Sim | `gjs` | No engine: raw WebGPU draws each sprite from a compact 16-byte record, but JavaScript still moves every sprite. | A third of PixiJS's per-sprite upload, but the JavaScript math dominates. Needs: WebGPU. |
| **C** | 2. Raw WebGPU + CPU Sim | C/wasm 16B | `gc` | Raw WebGPU fed by the C/wasm SIMD simulation: 16 bytes per sprite uploaded every frame. | Fast CPU math and a small upload; one CPU core still moves every sprite. Needs: WebGPU. |
| **C+★** | 2. Raw WebGPU + CPU Sim | C/wasm 8B | `gc8` | Like C/wasm 16B, but each sprite is packed into 8 bytes: 16-bit position, angle and size. Half the upload. | Best of group 2: half the upload of C/wasm 16B for a few SIMD instructions of packing. Every sprite still crosses to the GPU every frame. Needs: WebGPU. |
| **B** | 3. GPU-Resident & Hybrid | Compute 0-Copy | `gpu` | The sprites live in GPU memory and a compute shader moves them. The CPU sends only a 320-byte command packet per frame. | CPU cost falls to a fraction of a millisecond, but every sprite is still drawn, even off-screen ones. Needs: WebGPU. |
| **B+★** | 3. GPU-Resident & Hybrid | Hybrid + Cull | `hybrid` | Compute 0-Copy plus culling: the compute shader also drops sprites outside the view and draws the rest with one indirect draw. C/wasm still runs the gameplay. | Best of group 3: the same tiny CPU cost, and off-screen sprites cost nothing to draw. Needs: WebGPU. |
| **A★** | 4. Resident Ultra2d | Ultra2d | `ultra` | Everything on the GPU from the start: no sprite data is ever uploaded. Visible sprites are drawn front to back, so the depth test throws away the hidden pixels before they are coloured. Stores only position and velocity; size, spin and colour are recomputed. | Best of group 4: no upload ever, a 4-byte index per visible sprite instead of a 16-byte record, and almost no overdraw in a dense disk. Needs: WebGPU. |
| **A-** | 4. Resident Ultra2d | Ultra2d − F2B | `ultra_b2f` | Ultra2d drawing in the natural order, back to front: every sprite's pixels are coloured, then painted over by the ones in front. | Ablation: the gap to Ultra2d is what front-to-back early-z buys. It grows with overlap (more sprites per pixel). Needs: WebGPU. |
| **A-** | 4. Resident Ultra2d | Ultra2d Blend | `ultra_blend` | Ultra2d drawn the way 2D engines draw: every sprite back to front, in order, with alpha blending and no depth buffer. | Ablation: the gap to Ultra2d is what swapping blending for a depth test buys. Blending reads and writes every covered pixel of every sprite. Needs: WebGPU. |
| **S★** | 5. Resident Raster2d | Raster2d | `raster` | Small sprites skip the triangle hardware: a compute shader works out their pixels itself, and each pixel keeps the index of the top sprite with one 32-bit atomic. The colour is looked up from that index at the end. Only big sprites use triangles. | Expected best overall: one pass, 16 B per sprite, and a sprite of a few pixels costs a few atomics instead of two triangles. Works on every WebGPU GPU: no 64-bit atomics needed. Needs: WebGPU. |
| **A+** | 5. Resident Raster2d | Raster2d − EZ | `raster_noez` | Raster2d without the early-z check: every covered pixel of every sprite does an atomic write, even where a sprite in front already owns it. | Ablation: the gap to Raster2d is what early-z buys. It grows with overlap. Needs: WebGPU. |
| **A+** | 5. Resident Raster2d | Raster2d − HW | `raster_allsw` | Raster2d drawing every sprite in the compute shader, however big, with no hand-off of big sprites to the triangle hardware. | Ablation: the same as Raster2d in the default view (every sprite is small); zoomed in, one thread per big sprite stalls its neighbours, and the gap is what the hardware hand-off buys. Needs: WebGPU. |

### Hooks: `window.__bench` (Resident2d)

| `window.__bench.` | What it does |
|---|---|
| `ready` | a promise that resolves once the page has started (WebGPU device, first version) |
| `describe()` | everything this page explains, as JSON |
| `modes()` | every version with whether it runs on this device |
| `explain(idOrTerm)` | one version (by id) or one term, option or live-panel field (by name), in plain words |
| `count(n)` | choose the object count (one of the Objects options); true if accepted |
| `setMode(id)` | switch to a version; resolves true once it renders |
| `bench()` | run the suite chosen in the page; results then in results |
| `results` | the last finished run, with fields explained (same as Copy JSON) |
| `report()` | the last run as the Markdown report |
| `info()` | device features and limits as granted, sprite ceilings |
| `debug()` | the active version's latest GPU stats: drawn, hardware sprites, GPU ms |
| `snap(type)` | read back the current frame as a data URL |
| `pause(on)` | freeze the animation (render the identical frame in two versions) |
| `zoom(on)` | the Zoom In camera |
| `camera({x, y, zoom})` | manual camera; the disk has radius 1 and zoom 1 fits it |
| `pulse()` | a C/wasm shockwave |

Playwright: as for Resident3d, but open `/2d/` and `await __bench.ready` first. `pause(true)` freezes the scene so `snap()` frames of two versions can be diffed. Headless, PixiJS needs cdn.jsdelivr.net (route it to a local `pixi.js@8.24.0/dist/pixi.min.mjs` if the host is blocked); without it the three PixiJS versions show as skipped with the reason.

### Result rows (Resident2d)

| Field | Meaning |
|---|---|
| `id` | stable version id |
| `name` | version name |
| `grade` | expected speed class of the technique, S fastest to F slowest |
| `best` | true for the best version of its group |
| `group` | group id (base, cpu, gpu, ultra, raster) |
| `plain` | what the version does, in plain words |
| `skipped` | why the version did not run at this count |
| `frames` | frames measured |
| `fps` | frames shown per second (capped by the display refresh) |
| `frameP50` | median time between frames, ms |
| `frameP95` | 95th-percentile time between frames, ms |
| `cpu` | CPU ms per frame (sim + sync + render) |
| `cpuP50` | median CPU ms per frame |
| `cpuP95` | 95th-percentile CPU ms per frame |
| `sim` | CPU ms moving the sprites |
| `sync` | CPU ms handing data to the GPU |
| `render` | CPU ms recording and submitting draw commands |
| `gpu` | GPU ms per frame from timestamp queries (null where unavailable) |
| `uploadMB` | MiB sent CPU to GPU per frame (engines: estimated from their vertex format) |
| `uploadGBs` | GB/s that upload needs at the measured fps |
| `drawn` | sprites drawn after culling (hybrid and GPU-created versions) |
| `hardware` | Raster2d: big sprites handed to the hardware triangle rasterizer |
| `earlyZ` | Raster2d early-z on or off |
| `bodyBytes` | bytes of state stored per sprite on the GPU |
| `count` | sprites in the scene |

### Rules (Resident2d)

- Scene constants and formulas live in four places that must agree: `SCENE` + `stepJS` (JS), `src/2d/sim2d.c`, `COMMON_WGSL` + `GEN_WGSL`. Change all four, then diff `snap()` frames.
- Draw order is the index everywhere. Ultra2d's compaction preserves it (`ultraCullWGSL`: `count` → one-workgroup `scan` → `scatter` by rank), so its front-to-back claim is exact; Hybrid's atomic compaction does not, which is fine because it relies on the depth test only. Ultra2d Blend draws all N in order because blending needs exact order.
- The size pulse uses `|p|` after the move, unsoftened, in every version (`step16`/`step8`, `stepJS`, `scaleOf(i, p)` in WGSL).
- `src/2d/sim2d.c` is separate from `src/sim.c`: the Ridge flight bench pins `dist/sim_st.wasm`, which Resident2d does not touch.
- Grades are provisional (taken from the Resident3d ladder) until real-GPU 2D runs are recorded; then update `grade` / `why` and these tables together.

