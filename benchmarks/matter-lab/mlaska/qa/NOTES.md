# Mlaska 12.1 validation

The browser tests exercise the packed HTML. Chromium renders use software WebGPU. Dawn's null backend checks commands, binding layouts and transitions with and without timestamp queries. Its virtual clock does not measure frame rate. Use the built-in 20-second test to measure a physical GPU.

## Phone startup

A 390 × 844 CSS viewport at 3× pixel density used to allocate targets for 1170 × 2532 pixels, including 4× colour and depth. The automatic scaler required more than 40 frame intervals before it could react. A phone rendering one frame could never reach that decision.

The new profile sets a budget before allocating the first targets. At the same viewport the default is 326 × 706, with a ceiling of 360,000 pixels before rounding. Safe mode starts at 196 × 426 and caps at 132,000. The first frame in the default phone test allocated 38,593,252 bytes of textures and 26,983,736 bytes of buffers. These logical sizes exclude the swap chain, driver padding, pipeline compilation, upload copies and browser memory.

Run `node serve.cjs --phone`, then `node qa/phone.mjs` with the same Node WebGPU dependency used by `qa/validate.mjs`. Add `--safe` to test recovery after an interrupted start. To exercise detection in the universal file, run `node serve.cjs --pack` followed by `node qa/phone.mjs --full`.

The test holds the first GPU completion through eight animation callbacks, checks that no second frame or physics advance slips through, verifies the texture and buffer budget, rotates the viewport, selects a squall at the rock, hides and restores the tab, then pauses and resumes. It checks the live worker and the actual WebGPU commands with a virtual clock. On hardware, use the 20-second test after startup and repeat while facing the curl. Record the device model, browser, profile and whether the browser reported a lost device or closed the tab.

## Inspection route

Start in **6** with Passing squall. Switch to **L** after the wave reaches the beach. In Settings, compare the three foam fields at a paused tick. Then resume with Air capture at zero and let the films drain. The [isolated case](foam.json) starts with 138 mL of suspended gas. At 0.30 s the surface contains 35.0 mL in wet foam and 23.25 mL in drained film. At 3.80 s those values are 1.13 and 75.32 mL. After 28.30 s less than 0.64 mL remains. No new air enters that test. The independent crest fixture uses the unmodified inlet defaults. At tick 550 it recorded 103.06 L of wet foam gas and 191.52 L of drained film gas. The liquid fields matched the run with air disabled, and replay was bit-identical. The interactive page starts with Broken cumulus weather forcing.

1. Press **R** and select Clear Adriatic. Pause, then move along the quay. The mineral marks should stay on the same stones even where the wall reflects in the water. The shoreline spray, reflections and view-dependent specular highlights are separate from the base colour.
2. Press **G** for the trail. Follow it toward the sea. Heel bowls, insteps and toe ridges have mesh depth. These are static tracks in this build.
3. Press **B** for the pine fork under Broken cumulus. Check the stem at zero and high wind.
4. Keep Broken cumulus and press **3**. Inspect the foreground in both sun and shade.
5. Press **T** with Clear Adriatic. Use the hour slider at fixed weather to compare daytime haze and settling with evening clarity.
6. Press **6** and **0**. Enable sound with **V** to check the wave, bubble film and rolling shingle together.

## Curl subdivision and surface mapping

Run `node qa/curl.cjs`. Under Broken cumulus press **U** for a straight-on view at 3.36, 3.41 and 3.46 s. The [profile check](curl.json) probes wet segments whose vertical component exceeds 90% of their length, with decoded wet and drained signal totalling at least 31/255. Ratios compare surface distance with distance in texture coordinates. The reference is a horizontal projection applied to these same profiles. A value of one gives a metre per metre.

| Seconds | Cross-shore × lateral intervals | Old median | New median | New 90th percentile | Median step |
|---|---|---|---|---|---|
| 3.41 | 872 × 480 | 4.50 | 1.034 | 1.143 | 5.87 mm |
| 8.29 | 920 × 480 | 4.42 | 1.031 | 1.114 | 5.71 mm |

The flat test used 512 × 160 intervals. The script checks shared knot order, both endpoints and degenerate padding at 16 × 8 patch boundaries. It evaluates cross-shore interpolation on the solver lanes before lateral interpolation, short-wave displacement, normal mapping, camera projection and pixel filtering. A completely vertical segment has zero horizontal span. The reference ratio uses a 10⁻¹⁰ m floor to keep that singular case finite. The results do not estimate a GPU frame time.

## Foam at first contact

The [collision test](collision.json) puts two 12 cm deep streams on a level surface, each moving at 1.3 m/s toward the other. At the first 10 ms reaction, before the water level changes, build 10 produced no air. Build 11 produced a wet foam volume fraction of 0.0297 and submerged air fraction of 0.0326 at the seam. Still water, parallel flow and separating streams produced zero. Turning off air capture preserved the impact signal and produced no gas. In a separate 5 ms test, only the advancing 7 mm tip generated foam. Withdrawal, a dry bed and a stranded puddle across a dry gap produced none.

The [front test](front.cjs) measures the distance from the leading water vertex to the leading vertex with a wet foam signal above 0.08. It checks 29 lanes every 25 ms from 3.10 to 6.00 s. Each lane must have shoreward speed of at least 0.65 m/s near the 6 mm water contour. Vertices must clear the terrain by at least 2 mm. The table covers the first 0.5 s after each lane’s lip lands. A sample is one qualifying lane at one time. Both depth cutoffs use the same snapshots.

| Inlet and reports | Minimum water depth | 10 median gap | 11 median gap | 10 within 4 cm | 11 within 4 cm |
|---|---:|---:|---:|---:|---:|
| Broken cumulus · [10](front-10.json) / [11](front.json) | 5 mm | 33.0 cm | 0 cm | 15 / 558 | 558 / 558 |
| Broken cumulus | 2.5 mm | 34.4 cm | 0 cm | 5 / 558 | 558 / 558 |
| Passing squall · [10](front-squall-10.json) / [11](front-squall.json) | 5 mm | 51.6 cm | 0 cm | 2 / 512 | 512 / 512 |
| Passing squall | 2.5 mm | 52.8 cm | 0 cm | 1 / 512 | 512 / 512 |

At both cutoffs, the wet signal also stayed within 4 cm in all 2,436 qualifying samples from 0.5 to 1.55 s after contact. Across both runs, 967,003 dry column checks found no retained gas and all 8,301 active tips had connected water and positive discharge. A zero gap means the signal reached the same sampled vertex. The test uses the worker’s displaced surface before shader chop, bubble shading, foam breakup and occlusion. It cannot establish final pixel coverage or frame rate.

Run `python restore_assets.py` in each checkout. From the current demo directory, run `node qa/collision.cjs`, then `node qa/front.cjs . .91` and `node qa/front.cjs . 1.39975`. To repeat the 10 controls, pass its demo path and `--baseline`, for example `node qa/front.cjs ../mlaska10 .91 --baseline`.

### Spray

The [emitter check](shore-jets.cjs) samples ticks 320 through 1120 at five-tick intervals. It replays identical inputs twice, repeats each publication, checks finite values and waits for the spray to clear after a synthetic contact stops. Maximum launch-position error on the curved beach was under 0.000001 m. The peak was [3,728 jets](shore-jets.json) at 0.91× inlet and [4,418 jets](shore-jets-squall.json) at 1.39975×, out of 6,144 slots. These are active records before depth testing. Other wave histories can have different peaks.

Run `node qa/shore-jets.cjs` and `node qa/shore-jets.cjs 1.39975`. In **P** under Broken cumulus, inspect the first plunge at 3.75 s, the advancing edge at 3.95 s and run-up at 4.375 s. Check **0** at 4.975 s for film left over the stones.

## Reflections at the water edges

The [test](mirror-edge.py) compares two Moonlit bay renders at 2.75 s. Both use a 504-pixel height, the same vertical field of view and the same eye. A centred 896-pixel crop of the 1120-pixel view supplies the reference for the narrower view. Two 32 × 29 water patches directly below the headlands measure the mean absolute difference in 8-bit display luma. A separate check counts warm pixels below the right-hand group of boats so a black border cannot pass.

| Mode | [08](mirror-edge-08.json) left | [08](mirror-edge-08.json) right | [09](mirror-edge.json) left | [09](mirror-edge.json) right |
|---|---:|---:|---:|---:|
| Live | 28.78 | 21.74 | 1.39 | 1.27 |
| Ray | 23.82 | 21.43 | 1.72 | 1.42 |

These measurements isolate the mirror change before the meadow and dive updates. Small residual differences include the vignette and wave offsets expressed in screen coordinates. The test passes below five units on each side, with at least 13 warm pixels. Run with `--source PATH` to check an earlier packed version. Use `--frames DIR` to retain the readbacks.

## Underwater movement

The [motion test](shaft-motion.json) splits 4,096 frozen paths into a 5–45 cm prefix and a remainder. The sum of the two integrals should equal the full integral. With the same analytic source, the 95th percentile absolute discrepancy fell from 0.60924 with six camera-relative taps to 0.000011 with fixed world planes. This measures integration error in source units times metres. The test also reverses every path and checks uniform illumination.

The [packed renderer test](shaft-grid.json) freezes Clear Adriatic at 2.75 s and moves the Rock garden camera by −0.35 m along world Z. This crosses a map boundary. After registering the eight rows of displacement, all four channels matched bit for bit across 258,048 shared texels. The same data compared without alignment had a mean absolute difference of 0.225. This checks the light field itself. The diver still sees parallax, distance attenuation and different occlusion at the new position.

## Close foliage and occlusion

The [09](ao-09.json) and [10](ao-10.json) shaders processed the same two 09 HDR colour and depth captures. Both were frozen at 2.75 s in Broken cumulus, 1024 × 576, Live, 4× MSAA, visibility bitmask and GI, strength 1.17. The test uses the lower 35% of Camp shade and the full Tufts frame. The second frame includes some sky and water. The replay isolates AO from new geometry, material lighting, the contact map, bounce and grading.

A dark spike is a pixel where the fraction of light removed by AO exceeds the average of four neighbours two pixels away by more than 15 percentage points. That distance spans one AO texel. Some real edges also qualify. The even/even group sits on the original half-resolution grid. The odd/odd group sits between four samples.

| Camera | Build | Spike share | Even/even | Odd/odd | Mean light removed | Mean absolute deviation divided by mean loss |
|---|---|---:|---:|---:|---:|---:|
| 3 · Camp shade | 09 | 9.76% | 16.26% | 3.72% | 19.53% | 0.422 |
| 3 · Camp shade | 10 | 1.36% | 1.43% | 1.44% | 14.79% | 0.253 |
| J · Tufts | 09 | 9.16% | 14.51% | 4.57% | 19.76% | 0.377 |
| J · Tufts | 10 | 1.61% | 1.54% | 1.77% | 12.32% | 0.267 |

To reproduce, put the packed 09 player and its corresponding sources in a sibling folder named `mlaska09`. Use the current capture script with Playwright Chromium, then replay both builds with NumPy and wgpu-py. The optional panel export requires Pillow. Each HDR capture contains 68 float32 view parameters followed by padded RGBA16F pixels. Browser and adapter differences can affect results.

```sh
RENDER_SHOT='["Tufts",[-7.13,2.12,11.66],[-6.62,1.60,10.12],0.88]' EXT=png AO_DUMP=1 PREFIX=base10 node qa/render.cjs ../mlaska09 1024 3:1:0:550 1:1:0:550:1:near
python qa/ao-replay.py --source ../mlaska09 base10-*.hdr
python qa/ao-replay.py --source . base10-*.hdr
```

The same replay ran with `--mode` from 0 to 5. Every output was finite. Off returned zero attenuation in both frames. The spike test measures spatial variation in a frozen frame. It cannot establish frame rate or flicker in motion.

- [Blade coverage](blade-coverage.json) holds the five-quad topology fixed at 1664 × 936 with 4× MSAA. In the lower half of an isolated grass render, 163,052 of 303,255 covered pixels sampled outside the material coordinates by over 0.01 with centre interpolation. Centroid interpolation reduced this to 76, with no changes in coverage. Run `python qa/blade-coverage.py`.
- [Blade joins](blade-joins.json) tests the vertex shader at 96,000 vertices. Paired leaves met exactly, roots stayed fixed and the maximum edge mismatch from 4.85 to 5 m was 1.29 micrometres or less. Run `python qa/blade-joins.py`.
- [Root contacts](root-contact.json) checks the 4096 × 2048 R8 density field, generated once at startup for a 64 × 32 m rectangle. Each of 38,306 plant centres in its interior had support. It consumes 8 MiB. The Tufts camera includes up to 5,896 detailed instances before frustum culling, adding at most 117,920 triangles on a meadow redraw in that view. Run `node qa/root-contact.cjs`.

## Meadow

The shoreline contains 66,725 grass tufts, 19,027 broad-leaf plants, 3,777 flower records and 2,333 groups of fallen needles. The area between x = −13 and 3 m, z = 4 and 14 m contains 13,476 records, up from 11,915. The meadow shares one instance upload. A second draw selects only grass and broad leaves within five metres. These use fifteen quads per record. All others retain five. The ground contact term uses a fixed population that survives view culling. The same receiver-plane correction filters the projected shadow across the grass and the nearby soil.

## Fixed-camera canopy

The Windward test holds the camera still for four seconds and takes 33 samples, 125 ms apart. Two independent tests isolate the causes of a whole crown flashing.

**Visibility.** Render five pairs from the grove, each in a 128 × 128 crop at the scale of a 1280 × 720 view. Render each tree alone and both together, marking which tree wins the depth test. Count only pixels that both trees cover fully through the entire sequence. This excludes newly exposed gaps at moving edges. The pairs were chosen to reproduce the fault and are not a random sample of the forest.

| Wind at 4× MSAA | [07](crown-depth-07.json) pixels that switched tree | [08](crown-depth.json) pixels that switched tree |
|---|---:|---:|
| 0 m/s | 0 of 26,043 | 0 of 26,046 |
| 6.8 m/s | 5,707 of 25,777 | 0 of 25,810 |
| 13 m/s | 5,683 of 25,270 | 0 of 25,320 |

All five pairs still had moving edges in both wind tests. At 1× the same tests also produced zero switches in 08. Run `python restore_assets.py` on a clean checkout before `python qa/crown-depth.py`. Add `--source PATH` to test an older shader directory. A failed check exits with status 1 after printing the results.

**Lighting.** Set Golden hour with wind overridden to 6.8 m/s. The packed renderer builds the scene shadow map, cloud transmittance and first probe atlas. Hold those fixed and draw only the crowns at 640 × 360 with 4× MSAA. In the top 128 rows, compare the mean of log₂(linear luminance + 0.004) in each 8 × 8 block with canopy coverage throughout. This measures coherent changes before colour grading. Occlusion by other objects, moving clouds and final post-processing are outside this test.

| Change over one interval | [07](grove-light-07.json) | [08](grove-light.json) |
|---|---:|---:|
| 99th percentile | 0.0279 stops | 0.0171 stops |
| Largest block change | 0.2082 stops | 0.0908 stops |
| Changes above 0.1 stops | 46 of 40,896 | 0 of 40,896 |

Run `node serve.cjs --pack`, then `node qa/grove-light.cjs`. An optional first argument selects another directory with a packed demo. A second argument saves the raw RGBA16F crop sequence. The lighting measurements are from software WebGPU and can vary with the driver.

## Foam deformation and breakup

### Does the lattice stretch with the water?

The [strain test](strain.cjs) prescribes translation, rotation, extension, expansion and two kinds of shear for 0.6 s, then holds the water still for 0.6 s. It tracks the same material patch throughout. For a stored inverse map M, the change in shape is F = M(t)⁻¹ M(0). This cancels the patch’s initial orientation. The extension rate of 1.1 s⁻¹ gives a length ratio of exp(1.1 × 0.6). In the expansion test, both axes grow at 0.85 s⁻¹.

| Prescribed motion | Ideal ratio | [11](strain-11.json) | [12](strain.json) |
|---|---:|---:|---:|
| Length after extension | 1.93479 | 1.27490 | 1.93484 |
| Length after the subsequent hold | 1.93479 | 1.14429 | 1.93484 |
| Area after uniform expansion | 2.77320 | 1.00000 | 2.77326 |

The live test uses the 0.91× inlet. Every 50 ticks from tick 750 through 1,600, it places four water tracers 2.5 cm from each eligible patch centre. It integrates those positions for 48 ticks (240 ms) using the liquid discharge and depth. Changes in tracer spacing give an independent estimate of F. The table reports the median and 90th percentile of the relative error ‖Ffilm − Fwater‖ / ‖Fwater‖ using the Frobenius norm.

| Flow | Build | Patch intervals | Median error | 90th percentile |
|---|---:|---:|---:|---:|
| Advancing | 11 | 1,751 | 5.670% | 9.620% |
| Advancing | 12 | 1,729 | 0.053% | 1.685% |
| Retreating | 11 | 2,353 | 3.919% | 6.521% |
| Retreating | 12 | 2,362 | 0.040% | 3.028% |

The two groups require a mean speed greater than 0.12 m/s in the indicated direction. Only patches that retain their identity, stay at or above 0.95 weight and keep all four tracers in water deeper than 5 mm qualify. The populations therefore differ slightly between builds. The reference excludes added stirring below the grid scale. These errors describe the worker’s material coordinates before pixel shading.

### Rotation and stirring

The [vortex test](vortex.json) reverses the direction of a prescribed spin of 2 rad/s. A uniformly rotating disc turned approximately ±1.1999 rad in 0.6 s, with less than 0.000009 of additional twist. When the imposed speed of rotation fell with radius around a 15 cm core, the stored twist was ±0.30172 and persisted for the 0.6 s hold. This checks the sign of the response and distinguishes differential rotation from rigid motion. The prescribed core radius does not establish the smallest vortex the beach grid can resolve.

### Does deformation survive shading?

The [film test](strain-film.py) samples the production shader at 128,000 points across five material seeds. It holds the wet and drained optical inputs at 0.06 and 0.58. The test compares the starting alpha pattern with the pattern after the same one-axis extension, both along the expected water trajectories and at fixed locations. The last row compares the stretched pattern with the subsequent still frame.

| Alpha correlation without added churn | [11](strain-film-11.json) | [12](strain-film.json) |
|---|---:|---:|
| Following the extending water | 0.315 | 0.599 |
| At fixed positions | 0.426 | 0.423 |
| Across the 0.6 s hold | 0.551 | 0.995 |

To measure breakup, the test joins four-neighbour samples above 0.25 alpha and counts the fraction of the entire sampled area in components spanning at least 5 cm along either material axis. After extension, build 11 gave 20.90% with or without continuing churn. Build 12 gave 7.87% without churn and 46.89% with it. These are controlled material-space measurements using a 4 mm filter footprint and 1.6 mm sample pitch. They exclude water projection, lighting and scene occlusion.

Run `node qa/strain.cjs --verify`, `node qa/vortex.cjs --verify` and `python qa/strain-film.py`. The Python tests require Node, NumPy and wgpu-py. To reproduce the build 11 controls, give its demo directory as the first argument to the strain and film tests and omit `--verify`.

## Motion regressions

Use **K** for the rock and **I** for the trees. Worker tests check transport and connectivity. The shader tests run the production functions in compute on SwiftShader to isolate motion from scene lighting, antialiasing, camera movement and presentation.

- A [controlled reversal](foam-union.json) joined two regions, pulled them apart, rejoined them and cleared the dry bed. In a dense test, all 18 nodes belonged to one connected region. At most 17 shared any one bin. Two extra blocks retained every contributor. A separate breadth-first search confirmed the worker’s connected regions across eight live snapshots.
- The [shader contact test](film-union.json) checked 114,688 sample points per grid. Duplicate inputs and reversed input order each produced zero change in the sampled output. A 16 cm overlap formed a connected bridge with mean neck alpha 0.698. A 12 cm separation left zero alpha in the gap.
- The [fixed-light test](foam-motion.json) measured fine-pattern correlation around five rocks at a 4 mm footprint. At the old repeat intervals of 0.44, 0.885 and 3.62 s, the largest absolute per-rock correlation was 0.03355. Predicting the next 10 ms from signed flow gave 0.855 on approach and 0.893 during retreat, compared with 0.146 and 0.736 for fixed samples. A rigid-translation control scored above 0.99999 along the displacement. These two windows check the known repeat intervals only.
- Across six [worker snapshots](rafts.json), patch supports covered 99.51–99.94% of interior sites with at least 0.30 mm of film. No bin exceeded 16 contributors. At tick 834 no sample in the fifth-rock annulus fell below 0.21 support.
- The [high-load test](foam-stress.json) uses a 1.55× inlet, 2× air capture and a 6 s half-life. It reached 1,971 live nodes and 22 contributors in one bin. Across 150 overfull bin observations, 227 extra entries used up to seven overflow blocks at once. No entries were pruned. At 12,150 sample locations the three strongest weights matched the unrestricted search, with zero missing interpolation weight.
- The [recycled worker buffer](foam.json) grew from 1,495,584 to 1,602,080 bytes. Eight additional floats for each of 3,072 nodes account for 98,304 bytes. Another 8,192 bytes hold 256 overflow blocks. A full bin can trade its sixteenth entry for a pointer to 16 entries, allowing 31 contributors. The complete foam block occupies 425,984 bytes. The 3,840 bytes of impact records travel separately.

- Under a steady 13 m/s wind, the 24 representative plant instances showed 15.5 cm RMS tree-tip motion at 140 m and 4.3 cm RMS grass-tip motion at 41 m. The tree root error remained below 1 micrometre in the packed test cases. Quantizing the ground pivot in the scene can introduce additional error. Wind alone caused no octahedral frame changes. A frozen clock and a zero-wind run each reproduced identical positions. See [grove-motion.json](grove-motion.json).

## Reproducible checks

| Area | Measurement |
|---|---|
| Camera movement | The synthetic 41-camera test recorded 125,636 texture-index changes across 1,147,689 same-face transitions on the old path, zero with a flat packed material. See rock-ids.txt. |
| Ground | 1,475,104 terrain triangles, 738,723 unique vertices and zero open interior edges or flipped faces. The maximum heel depression was 23.2 mm. Rim displacement reached 8.2 mm. See terrain-report.txt. |
| Height intersection | The 95th-percentile difference between ray hit and independent height lookup was below 0.15 mm across all four test regions. See bed-check.txt. This checks numerical consistency at one viewing angle. |
| Shadow striping | Under Broken cumulus the isolated ground-light diagnostic changed from 6.382 to 0.688 mean absolute vertical luma difference in a fixed crop. The test precedes the additional geometry and grass. See soil.md and soil-test.txt. |
| Branches | All 578,560 intersection tests across 565 shared spine joints passed. Welding coincident fallback ring vertices left zero exposed edges. See wood-check.txt. |
| Crowns | 1,048,576 test rays, 256 directions across four species. Mean silhouette overlap was 0.815–0.858. Median front depth error ranged from 1.358 to 1.522 voxels. The test includes the crown bend helper used in the shipping shader. See trees5-check.txt. |
| Water | At the old three-metre period, irradiance-field correlation dropped from nearly 1 on both axes to −0.0069 and 0.0085 over 32,768 points. See focus5.json. The four paired wave bands measured at most 0.037 absolute slope correlation on the original and rotated axes. See chop-check.json. |
| Motion | The 60 s solver test ran 12,000 nominal ticks. Maximum sampled mass residual was 5.33 × 10⁻¹³. The mobile gravel trace matched build 04 exactly. Over 12 s, 14,163 of 14,336 stones travelled more than 2 mm, with a maximum displacement of 64.8 mm. See [solver-check.json](../solver-check.json) and [gravel.json](gravel.json). |
| Silt | Currents of ±0.13 m/s shifted the pulse centres 18.2 cm seaward and 18.0 cm shoreward. A 32 KiB RG8 field transfers at 20 Hz. The solver and browser reuse the same worker buffers. See silt-check.json. |
| Sound | Both the AudioWorklet and fallback used the 14 embedded recordings. Playback suspended and resumed correctly. See qa-worklet.json and qa-fallback.json. |

The terrain, wood and camera tests carry forward from the unchanged Mlaska 05 materials. The preset probes use the renderer’s linear scene and final colour pass, with the UI hidden. To test the rock walk and return at a fixed tick, run the following from the project root after installing Playwright and a WebGPU-capable Chromium.

```sh
node qa/render.cjs . 1152 12:0 12:0:0:550:1:walk:-1.26 12:0:0:550:1:back:0 3:1 14:1 11:0
```
