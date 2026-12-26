# Pikes Peak · Residen3d test record

## Crash Roulette

### R32 pacing

The wake drone comparison measures two separate quantities. Frame intervals follow browser callbacks. `queueInterval32` is elapsed time between WebGPU submissions and `queueJitter32` is the absolute change between successive submission intervals. Neither measures display scanout. Check `dsrLevel32` and `wakeLevel32` for actual use of each fallback. Level zero retains the original samples. Use the Full vs Auto comparison before attributing a change to adaptive resolution.

### R28 grouped wakes

The controller runs seven bots in a fixed race. The warm-up ends at simulation tick 360, following a 1.5 second grid countdown. Each comparison uses the first draw of a shared tick and checks the selected mode, view, car pose hash, release count, release hash and cumulative input within 1e-8 kg. The report skips comparisons across incomplete or resized runs. GPU deltas compare the mean of legs 2 and 3 against the mean of legs 1 and 4. Whole-run CPU and pacing measurements use all frames.

Run from this folder with Node 24. The fixture exercises the game and benchmark with a virtual frame clock and simulated GPU. Use a WebGPU browser to measure hardware.

```sh
node Tests/bench28.cjs Pikes-Peak-Residen3d-R28.html probe 5
node Tests/bench28.cjs Pikes-Peak-Residen3d-R28.html probe 5 varied
node Tests/bench28.cjs Pikes-Peak-Residen3d-R28.html noquery 0
```

| Validation | Result |
| --- | --- |
| Five surfaces, 5 s per leg, fixed draw cadence | 20 legs, 100 shared ticks matched |
| Five surfaces, 5 s per leg, mixed draw cadence | 20 legs, 50 shared ticks matched |
| Deep snow, 10 s per leg, mixed draw cadence | 4 legs, 40 shared ticks matched |
| Timestamp queries disabled | CPU and frame data retained, GPU readings blank |
| Software WebGPU render checks | Tarmac, gravel, rain and deep snow rendered at 448 × 252 |
| Rebuild | Both entry points passed the byte-for-byte check |

In **Frames CSV**, compare `wakeInputs28` and `wakeInputHash28` for replay agreement. `wakeCells28` counts active cells for Grouped and independent sources for R27. `wakeBricks28`, `wakeVisible28` and `wakeGridBytes28` describe how much of the grouped field reached the renderer. Check `wakeLost28` and `wakeOverflow28` for capacity pressure. Pass timings cover submitted GPU work. The simulation runs on the CPU and can overlap GPU execution.

### R15 surface and vehicle effects

The release builds share one game. Only the opening destination differs. Both remain below 10,000,000 bytes.

- `node Tests/fronts.cjs` uses the packed game, a simulated browser and a recording GPU. It changes snow to gravel from different drivers, cuts the director camera, swaps all seven kits, and checks the origin, burst, outgoing snow and cleanup.
- `python Tests/Renderer/fronts-gpu.py Pikes-Peak-Residen3d.html` dispatches the actual weather and tree functions. All 24 samples passed on llvmpipe and SwiftShader. They cover both sides of each wave and the region where two changes overlap.
- The release shader passed the precipitation, road and fine road pipeline checks on software Vulkan. The contact fixture verified gaps of 20.68 and 58.2 mm with zero tyre load. The mud fixture passed 32,256 samples. These checks do not measure graphics-card frame times.

### R14 entry checks

The [startup suite](Logs/roulette-start.log) exercises the actual HTML scripts with a simulated browser, clock and graphics commands. It covers both default destinations, the Lite renderer, cache and tracking parameters, both multiplayer menus, launch by URL fragment, direct Race and Watch, prefilled invitations and a switch from a paused demo into a race. The [HTTP test](Logs/roulette-http.log) fetches both files through the included local server. It compares the delivered bytes against the originals and checks that the two paths use independent cache validators. These tests do not include a physical browser or public host.

The [race test log](Logs/roulette.log) and [main regression log](Logs/roulette-regression.log) cover R14. The [earlier graphics and audio log](Logs/roulette-av.log) documents the R11 effects. These are simulation and validation runs. They do not measure desktop GPU frame pacing, internet latency or real-world vehicle behaviour.

### Impact localisation

The [comparison sheet](Research/Virek-Impacts-R14.png) shows the game mesh and deformation shaders under fixed studio lights. Detached debris and scenery are hidden. Each run places the same tree on the road and begins at 120 km/h on dry tarmac. Distances are the magnitudes of permanent displacement at two corresponding front rail nodes in the car frame. The centre and corners use the same impact solver. The table counts wheels still attached, including any that lack drive.

| Tree position | R13 left / right | R14 left / right | R14 wheels |
| --- | --- | --- | --- |
| Centre | 1,073 / 1,090 mm | 989 / 1,005 mm | 2 |
| 760 mm left | 1,117 / 1,215 mm | 950 / 46 mm | 3 |
| 760 mm right | 1,207 / 1,108 mm | 44 / 945 mm | 3 |
| 1,020 mm left | 639 / 433 mm | 519 / 18 mm | 3 |

The offset case loads the frame near the left rail. The opposite tyre retains pressure and the right mounts retain the shared panels. In the separate collision between two cars at a 1.30 m lateral offset, the front rails moved 911 and 67 mm. A full-width collision between those cars moved them 942 and 941 mm. See [the earlier baseline](Logs/impact-R13.log) and [current race checks](Logs/roulette.log).

In two additional runs a sliding car clipped the tree, lost the front-left wheel and reached the service lane under its own power. The driver used steering, throttle and braking alone. The first approach covered 55.5 m to enter at 17.0 km/h. Lighter braking and earlier steering put the car into the lane after 35.9 m at 51.4 km/h. Both runs restored all four loaded wheels, the cage and the drivetrain. A hit can still strand the car if it leaves the road or the underbody catches an obstacle.

**Reference check.** In the separate Virek R2 benchmark, the 65 km/h offset pole displaced the near and far wings by 545 and 113 mm at step 310. The square 64 km/h concrete strike moved both wings about 470 mm. That difference guided the split between corner and full-width loading. The [game pole test](Logs/pole-test.log) uses the same 115 mm pole radius and 550 mm offset. It measured 744 and 68 mm at 65 km/h, with the near wheel detached. R2 retained that wheel. The mass, time step, contact proxies and tuning differ. These are game tests, with no calibration against physical crash data.

Repeat the [tree, car and rolling repair tests](Tests/local-impact.cjs) with `node Tests/local-impact.cjs`. Run `node Tests/pole-test.cjs` for the rigid post speed sweep and four starts from rest with one wheel missing. To reproduce the images, follow the [comparison instructions](Tests/KitPreview/README.md#compare-tree-impacts).

### Complete heat

The packed game ran at 120 physics ticks per simulated second. The headless test sampled the director at 20 Hz with stub graphics calls. All seven drivers finished and posted all 21 sector times. Theo won in 59.29 s, followed by Vesna at 63.50 s and Rafe at 67.19 s. Bo finished at 73.17 s. The observer saw all six surfaces, eight road deployments, ten kit changes, sixteen hits and nine camera angles. Simultaneous events can share a tick. The shortest observed automatic take was 1.65 s.

### Kit balance and bodywork

The test ran each of 36 combinations through four trials covering flat acceleration, uphill launch, cornering and braking. The specialist won on its home surface in each test. The table shows speed in km/h four seconds into the uphill launch on the actual course. On flat mud, braking from 60 km/h to 0.5 m/s took 18.82 m in the crawler and 38.58 m in the dry race car. The ratings in the race guide are game balance weights, separate from the speeds below.

| Road | Race | Rally | Wet | Crawler | Chains | Studs |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Dry | 112.6 | 94 | 103.1 | 66.5 | 57.8 | 82.8 |
| Gravel | 53.4 | 96.1 | 68.3 | 87 | 80.1 | 62.5 |
| Rain | 66.8 | 86.8 | 102.9 | 66.2 | 47.2 | 81.7 |
| Mud | 30.4 | 60.3 | 39.1 | 95.2 | 56.8 | 42.7 |
| Snow | 32.8 | 57.6 | 39.6 | 56.3 | 83.7 | 68.1 |
| Ice | 26.4 | 34.5 | 36.2 | 30 | 53.3 | 79.4 |

The equipment tests cover live changes, momentum, tyre pressure loss, damage, reset, peer draws and shadow commands. The [studio sheet](Research/Virek-R13.png) renders the packed game assets in 18 views on a software GPU. It uses a stationary camera and studio lighting. [Shader checks](Logs/kit-wgsl.log) cover the packed scene and body deformation programs. These checks do not measure performance on a gaming GPU.

### Finish-line collisions

A controlled two-car test held the accelerator through the line. The first car crossed at 16.01 m/s and came to rest 21.7 m beyond the line. The second car struck it 8.16 seconds after the first finish. Both recorded damage and the first car was moving at 11.09 m/s again. The original ranks and times stayed fixed. Both cars and the rest of the field remained present through the results. Reset returned control at the next grid.

### Camera choices and impact checks

- The [cue test](Logs/roulette-cues.log) starts on the leader, cuts to a fight involving fourth, holds it when second sets a record, then takes second. A manual wheel lens stays pinned despite a finish and a new record. The test runs with synthetic 60, 120 and 480 Hz updates. In this heat the fastest second sector was set at 39.48 s and the director took that driver at 40.09 s.
- The renderer harness tested lens controls against the WebGPU command recorder and Lite canvas mock. Fixed roadside positions, a stationary wide aim and constant field of view within each take were checked separately. These tests cannot assess foliage occlusion, composition on a real display or GPU frame cost.
- The terrain worker matched the anchors for all 126 terminal heads. At 100 km/h two straight strikes in opposite directions produced 9.43 m and 9.37 m of travel. Both cars stopped. At 28 m/s an offset of 0.80 m produced damage with 25.09 m/s remaining. At 1.21 m the car cleared the head undamaged. These fixtures describe in-game behaviour. See the [design references](Research/R12.md).
- Free drive used two simulated peers with delays of 0, 4 and 9 ticks in each direction. Both cars responded to frontal and rear impacts. The near miss caused no damage. The race host, driver and spectator received the same impact identities. A collision after crossing the line preserved the finish time. A local BroadcastChannel room exercised takeover. Internet routing and variable packet latency still need a live session.

### Additional checks

| Check | Result |
| --- | --- |
| Same two-driver sprint on dry tarmac and gravel | Theo won the first, Vesna the second |
| Driver behaviour | Bo chose service for a minor hit. Rafe stayed out and pursued a recent aggressor until his grudge elapsed |
| Two sequential corner strikes | Shape rewind passed through the first impact state and restored the cage, wheels and glass |
| Moving repair | After three seconds the car had moved from 1,048 m to 1,090.39 m and still travelled at 12.47 m/s |
| Direct watch URL | Both renderer harnesses prepared the seven-car grid, cycled the shot controls, paused and returned to the menu |
| Camera maths | Tested automatic and manual tracking at simulated 60, 120 and 480 Hz display intervals, including rolls and a departing subject |
| Protocol | Snapshot loss, brief prediction, full grid, late join, road tiles, compressed damage, spectator ownership and disconnects exercised |
| Two running application instances | Real local BroadcastChannel. Driver 2 collected and deployed rain. Both instances saw the finish and heat reset. Driver 2 inherited the room and the first browser instance rejoined as a spectator |
| Earlier effects validation | Dawn validated eight weather, terrain and vegetation pipelines plus the new marker pipeline. Software WebGPU rasterized the four precipitation cases in isolation |
| Earlier sound validation | Both AudioWorklet and buffered audio harnesses passed. Checked seven looping engine voices, panning, approach and departure pitch changes, cut handling, wet contact and stopped sources |

### Reproducing the checks

From the kit root use Node 24 for the two suites. The extra graphics tests use the Dawn Node package `webgpu` or a path to it as the final argument to `cove-test.cjs`. The precipitation test needs Python, NumPy, wgpu and a compatible adapter.

```sh
node Tests/roulette-start.cjs
node Tests/roulette-serve.cjs
node Tests/roulette.cjs
node Tests/roulette-cues.cjs
node Tests/run.cjs --studio
node Source/mp/cove-test.cjs Pikes-Peak-Residen3d.html
python3 Source/mp/cove-snow-test.py Pikes-Peak-Residen3d.html
```

The R14 regular HTML is 9,991,092 bytes. The direct R14 edition is 9,991,096 bytes. The Lite atlas was repacked as lossless WebP. Both decoded 2048 × 3072 RGBA buffers have SHA-256 `9e3def4c4d6cdf18269b593b29241e13d2bfbd5d1e3507235b41b8b4a6ae9877`. The original title, engine, setup, free drive, benchmark and photo studio remain available.

### Remaining field checks

Record a live browser pass on the target GPU to review cuts, audio levels, marker visibility through spray and shadows, and frame pacing. For network testing, use two devices on separate internet connections. The WebRTC signalling paths were exercised with test doubles. No live external matchmaking or public deployment took place. Detached debris is local and the owner can be throttled if its tab is hidden.

## Engine and gearbox tests

### Rolling acceleration on gravel

The [rolling test](Tests/rally-exit.cjs) starts at station 688 m with the turbo four, Rally gearbox, 325 mm gravel tyre radius, zero boost and a road speed of 38 km/h. At the start of each run the controller steers and the driver applies full throttle, holding the specified gear. The table gives [simulated results](Logs/rally-exit.log) from the release.

| Gear | Initial rpm | Boost at 0.5 s | Crank torque at 0.5 s | Speed at 1 s | Speed at 1.5 s |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2nd | 3,563 | 1.22 bar | 383 Nm | 60.8 km/h | 73.2 km/h |
| 3rd | 2,613 | 0.63 bar | 288 Nm | 53.2 km/h | 64.7 km/h |

In the third-gear run the turbo was still coming on boost at one second. Both the ratio and the engine operating point affect this comparison. To isolate response, the [powertrain test](Tests/powertrain.cjs) also holds each engine at 4,200 rpm and applies a full throttle step with no initial boost. At 100, 300 and 1,000 ms the turbo four delivered 206, 342 and 417 Nm. The naturally aspirated four delivered 175, 196 and 196 Nm. The supercharged V8 reached 648, 731 and 732 Nm. See [all seven traces](Logs/powertrain.log).

The flat gravel test retains contact and surface variation and removes slope, banking, curvature and obstacles. With Rally gearing the turbo four took 4.425 s from rest to 100 km/h. The naturally aspirated four took 6.117 s. Both were driven at full throttle with automatic shifting. Separate eight-second runs at 688 m covered all 28 engine and gearbox combinations on both road types. Each run checked gear changes, progress, bounded boost and RPM, finite wheel force, and a clean climb.

### Model and limitations

The [engine tables](Source/mp/powertrain.js) specify full-throttle crank torque, reference pressure and transient parameters. The model interpolates across RPM, estimates off-boost torque from pressure ratio and integrates actual boost at 120 Hz. Pressure builds under load, drops slowly across a shift and bleeds away on a sustained lift. The supercharger follows pedal and crank speed. The power calculation checks the interior peak of each linear torque segment.

A reference shaft factor converts vehicle speed to crank angular speed using the selected ratio and tyre radius. Torque flows through clutch engagement, a 92.5% efficiency term, reflected crank inertia and damage scaling before the front/rear split and existing contact solver. Reverse has a separate force cap. A low-speed clutch assist holds launch revs under load. Neutral and open-clutch operation transmit zero force. The spinning tyres can raise engine speed independently of lateral slip.

The parameters are illustrative. The model does not resolve individual cylinder pressure, intake temperature, wastegate dynamics or altitude-dependent compressor maps. Vehicle mass and chassis balance are fixed across engines. The limiter cuts drive, so gravity can still carry the car beyond geared speed downhill. Timings are simulation results. Hardware frame pacing, native GPU shaders, audio playback and controller feel remain unverified.

### Gearing and networking

[Gearbox test](Logs/gearbox-test.log) results use the default turbo inline-six on a flat straight for 30 s followed by 8 s runs on each climb. A separate [v8 comparison](Logs/sport-match.log) checks the original ratio sets, reverse and in-gear limits on all 14 road and covering combinations. The new torque curves intentionally change acceleration.

| Box | Flat limit | Tarmac climb | Gravel climb |
| --- | ---: | ---: | ---: |
| City | 234.0 km/h | 196.6 m | 164.4 m |
| Sport | 266.4 km/h | 201.4 m | 167.8 m |
| Race | 288.0 km/h | 201.6 m | 169.9 m |
| Rally | 187.2 km/h | 202.6 m | 167.4 m |

[Hosted input tests](Logs/box-sync.log) cover redundancy, packet loss and older clients. Corrective snapshots restore boost and throttle demand for matching engine and gearbox choices. Use the same version on the client and server. [Setup checks](Logs/engine-ui.log) cover 28 combinations, 168 gear speed labels, independent mute, stored choices, URL overrides and live changes.

### Audio and reproduction

The [engine audio test](Logs/motor-test.log) drove all three turbos to within 0.4 percentage points of the supplied boost signal after 13.3 ms. [Audio wiring tests](Logs/motor-host.log) cover the worklet code in an isolated JavaScript context and the buffered fallback with simulated Web Audio nodes.

The two engine exports include independent [Sport](Logs/motor-pass.log) and [Rally](Logs/motor-rally.log) drives and mute the transmission. The [gearbox comparison](Logs/gear-audio.log) keeps the turbo inline-six and changes gearboxes every eight seconds. Each WAV uses one common output scale. The excerpts include exterior engine audio and omit road, wind, echoes and mastering.

Run from the kit root using Node 24. Supply fresh filenames for optional WAV exports. Set `RALLY=1` for the gravel engine comparison. The Sport comparison requires a trusted copy of the earlier release.

```sh
node Tests/run.cjs --full
node Tests/powertrain.cjs Pikes-Peak-Residen3d.html
node Tests/rally-exit.cjs Pikes-Peak-Residen3d.html
node Tests/motor-pass.cjs Pikes-Peak-Residen3d.html Engines.wav
node Tests/gear-audio.cjs Pikes-Peak-Residen3d.html Gearboxes.wav
node Tests/sport-match.cjs Pikes-Peak-Residen3d.html previous.html
```

## Surface update

### Tyre transfer

The [rubber test](Logs/rubber-test.log) runs the game car for one second at 120 Hz on a straight fixture. Normal coasting, ordinary rolling and gentle braking wrote zero cells. Braking from 32 m/s marked 4,014 cells. Repeating that drive increased summed transfer from 319,977 to 400,721 byte levels above neutral across the same cells. Lateral scrub marked 3,421 cells, a handbrake slide marked 3,601 and an automatic launch marked 157. These counts describe a repeatable test input. They give no estimate of rubber mass.

Wheel load, scrubbing speed, slip direction and friction power determine transfer. The patch spans the interval between wheel positions. A stationary spinning wheel can darken its contact area. The test rejects missing wheels, exposed rims, cars in the air and teleports. It also checks for contamination between dry, wet and loose states. The [multiplayer test](Logs/mesh-test.log) compares a 1,615-cell braking trace across three peers and again after a departure and a late join.

### Road height and suspension

The 1 m station table stores two height offsets and one crossfall coefficient in the existing road buffer. Cubic interpolation keeps the profile smooth along the road. The rendered surface and wheel contacts share that table, including the fade at the shoulder. The [shader check](Logs/profile-gpu.log) compares 16,384 locations per surface. The largest discrepancy in added height was 0.0051 mm. This measures agreement between code paths. True survey accuracy is unknown.

The contact test isolates stations 19,416–19,606 m on a straight fixture, with base grade, banking and curvature removed. Each run begins with the suspension settled and repeats with only the added profile disabled. All six runs and all six controls kept four wheels loaded. The table reports maximum absolute body heave relative to entry, in millimetres.

| Entry speed | Tarmac | Tarmac control | Gravel | Gravel control |
| ---: | ---: | ---: | ---: | ---: |
| 24 m/s | 65.55 | 0.58 | 45.79 | 2.35 |
| 36 m/s | 61.96 | 0.48 | 44.45 | 2.10 |
| 52 m/s | 57.39 | 0.44 | 40.28 | 1.89 |

The tarmac profile has 6.90 mm RMS displacement below 16.77 km and 12.47 mm between 17.46 and 19.61 km. The largest absolute departure in that upper sample is 49.42 mm. The [historical sources](Research/road-evidence.md) guide where the character of the road changes. Individual repairs, heights and their spacing are procedural.

### Visual checks

Both comparisons use the current build to supply the road and tyre history to both shaders. Each side uses the same sun, lens and 896 × 504 output. The left column runs the prior shader and the right runs the updated one. These are isolated renders with no car, scenery, fog or full-scene shadows. The headless WebGPU tests use llvmpipe. They cannot predict the full game frame rate on a discrete GPU.

- [Tyre marks](Tests/Visual/Pikes-Peak-Surface.png) shows a brake pass from 29 m/s at 1,568 m, first from chase height, then close to the paint, then close to the gravel.
- [Road wear](Tests/Visual/Pikes-Peak-Road.png) shows cracks at 19,670 m, resurfacing at 19,536 m and the reclaimed gravel mix at 8,335 m.

Use the rendering dependencies in the README. Run the following from the kit directory in a POSIX shell, with PREVIOUS set to the previous HTML. Each comparison requires a fresh output directory. The main regression log covers the full run. The rubber test and the extra late-join assertion were run separately and are included in the test runner for future builds.

```sh
game=Pikes-Peak-Residen3d.html
node Tests/run.cjs --full
python3 Tests/Renderer/profile-gpu.py "$game"
python3 Tests/Renderer/chip-gpu.py "$game"
CASES=brake,gravel,slide,turn VIEWS=chase,close python3 Tests/Renderer/rut-view.py "$game" "$PREVIOUS"
mv RutViews DriveViews
CASES=cracks,milling,reclaimed VIEWS=chase,close python3 Tests/Renderer/rut-view.py "$game" "$PREVIOUS"
```

## Earlier mud and snow update

The remaining sections record earlier comparisons and their original baselines.

### Pressure and material edges

The [paired views](Tests/Visual/Pikes-Peak-Ruts.png) use the same wheel pass, material, camera, sun and output resolution for each version. Left is the previous release and right is the current release. The test drives through 1,568 m from a starting speed of 17 m/s. It calls the game tyre step and pressure writer at 120 Hz. All four recorded pressure maps and their weather uniforms matched byte for byte across releases.

The renderer runs the four bed formation and relief passes, the road shader, indirect light and the final display pass on llvmpipe. The fixture isolates the road. It supplies direct sunlight, removes scenery, airborne haze and the car, and uses a colour target to carry depth for the headless GL backend. It provides a material comparison. It cannot establish frame times or reproduce full-scene shadows on a discrete GPU.

### Visible edge width

Each 896 × 504 top view samples both sides of the right tyre track at 122 positions. The script averages seven scanlines per position, then measures the 20–80% transition from rut floor to lip. Clay uses red minus blue and snow uses luminance. Only positions with sufficient contrast and a detectable crossing in both images enter each comparison. Small widths mean a sharper visible boundary. The metric is sensitive to tread and clumps, particularly over loose gravel. These are image-space estimates for this pass and camera.

| Surface | Paired edges of 244 | Previous median | Current median |
| --- | ---: | ---: | ---: |
| Mud on tarmac | 244 | 15.26 px | 6.17 px |
| Mud on gravel | 183 | 10.74 px | 2.22 px |
| Snow | 241 | 9.70 px | 1.94 px |
| Deep snow | 236 | 10.27 px | 5.60 px |

[Raw edge results](Logs/rut-edge.log) include unpaired samples and quartiles. [Pressure tests](Logs/cover-gpu.log) include 15,481 ramp and wrap samples and 8,000 bounded reconstruction samples. The camera crossed a 128 m origin boundary at 19,520 m. At the tested binary-exact road positions the sampled pressure, tread and relief probes had zero measured change. A translated pressure strip moved the print with it. Blank ground and a broad skid produced no repeating tread.

The print is a locally reconstructed groove and chevron pattern. The shared 50 × 83.33 mm cells do not store the exact tyre model, rotation, slip history or individual tread blocks. Fine detail is reconstructed at shading time and never changes vehicle contact.

## Summit grass, road edge and marker posts

The grass probe invoked the blade shader on 64 seeds from 72 azimuths at the same radius, elevation, time and wind. Maximum vertex movement due to orbit fell from 11.92 mm to 0 mm. Changing wind time by 0.75 s moved tips 9.76 mm on average. Pressure reduced average tip height from 152.3 mm to 8.4 mm. The resident and regenerated paths matched across 613,150 draw records in 13 views. The folded profile uses six triangles per blade, up from five, with the same seven vertices.

The CPU projection model sampled 107,382 adjacent depth pairs in six views. All stayed within the contact bias. At station 13,324 m, the 95th percentile error for orbit 1.25 was 0.116 mm. This checks numerical precision only. The marker test exercises both terrain builders. It checks the junction under the red cap and separation of the shoulder skirts on both sides of the course. The near ribbon now has 403 columns, up from 393. Both the displacement and the covering transition reach the seam at 5.95 m.

## Static granite

The WebGPU worker, Lite worker and headless authority yielded identical 18-byte records for 33,045 shards and 65,996 slabs. The broad phase queries 16 m bins. Each narrow-phase shape is a sloped, rotated ellipsoid fitted to the emitted vertices. A contact can differ from a chipped corner. The tyre calculation uses the upper surface for support, while higher obstructions use the shell edges. Existing loose rocks keep their own bodies.

| Launch station | Location of first impact | Final speed with rocks | Same drive with static rocks disabled |
| --- | --- | ---: | ---: |
| 19,670 m | Right shoulder | 5.42 m/s | 35.89 m/s |
| 19,749.78 m | Left shoulder | 2.35 m/s | 21.92 m/s |
| 19,654.808 m | Left runout | 1.94 m/s | 13.51 m/s |
| 19,456.032 m | Right runout | 1.36 m/s | 12.88 m/s |

Each row compares the same starting state and tick count. The tests also position the front left wheel over stones on both shoulders. Healthy and damaged tyres register support. Detached wheels carry zero load.

The renderer probes ran on llvmpipe. The full drive harness uses a simulated GPU for draw routing. Neither measures the frame rate on a discrete GPU. See [the shader probe](Logs/meadow-gpu.log), [the worker check](Logs/rock-worker.log) and [the release run](Logs/regression.log).

## Independent road and covering

The release harness exercises both Ctrl keys, key repeats, a complete Y cycle on each base and a switch to the other road for every covering. A separate gamepad test steps the covering in a two-driver session. The photo tests include both mud variants. The road tests use the masks and contact functions from the HTML.

Sealed-road mud is a game model. The untracked film varies between 2 and 15 mm across the driving line, with up to 4 mm more at the margins. Positive pressure exposes the pavement. Negative values describe raised mud. A full sweep leaves 0.45 mm in the asphalt texture. The reference pass at 1,568 m reduced the central film from 9.95 to 2.77 mm. The calculated ridges received 85.95% of the displaced volume in that straight pass. Some material leaves the footprint as spray. These figures are simulated and depend on the location, load and slip.

The test checks that a repeated pass can run out of mobile material, side slip changes the dominant ridge, rain can clear independently and the tarmac bed stays unchanged. A headless GPU probe compared the shader lift to the height equation in 32,256 samples on llvmpipe. Maximum discrepancy was 0.015 mm. This checks geometry and masks. The renderer harness uses simulated browser controls and does not measure RTX frame time.

## Damaged contact

The test road starts at station 1,568 m with chains and deep snow. The tower lift is a controlled geometry test. The rock strike acts on the regular damage model and starts the body descending at 0.8 m/s. The inspection scene starts at rest.

| Front-right corner | Previous load | New load | New gap |
| --- | ---: | ---: | ---: |
| Mount raised 210 mm | 3,171.57 N | 0 N | 103.8 mm |
| 32 kJ side strike, descending | 3,263.50 N | 0 N | 20.9 mm |
| 18 kJ side strike, descending | 4,783.70 N | 4,677.44 N | 0 mm |

The 18 kJ case retained 52% of the contact multiplier on the outer edge. With a rotating dent and the mount lifted 55 mm, 299 of 360 angular samples carried weight. The remaining 61 had no load. Maximum clearance was 45.05 mm. The wheel began carrying weight again as the body rolled in a separate settling test.

Across four corners and 14 surface combinations, the 56 isolated airborne wheels each produced identical linear and angular motion with the shaft connected or disconnected. With all four wheels lifted, the car gained zero forward speed under full throttle. Surface tests checked six coatings, gravel ruts, shoulder tracks and spray. The intact calibration matched the previous HTML byte for byte.

The headless software GPU probe ran the tyre vertex transform at seven widths and 360 angles per pose, using the solver's own packed corner data. At the 32 and 37.5 kJ inspection poses, measured gaps agreed at 20.46 and 57.92 mm. The loaded 18 kJ shoulder reached within 0.36 mm of the sampled bed. This checks the tyre outline in three poses. It does not measure the rendered snow image, performance or every tread block. See `Logs/contact-gpu.log` and `Tests/Renderer/contact-gpu.py`.

## Summit and crash regression

These are deterministic tests at 120 physics ticks per second. The contact and camera tests execute the code inside the standalone HTML. Each release comparison uses the same launch state. The slide, impacts and eventual landing are free to diverge.

| Scenario | Before spin fix | Current |
| --- | ---: | ---: |
| Free rotation, 12 s, largest relative energy error at the three faster settings | 2.556 | below 1e-11 |
| Hairpin, station 19,622 m, −85°, 162 km/h, turns in 16 s | 114.40 | 23.94 |
| Same launch, largest centre-of-mass displacement per tick | 5.675 m | 0.421 m |
| Downhill, station 19,653 m, 198 km/h, peak spin in 16 s | 122.36 rad/s | 19.01 rad/s |
| Same downhill launch, largest chase distance in first 60 s | 352.61 m | 16.44 m |

All six short launch trajectories left the road and passed the energy, body position, angular continuity and ground checks. The launch at 19,670 m now strikes a rock and remains near the road. It stays in the impact and long descent tests, with the short fall repeated at 19,672 m. Re-entry tests at 18,842 and 19,395 m retain the rock field. Two historical roll-back paths at 18,840 and 19,895 m isolate the frame transition by disabling static rock contacts only in those test fixtures. All four returned to the ribbon. Four longer descents dropped 319 to 655 metres. Those four and the blocked 19,670 m run ended under 0.10 m/s within 60 seconds, with zero camera misses. A sixth stress case deliberately set second gear and 601 km/h at launch. Its ground speed peaked at the starting value. Its total speed after 15 seconds was 63.56 m/s. That test checks stability under an extreme initial condition. A screenshot alone cannot reconstruct the driver's exact inputs.

The solver integrates angular momentum in body axes and rotates the basis through the corresponding midpoint update. In 300 forward and reverse spin trials the largest relative energy drift was 2.17e-12. The chase test checks 60, 120 and 480 Hz simulated presentation, cockpit attachment, locked orbit and recovery. The instrumented inversion lasted 36 frames and the view turned at most 6.14 degrees per second.

## Structural response

| Input | Observed in this build |
| --- | --- |
| 1.2 kJ scrape | 3 mm maximum frame movement, no detached parts |
| 380 kJ frontal strike | Both front rail ends moved back 782 mm and up 314 mm |
| 410 kJ side strike | One weld link failed in shear and stayed broken through a later hit |
| 540 kJ roof strike | Maximum cabin displacement reached 761 mm |
| Elk Park guardrail at 165.6 km/h | Front cover and both front wheels separated. Both wings stayed attached |
| 1.5 s full throttle from rest | 12.50 m/s with all four wheels, 0 m/s with all four absent |

The parts test checks all ten attachment groups against the authored mesh. It checks that a second strike cannot stretch a released bumper and that repair restores the stock vertices. The wheel tests cover four corners, pressure and steering changes, severed drive, missing-wheel contacts, brake and suspension visuals and the wire format. The collision suite checks 160 seeded headings, momentum and energy at contact. The 13 existing calibration rows match the previous build byte for byte. The new row covers mud on tarmac.

The panel shader compiled on llvmpipe. The local OpenGL translator cannot compile the existing depth-texture load in the main scene fragment shader. A diagnostic substitution for the shadow lookup allowed the scene pipelines to compile on this backend. The shipped WebGPU shader retains the original shadow lookup. A compute dispatch checked translation, normal rotation, reuse of frozen geometry and hiding missing panels on peers. The Lite projection and mesh were tested with a canvas harness. Mock device tests cover the direct view, mirrors, shadows, repair and network occupants. These runs do not establish hardware frame times or real-world crash accuracy.

## Hardware selection

The manual tests exercise 1,400 combinations including the automatic choices, pressure retention, swapping at speed and resetting. The options test drives the menu event handlers with a simulated DOM and graphics device. An earlier Chromium Lite run with compatibility shims showed the pinned chains and automatic wet suspension together on rain-soaked tarmac. The 13 original automatic calibration rows matched the previous release byte for byte.

## Tyres and surface response

The test runs the game's solver at 120 Hz on a straight reference road from station 1,568 m. Grade, banking and curvature are zero. Local microtexture and grip remain enabled. Each scenario starts with a clean road. Stopping distance covers 60 km/h down to 0.5 m/s with full pedal application. The sprint starts at rest and runs for three seconds. The corner check applies 65% analogue steering at 60 km/h for 104 ticks. It measures peak lateral acceleration during turn-in. The cut column records maximum wheel-sampled depth during braking.

| Test | Stop m | 3 s km/h | Peak turn-in g | Cut mm |
| --- | ---: | ---: | ---: | ---: |
| Tarmac · Dry | 12.86 | 85.51 | 0.921 | 0 |
| Tarmac · Rain | 16.01 | 75.92 | 0.681 | 1.24 |
| Tarmac · Sleet | 48.29 | 27.96 | 0.201 | 14.09 |
| Tarmac · Snow | 37.29 | 35.4 | 0.272 | 39.15 |
| Tarmac · Mud | 26.32 | 49.1 | 0.241 | 9.59 |
| Tarmac · Deep snow | 32.93 | 46.28 | 0.225 | 68.63 |
| Tarmac · Ice | 60.56 | 18.41 | 0.157 | 0.25 |
| Gravel · Dry | 17.76 | 76.21 | 0.601 | 7.05 |
| Gravel · Rain | 21.71 | 57.7 | 0.405 | 7.58 |
| Gravel · Sleet | 48.29 | 27.94 | 0.2 | 14.09 |
| Gravel · Snow | 37.29 | 35.39 | 0.272 | 39.27 |
| Gravel · Mud | 36.54 | 38.47 | 0.186 | 22.35 |
| Gravel · Deep snow | 32.93 | 46.25 | 0.225 | 68.62 |
| Gravel · Ice | 60.56 | 18.4 | 0.157 | 0.26 |

In an 11-switch run beginning at 55 km/h, peak vertical velocity was 0.739 m/s. Zero ticks had all four tyres airborne. Velocity, station and body position stayed unchanged at each switch. The left front retained a 24 kPa pressure deficit. These are simulated results. They do not predict real braking distances.

For mud on tarmac, the cut column measures displaced film above the asphalt. For muddy gravel it includes the deeper track in the soft layer.

Normal-load curves are sampled every 250 N up to 20 kN. The response table has 257 samples through eight times peak demand. Local wheel load, pressure, water and grit adjust the force envelope. The longitudinal solver maps requested force into estimated slip and post-peak loss. Braking demand is capped at peak unless the handbrake locks a rear wheel. Wheel angular speed is an estimate derived from longitudinal speed and relaxed slip. This is a simcade model without detailed carcass dynamics, individual chain-link contacts, tyre temperature or wear.

## Multiplayer and earlier integration checks

- Two game instances ran in separate JavaScript environments with real BroadcastChannel and Web Crypto, a simulated display and simulated pad inputs. Both entered the same named drive. Holding D-pad left for 12 frames stepped once for each condition. Both cars selected matching tyres. The second driver received mud data. The first left and the second remained connected to its own session.
- The three-writer test checked simultaneous pressure, duplicate and malformed frames, repeated passes, changed conditions, late join, missing direct links, congestion, recovery and prediction limits. It uses deterministic transport. The link test simulates the broker and RTC data path with real Web Crypto.
- The local browser test reached native WebRTC offer and answer exchange through a simulated broker. No ICE candidates were available in the test environment. Real data delivery through public signalling and different PCs remains unverified. Local browser tab traffic worked.
- The separate race server completed two-driver and eight-driver loopback stages with matching clocks and finish order. The downhill grid check measures each driver's progress from its starting slot. At 3.5 seconds the back row of the revised mud setup was about 0.65 m short of the old arbitrary 994 m line. The test checks at least 20 m of progress per car at that point and the common line after a further 0.2 seconds.

## Earlier graphics and input checks

The loader's vertical and horizontal split carried over to the menu in offscreen Chromium with compatibility shims. A separate capture harness tested all 14 combinations, unchanged live physics during photography, restoration after closing the studio and 101 drag moves without rerendering the four plates. The Lite screen was visually inspected. The WebGPU shader validated and isolated wheel draws were checked under software rendering. The test system's OpenGL backend cannot compile the existing depth textureLoad in the full road pipeline. A diagnostic variant with that lookup bypassed compiled. The game retains its normal depth lookup.

This records functional tests only. No RTX, WAN latency or display-rate performance claim is made.
