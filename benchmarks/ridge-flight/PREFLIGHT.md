# Cloudsurf launch and distance streaming

From this directory run `node run.mjs --showcase-fft --target-120`. Use
[Free Flight at the waterline](http://127.0.0.1:8765/wingsuit.html?profile=120&menu=flight&showcase=1&terrain=rocky&site=beach&start=ground)
or [Benchmark](http://127.0.0.1:8765/wingsuit.html?profile=120&menu=benchmark)
on the printed port. The timed Rocky course crosses the forest and valley.
Use the separate shoreline test below to exercise the beach.

## Before the flight clock starts

1. The launcher creates the real pipelines and targets. It indexes the
   whole forest and prepares the enabled species, original 4K materials,
   atlas mips and instance buffers. With at least eight logical processors
   and a browser memory hint of 8 GiB or more, two species can generate CPU
   data concurrently. GPU uploads stay in authored order.
2. Rocky stages one vertex page per terrain cell at the launch detail.
   All 40 × 40 cells are available in every direction. Five detail levels
   share 16 stitch patterns each. A neighbour can change edge indices
   without rebuilding an otherwise identical vertex buffer. The worker also
   fills the approaching detail levels, near plants, stones and contact
   tiles. The four or eight grass workers initialise even at altitude.
   Ridge loads its authored batches and small shoreline in full.
3. The renderer completes six untimed directions at the launch tick, clears
   the survey history and renders the actual launch pose until two
   consecutive draws are stable. It checks the selected terrain, shadow
   bands, indirect light, vegetation and FFT step. A final opening draw
   must complete on the same device before flight is revealed. The camera
   sweep consumes no pilot input or simulation time. The benchmarks keep
   their separate 60-frame warmup.

A launch covers the selected world at the starting position and the detail
needed around it. Generating every possible grass blade at full density
over 400 km² would defeat the memory budget. The browser and graphics
driver still manage physical memory residency.

## During flight

* The coast predicts distance to detail changes in **all directions**.
  It accounts for neighbouring 2:1 limits and keeps the previous level for
  reversals. At most six generation jobs can be in flight. Unneeded
  results are discarded. The old stitched terrain remains drawable until
  the new pages are complete.
* Grass is fixed to 16 m world tiles. The shader's 20 m fade determines
  the draw radius. The renderer prepares tiles out to 34 m when near
  ground and starts earlier as clearance drops. Only the edge changes as
  the pilot moves. Blades and seed heads become drawable together. Wind,
  density, placement and the 39 m altitude cutoff are unchanged.
* A browser task runs after an accepted scene submission. In one slice it
  attempts at most seven operations, targeting 0.42 ms. Large light and
  grass transfers use writes of at most 512 KiB. A newer frame, pause,
  hidden page or lack of time can defer work. Individual operations are
  non-preemptible. A task can exceed its target. CPU time in these tasks
  is separate from frame encoding. Presentation and scanout belong to
  the browser.
* Nearby foliage uses the bounds of the authored geometry, expanded for
  wind, lean and twist, to select contiguous instance ranges separately
  for the main camera and the reflection. Empty mesh and atlas samples
  skip lighting. Both sun bands retain the original casters.

Press **H** while flying. The saved JSON includes `opening.preflight`,
`opening.resident` on Rocky, and `distanceStream`. The latter counts
after-submission work, discarded jobs, late pages and peak bytes.
`opening.preflight.readyMs` measures launch through the final opening draw.
`renderMs` covers only the survey and stability checks. `reusedTitle`
identifies a scene already being prepared on the menu. A Rocky
run with distance streaming requires a populated launch, zero missed
terrain or plant pages and complete meadow coverage on the low pass.
The frame budget is a separate verdict.

| URL option | Effect on the 120 FPS target |
| --- | --- |
| `&stream=0` | Retain the launch sweep and use the previous in-flight upload path |
| `&turncache=0` | Use on-demand terrain pages and disable the coast distance stream |
| `&preflight=0` | Skip the camera sweep and distance stream, retain the original opening receipt |
| `&crownsdf=0` | Use the original tree culling and shared camera list |
| `&crownpack=0` | Use separate depth and alpha reads and the original mesh shading order |
| `&ridgelod=0` | Keep full fern and rock detail at every distance on Ridge |
| `&stones=0` | Disable implicit beach stones and contact tiles |

## Verification

Launch the combined **Ridge → Coast** benchmark with a visible tab and save
the report. Match route, controls, pose and schedule hashes before comparing
times. Keep the graphics profile, weather, resolution and timing coverage
fixed. The work hash can change because the drawing and paging policy changed.

For repeatable checks with the benchmark directory as the working directory,
run `node run.mjs --showcase-fft --setup-only` first. The last four commands
require local Chrome and Playwright available to Node. The shoreline tests
start their own loopback server.

```sh
npm test
npm run test:showcase
node showcase/turn-check.mjs
node --experimental-loader ./graph/wgsl-loader.mjs showcase/crown-check.mjs
node showcase/stream-check.mjs --reference
node showcase/stream-check.mjs
node showcase/stream-check.mjs --flora
node flight/live-check.mjs --port 8765
```

The live check needs the running FFT server. The shoreline test moves
756.8 m east at 0.86 m per submitted pose and rotates continuously through
1,060 poses. It holds altitude at 8 m above local terrain. It measures CPU
submission and paging time. The full routes measure GPU work.

## Measured results

[Compact report](cloudsurf-120-summary.json) · Windows, RTX 4090, Chrome
159.0.8154.110 in headless mode, hardware WebGPU. The supplied archive at
[dd2f66a](https://github.com/palamudin/Residen3d/commit/dd2f66a35f32d6c83768d265bbad5a2b48fd339e)
and two runs of [the update](https://github.com/palamudin/Residen3d/commit/ab014e15b7df93c050974d32469e6f5cbb62a08b)
used the same 120 Hz schedule, 1080p, Cloudy, full vegetation and native FFT.
The second update run used a fresh build after commit. The 150 measured
files matched the first build. Each run had complete GPU timestamps for
11,160 Ridge poses and 10,800 Rocky poses. Controls, camera and schedule
hashes matched. Each scene includes multiple changes, so the route numbers
measure the combined effect.

| Route | Run | Submitted fps | 1% low fps | CPU p99 ms | GPU mean ms | GPU p99 ms | Gaps ≥12.5 ms | Retries |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Ridge | Archive | 119.94 | 102.63 | 1.23 | 3.50 | 7.73 | 4 | 3 |
| Ridge | Update 1 | 119.95 | 103.26 | 1.03 | 3.27 | 6.49 | 3 | 3 |
| Ridge | Update 2 | 119.97 | 105.13 | 1.26 | 3.15 | 6.62 | 3 | 1 |
| Rocky | Archive | 115.41 | 55.12 | 9.30 | 4.36 | 9.31 | 430 | 412 |
| Rocky | Update 1 | 119.91 | 99.12 | 4.38 | 3.45 | 7.27 | 8 | 7 |
| Rocky | Update 2 | 119.91 | 95.50 | 4.82 | 3.48 | 7.21 | 6 | 7 |

All six runs exceeded the strict 8.33 ms limit on at least one interval.
CPU wall time and measured GPU passes overlap. Submission intervals include
browser scheduling. They do not measure light reaching the display.

**Launch time.** Preparing the fresh benchmark scene through its opening draw
took 43.7 and 43.2 s on Ridge and 63.5 and 61.5 s on Rocky. The hidden
directions and stability draws within those totals took 66.4 and 73.8 ms
on Ridge and 96.0 and 95.9 ms on Rocky. The separate 60-frame
warmup and the timed route start later. CPU tests were also running during
part of the first Rocky setup. Initial generation of the authored textures
is a substantial cost. A menu scene that is already loaded can be reused.

**Rocky coverage.** Both updated runs passed all 13 functionality checks.
There were 570 terrain swaps including 11 reversals, zero compulsory terrain
builds, zero terrain frames awaiting detail and zero missed plant plots.
The archive had 19 frames with compulsory builds and 11 awaiting
detail. Meadow drew on all 136 low-altitude frames in the update and
127 in the archive. Light pages can change on different frames across runs.

**Memory use.** The two Rocky launches used 37.63 MiB of active
terrain vertex buffers. Extra predicted vertex buffers peaked at
5.17 MiB against a 40 MiB limit. CPU terrain samples have separate
48 MiB main and 16 MiB worker limits. The grass cache keeps at most 36
tiles. Its published buffers peaked at 62.89 MiB. These figures exclude
the rest of the renderer, working buffers, textures and driver allocations.

**Slow intervals.** Across the two Rocky runs, all 14 intervals of at
least 12.5 ms ended on frames with zero compulsory or upgrade vertices.
The two longest lasted 25.52 and 26.90 ms. Both required two queue retries
in the forest. The counters describe the ending frame. They cannot assign
the whole delay to a single cause. The after-submission slices averaged
0.018 ms on Rocky and peaked at 0.965 and 0.635 ms respectively.

**Input.** In a separate synthetic right-button pan with Chrome's frame
limiter disabled, 245 of the 544 submissions that saw new pointer motion
had the same pilot tick as the preceding submission. The test exercised
camera response between solver steps. It did not measure sensor latency
or display scanout.

### Shoreline stress

Each row covers 1,060 accepted poses at 1920 × 1080. The first two keep
vegetation off to isolate the stream. Both retain the launch terrain and
use the same camera, beach material, stones and ocean. The reference still
generates replacement data during flight. The third row repeats the new
path with the full forest and four grass workers.

| Path | CPU terrain p99 | CPU terrain max | Full CPU submission p99 | Submission interval p99 | Queue retries |
| --- | ---: | ---: | ---: | ---: | ---: |
| Reference | 3.065 ms | 5.270 ms | 3.415 ms | 10.235 ms | 0 |
| Streaming | 0.415 ms | 0.895 ms | 0.955 ms | 8.705 ms | 0 |
| Streaming with vegetation | 0.370 ms | 0.645 ms | 1.690 ms | 8.765 ms | 0 |

With vegetation, preflight installed 501 distance jobs. During motion the
worker delivered a further 1,553. All 182 terrain transitions were ready
on time. Stones drew on every pose. The after-submission tasks averaged
0.062 ms, with a maximum of 0.640 ms. Camera motion here is scripted.

### Appearance checks

* On 13 fixed Rocky poses at 1080p, the main view and reflection averaged
  3.26 ms combined with the shared tree list and 2.62 ms with separate
  visibility. Each measurement used 36 samples per pose after warmup. The
  resolved RGB images matched exactly. At 60 seconds the mirror rejected
  12,983,208 mesh triangles. The main camera rejected 1,964,342.
* The Ridge distance option changes distant geometry. Below a projected
  diameter of nine pixels it reduces fern stems from eight segments to
  four and retains the displaced corners of rock faces. On twelve 1080p
  views, the largest mean absolute RGB difference was 0.015 on a 0–255
  scale. Individual edge and water highlights can change much more.
* At four viewpoints per shore, full and adaptive Matter produced identical
  stone counts. Two of 16,588,800 pixels differed by one 8-bit level.
  [Material details and commands](showcase/surface/MATTER.md) describe the
  separate shore probes.
