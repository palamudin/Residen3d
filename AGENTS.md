# AGENTS.md

Entry point for coding agents (and for people who like a short map). For results and the reasoning behind each technique, see [README.md](README.md).

## What this is

Residen3d is a browser 3D benchmark. One deterministic scene of orbiting, spinning cubes is drawn by **18 versions** ("modes", each with a stable `id`) in **5 groups**, from plain Three.js to a WebGPU compute rasterizer, so the cost of each technique can be measured on any machine. Everything runs in one self-contained HTML page.

Grade = expected speed of the technique at 1M+ cubes in the default view, S fastest to F slowest; + and - order versions within a letter. ★ = the best version in its group. Versions tagged "ablation" are their group's best with one technique switched off, to measure what it buys, so they grade lower on purpose. Real results depend on the GPU and the view: zoomed inside the cloud, occlusion culling (Ultra and Raster) matters more.

Best version of each group:

- **1. Three.js Baselines**: Three WebGPU (`twgpu`, D+★). The three.js engine. The CPU moves every cube and uploads a 64-byte matrix per cube every frame.
- **2. Raw WebGPU + CPU Sim**: C/wasm Threads (`gct`, C+★). No engine. The CPU moves the cubes (JavaScript or C/wasm) and uploads a 32 or 16-byte record per cube every frame.
- **3. GPU-Resident & Hybrid**: Hybrid + Cull (`hybrid`, B+★). The cubes live and move in GPU memory. The CPU sends 384 bytes of commands and 80 bytes of view data per frame.
- **4. Residen3d Ultra**: Ultra (`ultra`, A★). Created on the GPU and never uploaded. Hidden cubes are skipped, and cubes are drawn as 7-vertex hexagons.
- **5. Residen3d Raster**: Raster (`raster`, S★). A compute shader draws small cubes. Hi-Z can skip hidden cubes. Up to 256M cubes.

## Where things are

| Path | What it is |
|---|---|
| `src/index.html` | The whole app: UI, version catalog, JS and WGSL for every version, benchmark runner, exports, test hooks. Edit this, then build. |
| `src/sim.c` | Freestanding C compiled to WebAssembly (SIMD128): body stepping, f16/snorm16 packing, mat4 expansion, the gameplay "director" and frustum planes. |
| `build.sh` | `clang` → `dist/sim_st.wasm` (single-threaded) and `dist/sim_mt.wasm` (shared memory), then inlines both as base64 into `dist/index.html`. |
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
| **A★** | 4. Residen3d Ultra | Ultra | `ultra` | Everything on the GPU from the start: no cube data is ever uploaded. Cubes hidden behind nearer cubes are skipped (Hi-Z occlusion culling), and each cube is drawn as a 7-vertex hexagon instead of a 24-vertex box. | Best of group 4: 2.5× less GPU time than Hybrid at 1M, 93 fps at 8M. Occlusion culling pays from about 2M cubes. |
| **A-** | 4. Residen3d Ultra | Ultra − HiZ | `ultra_nohz` | Ultra with occlusion culling switched off: frustum culling and hexagons only. | Ablation: the gap to Ultra is what occlusion culling buys (23% at 8M, 1.7× at 64M; below 2M it costs a little). |
| **A-** | 4. Residen3d Ultra | Ultra − Hex | `ultra_box` | Ultra drawing ordinary 24-vertex boxes instead of hexagons. | Ablation: the gap to Ultra is what hexagon cubes buy (9 to 22% of GPU time). |
| **S★** | 5. Residen3d Raster | Raster | `raster` | Small cubes use a compute shader. Large cubes and cubes near the camera use triangles. A depth pyramid lets the GPU skip hidden cubes. Each cube stores 24 bytes of motion data. | Dense views can save many pixel writes. Compare GPU time with Raster − HiZ to see whether the extra passes pay off on this device. WebGPU. Raster uses 32-bit pixels when atomic-vec2u-min-max is unavailable. |
| **S-** | 5. Residen3d Raster | Raster 32 | `raster32` | Raster forced onto 32-bit pixels (20-bit depth, 5-bit palette, 7-bit shade) even where 64-bit atomics exist. | Ablation: the gap to Raster is what 64-bit atomics buy. Identical to Raster on GPUs without them. |
| **A+** | 5. Residen3d Raster | Raster − HiZ | `raster_nohz` | Raster visits every cube in view, including the ones completely hidden by other cubes. | This comparison removes the depth pyramid and second phase. It can run faster in open views with little overlap. |
| **A+** | 5. Residen3d Raster | Raster − EZ | `raster_noez` | Every covered compute pixel issues an atomic write, even where a nearer cube already covers it. | This isolates the cost of issuing atomic writes for hidden pixels. The depth test still records visibility for the next frame. |
| **A+** | 5. Residen3d Raster | Raster 32 B | `raster_stored` | Raster reading Ultra's stored 32-byte cubes plus a colour, instead of 24 bytes with everything else recomputed. | The motion update reads and writes 64 B per cube, compared with 48 B for Raster. Drawing can read more data. The largest state buffer needs 32 B per cube. |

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
