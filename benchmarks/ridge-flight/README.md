# Resident Ridge: matched frame-graph benchmark

First matched slice of the Resident world program. It is **not** the assembled 16 km world or a standalone replacement for every Ridge renderer subsystem.

## Run

In a Resident checkout, with Git and Node.js 24 LTS:

```powershell
node .\benchmarks\ridge-flight\run.mjs
```

Open the URL printed by Vite in a WebGPU-enabled browser. Without an explicit port, Vite can choose the next free port. Use `--port=8766` to request a specific port. The first run uses the pinned clean upstream tree and installs the locked packages. Nothing needs to be copied into the checkout. Start with **Explore untouched Ridge**, which runs the original interactive scene and author defaults: the generated page relocates only the entry-module URL. The stock renderer and its imports from that page are never rewritten.

1. **Preview selected** shows the same full-quality scene under the selected frame graph.
2. **Verify pixels and draws** checks the two implementations at route checkpoints (no benchmark timings).
3. **Verify and run both** on the **93 s · full pose stream** option runs the local checkpoint gate, continuous full-route gate and then four complete timed passes, stock / Resident / Resident / stock. Use the shorter routes for function checks only. Save the JSON. A software adapter is valid for correctness but never for hardware timing.

For portable static hosting: `node benchmarks/ridge-flight/run.mjs --build`. Serve the resulting `dist` directory through localhost or HTTPS. Do not open the HTML through a `file:` URL.

## What is held equal

Pinned SamG-Coder Ridge [30f8c61](https://github.com/SamG-Coder/Ridge/tree/30f8c61b7792fc2c0132566a1474a122bf1fc036). The harness uses the original glTF, baked diffuse and sky-visibility grids, weather, wind, fog, water, original mesh/detail/terrain draws, original tree seed/recipe, crown lighting, original grass population and draw path, 4× MSAA, half-resolution reflection and its original mip chain, and temporal AA. No WebGL substitute, no reduced shaders or geometry, no quality knob changed between lanes. Output is pinned to 1920×1080 in both bench lanes; the explorer still sizes to the user's display. The launcher verifies the exact upstream commit and refuses modified tracked files; the export identifies the pinned source/assets and exact pose schedule.

| Boundary | Original JS | Resident C/Wasm |
|---|---|---|
| Asset decoding, seeded generation, culling, draw callbacks, WebGPU/shaders | Original Ridge | Same original Ridge |
| Reflection transform, previous-frame uniforms, TAA ping-pong, reflection/mip/opaque/weather/resolve order | Original JS schedule | `graph/graph.c` compiled to Wasm; host maps opcodes to WebGPU handles |
| Camera, exposure, weather/simulation time and pass clock | Deterministic Ridge route | Same |

This is a **real frame-graph port**, not a comparison of whole independent renderers. It also isn't a port of the draw routines, asset owners, particles, shaders or all CPU scene work. Legacy flight-playback and frustum code remain source/test evidence but are not toggled in this comparison. No zero-copy or performance claims follow from the Wasm pointer layout.

## Validation and timing

- The ordered proof poses are the eight authored landmarks plus the last pose. Each cut plays up to four exact predecessor samples to establish matching temporal state; output readback is not timed. The report includes SHA-256 for every checked pixel buffer, the ordered pass/draw trace with bound vertex/index/instance content digests, the three uniform blocks, route bytes/selection, asset tree manifest and adapter. If a captured buffer is uniform, any hashes disagree, or the adapter changes, the run cannot produce a qualified comparison. Local checkpoint proof is not sufficient for a timing comparison. The continuous gate follows the full route twice with the same 60-frame warmup and uninterrupted temporal/vegetation history as the timed runs. It compares the ordered workload and input uniforms on every pose and exact final pixels at each landmark in that uninterrupted replay. It does not claim every pixel along the flight was compared.
- The offline C graph test checks 5,580 pose-driven schedules and all three uniform blocks against upstream JS **with scripted draw callbacks**. It is not rendering or geometry evidence. The separate full-workload test runs the original scene/resource callbacks against both graphs without rasterizing; it checks the complete 5,580-pose command/resource trace. A separate browser smoke compared a real Harbour Finish frame on SwiftShader at 128×72 and returned identical pixels, draws and uniforms. That is not a full-resolution route check or hardware performance evidence. Each hardware host needs to qualify its own run.
- A timed pass warms up the same first 60 stationary frames, invalidates temporal history and renders every selected pose, in order. The scheduler requests up to one new pose per visible browser animation frame, anchored at 60 poses/s. Slow systems take longer; the route never drops poses. Hidden tabs abort and discard the report. Do not change GPU/browser settings or load competing 3D apps between passes.
- **GPU time** uses WebGPU timestamp queries from beginning of reflection to end of temporal resolve, when permitted; it excludes proof-only readback. **CPU encode** measures synchronous JS/Wasm and command staging. **Serialized completion** includes CPU and queue wait; **wall time** also includes browser pacing. A 60 fps refresh cap is not evidence of GPU speed. No claimed renderer or end-to-end speedup; compare repeat distributions and order stability on the same rig.
- If optional GPU timestamps are absent or invalid, GPU timing is marked unavailable, not estimated from queue completion. Browser/driver may quantize timestamps or redact device metadata. The shortest replay is an untimed 900-pose smoke test, not a ranked result.

## Source and tests

```sh
node benchmarks/ridge-flight/run.mjs --setup-only
cd benchmarks/ridge-flight
npm test
node --loader ./graph/wgsl-loader.mjs ./graph/graph-check.mjs ./vendor/ridge ./ridge-route-1.f64le
node --loader ./graph/wgsl-loader.mjs ./graph/full-workload-check.mjs
```

`graph/build.sh` rebuilds the graph from C using Clang with a wasm32 linker; the compiled module is included for normal use. See [the scoped upstream inventory](./UPSTREAM_REFERENCES.md) for the rest of the requested program. Those separate references are not passed off as Resident ports.

Ridge is by SamG-Coder and contributors, under [MIT](./SamG-Ridge-LICENSE.txt); original [asset notices](./upstream-notices.txt) apply. Trees are generated with the exact original [ProcThreeTree v2.14.0](https://github.com/SamG-Coder/ProcThreeTree/releases/tag/v2.14.0); no upgrade or model substitution is silently baked into Ridge.
