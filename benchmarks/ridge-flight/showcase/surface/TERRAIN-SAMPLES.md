# Reusing terrain samples on the 20 km coast

Launch `node benchmarks/ridge-flight/run.mjs --showcase-fft` from the repository root and open [Rocky coast with both experiments](http://127.0.0.1:8765/wingsuit.html?menu=benchmark&showcase=1&terrain=rocky&matter=1&seavis=1&tilereuse=1) on the printed port. **Benchmark → Coast terrain → Reuse samples** turns on the CPU cache. Use **Rebuild · reference** for the original renderer. The option applies to the generated coast in Free Flight and the benchmark. Authored Ridge has its own terrain.

## The spikes

The first two Rocky flights put terrain upgrades in all 54 of the slowest 1% of submission intervals on each run. In those frames the median CPU time for terrain paging and uploads was 36.0 ms with shared FFT rays and 38.1 ms with the reference FFT path. Even if the GPU finishes quickly, one expensive terrain update can miss a presentation deadline.

## What gets reused

The [terrain pager](../cells.mjs) keeps the original page addresses, level choices and upload budget. A tile may need another copy when its neighbor changes resolution. Its interior vertices still refer to the same locations.

- Keep only the finest unstitched grid seen for a nearby tile. Cap retained vertex data at 16 MiB per world, evicting the least recently requested grids. The two coarsest levels use the existing generator. The budget excludes temporary upload arrays, container overhead and GPU pages.
- All grids divide a 500 m square by powers of two. To refine a tile, compute only points absent from the previous grid. To coarsen it, select the coincident samples. Position, normal, ecology and surface fields travel together.
- Stitch only on the outgoing copy. Each odd vertex on a marked edge uses the same two neighboring float32 values and the same midpoint arithmetic as the original build. The unstitched source stays intact for later masks.
- A renderer owns one cache for one immutable region. Disposing the renderer releases it. Changing a terrain generator or adding live edits would require invalidating affected samples.

The flight report records `graphics.tileReuse` and, when active, `tileSamples.warm` and `tileSamples.final`. The difference counts grid slots generated and reused during the flight. Uploaded vertices are counted separately and include the entire outgoing page, even when its interior came from the cache.

## Recorded runs

All four latest runs used the same build and the 90-second Rocky flight in headless Chrome 159 on Windows with an RTX 4090. Each run submitted 5,400 poses at 1920 × 1080 with Cloudy, an adaptive Matter surface, nine sun taps, the authored woodland and four meadow workers. Both FFT modes ran once with and once without the terrain cache. The shared-ray pair ran cached first. The per-sample pair ran uncached first.

The [shared-ray pair](1080p-terrain-samples.json) and [per-sample pair](1080p-terrain-reference-water.json) include browser statistics and replay digests. In each cached run, **768,202 of 975,243** requested vertex slots during the flight reused existing samples (78.77%). Each run of the replay regenerated the same vertex and index bytes, height bounds and draw order. Independent lighting and meadow workers can complete on different frames, so whole-frame work hashes can differ.

| Water | Terrain | CPU paging mean | CPU paging p99 | Submit interval p99 | Submit interval p99.9 |
| --- | --- | ---: | ---: | ---: | ---: |
| Shared | Rebuild | 1.397 ms | 22.96 ms | 38.95 ms | 53.01 ms |
| Shared | Reuse | 1.016 ms | 3.50 ms | 24.90 ms | 28.14 ms |
| Per sample | Rebuild | 1.361 ms | 22.99 ms | 38.95 ms | 51.86 ms |
| Per sample | Reuse | 1.016 ms | 3.44 ms | 25.06 ms | 27.37 ms |

All four runs passed the ten Rocky functionality checks. The median submission interval stayed around 16.7 ms at the deliberate 60 Hz cap. The 99th percentile fell by about 36% in both comparisons. These are intervals between submissions on this machine, which include browser scheduling and other systems. Each combination was run once.

The [FFT comparison tool](../ocean/VISIBILITY.md) pairs the same four reports along the other axis. With [terrain rebuilds](../ocean/1080p-rocky-rebuild.json), the shared ray saved 63.2% of sky and sea GPU time on 4,643 poses with matching work counters. With [terrain reuse](../ocean/1080p-rocky-reuse.json), it saved 63.0% on 3,913 matching poses.

## Verify

Complete the [Cloudsurf setup](../../README.md) with the FFT launcher. Run **Rocky coast · 90 s** twice, once per terrain option, without changing anything else. Save the exports with different names. These commands run from the repository root.

```powershell
node benchmarks/ridge-flight/showcase/surface/tiles-check.mjs
node benchmarks/ridge-flight/showcase/surface/tiles-check.mjs original.json reused.json terrain-pair.json
```

Without inputs the [checker](tiles-check.mjs) drives both pagers with the real control tape, C/Wasm camera, reflected view and both sun frusta. It checks the statistics and draw order at every pose, then compares a digest of all generated vertex and index data, tile addresses and height bounds. With two exports it also checks the browser submissions against the replay at each tick, verifies the other render settings, checks the cache counters and includes the browser measurements. Use a fresh output filename.

The isolated [terrain tests](terrain-test.mjs) cover all 16 seam masks, both vertex layouts, transitions in both directions, mutation of outgoing buffers, eviction and budgets too small for a grid.
