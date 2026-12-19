# Resident3D · SDF Planet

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
- **Benchmark** pins the shaded view to 1080p with the other current settings. It warms up 24 views and measures 360 scheduled poses across six legs. Switching tabs discards a run. **Save JSON** includes the full timing series and adapter information.

## What the GPU keeps

A single screen triangle launches rays. No terrain or object mesh, per-stone object list, terrain streaming or CPU geometry generation is needed. JavaScript uploads a 128-byte camera and settings block per draw. The shader intersects a bounding sphere before evaluating geometry.

- **Terrain** uses radial displacement on a 32 km radius sphere. A warped, multiscale height function generates continents, folds and local relief in metres. This is a distance estimate. Slope damping, finite step budgets, footprint cutoffs and intersection refinement are approximate. Water is a spherical surface.
- **Solids** use a smoothly combined, eroded rock arch with a real opening and a four-scale stone field in the 1.6 km square around the valley. The finest 14.4 cm grid has room for about 123 million candidate cells. A query hashes its local cell at each relevant scale. The count describes addressable locations. Only visible samples incur drawing work.
- **Materials** combine Cloudsurf's [basalt and porphyry cuts](../ridge-flight/showcase/surface/MATTER.md) with a 3D Porphyry bake. Matter Lab grows one 160 × 160 × 84 slab with seed 218. The baker averages 2 × 2 × 2 neighborhoods in linear light and mirrors its 42 depth slices to wrap. The result is 80 × 80 × 84 RGBA8, with linear RGB and roughness. The shader samples this volume at close stone and arch hits. A separate seeded 128³ noise texture drives procedural variation.
- **Open-space skipping** uses an upper bound on the remaining positive ridge amplitudes plus a margin for local relief. The ridge amplitude falls by 0.49 each octave, so the sum is below 2.01 times the current amplitude. Far enough above that bound, the shader can advance without evaluating finer octaves. The switch only controls this shortcut. Both paths use the same footprint limits, lighting and step budgets. Different step sequences can change the hit and shadow estimates.

The experiment is separate from the [Cloudsurf flight](../ridge-flight/). The planet has no vehicle physics, persistent edits, cloud simulation or terrain collision system. The arch provides the overhang test. General caves cannot be represented by the radial terrain function alone. Thin features and grazing views can show missed intersections or flicker.

## One measured comparison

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

With the server running, Chrome installed and Playwright available to Node, run `node benchmarks/sdf-planet/smoke.cjs`. This probes the shader at all 2,880 tour camera origins on a 60 Hz grid, tests playback and navigation, checks a PNG, cancels a run and validates a complete survey. The field value at the eye tests whether it is inside geometry. It is an estimate, so a positive value does not measure exact clearance.

Set `PLANET_PORT` for another server port. To repeat the four-run comparison and six image pairs, use PowerShell with a new output filename.

```powershell
$env:PLANET_COMPARE = '1'
node benchmarks/sdf-planet/smoke.cjs next-comparison.json
```
