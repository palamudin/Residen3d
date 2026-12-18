<div align="center">

# Resident

**1,000,000 Dynamic 3D Objects in the Browser — From 12 FPS in Three.js to 120 FPS & 0.07 ms CPU**

[![WebGPU](https://img.shields.io/badge/WebGPU-WGSL_Compute_%2B_Indirect-059669?style=flat-square)](#why-resident-is-faster-the-5-bottlenecks)
[![WebAssembly](https://img.shields.io/badge/Wasm-Clang_SIMD128_%2B_Threads-0284c7?style=flat-square)](#2-structure-of-arrays--freestanding-clang-simd128-68x-faster-math)
[![Binary Size](https://img.shields.io/badge/Wasm_Core-10.5_KB_(0_libc_%2F_0_Emscripten)-d97706?style=flat-square)](#rebuilding-from-c-source)
[![Three.js](https://img.shields.io/badge/Baselines-Three.js_r170_(WebGL_%26_WebGPU)-475569?style=flat-square)](#benchmark-results-1000000-dynamic-cubes)
[![License: MIT](https://img.shields.io/badge/License-MIT-34d399?style=flat-square)](LICENSE)

*An empirical, apples-to-apples browser 3D architecture benchmark and reference engine comparing **10 execution paths** on the exact same deterministic 1,000,000-body physics scene.*

</div>

---

## Ridge flight functionality bench

From this repository root, run `node benchmarks/ridge-flight/run.mjs` (Node.js 24 LTS and Git). Open the printed localhost URL in Chrome or Edge. The page switches between the original Ridge WebGPU renderer, the same renderer with Resident C/Wasm flight and frustum inputs, and a reduced Three.js reference. Pick a duration or run the matched comparison. See the [flight bench instructions and original-author credits](benchmarks/ridge-flight/README.md).

This is separate from the 1M-cube benchmark below. The Three.js reference uses simpler shading; its timings are not a matched-work shader or renderer speedup.

---

![Resident 1,000,000 Cubes Benchmark Infographic](assets/resident-infographic.png)

## What Is Resident?

Most browser 3D apps hit a CPU and memory-bandwidth wall between **10,000 and 100,000 dynamic objects**—not because the user's GPU runs out of TeraFLOPS, but because JavaScript object graphs, `Matrix4` math, per-draw driver validation, and megabytes of per-frame CPU→GPU buffer copies starve the pipeline first.

**Resident** puts **ten distinct browser 3D architectures** into a single self-contained page (`dist/index.html`), simulating the **exact same deterministic scene** every frame:
- Up to **1,000,000 individual cubes** orbiting a central gravitational mass (`-G / r³`),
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

## Live Hardware Benchmark Capture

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
- **`queue.writeBuffer` vs `MAP_WRITE` Staging Ring**: Resident includes a live upload selector comparing `queue.writeBuffer` against a triple-buffered `MAP_WRITE | COPY_SRC` staging ring so you can measure browser shared-memory IPC overhead directly on your driver.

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
| **One fused compute pass** | Each thread integrates its body (the same `advance()` step Ultra uses), frustum-tests it and, if the cube's screen box is at most 16 px², rasterizes the cube's 3 visible faces itself. There is no vertex, index or instance traffic. |
| **24 B of memory per cube** | Only position and velocity are stored (6 × f32). Size, phase, spin, axis and colour are rebuilt from the cube's index with a counter-based hash, the same generator that creates the scene. A frame reads and writes **48 B per cube instead of 68 B**: at 64M cubes that is 1.3 GB less memory traffic per frame, and the same buffer limit holds a third more cubes. |
| **Cooperative pass for mid-size cubes** | GPUs run threads in SIMD groups of 32 that wait for their slowest member, so one 30×30 px cube drawn by a single thread stalls 31 others. Cubes between 16 px² and 64×64 px are queued instead. A workgroup sets up 32 of them at once in shared memory, and its 64 threads split their pixels in runs of up to 8, whatever the sizes. Zoomed in, this is most of the frame. |
| **Exact perspective edge functions** | The 7 visible corners are projected exactly (clip space is linear, so they are sums of 4 projected vectors). Each face is a convex quad tested with 4 edge functions, and depth is `1/w`, which is exactly affine across a planar face. Face choice and lighting are the hexagon vertex shader's. |
| **64-bit atomic pixels** | `atomic-vec2u-min-max` (new in Chrome 157–160): one `atomicStoreMax` per pixel writes `1/w` in the high word and 8-bit RGB in the low word. Where the browser doesn't offer it, Raster falls back to a 32-bit `atomicMax` of 20-bit linear depth, 5-bit palette index and 7-bit shade, and the Environment box says why. |
| **Per-pixel early-z hint** | A plain `u32` per pixel holds a lower bound of the depth already stored. A covered pixel that is behind it skips the atomic. Writes to it race on purpose, and stay safe: every value ever written is at most what the atomic holds. |
| **Hardware only for big cubes** | Cubes bigger than 64×64 px, or crossing the near plane, go to an indirect list and are drawn as Ultra's hexagons. A fullscreen pass resolves the pixel buffer with `frag_depth`, depth-tested against them. |

Three **ablation paths** isolate the pieces: **Raster 32** forces the 32-bit atomics, **Raster − EZ** drops the early-z hint so every covered pixel does an atomic, and **Raster 32 B** runs on Ultra's stored 32 B bodies plus colour (68 B per cube per frame).

**First real-GPU run** (RTX 4090 · Chrome 159 · 120 Hz · claude.ai artifact host · 64M cubes, before the cooperative pass and the 24 B bodies): Raster held the 120 Hz refresh (110 fps, frame P50 8.3 ms) where Ultra ran at 25.9 fps. Every Raster mode used the 32-bit fallback on that machine. Zoomed inside the cloud, the mid-size cubes, each drawn by one thread, were the bottleneck. That is what the cooperative pass fixes.

**Checked headless** (Chrome 158 with SwiftShader, so correctness and work counts only, not speed):
- At 1M cubes the Raster frame matches Ultra's hardware frame on **99.2% of pixels** (within 6 of 765 RGB levels) with identical coverage. In the zoomed camera it is **99.6%**: 477,349 of the 593,402 in-view cubes take the cooperative pass and none is left to the hardware. The remaining differences are single pixels on cube edges, plus the 32-bit fallback's 7-bit shade, which SwiftShader forces.
- Procedural and stored bodies render the same frame (Raster and Raster 32 B differ by a handful of pixels in a million), so the 20 B per cube saved changes nothing on screen.
- The early-z hint keeps **82% of cubes at 1M, and 97.6% at 17M,** from ever reaching an atomic.

### Maxing out the device

- The device is requested with **every feature the adapter offers and every limit at its best value**, falling back to the old minimal request if the browser refuses. The environment box lists what you got: feature count, buffer limits, cube ceilings, subgroups, and whether 64-bit atomics are in use (and if not, why).
- The cube ceiling follows the device: one storage buffer holds `maxStorageBufferBindingSize / 24 B` Raster cubes (`/ 32 B` for Ultra). The Objects selector goes to **64M, 96M and 128M** and greys out what your GPU can't hold, and every Ultra and Raster pass dispatches a 2D grid, so more than 16M bodies stay under the 65,535-workgroup limit.
- The **Scaling Sweep runs 25k → 128M** (up to your ceiling) and draws a **GPU-time scaling curve** next to the CPU one.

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
> Because [`dist/index.html`](dist/index.html) inlines both `sim_st.wasm` and `sim_mt.wasm` as Base64, you can also host `dist/index.html` as a single standalone static file anywhere (9 of 10 paths work without COOP/COEP headers; `C/Wasm Threads` unlocks automatically whenever cross-origin isolated).

### 2. Interactive Stage & Benchmark Controls

- **3-Tier Architecture Deck**: Switch live between **Three.js Baselines** (`Mesh`, `Instanced JS`, `Instanced + C/Wasm`, `WebGPURenderer + C`), **CPU → WebGPU** (`JS 32B`, `C/Wasm 32B`, `C/Wasm 16B`, `C/Wasm Threads`), and **GPU-Resident** (`Compute 0-Copy`, `Hybrid C + Indirect Cull`).
- **3D Camera & Culling Inspector**:
  - **Drag** to orbit · **Scroll** to zoom (`14..260` units) · **Auto-Orbit** to return to the deterministic benchmark camera.
  - Click **Zoom Inside (Cull Test)** to fly inside the disk where ~70% of cubes fall outside the camera frustum.
  - Click **Freeze Frustum** to lock the 3D culling pyramid as a translucent wireframe and orbit *outside* it to watch **live GPU indirect frustum culling** slice the million-cube galaxy in real time!
- **Interactive C/Wasm Gameplay Impulses**:
  - Click **⚡ Shockwave** or **Shift + Click** anywhere on the 3D orbital disk to raycast-inject a C-authored radial gravitational shockwave & vortex across all paths.
  - Toggle **C-Director: Live** to let C/Wasm autonomously spawn orbiting gravity anomalies.
- **Benchmark Suites & One-Click Publication Exports**:
  - Choose **Quick**, **Standard**, **Publication**, or **Scaling Sweep (25k → 128M, up to your GPU's ceiling)** (which plots interactive log-log CPU and GPU scaling charts), then export results via **Copy JSON**, **Copy Markdown Table**, or **Download CSV**.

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
await window.__bench.setMode('raster'); // 'mesh'|'inst'|'instc'|'twgpu'|'gjs'|'gc'|'gc16'|'gct'|'gpu'|'hybrid'|'ultra'|'ultra_nohz'|'ultra_box'|'raster'|'raster32'|'raster_noez'|'raster_stored'
window.__bench.pulse();                 // Spawn a C-authored gravitational shockwave
window.__bench.freezeFrustum();         // Toggle 3D wireframe frozen-frustum culling view
await window.__bench.bench();           // Run the active benchmark suite
console.log(window.__bench.results);    // Full structured JSON telemetry
const jpegDataUrl = await window.__bench.snap(); // Read back current WebGL/WebGPU frame
console.log(await window.__bench.debug()); // Ultra: Hi-Z coverage + visibility stats · Raster: filled pixels, cooperative and HW cubes, early-z survivors
console.log(window.__bench.info());       // Device features + limits as granted, cube ceiling, 64-bit atomics
```

---

## Repository Structure

```text
Resident/
├── src/
│   ├── sim.c          # Freestanding C/Wasm SIMD128 physics, f16/snorm16 packer, mat4 expander & C director
│   └── index.html     # Single-page harness: Three.js WebGL/WebGPU, WGSL shaders, worker pool & analytics UI
├── dist/
│   ├── index.html     # Self-contained production bundle (both Wasm modules Base64-inlined)
│   ├── sim_st.wasm    # Single-threaded SIMD128 Wasm binary (10.5 KB)
│   └── sim_mt.wasm    # Shared-memory multi-threaded SIMD128 + Atomics Wasm binary (10.7 KB)
├── assets/
│   ├── resident-infographic.png     # High-DPI 1M-cube benchmark & scaling infographic (PNG + SVG)
│   ├── resident-architecture.png    # 4-stage browser 3D memory & execution pipeline diagram (PNG + SVG)
│   └── benchmark-1m-screenshot.png  # Live 1,000,000-cube benchmark UI capture
├── benchmarks/
│   └── windows-chrome159-120hz-sweep.json  # Raw 25k -> 1M scaling sweep telemetry
├── build.sh           # Zero-Emscripten Clang -> Wasm SIMD128 + single-file HTML builder
├── serve.py           # Local HTTP server with COOP/COEP headers for SharedArrayBuffer threads
└── LICENSE            # MIT License
```

## License

Released under the [MIT License](LICENSE).
