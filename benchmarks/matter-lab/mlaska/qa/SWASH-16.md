# Camp Mlaska 16 · Breaking waves and mobile gravel

Press **2** and turn right towards the caravans. The front should run round the bend, leave a broken film of foam and expose the wet stones before the next wave. Press **P** to see the edge head on or **0** to get close to the moving gravel. For rock wakes press **K**. Select **Passing squall** and wait for the new wave train. Use **M** for the water speed and **Space** to pause.

## What changed

The previous inlet kept supplying water behind the crest. The first wave left a deep, nearly stationary sheet over the beach. On top of that, moving the refined window reassigned profile vertices to distant columns. The presentation code then had to skip interpolation. The stone shader could still add a wet highlight under reflected water.

The new inlet samples a signed table at 200 Hz. It compresses the trailing shoulder of the flume pulse, includes a drawdown and preserves the outgoing characteristic. The depth solver still advances every 5 ms with shorter internal steps when needed. It transports the returning water into the next wave. Above the still-water line, a tapered infiltration term removes water along with proportional momentum and dye. The liquid budget reports this loss separately. The 26 mm/s capacity, wave timing and 78 mm trough scale are scene settings, not measurements at Hvar.

Each of the 513 profile columns now has a permanent rest coordinate. The denser interval from −2.88 to +1.60 m uses three samples per 4 cm solver cell. A folded section can still turn over and the GPU can subdivide individual intervals. The central 24 m has 40 hydraulic lanes. The drawing surface reuses seven lanes at each end for the blend into the bay. These extensions add no independent water volume.

The moving front controls local lift, gas supply, optical coverage and spray. Two nearby contacts moving together share the rise at the front. An opposing bore can still break separately. The rolling material uses arc length at an overturn and returns to world coordinates over shallow water. Water depth suppresses duplicate wet highlights on the bed. A droplet crossing the highest wet face can produce one fan of smaller droplets. The test uses the worker surface before the shader adds fine ripples. Spray is visual and does not change the water budget.

## Measured shoreline motion

The same check sampled the 4 mm water contour at 40 Hz, averaging the position across 17 lanes. Positive distance points inland from the nominal still-water line. The first peak and low use the 3–7 s and 6.5–8.5 s windows. These are profile measurements before vertex shading.

| Case | First peak | First low | Second peak | Second low |
|---|---:|---:|---:|---:|
| 15 · Broken cumulus | +4.066 m | +3.273 m | +3.273 m | +1.249 m |
| 16 · Broken cumulus | +2.821 m | +0.036 m | +2.545 m | −0.204 m |
| 16 · Passing squall | +4.486 m | +0.278 m | +3.869 m | +0.062 m |

At the normal inlet, four publications with more than 0.5 m of same-index movement in build 15 fell to zero. The squall had one 0.536 m maximum step. The front test checks exposed, advancing vertices separately from the whole-strip test. With Broken cumulus, all 537 plunge and 1,221 run-up observations had wet foam within 4 cm at the 5 mm cutoff. The broader 4 mm check across multiple waves found 3,536 of 3,753 active lane samples within 4 cm. These measurements concern simulated foam availability. Pixel coverage also depends on lighting, the film and the gravel.

## How gravel moves

The strip contains 28,672 mobile stones over a static packing layer. At 40 Hz each stone samples the local depth and both discharge components. Its drag threshold depends on diameter, submerged weight, packing and direction. A grain can roll, reverse and settle. Exposure to strong backwash shifts its pocket offshore. Travel tapers as the grain deposits and the grain stays in the scene. The five largest designated outcrops remove inward normal momentum in both directions. This changes subsequent water fluxes. Loose pebbles are one-way tracers and do not rearrange bed elevation or collide pairwise.

| Diameter | Mean shoreward motion in a 250 ms push | Mean absolute cross-shore displacement after 4 h of rough flow |
|---|---:|---:|
| Below 21 mm | 68.0 mm | 269 mm |
| 21 to below 38 mm | 21.1 mm | 97 mm |
| 38 mm and above | 0.49 mm | 3 mm |

The push uses all stones in 90 mm of water with 1.65 m/s shoreward and 0.32 m/s lateral velocity in solver coordinates. In a separate 12 s live test, 23,771 stones moved more than 2 mm at least once. The [weather sweep](sea-state-16.json) sampled activity at 10 Hz. Peak simultaneous counts were 4,666 in Moonlit bay, 13,060 in Broken cumulus and 19,475 in Passing squall.

The four-hour accelerated check preserves the same 226 stones, every 127th stone in generation order. It repeats 20 s of solved flow 720 times without resetting the stones. Initially 218 were within ±1.5 m of the nominal shore. After four hours, 205 remained in that band under normal flow and 204 under rough flow. Zero and five respectively were beyond 2 m seaward. Only this test repeats flow. The live demo continuously solves new waves. Treat this as a persistence test, not a forecast of beach erosion.

## Reproduce

Run from the Mlaska directory after restoring the assets. The extra argument to the baseline command points to a checkout at da55c87.

```sh
node qa/swash.cjs .91 ../mlaska15
node qa/swash.cjs
node qa/swash.cjs 1.39975
node qa/front.cjs . .91
node qa/front.cjs . 1.39975
node qa/curl.cjs
node qa/shore-jets.cjs
node qa/reentry.cjs --solver
node qa/interpolate.cjs --solver
node qa/rock-turn.cjs
node qa/shingle16.cjs
node qa/mobility.cjs
node qa/shingle-soak.cjs .91
node qa/shingle-soak.cjs 1.39975
node qa/sea-state.cjs
node qa/stream.cjs
```

The two rendered checks used Broken cumulus at 960 × 540 on a software WebGPU adapter with MSAA disabled. For the oblique view the camera is at (6.9, 1.13, 0.88), aimed at (19.8, −4.65, −7.35), with a 0.93 radian field of view. The second view uses **P**. Rendering and validation establish functional behavior only. To check the 8.33 ms budget run **Measure 20 s** on the target GPU with the intended output resolution.

## Research and earlier experiments

- [Laboratory observations of bore fronts](https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/inundation-runup-and-flow-velocity-of-wavemaker-generated-bores-on-a-planar-beach/7F0631186335C1C2DF45E784B719D553) informed the separation of first-contact aeration from older foam.
- [Swash on coarse-grained beaches](https://doi.org/10.1029/2010JC006789) motivated a separate infiltration loss. The demo omits pore pressure, groundwater return and saturation history.
- [Pritchard, Guard and Baldock](https://doi.org/10.1017/S0022112008002644) discuss how the water supplied behind an incoming bore affects swash. The inlet here uses the existing flume shape with a short tabulated tail.
- [USACE guidance on mixed sand and gravel](https://www.hec.usace.army.mil/confluence/rasdocs/rassed1d/1d-sediment-transport-technical-reference-manual/computing-transport-capacity/sediment-transport-potential-functions/wilcock-and-crowe) provides background on size-dependent mobility. The bounded pocket model is calibrated for the demo and does not implement the full river transport relation.
- [Matter Lab Water 04](../../aeration/water/) and the Counterflow 15.1 tests informed the separate gas populations and contact-driven spray. The renderer shares those stocks across a single surface.
