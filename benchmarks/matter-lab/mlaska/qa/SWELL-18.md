# Camp Mlaska 18 · Following the swell

Use **Broken cumulus** and **P**. Turn on slow motion in **M**. Watch the second incoming crest through the previous wave's retreat. Press **Space** to freeze it, then switch between the regular surface, wet froth and drained film.

## What the previous check missed

The previous playback check ended its early-foam search before the first landing. It used the same contact stamps as the solver to decide when the front needed foam. In later cycles a secondary fold could entrain gas while the main face was rising. The surface reconstruction also lifted foam from the lower sheet to the crest. Even on the first wave the deposition radius could cover the whole face at touchdown.

The bay had a separate wind-wave surface. The beach received a pulse sampled from a post-break section. The player opened 2.75 seconds into the solve, after that pulse had already crossed the boundary.

## One incoming swell

A long wave and two oblique sidebands move across the approach. Bound harmonics steepen the front. A 40 × 104 chart holds the incident elevation over phase time, with cubic interpolation and a 10 Hz knot interval. The shader maps distance to travel time over an approximate sloping depth profile, with shallower water lifting the wave. Column four feeds the join at 4.8 m. The solver takes the same incoming elevation and uses the wave direction for transverse velocity. The outgoing characteristic still comes from the local depth and momentum. Playback begins at 0.05 s.

The wind FFT remains independent and supplies chop. The long swell is an explicit additional band with one-way coupling into the shore solver. The finite-volume return does not propagate back through the entire bay. The folded section estimates the local motion of an overturn from depth, head and opposing discharge. This is a reduced model.

### Second crest at the centre of the beach

| Distance seaward of still water | Measurement | Time |
|---:|---|---:|
| 16 m | Bay swell | 3.100 s |
| 12 m | Bay swell | 4.200 s |
| 9 m | Bay swell | 5.125 s |
| 6 m | Bay swell | 6.175 s |
| 4.8 m | Bay swell and first liquid cell | 6.625 s |
| 4.4 m | Liquid cell | 6.750 s |
| 3.4 m | Liquid cell | 7.050 s |
| 2.5 m | Liquid cell | 7.325 s |
| 1.8 m | Liquid cell | 7.600 s |
| Landing | Tip closure | 8.260 s |

The GPU check samples the production swell function in isolation, before wind chop, every 25 ms. The incoming boundary signal agreed across all 257 sampled packets. The first interior cell can also contain returning water. A separate 6.5 s test with no incident swell produced no independent shoreward pulse.

## Air capture and release

The cove uses one connected overturn per section. Counterflow loads that crest instead of generating an independent foamy precursor. The flume retains its separate two-fold experiment. When the supported tip closes on the receiving branch, the roller traps air at the foot. The deposition footprint grows with travel time. A separate check on the displaced face limits how far bubbles can climb. The lower sheet retains its advected residue and the shader limits turbulent lift to the part reached by the strike.

The comparison detects a passage from shoreward momentum and a rising column near 2.5 m offshore. Fresh activity requires work and gas or wet film. It measures the highest wet shoulder and also checks wet film alone. This detector does not consult the solver's onset flags.

| First three waves, 40 sections per wave | 17 · Broken cumulus | 18 · Broken cumulus | 18 · Passing squall |
|---|---:|---:|---:|
| Recognized passages | 120 | 120 | 120 |
| Missing strikes | 0 | 0 | 0 |
| Strikes with over 5 cm of crest rise still to come | 22 | 0 | 0 |
| Fresh activity within 3 cm of the top on the first active sample | 92 | 0 | 0 |
| Passages with over 25% wet coverage near the top before fresh work | 2 | 0 | 0 |

These are 40 Hz profile measurements before the shader. The separate 120 Hz playback check covered all 40 sections through three breaks under Broken cumulus. It found 62 clean pre-impact frames and 7,867 advancing samples with no missing wet or gas signal. It included 5,408 samples between worker publications. This tests interpolation, not hardware throughput. See the [weather sweep](sea-state-18.json).

## Reproduce

Run from the demo directory. The optional GPU probe uses the Node webgpu package and a rendering backend. The comparison path points to a checkout of build 17.

```sh
node qa/swell.cjs
node qa/swell.cjs --gpu
node qa/verification18.cjs ../mlaska17
node qa/verification18.cjs
node qa/verification18.cjs . 1.39975
node qa/landing.cjs
node qa/edge17.cjs .91
node qa/edge17.cjs 1.39975
node qa/sea-state.cjs
node qa/stream.cjs
```
