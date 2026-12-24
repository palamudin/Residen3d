# Camp Mlaska 17 · Foam after impact

Press **P** under **Broken cumulus** and select slow motion in **M**. Press **U** to inspect the curl or **L** to watch the wake. The approaching face should show through to the bed. On landing, the front should stay bubbly across the shingle while the foam behind it separates and drains. Existing foam from the previous strike may still be present.

## Why the front went clear

Build 16 treated compression during the rise as an air source. At 2.75 s, before the first landing at 3.25 s, it already had 96.47 L of wet foam and 179.03 L of drained film. Later, the shape of the folded wave put the visible edge ahead of its depth-grid donor. A pocket of returning water could become the donor. The same factor that prevented two overlapping contacts from lifting the surface twice also suppressed both contacts' visible bubbles.

## Changes

- Keep compression available to the curl solver. Start new local froth and spray at each lip's touchdown, or at the direct gravel strike of a wave that does not overturn. Open-water whitecaps retain their own dynamics.
- Store trapped air per metre of crest for the main and precursor lips. The moving roller keeps its own supply when the underlying current reverses. Release a bounded share into wet columns below the face and over the shoulder. The same signed water flux then carries the bubbles away. The model estimates capture, release and venting and has no pore-scale bubble simulation.
- Interpolate the geometry across all five ticks between worker publications. Use the impact timestamp to prevent the next publication from leaking new froth or jets into an earlier frame.
- Merge lifting forces for overlapping impacts while retaining the union of their optical coverage. The crest can fill holes at the front before the first film carrier arrives. The trailing material uses the existing deformation and drainage model.
- Refine individual 16 × 8 panels along the active front up to 2.5 cm alongshore and four subintervals across the profile. Motion and shallow depth can trigger refinement with no air present. Shared edges snap to the coarser spacing. The 288 × 40 flow grid stays fixed.

## Checks

The same 120 Hz playback test follows the first wave from 3 to 4 s and the second from 7.95 to 8.55 s. The latter includes the section near x = −4.2 to −2.4 m where build 16 lost coverage. Observations count a specific lane at a specific display sample. They measure the input to the shader, not the whiteness of every pixel.

| Display check | 16 | 17 |
|---|---:|---:|
| Frames with air or strikes before first impact | 30 of 30 | 0 of 30 |
| Empty advancing samples after impact | 22 of 1,091 | 0 of 1,091 |
| Longest consecutive empty run in one lane | 10 frames | 0 frames |
| Samples between worker publications | 747 | 747 |

The wider 40 Hz test checks all 40 lanes from 2 to 14.6 seconds. It tracks an advancing 5.5 mm contour with shoreward velocity and incoming discharge. A receding film can remain in front of a new wave. The test counts that film separately. The early return check looks for drained stock in the first 18 cm behind the waterline in the first quarter-second of withdrawal.

| Build 17 | Broken cumulus | Passing squall |
|---|---:|---:|
| Pre-impact publications with any gas | 0 of 50 | 0 of 36 |
| Advancing main-front samples with wet foam within 4 cm | 5,878 of 5,878 | 5,363 of 5,363 |
| Advancing precursor samples with wet foam within 4 cm | 112 of 112 | 13 of 13 |
| Early return samples with film | 539 of 539 | 540 of 540 |

At tick 682 the renderer scheduled 698,880 triangles across the shore, compared with 857,600 in build 16. At rest the count remained 221,184. These counts describe submitted geometry. Use **Measure 20 s** on the target GPU for the 8.33 ms frame budget.

## Reproduce

Run from the demo directory. The optional comparison path points to a second checkout at c7d22f8. The [weather results](sea-state-17.json) also cover all nine presets, both inlet limits and a live transition.

```sh
node qa/landing.cjs ../mlaska16
node qa/landing.cjs
node qa/edge17.cjs .91
node qa/edge17.cjs 1.39975
node qa/front.cjs . .91
node qa/front.cjs . 1.39975
node qa/curl.cjs
node qa/foam.cjs
node qa/strain.cjs --verify
node qa/reentry.cjs --solver
node qa/sea-state.cjs
node qa/stream.cjs
```

The visual review used a 704 × 396 software WebGPU render with MSAA disabled. The eye was at (−3.1, 0.7, 1.65), aimed at (−3.55, 0.09, 0.16) with a 0.83 radian field of view. The close-up samples the second break at 1/120 s intervals from 8.0 to 8.5 s. This is sampled simulation time, not a hardware FPS measurement.
