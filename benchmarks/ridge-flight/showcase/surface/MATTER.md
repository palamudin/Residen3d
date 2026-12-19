# Matter Lab in Cloudsurf

Run `node run.mjs --showcase-fft` from `benchmarks/ridge-flight`. Open [Rocky Coast with adaptive materials](http://127.0.0.1:8765/wingsuit.html?showcase=1&terrain=rocky&matter=1) on the printed port. For the recorded flight add `&menu=benchmark` and select **Run Rocky coast · 90 s**. Save the JSON after each run. Compare the same pose hash, resolution, sample coverage and scene settings.

| URL option | Rocky Coast |
| --- | --- |
| Omit `matter` | Original terrain and lighting |
| `&matter=full` | Matter rocks with all material layers evaluated |
| `&matter=1` | Same Matter rocks, skipping layers with zero contribution |
| `&sunfilter=4` | Independent four-sample sunlight filter, also available on Ridge |

The original lighting filter uses nine comparison samples per active band. The four-sample version pairs their bilinear weights. Both use the same casters, cascades, depth bias and distant terrain horizon. A surface normal tells us how strongly sunlight can illuminate a face. We still need visibility to tell us whether a different object blocks that light.

## Functionality benchmark

Open [Rocky Coast benchmark](http://127.0.0.1:8765/wingsuit.html?menu=benchmark&showcase=1&terrain=rocky&matter=1) and select **Run Rocky coast · 90 s**. Keep the tab visible. Asset staging and 60 warmup frames precede the 90 seconds of simulated flight. The benchmark retries submissions under load, so it may run longer.

The result shows **PASS** or lists the failed checks. **Save benchmark JSON** includes the observations under `functionality.checks` (under `coast.functionality.checks` in the combined run). Ten checks cover the requested renderer and material, the ordered 5,400 poses, boost and thermal response, terrain, reflected terrain, both shadow bands, irradiance readiness, woodland and meadow draws, and FFT steps. The checks use the completed submission journal. GPU timestamps and visual fidelity are evaluated separately.

For an additional keyboard and replay test, leave the FFT server running and use `node flight/live-check.mjs` from `benchmarks/ridge-flight`. It needs Chrome and Playwright locally or on `NODE_PATH`. Optional arguments are `--port 8765` and `--out <existing-directory>`. This short test disables vegetation, checks the rock asset requests, boosts, pauses, resumes, exports the flight, imports it and compares the replay's final pilot state with the live recording.

## Where the work happens

1. **Offline** — `bake-matter.mjs` grows basalt and porphyry from Matter Lab Studio at seed 218. It filters each 512 × 512 cut to 128 × 128, averaging colour in linear light and normals as unit vectors. The two 256 × 128 RGBA8 planes store sRGB colour and linear normal XY, roughness and ambient occlusion.
2. **World load** — the two rocks fill the top half of the existing atlas. The lower half still comes from the world's bank and road generator. The new 262,144-byte file replaces 5,229,518 bytes of strata maps on this load path. Dropping two 2048² RGBA8 mip chains saves 42.67 MiB of nominal texture storage. The original assets still ship for other profiles.
3. **Fragment** — two oblique projections use the screen footprint to choose mips. Existing world fields control weathering. Adaptive mode computes derivatives before branching, skips unused layers and stops sampling turf relief past its fade. Both Matter modes reuse one sun visibility result for diffuse and gloss. The terrain height, collision, route and vegetation rules are unchanged.

The packed asset is ready to use. To verify it, run `node showcase/surface/bake-matter.mjs --check`. This reads the five Studio scripts from commit `78edf737b153da51f8256c13bf94cbdb35b97a30` in the local Git object store. Alternatively supply `--src <path-to-benchmarks/matter-lab/src>` from that revision. The baker checks the source digest. Omit `--check` to regenerate the binary.

### Reading the same bake in another renderer

The file is headerless and row-major, with 1,024 bytes per row. Basalt occupies the left 128 columns and porphyry the right 128 in each plane.

| Byte offset | RGBA8 values | Cloudsurf decoding |
| ---: | --- | --- |
| 0 | sRGB red, green, blue, 255 | Sample as UNORM. Blend colours and convert to linear once in `surfaceLinear`. |
| 131,072 | normal X, normal Z, roughness, occlusion | Sample as linear UNORM. Decode the first two channels with `2 * rg - 1`. The second axis follows world +Z. |

In a renderer that decodes sRGB on sample, avoid a second conversion. To reproduce Cloudsurf's blend exactly, keep the conversion after blending. Filter each rock separately or clamp the footprint within its tile. Mip 7 is the single-texel average of a rock. Mip 8 of the combined atlas would mix unrelated materials.

## Terrain measurements

Run `node run.mjs --setup-only` first. The optional hardware check uses Chrome and Playwright available locally or on `NODE_PATH`. It starts its own loopback server. Choose `rock`, `road`, `lake`, `sea` or `uplands`.

```sh
node showcase/surface/matter-check.mjs --route rock --shots <existing-directory>
node showcase/surface/matter-check.mjs --route rock --timing
```

The first command compares raw RGB values with the preceding variant at each checkpoint. Omit `--shots` to skip PNG output. It checks triangle counts and flags adaptive versus full Matter differences above one 8-bit channel level. The second command takes GPU timestamps without image readback. It emits JSON lines with samples in the order `[tick, viewMs, reflectionMs]`.

On an RTX 4090 with Chrome 159.0.8154.59, Residen3d C/Wasm, Cloudy, 1920 × 1080, the mean **sum of view and reflection opaque pass times** was as follows. These focused runs enabled live irradiance and disabled vegetation and the FFT ocean. Each cell averages two 63-frame sequences with 16 warmup frames per run. The second round reverses the variant order.

| Route | Original | Full Matter | Adaptive Matter | Adaptive with four-sample sun |
| --- | ---: | ---: | ---: | ---: |
| Rock | 0.296 ms | 0.233 ms | 0.178 ms | 0.194 ms |
| Road | 0.338 ms | 0.262 ms | 0.196 ms | 0.199 ms |

The original and Matter art differ. Comparing just the two Matter shaders isolates the layer skips, about 23% on rock and 25% on road. The figures include geometry and shading, so they cannot establish an incremental material budget or a whole-frame speedup. Uplands timing was unstable across repeats and is excluded.

Across three checkpoints on each of five routes, adaptive and full Matter differed at 6 of 31,104,000 pixels, at most one 8-bit level per channel. The four-sample sun filter changed 144,834 pixels by at most one level against adaptive. It remains a separate experiment because it did not improve the measured times consistently.

## Complete Rocky Coast flight

All four production runs used the same 5,400 poses, full vegetation, FFT ocean, nine-sample sun filter and 100% GPU timing coverage. Terrain triangle counts matched at every pose. Each column reports a mean in milliseconds.

| Run order | View + reflection opaque | Far sun depth | All measured GPU passes | Submit interval |
| --- | ---: | ---: | ---: | ---: |
| 1. Original | 6.235 | 3.705 | 15.723 | 23.869 |
| 2. Adaptive | 3.090 | 2.153 | 8.367 | 16.833 |
| 3. Adaptive | 1.727 | 1.406 | 5.011 | 16.791 |
| 4. Original | 1.788 | 1.399 | 5.062 | 16.801 |

System GPU load changed substantially during the first pair. Discard its apparent speedup. In the reverse pair the measured pass sum was 0.051 ms lower with Matter. Grass counts differed at one pose and the irradiance page age differed at 1,296. The route is paced at 60 poses per second. This single repeat cannot establish a reliable whole-scene speedup.

## Where to test reuse next

Run `node showcase/lighting/sun-overlap.mjs` to replay the 90-second inputs through the actual sun matrices without rendering. For a comparison in the same JavaScript engine as the flight, import `/showcase/lighting/sun-overlap.mjs` in Chrome on the development server. Chrome matched the recorded flight's pose hash. Node 26.15.1 produced a different pose hash but the same snapped coverage figures.

Across 5,399 frame transitions the **1,020 m far shadow projection** overlapped the preceding projection by **99.954%** on average. Its XY origin stayed fixed 1,215 times. Its complete XYZ origin stayed fixed zero times. Mean absolute depth translation was 0.662 m. Even where the area overlaps, caster depth and visibility can change.

The next experiment is to cache far static casters in light space using a stable depth origin. Refresh newly exposed strips and invalidate regions when geometry, detail level or sun direction changes. Keep nearby and moving casters live. Compare against a full redraw at ridge crests, across tile edges and on moving vegetation. Include cache traffic, invalidation and compositing in the GPU cost.
