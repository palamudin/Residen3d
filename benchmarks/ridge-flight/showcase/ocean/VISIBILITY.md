# Sharing an FFT water ray across MSAA samples

Launch `node benchmarks/ridge-flight/run.mjs --showcase-fft` from the repository root. In **Settings → Benchmark → FFT water**, choose **Shared ray per pixel** or open `/wingsuit.html?menu=benchmark&matter=1&seavis=1`. Use **Per sample · reference** or `seavis=0` for the original workload. The choice also applies to Free Flight in Ridge and the generated coast. It is available only with the FFT launcher. The reference remains the default.

## Where work disappears

A ray through a pixel has one wave intersection in the reference shader on the tested device. The four samples can still see different terrain and different refracted points. The [shared path](visibility.wgsl) computes the intersection before sky and sea shading and leaves those sample-specific tests in place.

1. Use the current Clearwater FFT heights. Pack each periodic 2×2 neighborhood into a single vector. This takes three vector reads per solver iteration across the three cascades, down from twelve. Reduce the maximum absolute height across the three planes at the same time.
2. Reconstruct the center ray using the contact pass camera block. For a downward ray within the original solve range, bound the nearest possible water hit. Compare the bound to the farthest of all four scene samples and the 32 km water range. Skip the solve only if even this nearest hit would be too far away.
3. Otherwise run the [same five damped steps](height-solve.wgsl) as the reference. Store the distance as four bytes in a regular RGBA8 texture. The fragment shader loads the bytes without filtering and restores the float. Shore coverage, the bent refraction lookup, contact, reflections, caustics and temporal processing still use the original scene.

Each bilinear sample lies between its four corner heights. Three summed samples cannot exceed three times the largest absolute value. The solver divides by a negative vertical ray component, so the highest possible water level gives the smallest candidate distance. A damped step stays between its inputs. Taking the minimum of that bound and the initial flat-water distance therefore bounds all five iterations. Extra height and distance margins favor solving near the boundary.

The allocation before driver padding is `3 × 256² × 16 + 4 + 4 × width × height` bytes, or **10.91 MiB** at 1080p. The GPU packs and classifies the current view without a CPU readback. No new frame upload or previous-frame data is needed for visibility. The FFT simulation and foam history run as before.

## Five repeatable flight segments

The [raw GPU data and capture errors](1080p-visibility.json) come from headless Chrome 159 on Windows with an RTX 4090. Each route uses 1920 × 1080, Rocky terrain, adaptive Matter, Cloudy, nine sun taps, live indirect lighting and FFT water. The controlled comparison disables vegetation and the separate Headroom option. It waits for the scene and water tick at each pose. Three checkpoint images per route were taken outside the timed runs.

| Route | Views per run | Reference | Pack + classify | Shared sky + sea | Combined | GPU time saved |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Rock | 63 | 1.155 ms | 0.029 ms | 0.239 ms | 0.268 ms | 76.8% |
| Road | 63 | 0.881 ms | 0.061 ms | 0.360 ms | 0.421 ms | 52.2% |
| Lake | 63 | 0.891 ms | 0.029 ms | 0.223 ms | 0.252 ms | 71.7% |
| Uplands | 137 | 0.925 ms | 0.058 ms | 0.282 ms | 0.340 ms | 63.2% |
| Sea | 76 | 1.134 ms | 0.178 ms | 0.714 ms | 0.892 ms | 21.4% |

After 16 warmup frames per run, each route ran reference, shared, shared, reference. Across 804 timed views per setting, the mean fell from 0.988 to 0.432 ms (**56.3% less time in these passes**). The difference shrinks over open water because more rays need the full solve. All 15 checkpoint pairs had equal submitted terrain triangle counts and zero differing RGBA bytes. This tests the sampled views and driver. Other hardware, floating-point behavior, sample positions and viewpoints can change the result.

Times include the sky and sea draw and both new compute dispatches when enabled. They exclude FFT simulation, commands outside those passes, other rendering, uploads, queue waits and presentation. Quantized zero timings are included. The last column in each raw sample sums all recorded passes when valid. It is separate from the sky and sea comparison.

## Authored Ridge checkpoints

The [Ridge capture results](1080p-ridge-visibility.json) cover 0, 2, 14, 30, 52, 68 and 92 seconds of the recorded Ridge tape. This untimed pass uses the same 1080p resolution with vegetation disabled and waits for indirect lighting and wave history. The two water modes submitted equal terrain counts and produced identical RGBA bytes at all seven views.

## Full flights with woodland

The [paired flight report](1080p-fft-flights.json) compares the shared option first and the reference second on the same system. Both sessions used the public **Run Ridge → Coast** button, Cloudy, nine sun taps, the native meadow, woodland, full FFT simulation and adaptive Matter on Rocky. All 10,980 submissions per setting had complete GPU timing. Both Rocky runs passed all ten functional checks.

| Route | Paired poses | Equal work counters | Sky + sea on equal work | Sum of timed GPU passes on equal work |
| --- | ---: | ---: | ---: | ---: |
| Ridge | 5,580 | 2,393 | 0.810 → 0.472 ms | 7.892 → 7.546 ms |
| Rocky coast | 5,400 | 4,068 | 0.844 → 0.313 ms | 4.743 → 4.225 ms |

The two runs used identical build, control, schedule and camera hashes. Indirect-light page age or position varied as workers completed. Six Rocky poses also had different grass counts. All submitted terrain counts matched. Restricting the comparison to equal counters leaves 41.7% and 62.9% savings in the sky and sea work, respectively. Across all poses the corresponding savings were 41.6% and 62.9%. These are two single runs with a 60 Hz submission cap. The GPU sums do not measure display FPS or account for CPU terrain preparation.

## Reproduce the comparisons

To compare the five segments, make Playwright available to Node and install Chrome. Use a fresh output path. The script starts and closes a separate loopback Vite server.

```powershell
node benchmarks/ridge-flight/run.mjs --showcase-fft --setup-only
Set-Location benchmarks/ridge-flight
node showcase/ocean/visibility-check.mjs --route=rock,road,lake,uplands,sea --out comparison.json
node showcase/ocean/visibility-check.mjs --route=ridge --out ridge-images.json
```

Add `--flora` to include the authored vegetation or `--headroom` to test the separate rendering option. The foliage rebuild on each trial can take several minutes. A nonzero image difference makes the script exit with an error after saving its measurements. Inspect that image comparison before drawing performance conclusions.

For a full flight, use the FFT launcher and run **Ridge → Coast** once with each FFT setting. Save both benchmark JSON files. Keep other options identical and the tab visible. From `benchmarks/ridge-flight`, run the following command with the two filenames in reference, shared order.

```powershell
node showcase/ocean/visibility-pair.mjs reference.json shared.json paired.json
```

The [comparison tool](visibility-pair.mjs) also accepts two full Ridge or two full Rocky reports. It checks the build, hardware description, graphics options, route, input and camera hashes, rechecks the submitted work digest and pairs the complete GPU samples by physics tick. An invalid or missing pass excludes that frame from the comparison. `commonTimings` covers every complete pair. `matchingWork` also requires equal recorded workload counters, including stream state and terrain, tree and grass counts. These counters cannot establish pixel equality. Use the separate image test for that.
