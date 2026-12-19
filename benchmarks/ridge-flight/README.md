# Residen3d Ridge Flight Bench

One local page. No ZIPs, Python server, or copy steps. Requires **Node.js 24 LTS**, Git, and a WebGPU-capable Chrome or Edge for the Ridge lanes.

From the **Residen3d repository root**, run:

```powershell
node benchmarks/ridge-flight/run.mjs
```

First start fetches ~90 MiB of original Ridge assets at the pinned commit and installs exact npm dependencies. It prints **http://127.0.0.1:8765/**. Open that URL in Chrome/Edge. Nothing installs globally or launches a browser automatically. Leave the terminal running; Ctrl+C stops the local server. After the first setup, the route, packages and assets are local.

- **System** switches the renderer at the first viewpoint.
- Pick **15, 30, 60, or 93 seconds** and **Run selected**. All options cover the complete Lookout → Meadow → Gully → Beach → Cliffs → Cove → Boat → Harbour route.
- **Run both (JS vs C/Wasm)** compares the original Ridge WebGPU renderer with two ways of supplying camera playback and tree-frustum planes. This is the equal-renderer comparison.
- **Compare renderers** flies the reduced Three.js WebGL2 adapter and original Ridge WebGPU serially. The two use the same source terrain, world parts, seeded tree placement/geometry, seeded grass/flower tiles, and route. The Three.js material/sky/water implementation is simpler and lacks Ridge's exact reflection, baked diffuse GI, temporal and cloud passes. Treat this as a **functionality** comparison, not an equivalent-work renderer speedup claim.
- **Save JSON** after a successful run. Keep the browser tab visible throughout; hidden-tab runs are rejected. The browser may redact adapter identity; check the browser's GPU info on the 4090 if necessary.

At every duration, both lanes process the same fixed number of poses (nominal duration × 60). Each traverses the complete same route; shorter settings sample the original route more sparsely. No poses are skipped dynamically. Actual wall time can exceed the selected duration if the display or GPU cannot sustain the nominal cadence. Three warm-up frames are outside the results. Per-pose completion measures elapsed CPU + driver + serialized GPU completion, using `gl.finish` or `GPUQueue.onSubmittedWorkDone`, not raw GPU time. Timing includes visible-tab browser scheduling in wall elapsed, not in each completion sample. Try both orders by running an individual mode first if comparing cold runs; no hardware numbers are pre-filled.

## Ownership and provenance

- [Ridge](https://github.com/SamG-Coder/Ridge/tree/30f8c61b7792fc2c0132566a1474a122bf1fc036): New Zealand coast scene, source assets, terrain/world assembly, seed placement and original native WebGPU passes, by **SamG-Coder and contributors**, MIT. The launcher uses the unmodified pinned clone; Vite adds two adapter exports, uses an optional tree-frustum override, and exposes the adapter metadata. No original binary asset is duplicated into Residen3d Git.
- [ProcThreeTree v2.14.0](https://github.com/SamG-Coder/ProcThreeTree/releases/tag/v2.14.0): generated tree geometry by **SamG-Coder and contributors**, MIT.
- [Three.js](https://github.com/mrdoob/three.js/tree/r187): MIT; used for GLTF loading and math in Ridge and actual rendering in the WebGL2 adapter.
- Residen3d: the route, local bench host, reduced Three.js render adapter, and C/Wasm lanes. The C/Wasm lane selects poses from Wasm memory and feeds actual `dist/sim_st.wasm` frustum planes to original Ridge visibility tests. Sphere decisions, geometry submission and all shaders are still JS/Ridge WebGPU. This is **not** a standalone Residen3d renderer or evidence of a full-scene zero-copy pipeline.

Original notices: [SamG license](SamG-Ridge-LICENSE.txt) · [upstream project and dependency notices](upstream-notices.txt). Camera flight bytes and standalone CPU receipts are versioned with the bench.

## No-render verification

```powershell
node benchmarks/ridge-flight/run.mjs --setup-only
npm.cmd --prefix benchmarks/ridge-flight test
node benchmarks/ridge-flight/run.mjs --build
```

These commands do not open a browser. They check route byte parity, full-range scheduling, timing calculation, the existing C renderer-input ABI, and bundling; GPU presentation and driver performance are measured only when you run the local page.
