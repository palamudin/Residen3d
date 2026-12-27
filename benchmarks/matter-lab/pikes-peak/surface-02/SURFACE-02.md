# Surface 02 · Wet-gravel review

The supplied concept is the target: coarse aggregate on the exposed ridges, a tighter and darker packed groove, and water reflecting the sky **inside** sharply defined puddles. The chase screenshot showed that the deep grooves already had a clean shape, but the same-depth-unit blur spilled a cloudy grey reflection onto the shallow shoulder. That was a material-mask error, not instability in the water solver. This build does not replace the water model or alter the Virek mesh.

| Layer | Concept and close target | What the chase view must preserve | Render / contact implementation and limits |
|---|---|---|---|
| Base gravel and clasts | Readable grains of different sizes, seated in soil instead of floating dots. | Mixed gravel should stay textured, not crawl or average into one brown tile. | The existing Matter Lab mineral-column relief resolves geometry near the camera and fades into filtered gravel farther out. Keep this grain detail around the tyres. Sub-millimetre shading is not individual tyre collisions. Lite uses a cheaper relief map and does **not** reach the concept. |
| Compacted bed and wheel ruts | A lower compressed lane with distinct packed fines where the tread passes. | Two continuous cuts, not painted stripes or broad smudges. | Signed rut height and wheel-authored pressure supply the real support height in the solver and the optical height in the renderer. The solver uses pressure/rut depth for grip, drag and roughness; no separate view-dependent traction mask. |
| Raised bank and displaced material | Stones and crumbs on the top of the lip, with shallow marks breaking along it. | A broken raised edge that catches directional light and separates troughs. | Negative pressure builds the bank, shades its slope and alters wheel support. Same signed pressure drives both. Detailed bank silhouettes and moving-shadow agreement still need the full WebGPU check. |
| Damp porous soil | Dark grains remain sharp and visible, not overpainted by grey mirror. | A narrow material transition that stops before free water. | The renderer now darkens a separate capillary fringe without the puddle's reflection. The nominal sub-mm width depends on local packing, also used for a small near-boundary grip change. The shader's aggregate breakup is sub-grid estimation, not a second contact simulation. |
| Standing water and meniscus | Clear separation between submerged material, the exposed grains and the reflecting boundary. | Sharp irregular outline at both camera distances, with pixel filtering rather than arbitrary blur. | The actual bed-to-water level crossing sets coverage. An existing-grain-based sub-mm offset breaks up the render-only contact line and is distance-filtered. Optical coverage uses the screen pixel footprint. Contact depth, support height and puddle geometry keep the Surface 01 equations. |
| Reflections and lighting | Reflection reads as sky light on water, with visible stony texture and shadow beside it. | Reflection stops at the waterline rather than blending out across dry ground. | The same sky reflection and Fresnel are gated by free water. Damp soil is primarily colored and rough, not assigned a copy of the mirror. Full GI/shadow/specular quality has **not** been signed off against the concept. |

The separate software WebGPU strip renders the **same signed rut and water depths** at close and middle sampling footprints. Semi-covered pixels (10–90% coverage) at mid distance: 5,111 → 601; close: 965 → 233. These are mask-fixture pixels, not actual FPS or a visual-match score. Drive and both camera views were exercised in Chromium Lite. That confirms materials remain attached to the road while moving, not the quality of the hardware GI/rendering. The source does not add a new render pass or fetch another atlas. Do not infer 4090 timing from these tests.

## Controls

The rear wheels were already commanded to lock. The player handbrake now uses rear braking capacity even under throttle, with a .90 longitudinal multiplier (was .82) and .76 lateral multiplier (was .82). The front brakes and service brake are unchanged. The rack and arcade yaw assistance both stop correcting **against** an active manual direction. The rack still follows its existing keyboard turn-in slider, and hands-off correction is retained. Bot/pilot override is unchanged. Tested left/right reversals, rear-only lock, immediate removal of forced lock, hands-off assist and zero service-brake input in both standalones.

## Review on the main renderer

Open the Surface 02 HTML in Chromium with WebGPU. Default chase is the middle-distance check; press **C** through the wheel views for close shots, or open the exact file with `?free&gravel&weather=Mud&s=400&light=1&preset=Apex&cam=6` for a rear-wheel view. Drive once, follow the ruts at speed, then cross the same rut. Check that damp soil retains granular shading; reject a build if a sharpening change creates sparkle, pixel stair-steps, or a sliding water edge. **Surface 02 is a review candidate**, not a claim that the concept has been matched at medium and close views on a hardware GPU.

## Build and tests

From this branch, build Surface 01 first using its existing installer and the inherited game HTMLs. Then for each standalone:

```sh
python benchmarks/matter-lab/pikes-peak/surface-02/install.py Pikes-Peak-Surface-01.html surface02-stage.html
python benchmarks/matter-lab/pikes-peak/surface-02/tuning.py surface02-stage.html Pikes-Peak-Surface-02.html
```

The dedicated Crash Roulette entry is built the same way from its Surface 01 HTML. Test with Node/Dawn for `edge-check.mjs` (also run with `CLOSE=1`) and Python Playwright for `compare.py <Surface 01 HTML>` and `controls.py`. Set `CHROMIUM` to a Chromium executable or install the Playwright Chromium bundle. Generated files can run offline. No Unity files or donor assets were touched.
