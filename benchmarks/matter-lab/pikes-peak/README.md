# Pikes Peak · Crash Roulette

## HT22 test branch

[Download main Pikes Peak standalone](https://raw.githubusercontent.com/palamudin/Residen3d/review/pikes-virek-ht22/benchmarks/matter-lab/pikes-peak/index.html) · [Download direct Crash Roulette](https://raw.githubusercontent.com/palamudin/Residen3d/review/pikes-virek-ht22/benchmarks/matter-lab/pikes-peak/crash-roulette/Crash-Roulette.html). Both use the R43 browser build and the Virek HT22 cockpit. See [fit notes](crash-roulette/HT22.md).

[Download Crash Roulette](https://github.com/palamudin/Residen3d/raw/refs/heads/main/benchmarks/matter-lab/pikes-peak/crash-roulette/Crash-Roulette.html) · **R37** is the standalone arcade game. Each wheel responds to local road relief and compaction. Press **Z** for the cockpit or **J** to set the driver’s eye position and lens. Drag the loading screen splitter to compare mud, deep snow, dry gravel and wet tarmac in the same WebGPU shot. Listen for a rising sweep when you collect a road change and a double clack for a car kit. **Q** sends the wave out from your car. **E** fits the kit. Add throttle to pull through a slide.

**Race** follows your car from above with the start running left to right. Scroll to zoom, drag to rotate, double-click to reset. **T** toggles overhead, **C** cycles views. **Watch** keeps the broadcast director.

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Spend the diamond to change the road | Q or B | D-pad left or Y |
| Spend the hexagon to change your car kit | E | D-pad up |
| Toggle the cockpit | Z | |
| Adjust the driver view | J | |
| Toggle rival engines | N | |
| Toggle all audio | M | |

You can also click either slot. Each holds one pickup. Everyone, bots included, needs a banked pickup to make a change. A new road stays until another driver replaces it or the next heat starts. The timing beam cuts that driver's controls and clears both slots. Cars still roll and collide. Other drivers keep racing and can change the road until the heat ends.

Both buttons work on the next simulation tick with no warning or cooldown. The road reaches other cars as the visible front passes. The renderer tracks two fronts at a time. A third deployment replaces the oldest. Remote drivers still have network latency.

During a slide, steering and throttle turn the direction of travel toward the nose. Matching the kit to the surface makes this stronger. Throttle assistance needs at least two driven contact patches and disengages when you brake, pull the handbrake or disconnect the clutch. Controlled benchmark replays retain the baseline handling.

For multiplayer, host the HTML over HTTPS. R37 keeps the R35 room protocol. Use the same build on all peers for consistent handling when the host changes.

**Graphics & sound** offers four rival engine levels. Balanced is the default. Each nearby car has its own revs, load, shift, panning and distance response. Use **F8** during a race to capture the actual driving workload. The CSV includes `rivalVoices34`, `rivalMix34`, `audioRunning34` and `featuredID34`. The audio CPU timing measures main-thread updates only. Scripted surface and kit comparisons can still force changes on a fixed schedule for repeatable benchmarks.

### Archived R33

[Download Crash Roulette Arcade R33](https://github.com/palamudin/Residen3d/raw/refs/heads/main/benchmarks/matter-lab/pikes-peak/crash-roulette/Pikes-Peak-Residen3d-R33.html) for a dedicated race menu, top-down driving and extra grip under power. Press **T** to switch between overhead and chase, or **C** to cycle cameras. Watch mode keeps the broadcast director.

**Race** starts overhead. Scroll to frame the car, drag horizontally to rotate, and double-click to reset. D-pad right cycles views. Use **Graphics** at the start or during a pause. Road relief defaults to seven steps with base contact shading. R33 keeps its graphics choices separate from R32.

**Grouped wake** has controls for density, shading, tint and overhead boost. These affect the WebGPU image. The renderer reconstructs the plume using scene depth, shades its interior and reduces the contribution of car-edge effects through dense smoke.

**Benchmark / Tune your rig → Wake drones → Pack tour** uses 20 seconds per surface. It looks back from the leader for 7 seconds, follows one mid-pack driver from above for 6 seconds regardless of rank changes, then looks forward from behind the last car for 7 seconds. The old lead and wide shots remain available. The CSV reports each camera, driver ID and current rank.

Live drivers and bots get more grip on driven tyres as throttle increases. Scripted comparisons use baseline handling for repeatability. Use F8 in a live race to capture arcade handling. For multiplayer, host the HTML over HTTPS and use R33 on every machine. Arcade rooms are separate from R32 rooms.

### R32 and the full game

**[Race or watch](https://github.com/palamudin/Residen3d/raw/refs/heads/main/benchmarks/matter-lab/pikes-peak/crash-roulette/Pikes-Peak-Residen3d-R32.html)** · **[Full game menu](https://github.com/palamudin/Residen3d/raw/refs/heads/main/benchmarks/matter-lab/pikes-peak/index.html)** · [Driving and multiplayer guide](crash-roulette/) · [Test results](crash-roulette/RESULTS.md)

Download either standalone HTML and open it in a WebGPU browser. Choose **Watch race** with the room blank for seven bots and an automatic broadcast. Choose **Race** to take the wheel. For a shared race, host the same file over HTTPS and enter the same room name on each device. The [network guide](crash-roulette/peerlink.md) covers peer discovery and connectivity.

Grouped wakes are the WebGPU default for solo driving, racing and spectating. Passing cars disturb the same field of suspended material. The wake keeps moving and fading after the tyres leave the road. Individual stones and large droplets still follow their own paths.

### R32 pacing and Dynamic Surface Resolution

Choose **Benchmark / Tune your rig → Wake drones → Compare · R31 then R32** to replay the same seven-car heat. The lead drone looks back for ten seconds and the wide camera follows the largest plume for ten seconds. Choose **Compare · Full then Auto** to isolate adaptive sampling. Set the frame budget to match the target display rate. Export both CSVs for the per-camera and per-frame measurements.

R32 distributes wake transport across adjacent physics ticks. Auto can reduce distant surface sampling and retain weak transfers in their nearest cell independently. Both adaptations leave output resolution fixed. A target of 120 Hz gives each frame 8.33 ms. Hardware and browser limits still apply.

For the seven-car test, choose **Benchmark / Tune your rig → Wake A/B · R27 vs Grouped** or append `?roulette=bench&test=wake28` to the game URL. Choose one surface or **All five**, set **5 seconds** or **10 seconds** per run and select **Run benchmark**. Keep the tab visible at one size. Open **Scaling** to see matched results. Export **Summary CSV** and **Frames CSV** to inspect individual runs and spikes.

On WebGPU, a diamond sends a visible wave out from the driver who deploys it. Watch the road, grass and tree cover change as it passes. A hexagon peels away the old livery and reveals the next kit. Try picking up the crawler and saving a mud switch for the climb. The **Kit matchups** panel shows all 36 combinations. After the finish, the director takes over. Your time is safe, but the cars behind can still hit you.

[![All six Virek kits rendered from the game in three views each](crash-roulette/Research/Virek-R13.png)](crash-roulette/Research/Virek-R13.png)

Use **Quick Drive** for a solo run. **Ctrl** changes the road between tarmac and gravel. **Y** cycles the covering. Press **O** for the photo studio.

### Run or rebuild

On Windows, **Start-Pikes-Peak.cmd** serves the checked-in game on loopback. You can also open **index.html** directly. The single file contains the game assets and audio.

To rebuild all four editions here, run `python build.py` with Python 3.12 and Node 24. The outputs are `dist/index.html`, `dist/Pikes-Peak-Residen3d-R32.html`, `dist/Pikes-Peak-Residen3d-R33.html` and `dist/Crash-Roulette.html`. The build prints their hashes and checks the size limit. Use `python build.py --check` to verify the results against the published files. Pass `--dist` to the Windows launcher to serve a local build.

From [crash-roulette/](crash-roulette/), run `node Tests/roulette.cjs` for the race suite and `node Tests/run.cjs --studio` for the driving and photo studio checks. See [studio rendering](crash-roulette/Tests/KitPreview/) for the six-kit comparison.

## Surface Shift 17 archive

The original road, camera and graphics comparisons below use Surface Shift 17. Its [source](source/) and test fixtures remain available. Run `python build.py --legacy` for that compact edition or `python build.py --full` for its full-size variant. Both replace the local dist output. The instructions in this archive refer to that version.

[Compare the gravel mixes](https://github.com/palamudin/Residen3d/raw/refs/heads/main/benchmarks/matter-lab/pikes-peak/Pikes-Peak-12-Gravel-AB.mp3)

![The Virek at the Ws, looking down the forested valley](views/valley-17.jpg)

[Mountain comparisons](#mountain-comparisons) · [Full-size photographs](PHOTOGRAPHS.md) · [Fly the drone](#drone-camera) · [Compare bumper views](#bumper-comparisons) · [Check the grass cache](#resident-grass) · [Run matched benchmarks](#measuring-the-cost)

Open the legacy build in a WebGPU browser and select **Quick Drive**. To host it yourself, serve this one file over HTTPS. It includes the car, road, renderer and sound. Click or press a key to enable audio.

Drive the Virek 218 HT15 from the start line to the summit or from the summit down to the base. Turn back anywhere along the way. Tap **Ctrl** at any point. The road, grip, steering response, rolling resistance, suspension inputs, tyre sounds and debris change on the next update. The car keeps its speed, gear, steering, damage and position. Gravel tracks stay across surface changes, restarts, recovery and subsequent visits in the same browser. This edition uses an independent, inspectable JavaScript rigid-body model. No proprietary Tarmac drivechain or crash solver is included.

Select **Quick Drive** to start Free Drive immediately at the base. **Course** opens the map. **Settings** collects car setup, camera, sound, HUD, track backups and graphics. **Benchmark** opens the automated run and **Telemetry** shows the car state. Press **Esc** while driving for the pause menu. Choose **Main menu** to return to the title. URLs with test options still open directly. Append `&menu` to open the title with those options applied. The Telemetry tab shows wheel loads and contact patches at the instant you paused.

## Drone camera

Press **N** on WebGPU to leave the car. Press **5** to see the valley, **4** to look across the bend or **6** for the overhead view. These cuts move only the camera. Start near 12.9 km to include the car in the first two shots. Try starting at **12.9 km** on gravel. Climb above the bend, swing out over the valley, and use the wheel to frame the guardrail. **P** sends the demo driver through your shot. **L** pans to follow the car while you choose the path. With tracking off, the car can drive right out of frame.

| Control | In flight |
| --- | --- |
| N | Take off or restore your driving camera and its lens |
| WASD and Shift | Fly horizontally and hold Shift for speed |
| Q and E | Descend and climb |
| Drag or arrows | Pan and tilt in free look |
| Wheel or brackets | Zoom from 24° to 90° vertical FOV |
| L and hold X | Toggle tracking and temporarily reverse the view |
| 1 and 2 | Save the start and end position, orientation and lens for this flight |
| 3 | Fly the ten-second shot or stop it. Moving or zooming takes over immediately |
| 4, 5 and 6 | Jump to Hairpin, Valley or Overhead. The drone releases tracking and keeps both saved marks. |
| P | Toggle the demo driver. Manual driving pauses while the drone is out |
| H and Esc | Show flight controls and pause the game |

The camera eases in and out, pans by the shorter arc and clears the terrain. Tracking overrides the recorded direction. Trees, bridges and other obstacles can still cross your flight path. Shot markers reset on landing. Timed benchmarks use driving cameras. For a hosted start append `?s=12900&gravel&drone&preset=Apex` and add `&demo` to start the car.

| Over the switchbacks at 13.16 km | Watching the climb at 14.45 km |
| --- | --- |
| ![Paved hairpins from 185 metres above the course](views/switchbacks-17.jpg) | ![The car trails dust on exposed gravel](views/plume-17.jpg) |

The drone moves the shadow window and canopy probe with the view. The coarse road follows the terrain to the fog horizon. Nearby tiles around the car retain wheel-scale relief when the camera is close enough. At altitude the depth range follows ground clearance, keeping the road separate from the terrain underneath. The drone can see distant pine stands out to 4.6 km.

## Mountain comparisons

### Summer photographs and WebGPU

Select a photograph to open the original JPG. The [six-photo reference board](PHOTOGRAPHS.md) includes source records, licences and full-resolution downloads. All three game views use high sun and the paved road. They show comparable terrain and daylight from different lenses and sight lines. The scenic rocks are placed procedurally.

| Pikes Peak Highway, Colorado | Surface Shift 17 |
| --- | --- |
| [![Switchbacks below a sunlit slope with conifers and distant reservoirs](https://thumb.wikimedia.org/wikipedia/commons/thumb/9/96/Pikes_Peak_Highway_Massive_Panorama_%285911878386%29.jpg/960px-Pikes_Peak_Highway_Massive_Panorama_%285911878386%29.jpg)](https://upload.wikimedia.org/wikipedia/commons/9/96/Pikes_Peak_Highway_Massive_Panorama_%285911878386%29.jpg) | ![Looking down the Ws from a spur above the guardrail](views/valley-17.jpg) |
| [The Ws, Alan Stark](https://commons.wikimedia.org/wiki/File:Pikes_Peak_Highway_Massive_Panorama_%285911878386%29.jpg) · 12,728 × 4,275 · [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | **5 · Valley**. Follow the olive streaks across the pink slopes into the dark wooded gullies. The game has sparser tree cover and omits the distant reservoirs. |
| [![A hairpin on a pink, sparsely vegetated slope under a bank of cloud](https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d1/Pikes_Peak_Highway_%284%29_%285911876690%29.jpg/960px-Pikes_Peak_Highway_%284%29_%285911876690%29.jpg)](https://upload.wikimedia.org/wikipedia/commons/d/d1/Pikes_Peak_Highway_%284%29_%285911876690%29.jpg) | ![Looking along a paved hairpin across the eastern ridges](views/overlook-17.jpg) |
| [Open hairpin, Alan Stark](https://commons.wikimedia.org/wiki/File:Pikes_Peak_Highway_%284%29_%285911876690%29.jpg) · 6,193 × 3,520 · [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | **4 · Hairpin**. Compare the low broken rock behind the turn and the blue ridges. The foreground in the game carries more grass. |
| [![Pink granite boulders in low green turf below a partly shaded summit](https://thumb.wikimedia.org/wikipedia/commons/thumb/0/00/Pikes_Peak_Summit_viewed_from_Pikes_Peak_Highway%2C_July_2016.jpg/960px-Pikes_Peak_Summit_viewed_from_Pikes_Peak_Highway%2C_July_2016.jpg)](https://upload.wikimedia.org/wikipedia/commons/0/00/Pikes_Peak_Summit_viewed_from_Pikes_Peak_Highway%2C_July_2016.jpg) | ![Broken granite on the upper approach](views/summit-17.jpg) |
| [Summit, Thomson200](https://commons.wikimedia.org/wiki/File:Pikes_Peak_Summit_viewed_from_Pikes_Peak_Highway,_July_2016.jpg) · 3,456 × 2,304 · [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | **17.93 km · High sun**. Compare the rough granite above the road. The game shows a drier, more exposed slope than the patchy turf in the foreground of the photograph. |

### Same drone, same light

These pairs use the same lens, road station, surface and sun in both versions. Frames came directly from the game shaders on software Vulkan at 1,280 × 720, with 4,096² shadows, sky level 1, Wild grass and the Apex effects enabled. The photographs are reference material only. The HTML makes no request for them.

| Surface Shift 16 | Surface Shift 17 |
| --- | --- |
| ![Earlier aerial view](views/switchbacks-16.jpg) | ![High sun on the shoulders and turf between switchbacks](views/switchbacks-17.jpg) |
| 13.16 km · Tarmac · High sun · 60° | **6 · Overhead**. Compare how the turf follows the folds across successive bends. |
| ![Earlier turn above the valley](views/hairpin-16.jpg) | ![New broken granite crest on the outer bend](views/hairpin-17.jpg) |
| 12.90 km · Gravel · Morning · 48° | The near crest now breaks the silhouette. Rock faces and talus continue across the slope behind it. |
| ![Earlier gravel climb](views/plume-16.jpg) | ![Rock and alpine turf above the dust plume](views/plume-17.jpg) |
| 14.45 km · Gravel · Morning · 35° | Watch the transition from the shoulder to small fragments and scattered blocks on the skyline. |

### How the mountain is built

* **Ground cover.** The terrain sampler measures slope, aspect and whether a point sits above or below its neighbours at 32 and 112 m. The shader uses those measurements with altitude, rock footprints and a downhill sampling direction to distribute granite, scree, fines and alpine turf. Small pockets of old snow favour sheltered north-facing hollows. These are visual estimates of summer conditions.
* **Rock relief.** A seeded 512² tile stores chip normals, mineral variation and cavity shade. The shader combines rotated samples at different scales and averages the detail over a pixel's footprint. Larger rocks get geometry. The terrain test counted 65,996 extra slabs and fragments in existing terrain batches, including 48,642 beyond 120 m from the route. They keep plants out of their footprints. These scenic outcrops have no collision bodies. Movable roadside rocks retain their original physics.
* **Lighting.** A worker samples 464 × 816 cells for each of three sun directions, testing for higher terrain up to 3.8 km away. The renderer uses the result alongside the moving near shadow atlas and cloud shadows. The two-layer terrain field and mipmapped talus texture together use about 4.22 MiB before allocation padding. Neither requires an upload while driving.
* **Cost.** Reusing the terrain batches avoids a draw per cluster. The extra rock geometry adds 1,912,146 vertices and 1,795,170 triangles across the course, about 93.5 MiB of vertex and index data. The renderer culls by terrain packet. To measure the change on a GPU, compare identical routes, cameras and graphics settings. Version 17 starts a fresh benchmark history and keeps the existing graphics settings.

## Bumper comparisons

Each pair uses the same route station, approach, lighting, 60° lens and 1,152 × 648 output. We used High with sky level 1, 4,096² shadows and all the Apex effects, including Wild grass. The right column uses Resident. These frames came from the game shaders on software Vulkan, with no retouching. Open a frame to inspect it full size.

| Surface Shift 15 | Surface Shift 16 | What to look for |
| --- | --- | --- |
| ![Earlier forest gravel](views/forest-gravel-15.jpg) | ![Rust fines and wheel paths on forest gravel](views/forest-gravel-16.jpg) | **688 m, morning.** Compacted paths expose warmer fines. Loose stone collects at the edges. |
| ![Earlier alpine gravel](views/alpine-gravel-15.jpg) | ![Pale stone and darker traffic lanes](views/alpine-gravel-16.jpg) | **14,450 m, high sun.** Pale crushed stone separates the dark wheel paths. |
| ![Earlier shaded tarmac](views/forest-tarmac-15.jpg) | ![Sun and canopy on weathered pavement](views/forest-tarmac-16.jpg) | **688 m, morning.** Compare the light on the crown with the cool shade near the trees. |
| ![Earlier exposed pavement](views/alpine-tarmac-15.jpg) | ![Worn paint, exposed aggregate and binder](views/alpine-tarmac-16.jpg) | **14,450 m, high sun.** Watch the binder change colour across the road and the paint wear through at the edges. |

The colour references were [Autoweek’s 1988 Peugeot photograph](https://www.autoweek.com/car-life/a1923571/week-1988-pikes-peak-record-set-peugeot-405-turbo-16/), [the race archive’s Ari Vatanen photograph](https://ppihc.org/behind-the-wheel-damien-bradley/1988-kom-ari-vatanen/) and [a daylight view of the paved highway](https://www.roadtrippin.fr/photo/pikes-peak-021). The road materials are procedural. The photographs guide the range of colour and contrast. They do not establish the composition at a specific station.

For the full treatment, choose **Apex**. Microrelief separates mineral colour, roughness, small occluded pockets, abrasion and glints. The material responds to distance and viewing angle. Persistent tracks still come from the tyres. With Enhanced lighting and Horizon GI the GPU integrates the sky and surrounding canopy into 32 bearings, three diffuse tilts and a grazing reflection lobe. Each of the 128 entries samples the hemisphere in 128 directions, independent of output resolution. The canopy timing includes this integration. The screen-space passes add local contact shading and colour transfer. The Alpine grade applies lens falloff, daylight balance and highlight compression after reflections and dust.

![Low roadside view of the gravel version in the forest](views/forest-flight-16.jpg)

## Hillside comparisons

These are the earlier version 14 and 15 vegetation captures.

**Quick Drive** starts new WebGPU players on High with Dense grass. Open **Settings → Graphics → Grass** to change just the population and range. Select **Apex** for Wild grass and all the lighting effects together. The upper road gives way to bare rock as the course climbs.

| Surface Shift 14 | Surface Shift 15 | Camera and conditions |
| --- | --- | --- |
| ![Previous bumper view at the bank](views/bank-14.jpg) | ![Individual blades beside the gravel shoulder](views/bank-15.jpg) | **350 m, bumper.** The car sits 5.55 m right of centre. Follow the shoulder up to the marker. |
| ![Previous High grass strips beside the car](views/chase-14.jpg) | ![Continuous grass on the hill beside the car](views/chase-15.jpg) | **6,031 m, chase.** Look past the right wing mirror and under the pines. |
| ![Previous ground beneath a pine](views/trunk-14.jpg) | ![Pine litter and soil showing through the grass](views/trunk-15.jpg) | **6,034 m, test camera under a pine.** Roots compete for the same patch of ground. |
| ![Previous high meadow](views/hill-14.jpg) | ![Flowers and individual grass blades across a hillside](views/hill-15.jpg) | **8,416 m, test camera on the bank.** Look around the boulders and across the slope. |
| ![Previous wheel view](views/wheel-14.jpg) | ![Flowers in the front tyre view](views/wheel-15.jpg) | **2,000 m, front tyre.** The car sits 3.95 m right of centre. |
| ![Previous 350 m chase camera](views/forest-14.jpg) | ![Grass along the forest road](views/forest-15.jpg) | **350 m, chase.** Check the shaded verge down the road. |

Each pair uses matching morning sun, pose and field of view. The bumper, tyre and 350 m chase shots use the earlier gallery settings of High, sky level 1 and all eight Apex effects at 1,280 × 720 and 60°. The three middle rows use High, sky level 1 and each version’s normal High grass at 896 × 504 and 56°. These are direct WebGPU captures on software Vulkan with the HUD omitted. The two test cameras only change the viewpoint. The images demonstrate coverage and lighting. Use the built-in benchmark for hardware timings.

At the 350 m bumper position, the version 15 GPU buffers held **1,076,146 blades, 11,231 flowers and 141 woody plants** for the two vegetation draws. These counts measure submitted geometry, including anything hidden by terrain and other plants. No records were dropped.

## Apex

Open **Settings → Graphics → Apex** to turn on the full set. Presets keep your chosen render scale. Start at 100% for a fair comparison with Ultra.

### Where the grass comes from

The terrain worker packs height, road distance, banked road height and shoulder crest into 23,664 pages (9,662,464 bytes). A second index records the influence of 252,527 trees and 75,622 rock footprints across eight-metre bins (14,337,408 bytes). An object reaches every bin it overlaps, including across page boundaries. Another 510,816 bytes describe 13,204 shrubs and 2,759 saplings.

The GPU rejects off-camera tiles, then evaluates the terrain in 25 cm cells. Moisture, disturbance, slope, height, road clearance and overlapping roots control growth. Each blade has its own position inside the cell, follows the underlying triangle or road lip and has its own height, curvature and heading. Wind and the car’s wake bend the tips. Blossoms form colonies with stems, leaves, pollen centres and six petals. This is a procedural growth model with an estimated moisture field. Exposed ground uses the Matter Lab mineral, grit and pine litter shaders. Grass colour comes from the plants themselves.

| Grass | Preset | Maximum range | Blade buffer |
| --- | --- | ---: | ---: |
| Light | Low | 112 m | 16 MiB |
| Meadow | 07 | 160 m | 32 MiB |
| Dense | High and Ultra | 224 m | 48 MiB |
| Wild | Apex | 288 m | 80 MiB |

Density falls with distance. The GPU keeps a stable subset of the same roots and widens distant blades to limit subpixel flicker. Flowers taper out by 105 m and woody undergrowth by 144 m. Beyond the grass range the exposed terrain remains visible. Mirrors omit these plants. The blade allocation grows when switching to a higher tier and is reused until reload. Flowers and woody plants share another 4 MiB.

Two indirect draws cover the main view. The first draws one tapered seven-vertex blade per instance. The second draws flowers, shrubs and saplings. The GPU returns a 64-byte diagnostic sample at most three times per second. The renderer can draw before that readback completes. **Grass cull** measures selection and generation. Shading is included in **Scene**. Compare both and the full frame span.

The design draws on [Inkwell’s WebGPU grass](https://github.com/siliconjungle/inkwell-webgpu-grass), [SamG-Coder’s meadow notes](https://github.com/SamG-Coder/EnglandRPG/blob/main/docs/engin