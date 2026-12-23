# Matter Lab · Surface relief 01

Open index.html in a desktop browser with WebGPU. If local files have GPU restrictions, run Start-Relief.cmd on Windows or run `python3 -m http.server 8765 --bind 127.0.0.1` here and open http://127.0.0.1:8765/. Everything the demo uses is inside index.html. No external assets, credentials or build step are required to run it.

## One tyre, eight materials

Select Sand, Tyre track, 120 kPa and one pass. Turn on Depth probe and drag the height control. The orange stripe is drawn separately and depth tested against the surface. Compare Flat depth and Relief using Split, then orbit to see the rim. Switch between Sand, Packed snow, Powder snow and Asphalt without changing the load. Compare the height change, air volume and roughness channels. Zero passes restores the original surface. Pass selection deterministically replays the load from seed 218 to avoid carrying state between materials.

The model produces a particularly useful near match. Sand and packed snow reach roughly 36 and 37 mm of rut depth. The sand raises a 33 mm ridge while packed snow raises only 12 mm. In the snow more volume disappears into pore closure. Geometry, lighting and roughness respond to those differences. See qa/press.csv for the full set of modeled results. These are experiments with the existing Matter Lab recipes, without calibration to a particular tyre or soil sample.

## How it works

The original Matter Lab Live 0.11 Ground solver runs in WebAssembly on a material or load edit. A 192 × 192 grid of columns stores a surface height, compaction, saturation, peak pressure, two slopes, occlusion and a signed change from the initial height. Each length unit is 5 mm. The solver preserves separate solid and water quantities. The column centres span 955 mm of the 960 mm bed. A seed-dependent 768 × 768 detail atlas supplies optical grain relief. Its contribution is deliberately restricted to shading.

The renderer uses one screen triangle for Relief. It intersects an orthographic camera ray with the slab bounds, allowing raised material to reach pixels beyond the flat face. The viewing angle never alters the height values.

- cache.wgsl runs on a field change. Each 8 × 8 group packs four adjacent heights per cell. The highest of every corner, including the tile boundary, gives a conservative ceiling. The table of 24 × 24 ceilings occupies 2,304 bytes. The packed corners occupy 576 KiB with padding.
- hits.wgsl crosses the tiles from front to back, skipping along the ray to the first height that might be occupied. Inside a candidate cell it intersects both linear pieces analytically and retains the first valid hit. A separate side test closes the slab. Only the winning point is shaded. It writes fragment depth. The optional probe adds two triangles.
- Flat depth uses the same lighting and shading data on a constant plane at 140 mm above the slab bottom. Height change instead measures each column against its own original height, with blue for cuts and orange for raised ground. The scale saturates at ±40 mm.
- Mesh draws a matching indexed surface with 72,962 top triangles and 1,528 side triangles. It uses the same diagonal and material shading. Cells tested counts detailed cell visits for a relief hit, excluding tile checks and side hits.
- Orbit and display changes reuse the GPU buffers and upload a 256-byte uniform. Light direction refreshes cached visibility. A load edit regenerates and uploads the field and visibility and refits the entire small grid. Recipe changes also upload the optical atlas. Upload counts are per draw for field, visibility, atlas and uniforms. They exclude the optional reference index buffer. The app idles between changes.

This is a direct material-space query. It needs no previous camera image and no per-grain mesh. The separate [wall example](https://relief-ssd-lab.andy561779.chatgpt.site/#wall) and its [implementation guide](https://relief-ssd-lab.andy561779.chatgpt.site/guide#spom) illustrate why coverage and hit depth both matter. A single sheet cannot encode a cave, an undercut or a fragment with air underneath. Such regions need another surface or a volumetric representation. This experiment covers a ground slab, with no Assetto Corsa integration.

## Measuring and reproducing

Compare cost runs the two shaded paths on your current view, without the probe. It reports median GPU render-pass time when timestamp queries work, or submission through completion time otherwise. The solver, cache construction and cold initialization are outside the timing window. High pixel counts and shallow angles can favour the indexed mesh. No target frame rate is implied.

Run `node qa/press.cjs` from this folder to verify material replay, solid and water balance and the signed displacements. To reproduce the depth comparison on Linux x64 use Node 24 and install the test-only dependencies with `npm install --no-save playwright@1.62.1 @sparticuz/chromium@143.0.4`, then run `node qa/verify.cjs`. This launches headless Chromium with SwiftShader. Each of nine cases samples 384 × 226 pixels and compares the GPU depth buffer with an independent double-precision triangle rasterizer in qa/oracle.cjs. The reference uses the identical 5 mm height knots, without optical grains. Depth errors are in millimetres along the viewing direction. qa/depth.txt records the software run. Geometry agreement tests the renderer, independently of the material model's physical accuracy.

Run `python3 build.py` to rebuild index.html from the source files. The original Ground sources, shaders and compiled Wasm are in src. Rebuilding the solver itself is optional and requires Node and Zig. From src run `node ground-build.cjs` and then rebuild the HTML from the parent folder.

Matter Lab and Resident code © 2026 palamudin. See LICENSE-Resident.txt.
