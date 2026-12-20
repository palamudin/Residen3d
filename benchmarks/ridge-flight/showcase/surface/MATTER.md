# Matter Lab in Cloudsurf

Run `node run.mjs --showcase-fft` from `benchmarks/ridge-flight`. Open [Rocky Coast with adaptive materials](http://127.0.0.1:8765/wingsuit.html?showcase=1&terrain=rocky&matter=1) on the printed port. For the recorded flight add `&menu=benchmark` and select **Run Rocky coast · 90 s**. Save the JSON after each run. Compare the same pose hash, resolution, sample coverage and scene settings.

| URL option | Rocky Coast and authored Ridge |
| --- | --- |
| Omit `matter` | Original terrain and lighting in Standard, adaptive Matter with `profile=120` |
| `&matter=0` | Force original terrain and lighting in either profile |
| `&matter=full` | Full sand detail and, on Rocky Coast, all rock and ground layers |
| `&matter=1` | Adaptive sand and, on Rocky Coast, adaptive rock and ground layers |
| `&stones=0` | Keep the sand and water, disable the shoreline stones and their contact map |
| `&sunfilter=4` | Independent four-sample sunlight filter, also available on Ridge |

The original lighting filter uses nine comparison samples per active band. The four-sample version pairs their bilinear weights. Both use the same casters, cascades, depth bias and distant terrain horizon. A surface normal tells us how strongly sunlight can illuminate a face. We still need visibility to tell us whether a different object blocks that light.

## Functionality benchmark

Open [Rocky Coast benchmark](http://127.0.0.1:8765/wingsuit.html?menu=benchmark&showcase=1&terrain=rocky&matter=1) and select **Run Rocky coast · 90 s**. Keep the tab visible. Asset staging and 60 warmup frames precede the 90 seconds of simulated flight. The benchmark retries submissions under load, so it may run longer.

The result shows **PASS** or lists the failed checks. **Save benchmark JSON** includes the observations under `functionality.checks` (under `coast.functionality.checks` in the combined run). The checks cover the requested renderer and material, all 5,400 poses at 60 Hz or 10,800 at 120 Hz, boost and thermal response, terrain, reflected terrain, both shadow bands, irradiance readiness, woodland and meadow draws, and FFT steps. With distance streaming enabled, the three additional checks require a settled launch, no delayed terrain or plant requests and complete grass coverage during the low pass. The checks use the completed submission journal and the renderer’s streaming counters. GPU timestamps and visual fidelity are evaluated separately.

For an additional keyboard and replay test, leave the FFT server running and use `node flight/live-check.mjs` from `benchmarks/ridge-flight`. It needs Chrome and Playwright locally or on `NODE_PATH`. Optional arguments are `--port 8765` and `--out <existing-directory>`. This short test disables vegetation, checks both rock and sand requests and the two sensitivity controls, boosts, pauses, resumes, exports the flight, imports it and compares the replay's final pilot state with the live recording.

## Beach materials and water

| Rocky Coast at the waterline | Ridge cove from above |
| --- | --- |
| [![Ripples, sand and pebbles on Rocky Coast](../../art/rocky-beach.jpg)](../../art/rocky-beach.jpg) | [![Foam and shallow water below the Ridge cliff](../../art/ridge-cove.jpg)](../../art/ridge-cove.jpg) |

These 1280 × 720 WebGPU captures show adaptive sand and FFT water with
vegetation disabled. The game does not load either JPEG. The separate
[streaming checks](../../PREFLIGHT.md) include a run with full vegetation.

Open the [Ridge cove](http://127.0.0.1:8765/wingsuit.html?profile=120&site=beach&start=ground&menu=flight) or the [generated beach](http://127.0.0.1:8765/wingsuit.html?profile=120&site=beach&start=ground&menu=flight&showcase=1&terrain=rocky) and choose **Free Flight**. Use the port printed by the FFT launcher. Both sites support walking, looking around and launching. The earlier watershed and original terrain profiles retain their old materials.

The sand starts with a seed 218 granite cut grown by the pinned Matter Lab Studio. `bake-sand.mjs` sorts its mineral phases and distributes grains across a wrapping tile. Distance to each elliptical chip shapes its cap and contact rim. Run `node showcase/surface/bake-sand.mjs --check` to verify the 2 MiB bake, or pass the same `--src` as the rock baker.

| Byte offset in `matter-sand.bin` | Headerless 512 × 512 RGBA8, 2,048 bytes per row |
| ---: | --- |
| 0 | sRGB pigment, chip height |
| 1,048,576 | Remapped normal X and Z, roughness, ambient occlusion |

Ridge replaces its two silt array layers, storing two repeats per axis. Rocky adds two mip chains, about 2.67 MiB. Both sample the same world scale. Exposed, gently sloped shore receives sorted grains and ripples, with moisture, a thin specular film and finer details that fade with the projected footprint. The rock and road masks retain priority. Both full and adaptive use the same lighting. The adaptive path omits detail after its weight has reached zero.

The FFT and flight terrain remain authoritative. The optical treatment estimates foam from the resolved gap between water and bed. Reflections exclude submerged land. A 192 × 192 signed distance field from Ridge's authored heights extends colour past the visible end of the cove bed. Its R8 texture takes 36 KiB and is generated once per scene. This is a visual estimate of shallows, without breaking-wave physics, erosion or changing collision heights.

### Shoreline stones

A seeded 16 m tile contains clusters drawn from the local terrain height and
shore distance. Two triangles bound each stone. The fragment shader finds the
overlap of three sphere intervals in local space, computes the surface normal
and writes hit depth for the view, reflection and near sun. This is a closed
form intersection with the implicit surface. There is no per-pixel marching
loop. Radius sets the fade distance, capped at 40 m.

A 6 × 6 circular map of R8 tiles provides soft contact on the sand within
14 m of the camera. It costs 5.06 MiB at 4.17 cm per texel. A cluster can
stamp adjacent tiles across a seam. The authored cove fits in the map. The
expanded coast prepares pages in a worker when distance streaming is active.
The chips are decorative, up to 14.3 cm in vertical radius. Aircraft and foot
collisions keep using the original terrain.

To check the two beaches with native FFT water, first run `node run.mjs --showcase-fft --setup-only`. With Chrome and Playwright installed, run these two commands.

```sh
node showcase/surface/matter-check.mjs --route beach
node showcase/surface/matter-check.mjs --route cove
```

Each command compares four fixed 1080p views from ground level to overhead with vegetation disabled. The test checks terrain triangle counts, requires matching stone counts with at least one populated view in the Matter variants and rejects any final adaptive channel more than one 8-bit level away from full. The optional `--timing` flag measures opaque passes. Use the two complete timed routes for frame delivery.

## Rock materials

1. **Offline** — `bake-matter.mjs` grows basalt and porphyry from Matter Lab Studio at seed 218. It filters each 512 × 512 cut to 128 × 128, averaging colour in linear light and normals as unit vectors. The two 256 × 128 RGBA8 planes store sRGB colour and linear normal XY, roughness and ambient occlusion.
2. **World load** — the two rocks fill the top half of the existing atlas. The lower half still comes from the world's bank and road generator. The new 262,144-byte file replaces 5,229,518 bytes of strata maps on this load path. Dropping two 2048² RGBA8 mip chains saves 42.67 MiB of nominal texture storage before accounting for sand. The original assets still ship for other profiles.
3. **Fragment** — two oblique projections use the screen footprint to choose mips. Existing world fields control weathering. Adaptive mode computes derivatives before branching, skips unused layers and stops sampling turf relief past its fade. Both Matter modes reuse one sun visibility result for diffuse and gloss. The terrain height, collision, route and vegetation rules are unchanged.

The packed asset is ready to use. To verify it, run `node showcase/surface/bake-matter.mjs --check`. This reads the five Studio scripts from commit `78edf737b153da51f8256c13bf94cbdb35b97a30` in the local Git object store. Alternatively supply `--src <path-to-benchmarks/matter-lab/src>` from that revision. The baker checks the source digest. Omit `--check` to regenerate the binary.

### Reading the same bake in another renderer

The file is headerless and row-major, with 1,024 bytes per row. Basalt occupies the left 128 columns and porphyry the right 128 in each plane.

| Byte offset | RGBA8 values | Cloudsurf decoding |
| ---: | --- | --- |
| 0 | sRGB red, green, blue, 255 | Sample as UNORM. Blend colours and convert to linear once in `surfaceLinear`. |
| 131,072 | normal X, normal Z, roughness, occlusion | Sample as linear UNORM. Decode the first two channels with `2 * rg - 1`. The second axis follows world +Z. |

In a renderer that decodes sRGB on sample, avoid a second conversion. To reproduce Cloudsurf's blend exactly, keep the conversion after blending. Filter each rock separately or clamp the footprint within its tile. Mip 7 is the single-texel average of a rock. Mip 8 of the combined atlas would mix unrelated materials.

## Measuring layer skips

Both Matter profiles now look up the horizontal blend weight once per fragment when needed. Sward, soil and the horizontal scrub projection use that same world coordinate. The other scrub projections retain their own weights. Adaptive also follows the pigment mix backwards through water, road, sediment and shoreline. Fully wet pixels still sample rock and asphalt roughness where they affect gloss. Dry pixels skip ripple and water tint. A weight must be exactly zero or one to suppress its unused input. Intermediate and extrapolated masks keep contributing layers.

After the normal Ridge setup, run the optional check below from `benchmarks/ridge-flight` using Python with NumPy and wgpu. Pass `--baseline` with a trusted copy of the preceding `showcase/surface` directory to compare both shader generations. The script imports its shader composer and reads its WGSL. Omit the argument to compare the current full and adaptive variants.

```sh
python showcase/surface/matter-sample-check.py --baseline path/to/old/showcase/surface
```

The test draws six 512 × 512 orthographic views of Rocky's finest terrain cells with 4× MSAA, the baked Matter atlas and synthetic lighting and auxiliary textures. A separate stress sheet mixes masks in 4,096 squares. It compares linear RGBA16F and ambient RGBA8 against the reference within one representable step per channel. A second draw counts material texture calls in WGSL, including field lookups. Instrumentation must leave both output targets unchanged.

The beach fixture on an RTX 4090 with Vulkan, wgpu 0.33.0 and NumPy 2.3.5 averaged 6.819 adaptive calls against 32 full. Forty of 262,144 resolved pixels differed by a single half-float step, and one ambient pixel differed by one level. A baseline that predates sand is reported separately because it renders a different material. The current adaptive versus full check still enforces the one-step limit.

### Historical results before sand

The following run used the `5ae57b6` baseline, NumPy 2.5.4, wgpu 0.31.1 and Mesa llvmpipe. Values are mean logical calls per resolved pixel. Hardware may merge calls, execute neighboring lanes or spend time on branches. Use the browser comparison below to measure GPU time.

| Fixture | Earlier adaptive | New adaptive | Linear pixels changed from earlier adaptive |
| --- | ---: | ---: | ---: |
| Rock | 11.624 | 10.861 | 0 |
| Road | 12.765 | 11.924 | 0 |
| Lake | 8.531 | 7.769 | 2 |
| Uplands | 18.697 | 17.461 | 0 |
| Sea | 6.301 | 6.163 | 0 |
| Synthetic stress sheet | 15.956 | 11.286 | 0 |

Across the five real terrain cells, mean material calls fell from 11.584 to 10.836 (6.46%). The two changed pixels each moved by one half-float step. Against the full reference at that revision, 35 of 1,310,720 pixels changed by at most one step. Ambient outputs matched throughout. Full references matched across revisions and went from 26 to 24 calls per pixel.

## Terrain measurements

Run `node run.mjs --setup-only` first. The optional hardware check uses Chrome and Playwright available locally or on `NODE_PATH`. It starts its own loopback server. Choose `rock`, `road`, `lake`, `sea` or `uplands`.

```sh
node showcase/surface/matter-check.mjs --route rock --shots <existing-directory>
node showcase/surface/matter-check.mjs --route rock --timing
```

The first command compares raw RGB values with the preceding variant at each checkpoint. Omit `--shots` to skip PNG output. It checks triangle counts and flags adaptive versus full Matter differences above one 8-bit channel level. The second command takes GPU timestamps without image readback. It emits JSON lines with samples in the order `[tick, viewMs, reflectionMs]`.

The following RTX 4090 results predate the layer changes above. With Chrome 159.0.8154.59, Residen3d C/Wasm, Cloudy, 1920 × 1080, the mean **sum of view and reflection opaque pass times** was as follows. These focused runs enabled live irradiance and disabled vegetation and the FFT ocean. Each cell averages two 63-frame sequences with 16 warmup frames per run. The second round reverses the variant order.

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
