# Residen3d · SDF Planet

| Basalt valley · 3.8 m | Low orbit · 72.7 km |
| --- | --- |
| ![The stone arch in the landing valley](valley.png) | ![The same world from orbit](orbit.png) |

These are 720 × 405 captures from the shader. The benchmark renders at 1920 × 1080.

## Fly the route

Run `node benchmarks/sdf-planet/run.mjs` from the repository root with Node.js 22.12 or newer. Open [the valley](http://127.0.0.1:8771/) or [orbit](http://127.0.0.1:8771/?shot=orbit) in a hardware-accelerated WebGPU browser. Use `--port 8772` to choose another loopback port. All shader inputs and baked assets are local.

- Press **Space** to start or pause the 48-second flight. Choose a camera position, use the arrow keys or scrub the timeline. The initial view is paused.
- Drag to look, scroll to move, use **WASD** to fly and **E/Q** to rise or descend. Hold **Shift** to accelerate. Return to any shot to rejoin the tour. Free flight protects the reference sphere only. It can go through hills and rocks.
- **H** hides the controls. The camera button saves a clean PNG. Fit screen caps the buffer at 1920 × 1080. Fixed resolutions preserve 16∶9.
- In settings, **Ray steps** shows the fraction of the march budget used, from blue through green to orange. **Surfaces** distinguishes terrain, stones, the arch and water. **Normals** shows the final shading normals.
- **Reuse valley terrain** keeps a 16 MiB elevation and relief map on the GPU. Switch it off for direct evaluation. In **Cache coverage**, green indicates a surface lookup inside the cached region. Slate indicates direct evaluation. The settings panel also shows allocated memory and the number of builds.
- **Pixel sampling** defaults to **Full trace**. **Adaptive** enables checkerboard sampling from 192 m above the reference sphere. **Checkerboard** forces it at any altitude for comparison. [Open the decision view on the ridgeline](http://127.0.0.1:8771/?shot=ridgeline&pixels=adaptive&view=decisions).
- **Benchmark** pins the shaded view to 1080p with the other current settings. It warms up 24 views and measures 360 scheduled poses across six legs. Switching tabs discards a run. **Save JSON** includes the full timing series and adapter information.

## What the GPU keeps

A single screen triangle launches rays. No terrain or object mesh, per-stone object list, terrain streaming or CPU geometry generation is needed. JavaScript uploads a 128-byte camera and settings block per draw. The shader intersects a bounding sphere before evaluating geometry.

- **Terrain** uses radial displacement on a 32 km radius sphere. A warped, multiscale height function generates continents, folds and local relief in metres. This is a distance estimate. Slope damping, finite step budgets, footprint cutoffs and intersection refinement are approximate. Water is a spherical surface.
- **Solids** use a smoothly combined, eroded rock arch with a real opening and a four-scale stone field in the 1.6 km square around the valley. The finest 14.4 cm grid has room for about 123 million candidate cells. A query hashes its local cell at each relevant scale. The count describes addressable locations. Only visible samples incur drawing work.
- **Materials** combine Cloudsurf's [basalt and porphyry cuts](../ridge-flight/showcase/surface/MATTER.md) with a 3D Porphyry bake. Matter Lab grows one 160 × 160 × 84 slab with seed 218. The baker averages 2 × 2 × 2 neighborhoods in linear light and mirrors its 42 depth slices to wrap. The result is 80 × 80 × 84 RGBA8, with linear RGB and roughness. The shader samples this volume at close stone and arch hits. A separate seeded 128³ noise texture drives procedural variation.
- **Open-space skipping** uses an upper bound on the remaining positive ridge amplitudes plus a margin for local relief. The ridge amplitude falls by 0.49 each octave, so the sum is below 2.01 times the current amplitude. Far enough above that bound, the shader can advance without evaluating finer octaves. The switch only controls this shortcut. Both paths use the same footprint limits, lighting and step budgets. Different step sequences can change the hit and shadow estimates.

The experiment is separate from the [Cloudsurf flight](../ridge-flight/). The planet has no vehicle physics, persistent edits, cloud simulation or terrain collision system. The arch provides the overhang test. General caves cannot be represented by the radial terrain function alone. Thin features and grazing views can show missed intersections or flicker.

## Reusing terrain between frames

The first eligible frame renders two values per texel into a 2048 × 2048 RG16Float texture. A square 1,024 m across is centred on the valley, with samples every 0.5 m. Each texel maps to the curved reference sphere before the shader evaluates the base elevation and relief amplitude. During subsequent frames, primary rays, surface normals, contact shading and shadow rays can all look up these terms. Fine noise, the stone and arch fields, material sampling and lighting still run at the current sample position.

Changing the seed or terrain octave count causes a rebuild on the next eligible frame. A camera cut, window resize, snowline change or trip to orbit preserves the stored world data. Disabling reuse bypasses the map and retains its allocation. The renderer blends back to direct evaluation at the edges of the patch, across a 48 m camera transition, and uses direct evaluation for coarse footprints and high-altitude rays. This avoids carrying previous screen colours into newly visible terrain.

### Four matched runs at 1080p

The [timings and image checks](1080p-valley-reuse.json) use the local RTX 4090, headless Chrome 159, high precision, nine octaves, rocks and shadows enabled, a 510 m snowline and open-space skipping enabled throughout. Each row has 360 valid GPU timestamps.

| Run | Reuse | GPU mean | Median | p95 | Largest sample |
| --- | --- | ---: | ---: | ---: | ---: |
| 1 | Off | 4.196 ms | 3.637 ms | 6.688 ms | 7.471 ms |
| 2 | On | 3.570 ms | 3.408 ms | 5.308 ms | 6.881 ms |
| 3 | On | 3.572 ms | 3.473 ms | 5.308 ms | 6.816 ms |
| 4 | Off | 4.195 ms | 3.703 ms | 6.685 ms | 7.602 ms |

Mean GPU time fell **14.9%**, from 4.195 to 3.571 ms. Both enabled runs reused the same map for 156 of 360 poses. The other 204 took the direct path. No builds occurred inside the measured windows. A separate first draw, including the build, measured 5.571 ms, followed by 5.243 ms for the same warm view. These two samples give a first-use example. They do not isolate build cost.

Linear interpolation and half precision change some intersections. Across ten fixed 1080p captures the largest mean absolute RGB channel difference was 1.686 on a 0–255 scale. The valley return at 41 s had the most pixels differing by more than 16 in at least one channel, 51,416 of 2,073,600 (2.48%). Ridgeline, horizon, orbit and the 35 s descent shot matched exactly. Five camera-cut and terrain-change checks matched fresh map builds byte for byte.

## Classifying pixels on the GPU

At altitude the [pixel classifier](../pixel-work/) traces a checkerboard of full-resolution rays, compares neighboring material IDs, distances and colors, then dispatches a compact list of uncertain pixels for full tracing. The sky still gets a fresh ray direction. The estimate uses only this frame. The adaptive setting leaves the detailed arch and valley on the original path. The 192 m threshold measures radial altitude, so free flight close to a high mountain can still activate the estimate.

**View → Pixel decisions** shows the guide rays in slate, background shading in blue, reused colors in green and deferred traces in red. An entirely full-rate view stays shaded with a full-trace label. The geometry diagnostics always use full tracing. The benchmark always uses the shaded view with the selected sampling mode.

| Adaptive shading at 12 s | Same pose with Pixel decisions |
| --- | --- |
| ![Sunlit rock slopes on the ridgeline](ridgeline-adaptive.png) | ![Red traces cluster around the skyline, dark crevices and detailed rock faces](ridgeline-decisions.png) |

These are native 720 × 405 captures. Open the second image at full size to see the alternating guide pixels. Changing resolution changes the decisions.

The classifier uses 15.82 MiB at 1920 × 1080 in addition to the optional valley map. Its pipelines load on first selection. The renderer checks that the device can cover a completely full work queue before allocating it. Insufficient limits select full tracing. A disabled path may retain the last allocation for reuse. Survey JSON records the sampling mode, the actual number of checkerboard frames and the maximum active allocation.

Two 1080p comparisons used headless Chrome 159 on an RTX 4090 with nine octaves, high precision, rocks, shadows, open-space skipping and valley reuse. Each comparison ran full, adaptive, adaptive, full. Each flight warmed up 24 poses and collected 360 GPU timestamps. Timing begins with the first pass and includes classification, deferred tracing and the final interleave. Image capture follows all timed flights.

| Raw data | Full GPU mean | Adaptive GPU mean | Route time saved | Orbit leg time saved |
| --- | ---: | ---: | ---: | ---: |
| [First comparison](1080p-pixel-work.json) | 3.372 ms | 3.153 ms | 6.50% | 18.22% |
| [Repeat](1080p-pixel-work-repeat.json) | 3.403 ms | 3.306 ms | 2.83% | 8.09% |

The eight flights averaged 3.388 ms per full-rate frame and 3.230 ms per adaptive frame, a 4.66% reduction in GPU time on this route. Both modes run the same shader near the valley. Small differences there illustrate timing variation. The cost of the extra passes and the fraction of uncertain pixels can outweigh the savings in detailed views.

The adaptive path ran on 204 of 360 poses in each enabled pass. No terrain map builds entered timing. Seven low-altitude captures matched exactly. At 16 higher views the largest mean absolute RGB channel difference was 0.635 on a 0–255 scale. The largest count of pixels differing by more than 16 in any channel was 10,052 of 2,073,600 (0.485%). Individual errors reached 130. Thin details and moving edges can change, so full tracing stays the default.

## Earlier open-space skipping comparison

[Raw results](1080p-lovelace.json) from Windows, headless Chrome 159, the local RTX 4090 system and high precision with nine octaves, rocks, shadows and a 510 m snowline. WebGPU identified the adapter as NVIDIA Lovelace. The two settings were run in reverse order for the second pair.

| Run | Skip fine terrain | GPU mean | GPU median | GPU p95 | Timed poses |
| --- | --- | ---: | ---: | ---: | ---: |
| 1 | On | 4.066 ms | 3.539 ms | 6.488 ms | 360/360 |
| 2 | Off | 4.812 ms | 4.260 ms | 7.143 ms | 360/360 |
| 3 | Off | 4.810 ms | 4.260 ms | 7.081 ms | 360/360 |
| 4 | On | 4.108 ms | 3.572 ms | 6.554 ms | 360/360 |

Skipping reduced average GPU pass time by **15.0%** on these runs. Its largest relative gain was in the orbit leg, around 27%. GPU timestamps bracket the render pass. CPU time covers synchronous draw submission. Wall time includes browser pacing and draining the queue. The poses sample a simulated flight, so these numbers establish neither sustained display FPS nor a speedup over Cloudsurf.

The six fixed 1080p shots also compare the shaded images. The mean absolute RGB channel difference ranged from 0.025 to 1.346 on a 0–255 scale. At the valley, 1,482 of 2,073,600 pixels differed by more than 16 in any channel. The largest such count was 76,446 on descent. Both paths are approximations. Inspect grazing terrain and fast motion when changing the thresholds.

## Repeat the checks

From the repository root, run the unit tests and verify the volume against the local Studio sources.

```sh
node --test benchmarks/sdf-planet/*-test.mjs
node benchmarks/sdf-planet/bake-volume.mjs --check --src benchmarks/matter-lab/src
```

Omit `--check` to regenerate the volume. Omit `--src` to load the pinned Studio source from Git commit `78edf73`. The baker checks the source digest before evaluating the scripts.

With the server running, Chrome installed and Playwright available to Node, run `node benchmarks/sdf-planet/smoke.cjs`. This probes both shader paths at all 2,880 tour camera origins on a 60 Hz grid, tests playback and navigation, checks a PNG, cancels a run and validates a complete survey. The field value at the eye tests whether it is inside geometry. It is an estimate, so a positive value does not measure exact clearance.

Run `node benchmarks/sdf-planet/reuse-check.cjs reuse-results.json` for the four-run valley comparison, ten paired images and invalidation tests. Choose a new filename each time. The JSON includes the time series, error metrics and map counters. A hit counts a draw using a previously built map. It does not count individual texture reads.

Run `node benchmarks/sdf-planet/pixels-check.cjs pixel-results.json` for a 4K worst-case queue test, four matched 1080p flights, 23 image comparisons and four repeated views after camera cuts. Set `PLANET_PORT` when using a different port. A run requires hardware GPU timestamps and a fresh output filename.

Set `PLANET_PORT` for another server port. For the separate four-run open-space skipping comparison with six image pairs, use PowerShell with a new output filename. This comparison uses the current default valley setting. The earlier measurements above predate the map.

```powershell
$env:PLANET_COMPARE = '1'
node benchmarks/sdf-planet/smoke.cjs next-comparison.json
```
