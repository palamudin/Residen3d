# Mlaska 07 validation

The browser tests exercise the packed HTML. Chromium renders use software WebGPU. Dawn's null backend checks commands, binding layouts and transitions with and without timestamp queries. Its virtual clock does not measure frame rate. Use the built-in 20-second test to measure a physical GPU.

## Inspection route

Start in **6** with Passing squall. Switch to **L** after the wave reaches the beach. In Settings, compare the three foam fields at a paused tick. Then resume with Air capture at zero and let the films drain. The isolated case in foam.json starts with 138 mL of suspended gas. At 0.30 s the surface contains 35.0 mL in wet foam and 23.25 mL in drained film. At 3.80 s those values are 1.13 and 75.32 mL. After 28.30 s less than 0.64 mL remains. No new air enters that test. The independent crest fixture uses the unmodified inlet defaults. The interactive page starts with Broken cumulus weather forcing.

1. Press **R** and select Clear Adriatic. Pause, then move along the quay. The mineral marks should stay on the same stones even where the wall reflects in the water. The shoreline spray, reflections and view-dependent specular highlights are separate from the base colour.
2. Press **G** for the trail. Follow it toward the sea. Heel bowls, insteps and toe ridges have mesh depth. These are static tracks in this build.
3. Press **B** for the pine fork under Broken cumulus. Check the stem at zero and high wind.
4. Keep Broken cumulus and press **3**. Inspect the foreground in both sun and shade.
5. Press **T** with Clear Adriatic. Use the hour slider at fixed weather to compare daytime haze and settling with evening clarity.
6. Press **6** and **0**. Enable sound with **V** to check the wave, bubble film and rolling shingle together.

## Motion regressions

Use **K** for the rock and **I** for the trees. The following measurements come from the production shader functions executed in compute on SwiftShader. Their inputs isolate motion from shading, antialiasing, camera movement and presentation.

- A [controlled reversal](foam-union.json) joined two regions, pulled them apart, rejoined them and then cleared the dry bed. A separate breadth-first graph traversal confirmed the connected regions across eight live snapshots. The worker retains the underlying material nodes throughout a join.
- The [shader contact test](film-union.json) checked 114,688 sample points per grid. Coincident inputs gave zero change in opacity, brightness, sheen and drained coverage. A 16 cm overlap formed a connected bridge and a 12 cm separation left zero alpha in the gap. Reversing input order preserved the result. The test exercises the shared field before lighting and depth masking.
- The fixed-light test measured fine-pattern correlation over five rock annuli at 4 mm per pixel. The old periods correspond to 0.44, 0.885 and 3.62 seconds on the 200 Hz worker. The largest absolute per-rock correlation at those lags was 0.02423. Predicting the next 10 ms from signed flow gave 0.800 on approach and 0.828 during retreat, compared with 0.104 and 0.606 for a stationary sample. In a separate rigid-translation control the transported detail scored above 0.99999. These two sampled windows test the old repeat, without ruling out all other artifacts.
- Across six snapshots, patch supports covered 99.55–99.95% of sampled interior sites with at least 0.30 mm of film. No bin overflowed at those ticks. At tick 834 the fraction of weakly covered samples in the fifth-rock annulus was 0.041%. See [rafts.json](rafts.json).
- The [high-load test](foam-stress.json) uses a 1.55× inlet, 2× capture and a 6 s half-life. It reached 1,998 live nodes, with up to 20 intersecting one bin. The 16-slot limit trimmed 335 entries. At 19,602 subgrid locations across 242 saturated bins, the three strongest weights agreed with the unrestricted search. Pruned nodes accounted for at most 4.43% of the local interpolation weight at these locations. The cap applies only to shading. The connectivity search includes every node.
- Under a steady 13 m/s wind, the 24 representative plant instances showed 15.5 cm RMS tree-tip motion at 140 m and 4.3 cm RMS grass-tip motion at 41 m. The tree root error remained below 1 micrometre in the packed test cases. Quantizing the ground pivot in the scene can introduce additional error. Wind alone caused no octahedral frame changes. A frozen clock and a zero-wind run each reproduced identical positions. See [grove-motion.json](grove-motion.json).

## Reproducible checks

| Area | Measurement |
|---|---|
| Camera movement | The synthetic 41-camera test recorded 125,636 texture-index changes across 1,147,689 same-face transitions on the old path, zero with a flat packed material. See rock-ids.txt. |
| Ground | 1,475,104 terrain triangles, 738,723 unique vertices and zero open interior edges or flipped faces. The maximum heel depression was 23.2 mm. Rim displacement reached 8.2 mm. See terrain-report.txt. |
| Height intersection | The 95th-percentile difference between ray hit and independent height lookup was below 0.15 mm across all four test regions. See bed-check.txt. This checks numerical consistency at one viewing angle. |
| Shadow striping | Under Broken cumulus the isolated ground-light diagnostic changed from 6.382 to 0.688 mean absolute vertical luma difference in a fixed crop. The test precedes the additional geometry and grass. See soil.md and soil-test.txt. |
| Branches | All 578,560 intersection tests across 565 shared spine joints passed. Welding coincident fallback ring vertices left zero exposed edges. See wood-check.txt. |
| Crowns | 1,048,576 test rays, 256 directions across four species. Mean silhouette overlap was 0.839–0.878. See trees5-check.txt. |
| Water | At the old three-metre period, irradiance-field correlation dropped from nearly 1 on both axes to −0.0069 and 0.0085 over 32,768 points. See focus5.json. The four paired wave bands measured at most 0.037 absolute slope correlation on the original and rotated axes. See chop-check.json. |
| Motion | The 60 s solver test ran 12,000 nominal ticks. Maximum sampled mass residual was 5.33 × 10⁻¹³. The mobile gravel trace matched build 04 exactly. See solver-check.json at the project root and gravel.json. |
| Silt | Opposing currents carried the two test pulses in opposite directions. A 32 KiB RG8 field transfers at 20 Hz. The solver and browser reuse the same worker buffers. See silt-check.json. |
| Sound | Both the AudioWorklet and fallback used the 14 embedded recordings. Playback suspended and resumed correctly. See qa-worklet.json and qa-fallback.json. |

The terrain, wood and camera tests carry forward from the unchanged Mlaska 05 materials. The preset probes use the renderer’s linear scene and final colour pass, with the UI hidden. To test the rock walk and return at a fixed tick, run the following from the project root after installing Playwright and a WebGPU-capable Chromium.

```sh
node qa/render.cjs . 1152 12:0 12:0:0:550:1:walk:-1.26 12:0:0:550:1:back:0 3:1 14:1 11:0
```
