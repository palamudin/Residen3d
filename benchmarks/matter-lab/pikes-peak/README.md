# Pikes Peak · Surface Shift 06

Drive the Virek 218 HT15 from the start line to the summit or from the summit down to the base. Turn back anywhere along the way. Tap **Ctrl** at any point. The road, grip, steering response, rolling resistance, suspension inputs, tyre sounds and debris change on the next update. The car keeps its speed, gear, steering, damage and position. Gravel tracks stay across surface changes, restarts, recovery and subsequent visits in the same browser. This edition uses an independent, inspectable JavaScript rigid-body model. No proprietary Tarmac drivechain or crash solver is included.

## Gravel and dust

Hold **X** to look back from the roofline, then release it to restore the driving camera. Try a clean run on tarmac, put just the right wheels past the edge stripe, then switch to gravel and slide through a bend. Use the front chase view to see the trail rise behind the car. Looking back keeps the demo driver engaged.

The road colour, shallower marks and relative height of the trailing bank are visual interpretations of the supplied race photographs. The [race organiser’s history](https://ppihc.org/paving-pikes-peak-fans/) and the [Forest Service record](https://data.fs.usda.gov/emc/rig/pikespeak/PPH_Report_2013.pdf) describe the old road and gravel maintenance. The [EPA account of unpaved road dust](https://www.epa.gov/sites/default/files/2020-10/documents/13.2.2_unpaved_roads.pdf) describes tyre pickup and turbulent entrainment. The coefficients are tuned for this game. The track data represents the present road alignment.

Each tyre reads the available fines, vertical force and sliding work before the contact writes back to the road. Compacted paths shed less dust. On asphalt the shoulder and scattered grit release dirt, while sustained tyre slip can create grey smoke. Heavy fragments fall independently. A coarse fraction rolls low over the local road plane. Lighter dust rises, spreads and loses density. The air remains in world space through camera and surface changes. Recovery clears the air and leaves the road imprints alone.

The 120 Hz update carries a bounded set of moving volume sources. The car pushes them sideways, entrains them and leaves the wind to advect them, adapting the moving-object wake from Grav Pong. WebGPU reconstructs a truncated signed distance estimate and separate dust and smoke extinction in two nested 128 × 48 × 128 grids. The near field resolves the spray and the coarse field covers the bend. Lighting reuses the sky’s scattering approximation, noise volume and sun, with additional shadowing through the dust and by local geometry. A depth-clipped half-resolution march with early exit resolves against the car and road. Only the solid chips are tiny quads. Clear air skips both compute dispatches and the volume pass. Lite projects the same moving sources into a screen-space density and lighting buffer.

## Inspect a crash

Press **I** to freeze the current car. Drag to rotate the camera and scroll to zoom. Choose **1** for the body, **2** for the cabin and mechanical assemblies, or **3** for the chassis and wheels. Press **B** to compare the original vehicle in the same pose. Press **I** again to resume. **Esc** returns to the pause menu. **R** recovers and repairs the car. Neither changing the road nor turning around in place clears the crush.

To load a repeatable collision, append `?inspect=body&impact=rail`. The game advances the HT15 through 80 physics steps on the actual course. It starts 10,782.3 m up the road at 31 m/s, headed 65 degrees toward the left guardrail. Change `body` to `cabin` or `chassis` to open that layer. Omit `&impact=rail` to inspect an untouched car.

## Run

Build once from this folder with `python build.py` (Python 3.9+ with no external packages). This writes the self-contained `dist/index.html` using the original 06 assets. The Windows launcher builds it automatically if missing. The distribution is generated locally to avoid storing a second copy of all the road and car data.

Reference build on Linux with Python 3 and the original Gzip encoder produced 22,643,655 bytes. SHA-256 `c59e3d39ce034412b50e272ec0139c2eda9e4e4bfdb4233f50a3c953dfa41176`. Different compression library versions can give different byte counts.

From the project directory on Windows, run **Start-Pikes-Peak.cmd**. It serves only the built page over loopback on port 8769, with an available local port as backup. Keep its window open. The launcher holds a copy of the page, so restart it after a rebuild.

You can also open **dist/index.html** directly in a current desktop browser, or serve the dist directory on localhost. For example, run `python -m http.server 8769 --bind 127.0.0.1 --directory dist` from this folder. All assets and audio are local. No runtime package install is required.

**Try this run.** In the pause menu choose Elk Park, high chase and morning light. Start on asphalt, then tap Ctrl before the first hairpin. Press P to compare the demo driver. Press V for the front tyre, then C for the rear tyre. Press T to pause and compare all four contacts.

| Input | Action |
| --- | --- |
| W / S or up / down | Throttle and brake. Hold brake at rest for reverse in automatic. |
| A / D or left / right | Steer. For a U-turn, move to the outer edge and use full lock at walking pace. |
| U or D-pad down | Stop and turn in place. At a starting line, switch to a fresh run from the other end. |
| Ctrl or the surface button | Switch between tarmac and old gravel |
| Space | Pull the handbrake |
| Shift, Q and E | Disengage clutch, shift down and shift up. Select sequential for manual shifts. |
| C, drag and wheel | Change camera, orbit and zoom |
| Hold X | Look behind the car from any driving camera |
| V | Switch between wheel view and the previous driving view |
| P | Demo driver. Any steering or pedal input takes over. |
| R | Recover and repair in place. Keep elapsed time and ruts. |
| Esc | Pause, choose direction, starting point, steering assist, lighting, camera, gearbox or resolution |
| T, H and M | Pause with telemetry, toggle HUD and toggle sound |
| Standard gamepad | Left stick, triggers, A handbrake, B recover, hold X to look back, D-pad right for the next camera, Y surface, bumpers to shift, Start to pause |

Only the map, speed and gear stay visible after driving starts. Controls on touchscreens disappear as you set off. The same regions respond to input, and tapping the top-right corner pauses the game. Audio starts after a keyboard or pointer gesture. The launcher requires Windows PowerShell. Standard browser gamepads are supported. There is no wheel calibration or force feedback in this build.

## Steering and collisions

Balance is the default. Brake gently on entry and feel the weight move forward. To rotate farther, use a short handbrake tap, then ease on the throttle and unwind the steering. If a slide goes too far you can still spin out. Esc → Steering assist offers Grip, Balance and Drift, with separate settings for countersteer, rear breakaway, front slip and stick dead zone. The assist changes the steering rack angle. All three presets use the same body and contact model.

The 1,300 kg car has one orientation, velocity and angular momentum throughout the drive. Its inertia comes from a simplified mass distribution. Each wheel has a spring, damper and a load-dependent grip budget shared between acceleration, cornering and braking. Unequal loads and surface grip generate moments about the centre of mass. A suspended wheel supplies no drive or steering force. Parking at full steering lock reduces throttle to help tight turns.

The road has 63 continuous rail runs with finite height, 126 end caps and 4,602 posts. The post test sweeps the relative path against rounded corners and straight edges. A shallow contact dissipates some tangential motion. A deeper strike turns or lifts the car according to the contact point, closing speed and available friction. Bumper and door contacts use the same impulse solver as ground strikes. Extra substeps resolve fast closures. The exterior camera follows a severe impact while the tyres continue to respond whenever they have contact. Use R to recover a wreck. U is a deliberate turn-around shortcut.

A rigid body carries the car’s mass, momentum and inertia. A separate cage tracks permanent deformation. Each impact supplies a point, direction and work estimate. A reduced model distributes this load over structural members and nearby sheets. It allows the crash boxes to shorten, folds unsupported spans, and limits stretch at welded joints. The windscreen remains laminated while side and rear glass can drop out under high strain. Wheel mounts move with the cage. The tyre model keeps its original four suspension stations and applies alignment and pressure damage. Collision probes shrink with the crushed profile on later strikes.

Inspection reports maximum displacement from rest among frame nodes and among the cabin safety structure, including door beams, sills, floor, bulkheads, pillars and roof rails. The two groups overlap. Impact work is summed over contacts. These values describe the game state. They have no vehicle crash-test calibration. The solver approximates contact with a reduced hull, so severe folds can still intersect. There is no structural fracture or full sheet-metal self-collision.

The Virek uses all 74 chassis pieces, 16 cabin meshes, 68 mechanical parts, glazing, mirrors, exterior and wheels. The HT15 surfaces are fitted to 2,135 geometry nodes with 6,772 links from the earlier HT10 cage. The skin weights were rebuilt for the HT15. The two WebGPU compute passes update panel vertices and normals only when the deformation changes. They share the resulting mesh with the shadow pass. Each changed pose uploads 25,652 bytes of node and glazing state. Clean driving and unchanged damage skip both passes.
 The narrow gravel bank has a crest you can clear. Outside the driving corridor terrain contact is approximate and trees, signs and scattered rocks are scenery. Recover with R if you leave the course.

Design references include [Advanced Gamepad Assist](https://github.com/adam10603/AC-Advanced-Gamepad-Assist) and the wheel contact and slip tables in [VDrift](https://github.com/VDrift/vdrift). The JavaScript implementation and tuning were written for this demo. No VDrift binaries or source files are bundled.

## Repeatable starts

Append `?downhill&gravel` to start on hardpack at the summit. Use `?s=10815&downhill&demo&gravel` for a descent through Elk Park. Append `?s=10700&gravel&demo&cam=3` to the page address to watch the car approach Elk Park. Try `?s=11860&gravel&demo&cam=4` to inspect freshly cut tracks, or `?s=13490&light=1&gravel` for the golden-hour climb. Omit gravel to start on tarmac. Cameras 0 through 6 are chase, hood, bumper, high chase, front chase, front-right tyre and rear-right tyre. Try `?s=10720&gravel&demo&cam=6` to see how the wheel digs in. Reload that link and watch the car settle into its own grooves. Light 0 is morning, 1 is golden hour and 2 is high sun.

## Keeping your tracks

Open **Esc → Gravel tracks**. The storage indicator reports whether the browser can keep a local copy. Back up JSON saves a portable copy of the cuts. Merge JSON keeps the deeper of the two overlapping cuts. Grade gravel asks for confirmation before erasing the course. The road is saved in the browser for this address, with separate records on other devices and sites. Local file storage support varies by browser. Private browsing, clearing site data and storage eviction can remove saves. Back up runs you want to keep.

## Implementation

* **Driving** runs at 120 Hz. Near the edges, the integrator increases the number of substeps to resolve fast contact. The timer measures simulation time with a 250 ms catch-up limit per animation frame. The demo driver sends steering, accelerator and brake inputs, with a speed plan that includes grade and turning grip.
* **Gravel** uses 19 baked load samples from Matter Lab Ground. Wheels write swept contact paths to a 512 × 262,144 field spaced at 25 mm across and 83⅓ mm along the road. A continuous pressure integral removes the spacing between successive wheel stamps. Soft patches, embedded stones and local crumbling vary the depth and spread of each shoulder in road coordinates. Shallow grooves and raised edges share a signed 0.15 mm unit. Cuts saturate locally between 11.25 and 16.8 mm. A lip can rise up to 6 mm. Existing saves keep their paths and relative depth, rescaled to the shallower surface. No clock or maintenance routine levels the course. Later wheel contact can flatten displaced material. Changed pages are packed into browser storage. The first load can import 02 data on the same origin, and the merge command also accepts 02 backups.
* **Tarmac** shares its grit mask with handling, sound and tyre spray. The shader blends three rotated and shifted 1,024² material samples, rotating normals with them. It varies binder colour, repairs, aggregate and worn paint over longer distances. The masks place debris near the shoulders and in intermittent fans at bends. Surface references include [PPIHC race photography](https://ppihc.org/wp-content/uploads/LG1_0110.jpg), [the 2025 course](https://ppihc.org/wp-content/uploads/Tyler-Pappas-2025-BMW-M2-2025-Pikes-Peak-Hill-Climb-pikespeak-prac3-25-07183.jpg) and [historical gravel](https://www.moto1pro.com/sites/default/files/pikes_peak_02.jpg). These guided the procedural materials. No photographs are bundled.
* **WebGPU** uses [Residen3d](https://github.com/palamudin/Residen3d) visibility Wasm and resident buffers. Four compute passes form the bed, apply compression, add aggregate and tread, and calculate slopes and local occlusion. A 1,024 × 4,096 relief cache at 12.5 × 20.8 mm refreshes just the incoming or dirty areas. The nearby road mesh and wheel placement sample the cache. A short ray search handles smaller features. The track carries separate chip instances, projected shadows, sky reflections, a volumetric cloud cache and an HDR finishing pass.
* **Lite** shares the road, contact history and handling. It uses a software surface renderer, pre-rendered body angles and projected wheels, with the 3D mesh for damaged cars and inspection. It simplifies the lighting, terrain, vegetation and car. On a device without hardware WebGPU the credit reads Lite. Use `?lite` to request it or `?gpu` to permit a software WebGPU adapter for diagnostics. Press T to check rendering mode and submitted frame rate.

## Rebuild and test

Run `python build.py` with Python 3.9+ in this directory. The precomputed assets include the full HT15 game mesh and bindings. Run `node structure-test.cjs` to check the panel bindings, impact zones, collision envelope, cutaways and repair. Run `node source/aggregate.cjs` before rebuilding to regenerate the road textures. The older materials script also writes the pavement file. If used to regenerate the load table, follow it with the aggregate script.

Run `node wake-test.cjs` for dust supply, smoke, reversible camera direction, travel, settling and approximate density profiles by car length. Run `node test.cjs` with Node 20+ to check route continuity, surface data, packing, braking, U-turns, countersteer, scrapes, tumbling, persistent tracks, six climbs and three descents. Flat-road stopping distances from 90 km/h were 33.67 m on tarmac and 45.17 m on gravel. These are gameplay measurements. Hardware frame rate depends on the device.

## Data and credits

The 19,988 m road follows a smoothed, rescaled OpenStreetMap centerline and USGS elevations. Markers are approximate. The environment uses a scaled elevation grid with procedural slopes, distant ridgelines, trees, rocks, signs and barriers. This is a driving prototype, unsuitable for navigation.

Road database in source/route.js © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The pause menu exports the modified database as JSON. USGS 3DEP terrain is public domain. The [data archive](https://github.com/Bdev65/Pikes-Peak-Racer/tree/979af69f2175a91c67576d5fcaf94689c4ff1d47/data) supplied the track coordinates and terrain samples. Course references include the [PPIHC maps](https://ppihc.org/maps/).

The Virek 218 HT15 vehicle assets come from Tarmac Lab 024 and the Resident Virek R2 crash benchmark. Relevant notices for Residen3d, AllWeatherJS, ProcThreeTree and the Barlow fonts accompany the distribution. The original public [Matter Lab Relief update](https://github.com/palamudin/Residen3d/commit/140afb918d2b67cf30c1dc355da474bb0efd01ed) is separate from this build.
