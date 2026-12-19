<div align="center">

# Resident

**Up to 256 million moving cubes · 18 rendering modes · Three.js, C/Wasm and WebGPU**

Select **Raster** to see how many cubes the GPU rejects using its depth pyramid. Switch to **Raster − HiZ** to measure the cost of that test. The live panel shows GPU time by pass, and the exported report counts valid timing samples. The 256M setting requires a storage buffer limit of at least 2,048,000,000 bytes and enough available GPU memory for all buffers.

[![WebGPU](https://img.shields.io/badge/WebGPU-WGSL_Compute_%2B_Indirect-059669?style=flat-square)](#why-resident-is-faster-the-5-bottlenecks)
[![WebAssembly](https://img.shields.io/badge/Wasm-Clang_SIMD128_%2B_Threads-0284c7?style=flat-square)](#2-structure-of-arrays--freestanding-clang-simd128-68x-faster-math)
[![Binary Size](https://img.shields.io/badge/Wasm_Core-10.5_KB_(0_libc_%2F_0_Emscripten)-d97706?style=flat-square)](#rebuilding-from-c-source)
[![Three.js](https://img.shields.io/badge/Baselines-Three.js_r170_(WebGL_%26_WebGPU)-475569?style=flat-square)](#benchmark-results-1000000-dynamic-cubes)
[![License: MIT](https://img.shields.io/badge/License-MIT-34d399?style=flat-square)](LICENSE)

*Two sibling benchmarks with one method. **Resident3d**: an empirical, apples-to-apples browser 3D architecture benchmark comparing **18 graded versions in 5 groups** on one deterministic scene, from 10,000 to 256,000,000 cubes. **Resident2d**: the same savings applied to 2D sprites, **15 graded versions in 5 groups** against Canvas 2D and PixiJS, up to 256,000,000 sprites.*

**People:** open the page and hover any button or option, or read the [versions table](#versions-at-a-glance-grades) and [glossary](#glossary). **Agents:** start at [`AGENTS.md`](AGENTS.md).

</div>

---

## Resident3d and Resident2d

Resident is two pages built the same way:

| Page | Open | Scene | Baseline engine | Source |
|---|---|---|---|---|
| **Resident3d** | `dist/index.html` (served at `/`) | 3D cubes orbiting, spinning, riding a wave | Three.js | `src/index.html`, `src/sim.c` |
| **Resident2d** | `dist/2d/index.html` (served at `/2d/`) | 2D squares orbiting, spinning, pulsing | Canvas 2D and PixiJS v8 | `src/2d/index.html`, `src/2d/sim2d.c` |

`sh build.sh` builds both; `python3 serve.py 8091` serves both (`http://localhost:8091/` and `http://localhost:8091/2d/`). Each page links to the other.

### Resident2d: the 3D savings, applied in 2D

Resident2d takes each saving from Resident3d and asks what it becomes for flat sprites. The key difference: **in 2D the draw order is known up front.** A sprite with a higher index is always on top, in every version from Canvas 2D to the compute rasterizer, so the depth of a sprite *is* its index. That makes several 3D techniques simpler and some stronger:

- **Occlusion culling needs no Hi-Z pyramid.** Ultra2d walks the sprites from the top index down and compacts the visible ones without reordering them (count, scan, scatter), so its indirect draw runs exactly front to back, and plain hardware early-z rejects every hidden pixel. No second phase, no sort. The depth buffer holds the index as an f32, exact up to 2^24, so Ultra2d stops at 16M sprites; Raster2d's integer keys go to 256M.
- **The compute rasterizer needs no 64-bit atomics.** Resident3d packs depth and colour into 64 bits (or quantizes both into 32). Raster2d stores only `index + 1` per pixel: `atomicMax` keeps the highest index, which is exactly painter's order, and the colour is recomputed from the index at the end. 32 bits are exact, so it is identical on every WebGPU GPU.
- **Early-z needs no extra buffer.** The pixel itself is the depth: an `atomicLoad` skips sprites already covered.
- **Big sprites need no merge pass.** Sprites over 64 px² go to the triangle hardware, and its fragment shader does the same `atomicMax` into the same pixel buffer.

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

Best version of each Resident2d group:

- **1. Canvas 2D & PixiJS Baselines**: Pixi + C (`pxc`, D+★). The browser's 2D canvas and the PixiJS engine. The CPU moves every sprite and the engine packs and uploads every sprite every frame.
- **2. Raw WebGPU + CPU Sim**: C/wasm 8B (`gc8`, C+★). No engine. The CPU moves the sprites (JavaScript or C/wasm) and uploads a 16 or 8-byte record per sprite every frame.
- **3. GPU-Resident & Hybrid**: Hybrid + Cull (`hybrid`, B+★). The sprites live and move in GPU memory. The CPU sends a 320-byte command packet per frame.
- **4. Resident Ultra2d**: Ultra2d (`ultra`, A★). Created on the GPU and never uploaded. Visible sprites are drawn front to back so hidden pixels are never coloured.
- **5. Resident Raster2d**: Raster2d (`raster`, S★). Small sprites skip triangles: a compute shader writes their pixels, and each pixel keeps the top sprite's index. Up to 256M sprites.

Grades for Resident2d follow the measured Resident3d ladder and are provisional until 2D runs on real GPUs are in; the full versions table, hooks and result fields are in [`AGENTS.md`](AGENTS.md#resident2d). Headless (SwiftShader, CPU-emulated GPU, so correctness only): all 15 versions render the same scene; the hardware-triangle versions agree with Raster2d on 97 to 99% of covered pixels at 100k sprites in the default view (the rest are sprite edges, where the hardware's edge rule and the compute test disagree, and the 16-bit angle of the record versions), and Ultra2d agrees with Raster2d on 99.96% when zoomed in. Canvas 2D anti-aliases its edges, so it matches only in shape. Raster2d renders 16M sprites in one frame there.

![Resident2d Raster2d, 1M sprites, Zoom In camera](assets/resident2d-zoom.png)

*Raster2d, 1,000,000 sprites, Zoom In camera (headless render). Below: Matter Lab Studio, the Ridge flight bench, then Resident3d in detail.*

---

## Matter Lab 0.3

[Matter Lab](benchmarks/matter-lab/) now includes a fracture lab and a surface studio. Freeze timber, crush basalt, buckle an alloy column, reverse pressure on a hollow shell or cycle ceramic through heating and cooling. Scrub the timeline to the first broken bond, pin a run and change one condition. The [opposing strains experiment](benchmarks/matter-lab/#opposing-strains) shows how local expansion and contraction can hide damage in the average.

Run `node benchmarks/matter-lab/serve.cjs` from the repository root or double-click `benchmarks/matter-lab/Start-Matter-Lab.cmd` on Windows. Choose **Surface studio** for the mineral slab, lava and [PBR map exports](benchmarks/matter-lab/#bake-maps-for-another-renderer). Both views use Resident's staging ring and GPU timestamps with a SIMD WebAssembly fallback.

---

## Ridge flight functionality bench

From this repository root, run `node benchmarks/ridge-flight/run.mjs` (Node.js 24 LTS and Git). Open the printed localhost URL in Chrome or Edge. The page switches between the original Ridge WebGPU renderer, the same renderer with Resident C/Wasm flight and frustum inputs, and a reduced Three.js reference. Pick a duration or run the matched comparison. See the [flight bench instructions and original-author credits](benchmarks/ridge-flight/README.md).

This is separate from the 1M-cube benchmark below. The Three.js reference uses simpler shading; its timings are not a matched-work shader or renderer speedup.

---

![Resident 1,000,000 Cubes Benchmark Infographic](assets/resident-infographic.png)

## What Is Resident?

Most browser 3D apps hit a CPU and memory-bandwidth wall between **10,000 and 100,000 dynamic objects**—not because the user's GPU runs out of TeraFLOPS, but because JavaScript object graphs, `Matrix4` math, per-draw driver validation, and megabytes of per-frame CPU→GPU buffer copies starve the pipeline first.

**Resident** puts **eighteen versions of the same renderer, in five groups,** into a single self-contained page (`dist/index.html`), simulating the **exact same deterministic scene** every frame:
- From 10,000 up to **256,000,000 individual cubes** (the CPU-simulated versions stop at 1M) orbiting a central gravitational mass (`-G / r³`),
- Riding a radial vertical wave (`wave · sin(1.3t − 0.2r)`),
- Spinning continuously on unique unit axes (`quat(axis, spin · t + phase)`), so **every transform changes every frame**.

> [!IMPORTANT]
> **Headline Result (1,000,000 Cubes · Chrome 159 · 120 Hz Display):**
> - **Best-practice pure-JS `THREE.InstancedMesh`** spends **81.36 ms CPU/frame (12.2 FPS)** and uploads **61.0 MiB/frame**.
> - **Keeping Three.js** and simply aliasing `instanceMatrix` onto **freestanding C/Wasm SIMD128** cuts CPU cost **4.6× to 17.81 ms (55.4 FPS)** in WebGL—and **5.2× to 15.62 ms (63.0 FPS)** in `THREE.WebGPURenderer`.
> - **Packing 16-byte `f16 + snorm16` records across 4 Wasm `SharedArrayBuffer` threads** drops CPU time **11.3× to 7.17 ms**, hitting a locked **120.0 FPS** at 1,000,000 bodies purely from CPU RAM.
> - **Resident Hybrid (C/Wasm Gameplay Director + GPU-Resident WGSL Compute + Workgroup Indirect Culling)** cuts CPU cost **1,151× to 0.071 ms (71 µs)** and PCIe/IPC bus copy **160,000× to 384 Bytes/frame**, locking **120.8 FPS** (`6.41 ms` GPU pass).
> - *(Against naive `THREE.Mesh` at 100,000 objects—`190.84 ms` / `5.2 FPS` vs `0.073 ms` / `120.0 FPS`—Resident uses **2,617× less CPU**.)*

---

## Versions at a Glance: Grades

Every version button in the page carries a grade chip, and the panel under the buttons explains the selected version in plain words. The same text is below, generated from the page itself (`window.__bench.describe()`).

Grade = expected speed of the technique at 1M+ cubes in the default view, S fastest to F slowest; + and - order versions within a letter. ★ = the best version in its group. Versions tagged "ablation" are their group's best with one technique switched off, to measure what it buys, so they grade lower on purpose. Real results depend on the GPU and the view: zoomed inside the cloud, occlusion culling (Ultra and Raster) matters more.

**The best version of each group:**

- **1. Three.js Baselines**: Three WebGPU (`twgpu`, D+★). The three.js engine. The CPU moves every cube and uploads a 64-byte matrix per cube every frame.
- **2. Raw WebGPU + CPU Sim**: C/wasm Threads (`gct`, C+★). No engine. The CPU moves the cubes (JavaScript or C/wasm) and uploads a 32 or 16-byte record per cube every frame.
- **3. GPU-Resident & Hybrid**: Hybrid + Cull (`hybrid`, B+★). The cubes live and move in GPU memory. The CPU sends 384 bytes of commands and 80 bytes of view data per frame.
- **4. Resident Ultra**: Ultra (`ultra`, A★). Created on the GPU and never uploaded. Hidden cubes are skipped, and cubes are drawn as 7-vertex hexagons.
- **5. Resident Raster**: Raster (`raster`, S★). A compute shader draws small cubes. Hi-Z can skip hidden cubes. Up to 256M cubes.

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

<details>
<summary><b>What each grade letter means</b></summary>

| Grade | Technique class | Versions |
|:---:|---|---|
| **S** | Resident Raster draws small cubes in compute and checks for occlusion. | `raster` (S★), `raster32` (S-) |
| **A** | Everything on the GPU, plus occlusion culling and 7-vertex cubes (Resident Ultra). | `ultra` (A★), `ultra_nohz` (A-), `ultra_box` (A-), `raster_nohz` (A+), `raster_noez` (A+), `raster_stored` (A+) |
| **B** | Cubes live and move in GPU memory; the CPU sends only a command packet (group 3). | `gpu` (B), `hybrid` (B+★) |
| **C** | C/wasm moves the cubes on the CPU and uploads compact records to raw WebGPU (group 2). | `gc` (C), `gc16` (C), `gct` (C+★) |
| **D** | C/wasm feeding Three.js, or JavaScript feeding raw WebGPU. | `instc` (D), `twgpu` (D+★), `gjs` (D-) |
| **E** | Pure JavaScript feeding Three.js instancing. | `inst` (E) |
| **F** | One draw call per cube. | `mesh` (F) |

</details>

---

To verify the full capacity with Chrome and Playwright installed, run `node tests/raster-smoke.cjs` with `RESIDENT_256M=1` on a device with ample free VRAM. The default test uses 100,000 cubes. The larger check renders two frames and verifies the visibility counts. Use the timed suite for FPS measurements.

## Live Hardware Benchmark Capture

The historical 1M runs below counted only the 384-byte command packet for Compute and Hybrid. The current benchmark includes the 80-byte view uniform as well. The per-frame totals are 464 bytes for those two modes, 592 for Ultra and 640 for Raster.

![Live 1,000,000-Cube Benchmark Run](assets/benchmark-1m-screenshot.png)

### Benchmark Results @ 1,000,000 Dynamic Cubes

Measured on Windows 10 x64, Chrome 159.0, 120 Hz display, Cross-Origin Isolated (`COOP`/`COEP`), hardware `timestamp-query` enabled. Raw dataset: [`benchmarks/windows-chrome159-120hz-sweep.json`](benchmarks/windows-chrome159-120hz-sweep.json).

| Tier | Architecture Path | CPU Total | Sim | Sync / Upload | Submit | CPU P95 | GPU Pass | FPS | Copy / Frame | vs `Instanced JS` |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **1. Three.js** | `three.js Mesh (WebGL)` | *skipped* | — | — | — | — | — | — | *N uniforms* | *(190.8 ms @ 100k)* |
| **1. Three.js** | `three.js Instanced (JS)` | **81.36 ms** | 69.25 ms | 7.42 ms | 4.69 ms | 83.43 ms | — | 12.2 | 61.0 MiB | `1.0×` *(baseline)* |
| **1. Three.js** | `three.js Instanced + C/Wasm` | **17.81 ms** | 13.00 ms | 0.004 ms | 4.80 ms | 19.59 ms | — | 55.4 | 61.0 MiB | **`4.6×`** |
| **1. Three.js** | `three.js WebGPURenderer + C` | **15.62 ms** | 12.89 ms | 0.004 ms | 2.72 ms | 16.21 ms | — | 63.0 | 61.0 MiB | **`5.2×`** |
| **2. CPU → WebGPU** | `WebGPU + JS Sim (32B)` | **68.18 ms** | 66.88 ms | 1.21 ms | 0.09 ms | 69.01 ms | 5.62 ms | 14.6 | 30.5 MiB | **`1.2×`** |
| **2. CPU → WebGPU** | `WebGPU + C/Wasm SIMD (32B)` | **11.10 ms** | 9.80 ms | 1.22 ms | 0.08 ms | 12.01 ms | 4.61 ms | 88.0 | 30.5 MiB | **`7.3×`** |
| **2. CPU → WebGPU** | `WebGPU + C/Wasm Packed (16B)` | **11.73 ms** | 11.01 ms | **0.64 ms** | 0.08 ms | 12.13 ms | 5.26 ms | 83.4 | **15.3 MiB** | **`6.9×`** |
| **2. CPU → WebGPU** | `WebGPU + C/Wasm Threads (4T, 16B)` | **7.17 ms** | **6.45 ms** | **0.65 ms** | 0.07 ms | 8.34 ms | 4.63 ms | **120.0** | **15.3 MiB** | **`11.3×`** |
| **3. GPU-Resident** | `WebGPU Compute (Zero-Copy)` | **0.072 ms** | 0.003 ms | 0.008 ms | 0.060 ms | 0.085 ms | 6.44 ms | **119.6** | **384 B** | **`1,137×`** |
| **3. GPU-Resident** | `Hybrid C + Indirect Frustum Cull` | **0.071 ms** | 0.003 ms | 0.008 ms | 0.060 ms | 0.080 ms | 6.41 ms | **120.8** | **384 B** | **`1,151×`** |

<details>
<summary><b>Expand Full Multi-Scale Sweep Tables (25,000 · 100,000 · 500,000 Cubes)</b></summary>

#### 100,000 Cubes (Last Scale Where `THREE.Mesh` Survives)

| Architecture Path | CPU Total | Sim | Sync / Upload | Submit | GPU Pass | FPS | vs `THREE.Mesh` |
|---|---:|---:|---:|---:|---:|---:|---:|
| `three.js Mesh (WebGL)` | **190.84 ms** | 7.05 ms | 12.96 ms | 170.83 ms | — | 5.2 | `1.0×` |
| `three.js Instanced (JS)` | **8.36 ms** | 7.36 ms | 0.68 ms | 0.32 ms | — | 116.7 | `22.8×` |
| `three.js Instanced + C/Wasm` | **1.16 ms** | 0.80 ms | 0.002 ms | 0.36 ms | — | 120.0 | `165.0×` |
| `three.js WebGPURenderer + C` | **1.36 ms** | 0.82 ms | 0.002 ms | 0.54 ms | — | 120.4 | `140.0×` |
| `WebGPU + JS Sim (32B)` | **8.58 ms** | 7.26 ms | 1.26 ms | 0.06 ms | 0.61 ms | 113.1 | `22.2×` |
| `WebGPU + C/Wasm SIMD (32B)` | **1.99 ms** | 0.67 ms | 1.26 ms | 0.06 ms | 0.63 ms | 120.3 | `95.7×` |
| `WebGPU + C/Wasm Packed (16B)` | **1.57 ms** | 0.87 ms | **0.64 ms** | 0.06 ms | 0.87 ms | 120.0 | `121.4×` |
| `WebGPU + C/Wasm Threads (4T, 16B)` | **1.55 ms** | 0.84 ms | **0.65 ms** | 0.06 ms | 0.87 ms | 120.0 | `123.0×` |
| `WebGPU Compute (Zero-Copy)` | **0.084 ms** | 0.003 ms | 0.010 ms | 0.070 ms | 0.38 ms | 120.0 | `2,285×` |
| `Hybrid C + Indirect Frustum Cull` | **0.073 ms** | 0.004 ms | 0.008 ms | 0.061 ms | 0.38 ms | 120.0 | **`2,617×`** |

#### 500,000 Cubes

| Architecture Path | CPU Total | Sim | Sync / Upload | Submit | GPU Pass | FPS | Copy / Frame |
|---|---:|---:|---:|---:|---:|---:|---:|
| `three.js Instanced (JS)` | **41.32 ms** | 35.28 ms | 3.87 ms | 2.18 ms | — | 24.0 | 30.5 MiB |
| `three.js Instanced + C/Wasm` | **6.89 ms** | 4.69 ms | 0.003 ms | 2.20 ms | — | 119.9 | 30.5 MiB |
| `three.js WebGPURenderer + C` | **5.63 ms** | 4.16 ms | 0.002 ms | 1.47 ms | — | 120.2 | 30.5 MiB |
| `WebGPU + JS Sim (32B)` | **35.52 ms** | 34.80 ms | 0.63 ms | 0.08 ms | 2.77 ms | 27.9 | 15.3 MiB |
| `WebGPU + C/Wasm SIMD (32B)` | **3.94 ms** | 3.22 ms | 0.64 ms | 0.08 ms | 1.81 ms | 119.9 | 15.3 MiB |
| `WebGPU + C/Wasm Packed (16B)` | **4.56 ms** | 4.15 ms | **0.34 ms** | 0.07 ms | 1.78 ms | 120.0 | **7.6 MiB** |
| `WebGPU + C/Wasm Threads (4T, 16B)` | **3.64 ms** | 3.22 ms | **0.35 ms** | 0.07 ms | 1.77 ms | 120.3 | **7.6 MiB** |
| `WebGPU Compute (Zero-Copy)` | **0.075 ms** | 0.003 ms | 0.009 ms | 0.064 ms | 4.44 ms | 119.9 | **384 B** |
| `Hybrid C + Indirect Frustum Cull` | **0.073 ms** | 0.003 ms | 0.009 ms | 0.061 ms | 4.53 ms | 120.0 | **384 B** |

#### 25,000 Cubes

| Architecture Path | CPU Total | Sim | Sync / Upload | Submit | GPU Pass | FPS |
|---|---:|---:|---:|---:|---:|---:|
| `three.js Mesh (WebGL)` | **33.56 ms** | 1.73 ms | 3.23 ms | 28.60 ms | — | 29.6 |
| `three.js Instanced (JS)` | **2.10 ms** | 1.83 ms | 0.12 ms | 0.15 ms | — | 120.6 |
| `three.js Instanced + C/Wasm` | **0.41 ms** | 0.24 ms | 0.002 ms | 0.16 ms | — | 120.0 |
| `WebGPU + JS Sim (32B)` | **2.21 ms** | 1.83 ms | 0.33 ms | 0.06 ms | 0.09 ms | 58.3 |
| `WebGPU + C/Wasm SIMD (32B)` | **0.65 ms** | 0.19 ms | 0.40 ms | 0.06 ms | 0.08 ms | 120.6 |
| `WebGPU + C/Wasm Packed (16B)` | **0.53 ms** | 0.26 ms | 0.21 ms | 0.06 ms | 0.09 ms | 120.0 |
| `WebGPU + C/Wasm Threads (4T, 16B)` | **0.42 ms** | 0.24 ms | 0.11 ms | 0.06 ms | 0.09 ms | 120.0 |
| `WebGPU Compute (Zero-Copy)` | **0.083 ms** | 0.003 ms | 0.010 ms | 0.070 ms | 0.11 ms | 120.0 |
| `Hybrid C + Indirect Frustum Cull` | **0.080 ms** | 0.003 ms | 0.009 ms | 0.068 ms | 0.12 ms | 120.0 |

</details>

---

## Why Resident Is Faster: The 5 Bottlenecks

![Four Stages of Browser 3D Execution](assets/resident-architecture.png)

Comparing `THREE.Mesh` directly to `WebGPU + C/Wasm` normally conflates **five separate optimizations**. Resident adds intermediate fair baselines so every single jump is isolated and measured independently:

### 1. Draw Calls & Scene Graph Traversal (`190.8 ms` → `8.36 ms` @ 100k)
In `three.js Mesh`, 100,000 cubes allocate 100,000 `THREE.Mesh` objects on the V8 heap. Every frame, Three.js traverses the scene graph, recomputes `matrixWorld` from `position + quaternion + scale`, frustum-tests each bounding sphere in JS, and issues **100,000 WebGL draw calls** (`170.8 ms` in `renderer.render()` alone!). Switching to `THREE.InstancedMesh` collapses submission to **1 draw call** (`0.32 ms`), immediately shifting the bottleneck from the driver to JavaScript math (`69.25 ms` @ 1M).

### 2. Structure-of-Arrays + Freestanding Clang SIMD128 (`6.8×` Faster Math)
JavaScript simulation (`66.88–69.25 ms` @ 1M) executes scalar floating-point instructions and `Math.sin` / `Math.cos` calls one body at a time.

In [`src/sim.c`](src/sim.c), all 1,048,576 bodies live in a fixed **128 MiB WebAssembly linear memory arena** organized as **12 contiguous Structure-of-Arrays (SoA) `float32` streams** (`px, py, pz, vx, vy, vz, ax, ay, az, phase, spin, scale`):
- **4-Wide SIMD128 (`wasm_simd128.h`)**: Every `v128_t` instruction advances 4 bodies in lockstep with sequential unit-stride L1/L2 cache prefetches.
- **Fused `sincos_turns()`**: Range-reduces turns to $[-\frac{\pi}{2}, \frac{\pi}{2}]$ once and evaluates both $\sin$ (degree-9) and $\cos$ (degree-8) off the **shared $x^2$ register** (`~2.3e-5` max error), eliminating 11 vector instructions per 4 bodies.
- **Zero-Copy TypedArray Aliasing into Three.js (`instc` & `twgpu`)**: Even *without* leaving Three.js, `step_mat4()` expands SIMD quaternions into 64-byte column-major `mat4x4` arrays in Wasm RAM, and Three.js wraps that exact pointer via `new THREE.InstancedBufferAttribute(new Float32Array(wasm.memory.buffer, ptr, n * 16), 16)`. Sync cost drops from **`7.42 ms` → `0.004 ms`**, making existing **Three.js WebGL 4.6× faster** (`55.4 FPS` @ 1M) and **Three.js `WebGPURenderer` 5.2× faster** (`63.0 FPS` @ 1M)!

### 3. Breaking the PCIe / IPC Upload Wall (`64 B` → `32 B` → `16 B` Half-Float)
Even with fast C math, `Three.js + C/Wasm` still pushes **61.0 MiB per frame** (`4.03 GB/s` at 63 FPS) across the browser's GPU process boundary because each `mat4` is 64 bytes (`16 × f32`).
- **32-Byte Records (`gc`)**: Sending `(pos.xyz, scale, quat.xyzw)` and rotating vertices in WGSL halves the copy to **30.5 MiB/frame** (`1.22 ms` `queue.writeBuffer`).
- **16-Byte Packed Records (`gc16`)**: `step16()` packs position + scale into **IEEE-754 `binary16` (`f16x4`)** using a branchless $2^{-112}$ (`0x07800000`) exponent-rescale multiplier, and packs unit quaternions into **`snorm16x4`** via hardware `i16x8.narrow_i32x4_s` saturation:
  - **4 bodies = 64 bytes = 1 single CPU cache line written to RAM.**
  - Upload time drops **2× (`1.22 ms` → `0.64 ms`, `15.3 MiB/frame`)**.
  - Unpacked in 3 instructions using **core WGSL 1.0 built-ins** (`unpack2x16float` and `unpack2x16snorm`), requiring **zero optional GPU extensions** (works even when `shader-f16` is unavailable).
- **`queue.writeBuffer` vs `MAP_WRITE` Staging Ring**: the page's *Upload* selector picks how group 2 sends its per-cube records each frame. **`queue.writeBuffer`**: the page hands the bytes to the browser, which copies them into its own shared-memory staging area and on to the GPU. **`MAP_WRITE` ring ×3**: the page writes the bytes straight into one of three `MAP_WRITE | COPY_SRC` GPU staging buffers the CPU can see (mapped), and the GPU copies that buffer into place; with three in rotation the CPU never waits for one the GPU is still reading (if all three are busy, that frame falls back to `writeBuffer`). Comparing both measures the real upload cost of your browser and driver. Only group 2 uses this setting: Three.js uploads through its own renderer, and groups 3 to 5 send no per-cube data.

### 4. Multi-Core Wasm `SharedArrayBuffer` Threads (`120.0 FPS` @ 1M from CPU)
Compiling the exact same [`src/sim.c`](src/sim.c) with `-matomics -mbulk-memory -Wl,--import-memory,--shared-memory` produces `sim_mt.wasm` (`10.7 KB`). A persistent Web Worker pool sleeps on `Atomics.wait()` and wakes each frame via `Atomics.notify()` to execute `step16()` across disjoint cache-aligned slices in parallel—bringing 1,000,000-body CPU simulation down to **`6.45 ms` (`7.17 ms` total CPU)** and locking **120.0 FPS**.

### 5. Why True Zero-Copy Means **Resident** VRAM State + C/Wasm Command Packets
> [!NOTE]
> **Browser Security Invariant:** A browser GPU can **never** DMA-read WebAssembly linear memory directly, and WebGPU `MAP_WRITE` buffers are isolated `ArrayBuffer`s outside the Wasm heap. Therefore, **any CPU-simulated state must pay at least one copy per frame**.

The only true zero-per-body-copy architecture is keeping hot simulation state **resident in GPU VRAM** while **C/Wasm retains authority over game logic**:
1. **C/Wasm Gameplay Director (`3 µs` CPU)**: Manages spawning/decaying orbital gravitational anomalies & shockwaves and extracts 6 normalized WebGPU $[0, 1]$-depth frustum planes into a **384-byte `CmdFrame` packet** (`0.008 ms` upload—**160,000× smaller** than Three.js's `61 MiB` matrix upload).
2. **WGSL Compute + Workgroup-Aggregated Frustum Culling**: A `@workgroup_size(256)` compute shader integrates all 1M bodies in VRAM, tests bounding spheres (`scale · √3 / 2`) against the 6 C-extracted frustum planes, and aggregates visible indices in fast L1 `var<workgroup> wg_cnt: atomic<u32>` memory before issuing **at most one global `atomicAdd` per 256 bodies** (**256× less global atomic contention**).
3. **Zero-Readback `drawIndexedIndirect`**: The compute pass writes the visible survivor count straight into an indirect draw buffer consumed by `pass.drawIndexedIndirect(indirectBuf, 0)` in the same command encoder. CPU cost stays flat at **`0.071 ms`** whether simulating **25,000** or **1,000,000** bodies.

---

## Resident Ultra: Attacking the GPU Floor

Once the CPU cost hits 0.07 ms, the frame budget is the GPU: **6.41 ms at 1M** in the sweep above, and it grows faster than linearly (0.38 ms at 100k, 4.5 ms at 500k). Resident Ultra (tier 4 in the page) goes after that cost. It keeps the C/Wasm director and its 384-byte command frame, and changes everything the GPU does:

| Technique | What it removes |
|---|---|
| **GPU-side scene creation** | An init compute shader builds the bodies with a hash RNG, using the same distribution as `makeScene()`. Nothing about the bodies ever crosses the bus, not even at startup. Per frame the bus carries the 384 B command frame plus a 208 B view block. |
| **32-byte packed bodies** | `f32` position and velocity, `f16` scale, phase and spin, and a 16-bit octahedral spin axis, against 48 B before. Every pass moves a third less memory, and **8M bodies fit in 256 MiB**. |
| **Two-phase Hi-Z occlusion culling** | Phase 1 draws last frame's visible set. A max-depth pyramid is built from that depth. Phase 2 tests every other in-frustum body against it with the *current* camera, using exact projected-sphere bounds, and draws only the newly visible ones. Nothing pops in, because the newly visible are drawn the same frame. In headless testing it culls about **46% of cubes at 1M**, and the share grows with density. |
| **7-vertex hexagon cubes** | A cube never shows more than 3 faces, and their outline is a hexagon. The vertex shader picks the 3 camera-facing faces and emits 7 vertices and 6 triangles, against 24 and 12 for a box. Flat shading comes from the provoking vertex. Instances are fetched straight from the packed bodies through the visible-index list, so there are no instance records at all. |

Two **ablation paths** make each gain measurable on your hardware: **Ultra without Hi-Z** (frustum culling and hexagons only) and **Ultra with 24-vertex boxes** (Hi-Z with ordinary boxes). The object selector now goes up to **2M, 4M and 8M**, which only the Ultra paths run, and the results include a **GPU-time chart** with the drawn and culled count for each path.

### Ultra results: GPU ms per frame (Windows · Chrome 159 · 120 Hz, Scaling Sweep)

| Cubes | Hybrid (previous best) | Ultra without Hi-Z | Ultra with boxes | **Resident Ultra** | Ultra drawn (culled) | Ultra FPS |
|---:|---:|---:|---:|---:|---:|---:|
| 100k | 0.38 | 0.11 | 0.19 | **0.15** | 82,311 (18%) | 120 |
| 500k | 4.48 | 1.44 | 1.65 | **1.50** | 327,965 (34%) | 120 |
| 1M | 6.46 | 2.61 | 3.16 | **2.58** | 611,983 (39%) | 120 |
| 2M | CPU scene cap | 4.60 | 5.09 | **4.36** | 1,149,266 (43%) | 120 |
| 4M | CPU scene cap | 6.78 | 6.99 | **6.05** | 2,159,094 (46%) | 120 |
| 8M | CPU scene cap | 13.53 | 12.86 | **10.40** | 4,084,666 (49%) | 93.2 |

CPU stays at **0.07 to 0.09 ms per frame** on every Ultra path at every count.

What the numbers say:
- **At 1M, GPU time is 2.5× lower than Hybrid** (6.46 to 2.58 ms). Most of that comes from the data path: GPU-created 32 B bodies, rendering straight from the bodies through a 4-byte index list with no instance records, and hexagon cubes.
- **4M cubes now cost what 1M did before** (6.05 ms against 6.46 ms), still locked at 120 FPS. **8M cubes run at 93 FPS** on 0.08 ms of CPU.
- **Hexagon cubes save 9 to 22% of GPU time** at every count (Ultra with boxes against Ultra).
- **Hi-Z occlusion only pays off once the scene is dense.** At 100k and 500k its passes cost more than they save. It cuts GPU time by 5% at 2M, 11% at 4M and **23% at 8M**, where it skips nearly half the cubes.

## Resident Raster: Skipping the Triangle Pipeline

At 8M cubes, Ultra still feeds about 4M hexagons to the hardware rasterizer every frame: 24M triangles, most of them covering 1 to 5 pixels. Six triangles, 7 vertex invocations and a trip through the fixed-function front end, to light up 3 pixels, is a poor trade. Resident Raster (tier 5 in the page) draws small and mid-size cubes with no triangles at all, in three tiers by screen size:

| Technique | What it does |
|---|---|
| **Two-phase Hi-Z** | The first phase moves all cubes and draws the previously visible ones and all large or near-plane cubes. A single dispatch combines compute and hardware depth into seven levels of tiles from 1 to 64 pixels across. The second phase checks deferred cubes by bounding sphere, then by exact projected box and nearest corner. Survivors draw in the same frame. Three bitsets cost 0.375 B per cube. |
| **Small cubes** | One thread rasterizes the three visible faces when the projected box covers at most 16 px². |
| **24 B of memory per cube, in three 8 B arrays** | Only position and velocity are stored (6 × f32). Size, phase, spin, axis and colour are rebuilt from the cube's index with a counter-based hash, the same generator that creates the scene. The update reads and writes **48 B per cube**. Deferred and cooperative draws can read additional state. The 24 B live in three arrays of 8 B (position x y · position z, velocity x · velocity y z), because WebGPU caps the size of one buffer, not total memory: at 8 B per cube per buffer, **256M cubes fit under a 2 GiB buffer limit**, four times what 32 B bodies allow. |
| **Cooperative pass for mid-size cubes** | GPUs run threads in SIMD groups of 32 that wait for their slowest member, so one 30×30 px cube drawn by a single thread stalls 31 others. Cubes between 16 px² and 64×64 px are queued instead. A workgroup sets up 32 of them at once in shared memory, and its 64 threads split their pixels in runs of up to 8, whatever the sizes. Zoomed in, this is most of the frame. |
| **Exact perspective edge functions** | The 7 visible corners are projected exactly (clip space is linear, so they are sums of 4 projected vectors). Each face is a convex quad tested with 4 edge functions, and depth is `1/w`, which is exactly affine across a planar face. Face choice and lighting are the hexagon vertex shader's. |
| **64-bit atomic pixels** | `atomic-vec2u-min-max` (new in Chrome 157–160): one `atomicStoreMax` per pixel writes `1/w` in the high word and 8-bit RGB in the low word. Where the browser doesn't offer it, Raster falls back to a 32-bit `atomicMax` of 20-bit linear depth, 5-bit palette index and 7-bit shade, and the Environment box says why. |
| **Per-pixel early-z** | The 32-bit path reads the packed pixel atomically and compares the same quantized depth used for the write. Ties still reach `atomicMax` so colour breaks them consistently. The 64-bit path keeps a separate atomic depth hint. |
| **Hardware only for big cubes** | Cubes bigger than 64×64 px, or crossing the near plane, go to an indirect list and are drawn as Ultra's hexagons. A fullscreen pass resolves the pixel buffer with `frag_depth`, depth-tested against them. |

Four **ablation paths** isolate individual costs. **Raster 32** forces 32-bit pixels. **Raster − HiZ** skips the depth pyramid and the second phase but keeps per-pixel early-z. **Raster − EZ** keeps visibility tracking while issuing every atomic pixel write. **Raster 32 B** stores the attributes in a 32 B body plus colour.

Compare GPU ms for Raster and Raster − HiZ at the same size and view. The extra passes can cost more than they save, particularly in open views. The JSON includes the number of valid timestamp reads (`gpuSamples`) and the mean for each pass (`gpuPasses`). Frames with a busy readback pool or failed mapping still count toward FPS. Only valid reads from the measurement window contribute to GPU means.

**Historical result before two-phase Raster** (RTX 4090 · Chrome 159 · 120 Hz · claude.ai artifact host · 64M cubes, before the cooperative pass and the 24 B bodies): Raster held the 120 Hz refresh (110 fps, frame P50 8.3 ms) where Ultra ran at 25.9 fps. Every Raster mode used the 32-bit fallback on that machine. Zoomed inside the cloud, the mid-size cubes, each drawn by one thread, were the bottleneck. That is what the cooperative pass fixes.

**Earlier single-phase build checked headless** (Chrome 158 with SwiftShader, so correctness and work counts only, not speed):
- At 1M cubes the Raster frame matches Ultra's hardware frame on **99.2% of pixels** (within 6 of 765 RGB levels) with identical coverage. In the zoomed camera it is **99.6%**: 477,349 of the 593,402 in-view cubes take the cooperative pass and none is left to the hardware. The remaining differences are single pixels on cube edges, plus the 32-bit fallback's 7-bit shade, which SwiftShader forces.
- Procedural and stored bodies render the same frame (Raster and Raster 32 B differ by a handful of pixels in a million), so the 20 B per cube saved changes nothing on screen.
- The early-z hint keeps **82% of cubes at 1M, and 97.6% at 17M,** from ever reaching an atomic.

### Maxing out the device

- The device is requested with **every feature the adapter offers and every limit at its best value**, falling back to the old minimal request if the browser refuses. The environment box lists what you got: feature count, buffer limits, cube ceilings, subgroups, and whether 64-bit atomics are in use (and if not, why).
- The cube ceiling follows the device's per-buffer limit (`min(maxStorageBufferBindingSize, maxBufferSize)`), not its memory: Raster keeps 8 B per cube in each of its three state arrays, so it holds `limit / 8 B` cubes (**268M with a 2 GiB limit**), while Ultra and Raster 32 B hold `limit / 32 B` (67M). The Objects selector goes to **64M, 96M, 128M, 192M and 256M** and greys out what your GPU can't hold, and every Ultra and Raster pass dispatches a 2D grid, so more than 16M bodies stay under the 65,535-workgroup limit. 256M Raster cubes use about 7.3 GB of GPU memory before screen targets (3 × 2.048 GB of state, a 1.024 GB index list and 96 MB of bitsets).
- The **Scaling Sweep runs 25k → 256M** (up to your ceiling) and draws a **GPU-time scaling curve** next to the CPU one.

## Quick Start & Usage

### 1. Run Locally (Full Wasm Threads Enabled — Zero Build Required)

Prebuilt Wasm binaries and the self-contained [`dist/index.html`](dist/index.html) are checked into `dist/`. Just run the zero-dependency Python 3 server (which attaches the `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` headers required by browsers for `SharedArrayBuffer`):

```bash
git clone https://github.com/palamudin/Resident.git
cd Resident
python3 serve.py 8080
```

Then open **`http://localhost:8080`** in Chrome, Edge, or any WebGPU-capable browser.

> [!TIP]
> Because [`dist/index.html`](dist/index.html) inlines both `sim_st.wasm` and `sim_mt.wasm` as Base64, you can also host `dist/index.html` as a single standalone static file anywhere (17 of 18 versions work without COOP/COEP headers; `C/Wasm Threads` unlocks automatically whenever cross-origin isolated).

### 2. Reading the Page

- **Version buttons, in 5 groups.** Each button shows its grade chip (S fastest to F slowest, ★ = best of its group) and its tag (`ablation` = the group's best with one technique switched off). Hover a button for what it does, why it has that grade and what it needs. The panel under the buttons describes the selected version; the line under the controls explains the Upload setting and whether the selected version uses it.
- **Results.** *Run Benchmark* measures every version that fits at the chosen count. Every result row carries its grade. *Copy Markdown Report* gives a self-describing report (environment, grades, numbers, and what each version does) to paste into an issue or an agent chat; *Copy JSON* includes an `about` text and a `fields` dictionary explaining every key.
- **Environment box** (bottom of the page): browser, GPU, granted limits, cube ceilings and whether 64-bit atomics are in use, and if not, why. Paste it along with results.
- **Guide** (bottom of the page): every grade, live-panel row, option and term, in plain words.

**Options and buttons**

| Control | What it does |
|---|---|
| **Objects** | How many cubes. Counts this GPU cannot hold in one buffer are greyed out. Above 1M only the GPU-created versions (groups 4 and 5) run, and above the 32 B per cube limit only Raster runs. |
| **Upload: queue.writeBuffer** | The page hands each frame's cube records to the browser, which copies them into its own staging memory and on to the GPU. One call, managed by the browser. |
| **Upload: MAP_WRITE ring ×3** | Three staging buffers the CPU can write into directly (mapped GPU buffers). Each frame the CPU fills a free one and the GPU copies it into place; the buffer comes back once the GPU is done with it, so the CPU never waits on one in use. If all three are busy, that frame falls back to writeBuffer. |
| **Upload: who uses it** | Only group 2 (JS Sim, C/wasm 32B, C/wasm 16B, C/wasm Threads) uploads per-cube records every frame through this setting. Three.js uploads through its own renderer, and groups 3 to 5 upload no per-cube data. |
| **Wasm Threads** | CPU cores used by C/wasm Threads. Needs a cross-origin isolated page (python3 serve.py); locked otherwise. |
| **Suite** | How long each version is warmed up and measured. Scaling Sweep runs every count from 25k up to this GPU's ceiling and plots CPU and GPU time against the count. |
| **Run Benchmark** | Runs every version that fits at the chosen count, one after another, with the default camera, then shows CPU, GPU and fps results with each version's grade. |
| **Auto-Orbit** | On: the fixed benchmark camera. Off: drag to orbit and scroll to zoom yourself. |
| **Zoom Inside (Cull Test)** | A closer camera inside the disk: most cubes fall outside the view (tests culling) and near cubes get big (tests the cooperative and hardware passes). |
| **Freeze Frustum** | Hybrid only: freezes the camera's view volume as a wireframe and flies the camera outside it, so you can watch culling happen. |
| **⚡ Shockwave / Shift+Click** | A C/wasm gameplay event that pushes the cubes outward with a vortex. It works in every version. |
| **C-Director** | Lets C/wasm spawn orbiting gravity anomalies on its own, like a game's gameplay logic. |
| **Copy JSON / Copy Markdown Report / Download CSV** | Export the last run. Every row carries the version id, grade and plain description, so a person or an agent can read it without this page. |

**The live panel (top left of the scene)**

| Live panel row | Meaning |
|---|---|
| **fps / ms** | Frames per second the page shows, and the average time between frames. Capped by the display refresh (120 fps on a 120 Hz screen): once two versions reach it, compare GPU ms instead. |
| **CPU sim** | CPU time spent moving the cubes each frame (JavaScript or C/wasm). Near zero when the GPU moves them. |
| **CPU sync / upload** | CPU time spent handing data to the GPU: per-cube records or a command packet, plus the view data. |
| **CPU render submit** | CPU time spent recording and submitting the GPU commands (for Three.js, also walking its scene). |
| **GPU pass time** | Time the GPU spends on the version's work, measured by the GPU's own clock (timestamp queries). The real cost once CPU time is near zero. "n/a" where the browser does not expose timestamp-query. |
| **GPU by pass** | Raster times the step, cooperative draw, hardware draw, Hi-Z construction, occlusion test, second cooperative draw and resolve. Raster − HiZ combines hardware draw and resolve. Ultra times the step and draw, plus Hi-Z and a second draw where enabled. Gaps between passes count toward total GPU time. |
| **CPU→GPU copy** | Bytes sent to the GPU per frame, and the bandwidth that takes at the current fps. "0-copy" means no per-cube upload. Commands and view data still count. |
| **Visible / draws** | Raster shows how many cubes Hi-Z rejected (hidden), how many projected boxes missed every pixel centre (subpixel), and how many used the cooperative (coop) and hardware (HW) paths. It also shows the pixel format and whether early-z or Hi-Z is off. |
| **Active path** | The selected version, with its grade. |

### 3. Rebuilding from C Source

Requires `clang >= 15` (with `wasm32` target) and `lld` (`wasm-ld`), plus `python3` (no Emscripten, no `libc`, no `npm` build step):

```bash
# Ubuntu / Debian: sudo apt-get install clang lld python3
# macOS (Homebrew): brew install llvm lld
sh build.sh
```

`build.sh` compiles [`src/sim.c`](src/sim.c) into `dist/sim_st.wasm` (`10.5 KB`) and `dist/sim_mt.wasm` (`10.7 KB`), and embeds both into [`dist/index.html`](dist/index.html).

### 4. Programmatic / Headless Automation API

```js
console.log(window.__bench.describe());  // Everything the page explains, as JSON: groups, versions + grades, options, live panel, result fields, terms, device
window.__bench.count(128000000);         // Choose an Objects count (returns false if it is not an option)
await window.__bench.setMode('raster');  // 'mesh'|'inst'|'instc'|'twgpu'|'gjs'|'gc'|'gc16'|'gct'|'gpu'|'hybrid'|'ultra'|'ultra_nohz'|'ultra_box'|'raster'|'raster32'|'raster_nohz'|'raster_noez'|'raster_stored'
window.__bench.pulse();                  // Spawn a C-authored gravitational shockwave
window.__bench.freezeFrustum();          // Toggle 3D wireframe frozen-frustum culling view
await window.__bench.bench();            // Run the active benchmark suite
console.log(window.__bench.results);     // Full structured JSON telemetry, with every field explained
console.log(window.__bench.report());    // The same run as the Markdown report
const jpegDataUrl = await window.__bench.snap(); // Read back current WebGL/WebGPU frame
console.log(await window.__bench.debug()); // Visibility and work counters
console.log(window.__bench.passes());      // Latest completed GPU timings
console.log(window.__bench.info());        // Device features + limits as granted, cube ceilings, 64-bit atomics
```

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

---

## Glossary

The same terms the page's Guide explains.

| Term | Meaning |
|---|---|
| **Draw call** | One "draw this" command from the CPU to the GPU. Each costs CPU time, so one per cube (Mesh) stalls early. |
| **Instancing** | Drawing many copies of one shape with a single draw call; each copy reads its own position and rotation from a buffer. |
| **64 B / 32 B / 16 B record** | Bytes sent to the GPU per cube per frame: a full 4×4 matrix (64 B), position + scale + rotation (32 B), or the same packed into half-precision numbers (16 B). |
| **SIMD128** | WebAssembly instructions that process 4 numbers at once, so the C simulation moves 4 cubes per instruction. |
| **Wasm threads, COOP/COEP** | Several Web Workers sharing one WebAssembly memory. Browsers allow shared memory only on pages served with the COOP and COEP headers ("cross-origin isolated"): python3 serve.py sends them, the artifact host does not. |
| **queue.writeBuffer** | WebGPU's simple upload call: the browser copies the bytes into its own staging memory and on to the GPU. |
| **MAP_WRITE staging ring** | Upload through GPU buffers the CPU can write into directly (mapped), rotated so the CPU never waits on one the GPU is still reading; the GPU then copies the data into place. |
| **GPU-resident** | The cube data stays in GPU memory between frames; nothing per cube crosses from the CPU to the GPU. |
| **Compute shader** | A GPU program that is not drawing. Here it moves the cubes, culls them and, in Raster, draws small ones itself. |
| **Command packet (384 B)** | What the CPU still sends each frame to the GPU-resident versions: the time step, the camera's frustum planes and C/wasm gameplay events. |
| **Indirect draw** | A draw whose cube count the GPU writes itself, so the CPU never waits to learn how many cubes survived culling. |
| **Frustum culling** | Skipping cubes outside the camera's view volume. |
| **Hi-Z occlusion culling** | The GPU checks the nearest possible depth of a cube against the farthest surface in each tile it touches. Raster combines compute pixels and hardware depth. Ultra uses hardware depth. |
| **Two-phase culling** | Draw previously visible cubes, then test the rest against the current depth pyramid. Newly visible cubes can still appear in this frame. |
| **Hexagon cube** | A cube never shows more than 3 faces, and their outline is a hexagon: 7 vertices and 6 triangles instead of 24 and 12. |
| **Compute rasterizer** | Working out which pixels a shape covers in a compute shader instead of the GPU's triangle hardware. It wins for shapes of a few pixels, where the hardware's cost per triangle dominates. |
| **Atomic (32-bit / 64-bit)** | A memory update no other thread can tear. Raster keeps the nearest cube per pixel with an atomic max: 64-bit packs exact depth and full colour, 32-bit packs 20-bit depth, a 5-bit palette index and a 7-bit shade. |
| **atomic-vec2u-min-max** | The optional WebGPU feature for 64-bit atomic max. The Environment box reports support on this device. |
| **Early-z** | Skip an atomic pixel write if a nearer cube already covers the pixel. Raster checks the packed 32-bit pixel directly or reads a separate 64-bit path depth hint. |
| **Cooperative pass** | Mid-size cubes (16 px² to 64×64 px) are drawn by 64 threads together instead of one each, so one large cube does not keep 31 other threads waiting. |
| **Procedural attributes** | Size, spin, axis and colour are recomputed from the cube's index with a hash every frame instead of being stored, so Raster stores only 24 B per cube (position and velocity). |
| **Per-buffer limit** | WebGPU caps the size of one buffer (often 2 GiB on desktop GPUs), not total GPU memory. Raster splits its 24 B per cube into three 8 B arrays, so one buffer holds 8 B per cube: 256M cubes fit in 2 GiB. |
| **Ablation** | A version with one technique switched off, so its gap to the group's best shows what that technique buys. |
| **GPU ms (timestamp queries)** | Mean time from the start of the first pass to the end of the last pass, over frames with valid GPU timestamps. Browser precision varies. |
| **Vsync cap** | The page cannot show more frames than the display refreshes (60, 120 or 144 Hz). Versions at the cap are told apart by GPU ms. |
| **P50 / P95** | Median and 95th-percentile frame time. A P95 far above the P50 means stutter. |

<details>
<summary><b>Fields of an exported result row</b> (Copy JSON, <code>__bench.results</code>)</summary>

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

</details>

## Repository Structure

```text
Resident/
├── src/
│   ├── sim.c          # Freestanding C/Wasm SIMD128 physics, f16/snorm16 packer, mat4 expander & C director
│   └── index.html     # Single-page harness: version catalog (MODES), Three.js WebGL/WebGPU, WGSL shaders, worker pool, guide & analytics UI
├── dist/
│   ├── index.html     # Self-contained production bundle (both Wasm modules Base64-inlined)
│   ├── sim_st.wasm    # Single-threaded SIMD128 Wasm binary (10.5 KB)
│   └── sim_mt.wasm    # Shared-memory multi-threaded SIMD128 + Atomics Wasm binary (10.7 KB)
├── assets/
│   ├── resident-infographic.png     # High-DPI 1M-cube benchmark & scaling infographic (PNG + SVG)
│   ├── resident-architecture.png    # 4-stage browser 3D memory & execution pipeline diagram (PNG + SVG)
│   └── benchmark-1m-screenshot.png  # Live 1,000,000-cube benchmark UI capture
├── benchmarks/
│   ├── windows-chrome159-120hz-sweep.json  # Raw 25k -> 1M scaling sweep telemetry
│   └── ridge-flight/  # Separate Ridge flight functionality bench (own README)
├── AGENTS.md          # Entry point for coding agents: file map, versions, hooks, how to test headless
├── build.sh           # Zero-Emscripten Clang -> Wasm SIMD128 + single-file HTML builder
├── serve.py           # Local HTTP server with COOP/COEP headers for SharedArrayBuffer threads
└── LICENSE            # MIT License
```

## License

Released under the [MIT License](LICENSE).
