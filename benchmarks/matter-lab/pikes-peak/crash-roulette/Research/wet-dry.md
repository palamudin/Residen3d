# Pikes Peak | Dry and wet tarmac

## Dry tarmac · semi-slick

[Stefanelli et al. (2024), Fig. 6](https://www.megaride.eu/wp-content/uploads/2024/09/vehicles-06-00077-v2.pdf#page=7) describe an instrumented track test of 195/50 R16 Toyo Proxes R888R semi-slicks. Each run had four warm-up laps and 13 push laps at about 25 °C ambient. The authors identify a grip peak around 60 °C for this compound. Treat it as a reference for warm running, with a broad optimum if temperature is modelled.

The [NHTSA Light Vehicle ABS Research Program, Fig. 4.2](https://www.nhtsa.gov/sites/nhtsa.gov/files/absperformancefinalreport.pdf#page=27) gives a useful longitudinal curve shape. A road tyre on dry asphalt at 40 km/h under 1,035 lbf of vertical load generated 910 lbf braking at 15% slip (μ = 0.879) and roughly 725 lbf at 82% slip. That retains about 80% of peak force well into a slide. This is an ordinary tyre example. Its absolute grip and braking slip cannot establish the semi-slick's cornering angle.

## Wet tarmac · grooved rain tyre

[Löwer et al. (2020), Figs. 13–14](https://doi.org/10.1007/s41104-020-00056-z) compared fluid pressure and braking on an asphalt drum for five tread layouts. They varied water film depth and speed. At 50 km/h, extra depth had little effect on braking friction in the tested range. At 80 km/h, extra depth reduced braking force appreciably. The paper normalises each pattern to its own wet peak at 80 km/h and 1 mm. Its pressure measure cannot be read directly as a grip coefficient.

For gameplay, separate the initial loss on wet pavement from the extra loss in deeper water. Make the latter depend on each wheel’s local water film and speed. Keep it small near 50 km/h and increase it smoothly toward 80 km/h. These speeds are comparison points, not universal hydroplaning thresholds.

## Matched vehicle measurements

[Tire Rack’s Potenza RE-71RS and RE-71RZ comparison](https://www.tirerack.com/tires/tests/bridgestone-potenza-re-71rz-vs-re-71rs-comparison-test?ttid=354) used a stock 2024 BMW M2 with 275/35R19 tyres on 10.5-inch rims, heat cycled and run at 32 psi hot (221 kPa). The nominal unloaded radius from this size is 337.55 mm. Both tyres were extreme-performance summer models run in both conditions. The test gives a baseline for the surface change but cannot quantify a dedicated rain tyre’s advantage.

| Tyre | Track | Lateral g | 60–0 mph ABS distance | Equivalent deceleration |
|---|---|---:|---:|---:|
| RE-71RS | Dry | 1.05 | 95.3 ft / 29.05 m | 1.26 g |
| RE-71RS | Wet | 0.82 | 153.7 ft / 46.85 m | 0.78 g |
| RE-71RZ | Dry | 1.07 | 92.9 ft / 28.32 m | 1.30 g |
| RE-71RZ | Wet | 0.81 | 160.9 ft / 49.04 m | 0.75 g |

Equivalent deceleration in g is calculated as `26.8224² / (2 × 9.80665 × distance_m)`. It includes the vehicle, ABS and track effects. Wet braking retained 58–62% of the dry value while lateral acceleration retained 76–78%. A single multiplier would miss that difference.

## Proposed gameplay calibration

These are starting estimates for an equivalent flat-road test, separate from the published data and from any build-specific tuning. Use them as targets after applying the surface model once.

| Automatic selection | Peak longitudinal μ | Peak lateral μ | Braking slip at peak |
|---|---:|---:|---:|
| Warm semi-slick | 1.22 | 1.10 | 14% |
| Grooved rain tyre on wet pavement | 0.85–0.90 | 0.82–0.86 | 11% |

Check straight-line stops and constant-radius cornering separately, then repeat while trail-braking. Limit the combined forces with a friction ellipse. A wet patch under one wheel should reduce the available force there without changing all four tyres. A deliberate surface switch should blend the new package while preserving wheel-ground speed and the driver’s inputs.
