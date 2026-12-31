# Virek Sport 07 — measured wheel and ride fitment

Exact standalone pair: run `python ../build.py` from this directory or open the checkout launchers. `../sport07-payload/` is a verified compressed delta against the immutable Sport 06 payload. It avoids duplicating the unchanged 11 MB compressed game. No prior standalone download, third-party runtime, or Python package is required.

## Fitment
Tyre dimensions are shared between the contact-patch physics, the WGSL wheel transform, and the UI. Rim edge is half the diameter in inches × 25.4 mm; nominal height is rim radius plus section width × aspect ratio (plus a 5.55 mm chain envelope for chains). The actual deformed wheel contact requires the live solver.
 
| Surface | Tyre | Nominal radius mm | Ride offset mm | Jounce cap mm |
| --- | --- | ---: | ---: | ---: |
| Dry | 265/30 R20 | 334 | -60 | 32 |
| Wet | 245/35 R20 | 340 | -48 | 35 |
| Gravel | 205/65 R15 | 324 | -12 | 95 |
| Wet gravel | 205/65 R15 | 324 | -8 | 95 |
| Winter | 205/65 R16 | 336 | 0 | 95 |
| Slush studs | 205/65 R15 | 324 | -4 | 110 |
| Ice studs | 195/70 R15 | 327 | -20 | 90 |
| Chains | 225/65 R16 | 355 | +60 | 100 |
| Mud | 255/65 R16 | 369 | +90 | 95 |

The dry ride offset moved from -26 to -60 mm; the wet from -12 to -48 mm. Approximate wheel-station arch gaps go from 63 to 37 mm (dry) and 77 to 37 mm (wet), measured against the current body. Progressive compression stops respect the new arch envelope. Existing tyre grip curves, engine torque, spring and anti-roll rates are retained; rolling radius changes the effective gearing.

Reference: [BMW M340i](https://newsroom.bmwgroup.com/americas/the-new-2025-bmw-3-series/), [BMW M3 Competition official specs](https://www.press.bmwgroup.com/united-kingdom/article/attachment/T0442590EN_GB/616649#page=5), [BMW M4 GT4 Evo side view](https://www.bmw-m.com/en/fastlane/motorsport/race-cars/bmw-m4-gt4-evo.html), [FIA 2025 rally tyre registration](https://api.fia.com/system/files/documents/2025_erc_registered_tyre_suppliers_250916.pdf#page=4), [Škoda Fabia Rally2 side view](https://www.skoda-storyboard.com/en/03_fabiars_rally2_studio-side/). These are references for proportion and surface-specific tyre sizing, not copied fitments for a fictional car.

## Verification
- Authoritative Sport(2) corrected bonnet packet is unchanged (packed SHA256 e0efc88230bb134e4f5d5683e29ea117f72c64ff78cbb89912eb72ffafd0b0e3).
- 1,232 actual wheel poses with software-GPU vertex transform and triangle BVH: 396/396 moderate rack and nonnegative jounce clear, 1,002/1,232 overall clear; 230 extreme stress/high-lock poses have body intersections, no generated-kit intersections. No claim of unrestricted clearance.
- Actual contact solver on flat vertical pulse/raised strip: 14 surface combinations × 480 ticks finite, max stroke inside cap. Dry peak jounce 27.28 mm. This is not a driven lap.
- All 15 Lite banks (480 cells) rebuilt with exact body, tyre ring and kit geometry. Extraction harness tests 98 surface/kit combinations per HTML, correct Default → Race → Wet → Default bank, real mesh fallback when mixed/transitional/pending. No stale stock sprite fallback. All controls checks pass.
- Python/Node and checkout launcher reconstruction match standalone SHA256. Native in-game frame rate, track imagery and handling not verified; native playtest is outstanding.
- New room protocol Sport 07. Use the same build for multiplayer peers.

`patch-stance.py` documents the exact changes relative to Sport 06. `final-visual.py` and `bake-variant-atlases.mjs` document the visual generation; rebaking requires extracted geometry intermediates. Exact released atlas assets are already part of the checked payload, so offline assembly requires no geometry extraction or rebaking. `verify-stance.py` and `verify-controls.py` test the actual assembled HTMLs; place or name the files as indicated in the scripts.
