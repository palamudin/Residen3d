# Pikes Peak · Crash Roulette

## Current review build: Virek Sport 06

Open `index.html` (Pikes Peak) or `crash-roulette/Crash-Roulette.html` (Crash Roulette) from a checkout of this branch. The entry pages load the checked-in Sport 06 payload locally; they never use the old HT24/R37 car or poster. For the two exact self-contained HTMLs, run `python build.py` in this directory, then open `dist/index.html` or `dist/Crash-Roulette.html`. `Start-Pikes-Peak.cmd` assembles and verifies the current standalone before starting localhost. No network or Python packages are needed for assembly.

Solo Quick Drive: K cycles the seven car tunes, Shift+K reverses; Q/E surface and engine, Ctrl gravel/tarmac, F Course. Crash Roulette retains earned Q/B road and E/K kit pickups. The source model is Virek 218 - Sport(2).blend, the corrected bonnet packet from Sport 05. All old intact-car sprites and old-car loading photographs are replaced; hood and wheel views use the actual mesh. See [Sport 06 verification](virek-sport-06/README.md).

### Historical releases (not the current build)

[Download archived R37 Crash Roulette](https://github.com/palamudin/Residen3d/raw/refs/heads/main/benchmarks/matter-lab/pikes-peak/crash-roulette/Crash-Roulette.html) · **R37** is the standalone arcade game. Each wheel responds to local road relief and compaction. Press **Z** for the cockpit or **J** to set the driver’s eye position and lens. Drag the loading screen splitter to compare mud, deep snow, dry gravel and wet tarmac in the same WebGPU shot. Listen for a rising sweep when you collect a road change and a double clack for a car kit. **Q** sends the wave out from your car. **E** fits the kit. Add throttle to pull through a slide.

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

The design draws on [Inkwell’s WebGPU grass](https://github.com/siliconjungle/inkwell-webgpu-grass), [SamG-Coder’s meadow notes](https://github.com/SamG-Coder/EnglandRPG/blob/main/docs/engineering/holding/meadow.md), the [Hearth and Levy plant generator](https://github.com/SamG-Coder/hearth-and-levy/tree/main/treegen/src/plants) and [GPUOpen’s procedural grass article](https://gpuopen.com/learn/mesh_shaders/mesh_shaders-procedural_grass_rendering/). The WebGPU implementation here uses the existing Matter Lab terrain and ordinary indexed vertex shaders. It requires no mesh shader extension or external plant assets.

### Resident grass

Choose **Settings → Graphics → Grass update**. Fresh WebGPU starts at High, Ultra and Apex use **Resident**. Low and 07 start on **Rebuild**. Changing presets in the menu preserves the chosen update mode and scale. The query options are `resident=1` and `resident=0`.

Resident keeps the root sequence for each quarter-metre plot in two GPU memory banks. Moving closer extends the sequence. Returning to a retained plot reads the same seeds. A full bank rolls over by generation, and a plot that cannot fit generates directly. The visible draw buffers still update as the camera moves. A fixed view reuses the entire list while wind and vehicle wake animate in the vertex shader. Both modes use the same two indirect vegetation draws. Selection culls by frustum, distance and growth. There is no hierarchical depth rejection of hidden meadows.

| Population | Root banks | Plot index | Added memory |
| --- | ---: | ---: | ---: |
| Light | 16 MiB | 6.125 MiB | 22.125 MiB |
| Meadow | 32 MiB | 12.5 MiB | 44.5 MiB |
| Dense | 48 MiB | 24.5 MiB | 72.5 MiB |
| Wild | 80 MiB | 40.5 MiB | 120.5 MiB |

In the `meadow-check.mjs` test patch, a cold view generated 429,848 candidates. A 25 cm move needed 11,028 new candidates. The parked and return views needed zero. The test compares every packed blade and flower to Rebuild, including a deliberately undersized bank. These counts measure new work in a synthetic patch. Frame time still depends on visibility, memory traffic, shading and the hardware.

### Measuring the cost

In **Benchmark → Ultra vs Apex**, start with **Apex Rebuild** and **Apex Resident** at 100%. Compare the Grass cull, Scene and total GPU P95 columns. Repeat at 150% and 200%. These runs hold the vegetation, view and lighting settings constant. **Ultra** and **Ultra + grass** isolate the cost of switching Dense to Wild on the Rebuild path. The panel retains the latest twelve results in this tab when session storage is available. Save the CSV before switching runs. Results at different output sizes are marked as mismatched.

Each link reloads the forest at 688 m with the same 56° chase camera and morning sun. The demo warms up for 2.5 seconds, then drives four five-second legs alternating tarmac and gravel. The comparison uses a fresh gravel surface, discards the test tracks and restores your road on completion, pause or takeover. Ordinary driving and the regular **Run benchmark** button keep the persistent surface.

For hosted runs, add the query to the HTML URL. Keep the browser size unchanged. Use 150% or 200% only after recording the 100% runs.

| Run | Query at 100% |
|---|---|
| Ultra | `?bench&mixed&compare&s=688&tarmac&cam=0&light=0&fov=56&preset=Ultra&scale=100` |
| Ultra + grass | `?bench&mixed&compare&s=688&tarmac&cam=0&light=0&fov=56&preset=Ultra&scale=100&meadow=3` |
| Apex Rebuild | `?bench&mixed&compare&s=688&tarmac&cam=0&light=0&fov=56&preset=Apex&scale=100&resident=0` |
| Apex Resident | `?bench&mixed&compare&s=688&tarmac&cam=0&light=0&fov=56&preset=Apex&scale=100&resident=1` |

At 120 Hz the frame interval is 8.33 ms. At 117 Hz it is 8.55 ms. GPU margin equals that interval minus the 95th percentile of measured GPU spans. Draw FPS counts submitted frames and RAF/s counts browser callbacks. Neither measures display presentation. Without GPU timestamps the GPU results stay blank. The CSV includes `gpu_meadow_ms`, `grass_draws`, `blades_delayed`, `blooms_delayed`, `woody_delayed`, `cards` and `grass_overflow`. The legacy grass `cards` column stays at zero. The vegetation counts refer to the most recent completed diagnostic sample. Overflow counts records dropped at the capacity limit. The CSV also records `grass_resident`, `grass_reused`, and delayed counts of plots built, plot hits, new root candidates and uncached plots. Uncached plots still draw. Reused frames skip the selection dispatches entirely.

### Effects and overrides

Apex starts with the Ultra resolutions and adds the following. Use the selectors under **Apex effects** or append a query option to isolate each change.

| Control | Apex option | What changes |
|---|---|---|
| Grass | `meadow=3` | Wild. Use 2 for Dense, 1 for Meadow or 0 for Light. |
| Pine detail | `forest=1` | Extra asymmetric branch sprays, bark and variation across the hillside. |
| Surface detail | `material=1` | Mineral relief, self-shadowed aggregate, tar patches, road wear and a shared gravel-to-soil transition. |
| Sun and sky | `weather=1` | Shared projected cloud cover for the sun, forest, car and wake. Shadow edges soften with blocker distance at higher filter settings. |
| Indirect light | `indirect=1` | Half-resolution horizon sampling in ten directions, contact occlusion, colour transfer and forest shafts. Requires Enhanced lighting. |
| Reflections | `reflections=1` | Trace rays from tagged paint, glass, metal and rail pixels. Misses keep the probe contribution. |
| Light bounces | `multibounce=1` | Isolate the first diffuse return for a bounded second gather. A second specular ray is possible on a reflective hit. |
| Antialiasing | `aa=1` | Resolve directional edges with HDR contrast and depth before grading. Fine moving detail can still shimmer. |

The two light paths are screen-space approximations. A reflection cannot recover an off-screen vehicle from the depth buffer. The sky and canopy probes fill misses. Toggling any effect resets the timing window. Use 0 to restore an individual Ultra setting.

## Apex comparisons

These are archived version 13 and 14 renders. See [Hillside comparisons](#hillside-comparisons) for the current renderer.

The paired frames use identical route positions, cameras, 60° vertical FOV, lighting and 1,280 × 720 resolution. Both use High with sky level 1 to match the earlier captures. The right side enables the eight Apex effects. The photos below are visual references under similar light, with different viewpoints and exposure. All game frames were rendered through WebGPU on software Vulkan. They do not establish a frame rate on a discrete GPU.

| Surface Shift 13 | Surface Shift 14 | What to look for |
|---|---|---|
| ![Forest before](views/forest-13.jpg) | ![Forest with dense meadow](views/forest-14.jpg) | **350 m, morning.** The right bank now has grass under the tree shadows. The [photographed forest](https://www.roadbikingcolorado.com/post/pikes-peak-highway-the-hardest-paved-climb-in-the-united-states) has more irregular openings and bare rock between trees. |
| ![Earlier rail and verge](views/verge-13.jpg) | ![New verge](views/verge-14.jpg) | **2,170 m, morning.** Follow the seed heads under the left rail and the darker plants near the pines. [Ron Graham-Becker’s sunrise photograph](https://fstoppers.com/media/1050448) shows the contrast between sunlit grass and shaded forest. |
| ![Upper road before](views/upper-road-13.jpg) | ![Upper road with broken turf](views/upper-road-14.jpg) | **17,500 m, high sun.** Most of the shoulder is bare grit and rock. The [highway photographs](https://www.roadtrippin.fr/colorado/pikes-peak/photo-pikes-peak.php) show more exposed red rock in some cuts. |
| ![Earlier low sun](views/low-sun-13.jpg) | ![Shafts and grazing highlights](views/low-sun-14.jpg) | **6,300 m, golden hour.** Watch the pine tips, shadow penumbra and glint across the rear glass. The [backlit reference](https://unsplash.com/photos/sun-rays-coming-through-trees-6YHlHIVROzg) has a tighter solar disc and darker foreground. |

![Grass bank seen from the bumper at 350 m](views/bank-14.jpg)

The bumper view above puts the car 5.55 m right of centre. At this position the GPU selected 158,592 blades, 839 flower heads and 34,288 cards. The upper-road frame selected 7,008 blades, no flower geometry and 2,208 cards. Neither sample overflowed. These are submitted instances and blades, including parts hidden by other surfaces.

[Paint and glass at 13,200 m](views/reflections-14.jpg) · [Gravel and dust at 10,760 m](views/gravel-14.jpg) · [Full Apex at 688 m](views/apex-14.jpg)

## Earlier photo comparisons

Each pair uses the same route position, lighting preset, camera and 60° vertical field of view at 1280 × 720. Open an image for the full frame. The photographs are references for lighting and materials. They cover different viewpoints, seasons and exposures.

| Surface Shift 12 | Surface Shift 13 | Photo and comparison |
|---|---|---|
| ![Previous upper road](views/upper-road-12.jpg) | ![New upper road](views/upper-road-13.jpg) | **High sun, 17,500 m** · [Pikes Peak Highway](https://www.roadtrippin.fr/colorado/pikes-peak/photo-pikes-peak.php). The sky has a deeper blue overhead. Warm granite breaks up the slope where the older build showed bright stripes. |
| ![Previous forest](views/forest-12.jpg) | ![New forest](views/forest-13.jpg) | **Morning, 350 m** · [Road Biking Colorado](https://www.roadbikingcolorado.com/post/pikes-peak-highway-the-hardest-paved-climb-in-the-united-states). Look for dark gaps inside each pine and lighter needles at the outside of the crown. The real stand shows more variation in tree shapes. |
| ![Previous verge](views/verge-12.jpg) | ![New verge](views/verge-13.jpg) | **Morning, 2,170 m** · [Pikes Peak Sunrise](https://fstoppers.com/media/1050448) by Ron Graham-Becker. Grass now follows the slope beyond the gravel shoulder, especially below the left rail. The photograph has more continuous cover around the bend. |
| ![Previous low sun](views/low-sun-12.jpg) | ![New low sun](views/low-sun-13.jpg) | **Golden hour, 6,300 m** · [Pikes Peak in low light](https://fstoppers.com/media/1050448) and [forest backlight](https://unsplash.com/photos/sun-rays-coming-through-trees-6YHlHIVROzg). The camera faces more directly into the sun than in the Pikes Peak photograph. The new grade keeps colour around the sun and separates the backlit tips from the forest interior. |

To visit these sections, append one of the following to the page address. Distances are measured along the road from the start. The captures use a moving car on WebGPU with the HUD omitted. The software WebGPU test device used for these images gives no indication of gaming GPU frame rates.

| View | Start options |
|---|---|
| Upper road | `?s=17500&tarmac&cam=0&light=2&fov=60&preset=High&sky=1` |
| Forest | `?s=350&tarmac&cam=0&light=0&fov=60&preset=High&sky=1` |
| Verge | `?s=2170&tarmac&cam=2&light=0&fov=60&preset=High&sky=1` |
| Low sun | `?s=6300&tarmac&cam=0&light=1&fov=60&preset=High&sky=1` |

## Light and ground cover

The sun, shadows, mirrors and paint reflections use the same direction. Clouds drift independently of the distant ridges and clear sky. The view changes with altitude, heading and camera pitch.

All WebGPU presets use [the same growth model](#where-the-grass-comes-from) across the verge and hillside. Lite uses a simpler projected forest, grass and sky.

Open **Settings → Graphics** on WebGPU. **Colour grade** switches between Alpine and Classic. **Foliage lighting** switches between Transmission and Reflection only. Transmission approximates single scattering through grass and pine needles using thickness, pigment and light direction. Detailed pines and distant impostors share the same lighting model.

Append `&grade=0` for Classic or `&sss=0` for Reflection only. Both controls default to 1. The benchmark resets the sample when either changes and saves `alpine_grade` and `foliage_transmission` in the CSV. These switches isolate two shading changes. The version 12 images above also use the original sky, terrain and vegetation.

## Free Drive

Select **Course** or press **F**. Choose Free Drive or Timed stage, the lighting and your starting position. Press **Drive** to confirm. Pick a point on the line, drag the distance slider or select any of 34 named locations. Pick uphill or downhill and tarmac or gravel. At either endpoint the direction selector moves the start to the end that allows that direction. The orange arrow shows the selected heading. A blue dot shows the previous position. Press **Esc** to cancel without moving the car.

Choosing Free Drive at your current position and direction keeps the car and its damage. Choosing a new start places a fresh car there. Both keep existing gravel tracks. Use **U** to turn around mid-course. After a clean forward arrival the car stops at the road boundary for 30 physics ticks, then faces the return leg at that same end. Damage and tyre state carry over. This is a stationary turnaround. Only the demo driver receives automatic approach braking. Crashes and reverse arrivals do not trigger a turn.

Use **F → Timed stage → Drive** to switch back to a run that stops at the finish. Append `?free&gravel` for a free start at the base, or `?free&downhill&gravel&demo` to watch the continuous route from the summit. On a standard gamepad, Back opens the map, left and right move the selection by 100 m, A accepts and B cancels.

## Driver view and field of view

Press **Z** to sit behind the Virek wheel. **Z** again returns to the previous exterior view. **C** cycles all eight driving cameras. The driver sits 38 cm left of centre. The wheel follows the assisted steering rack with a chosen 9∶1 ratio, including automatic corrections. Left and right tyres use different Ackermann angles. The centred rack provides one angle for the column. The amber mark at twelve o’clock shows how far it has turned.

On WebGPU the original steering, pillars, binnacle and dash are part of the 3D body. The centre display follows the route. All three mirrors share one rear view (1,088 × 448 on High), omitting the car, fine roadside detail and volumetric dust. Hold **X** to see the full wake. Lite has a layered instrument panel with a rotating wheel and a fixed dashboard overlay. Both modes retain the selected camera through collisions and recovery. On WebGPU the mirror and driver mounts roll with the car. The glazing stays transparent in the vehicle shadow pass.

The WebGPU instrument cluster reads speed, RPM, gear and shift lights from the current car. The navigation unit draws the road from the route samples, with elevation and distance to the end in the current direction. Its graphics stay attached to the surface through deformation. The rotating thumb controls, paddles, stalks, vents, wipers and climate switches are modelled fittings. Use the keyboard or gamepad to control the car.

**Esc → Car setup → Vertical FOV** sets each driving camera independently from 30° to 90°. Use **[** and **]** to adjust by 1° while moving. **Auto** restores the camera’s own lens, including speed response where applicable. Cockpit defaults to 66°. A wider lens shifts the eye forward to keep the steering hub near 88% of screen height. The shift reaches 8.4 cm at 78° and stops at 12 cm around 84° to keep the wheel clear of the near plane. Lite keeps the dashboard overlay anchored at the bottom. Settings persist in local storage when available. Look-back, inspection and mirror optics keep their own framing. Try `?cam=7&fov=66&gravel&s=10560&demo` for a cockpit run. The angle is vertical so wide displays show more road to either side.

## Sound

Web Audio combines one engine loop, one gravel recording and five impact samples with a procedural six-cylinder firing pattern, intake, exhaust, turbo, transmission, air, tyre and chassis sounds. The six-cylinder voice is a sound design choice. The mix responds to RPM, throttle, shift cuts, wheel load, scrub, grit, damage and impact energy. Contacts pan left or right with the strike position. **Z** filters the mix inside the cabin. **G** from the cockpit plays one stone impact for each new windscreen fracture. **M** toggles mute and returns to the last volume. Set the level in **Settings → Car setup → Sound**. A click or key press may be required to enable audio.

Recordings by domasx2, TinyWorlds and Kenney are embedded for offline use. See [Audio-LICENSE.txt](Audio-LICENSE.txt) for sources and CC0 credits. The TinyWorlds gravel grains are derived from a footstep recording. The tyre mix uses the load, fines, roughness and slip work at each contact. Compacted tracks sound quieter. Loose shoulders bias the spray toward the wheels on that side. Only the gravel bus softens the upper frequencies. Wheel-arch taps come from five 60 ms extracts. Full rock and glass hits still use their own recordings.

The [comparison MP3](Pikes-Peak-12-Gravel-AB.mp3) plays the same ten seconds of simulation data through version 11 at the start and version 12 at 10.5 seconds. Both passes change to gravel at 1.25 s, pull the handbrake at 4.45 s, switch into the cockpit at 6.5 s and return to asphalt at 8.7 s. Both use the same gain.

## Glass

In the cockpit press **G** to strike the laminated windscreen with a test stone. It also works while parked. Repeat for a different origin, then orbit the car or inspect the glass. **R** repairs the car. Contact-driven damage uses the strained pane supports, impact location, work and direction. The test key only hits the glass.

Each pane keeps its fracture graph in material coordinates. Long splits branch, short links bridge some gaps and advancing tips stop at existing cracks or the edge. New strikes can extend the network. A shared, single-channel 2,048² texture receives updates as cracks travel. Glass movement and camera changes retain the same marks. Time is deliberately stretched so the propagation is visible. Side and rear glazing can still fall out. This is a visual fracture model.

## Graphics

Open **Esc → Graphics**. High is the initial WebGPU preset. Settings are saved on this browser when possible. Presets keep your chosen render scale. Set it separately from 67% through 200%. The actual output is shown in pixels and capped by the adapter, an 8,192-pixel edge and 33,554,432 pixels. Lite has its own adaptive limits.

| WebGPU control | Low | 07 baseline | High | Ultra |
| --- | ---: | ---: | ---: | ---: |
| Sun shadow map | 1,024² | 2,048² | 4,096² | 8,192² |
| Light and shadow filter taps | 1 | 4 | 9 | 16 |
| Near SDF pines | Off | Off | 96 m | 154 m |
| Sky and clouds | 768 × 192 | 1,728 × 448 | 2,560 × 672 | 4,096 × 1,024 |
| Road relief | 1,024 × 4,096 | 1,024 × 4,096 | 2,048 × 4,096 | 2,048 × 8,192 |
| Relief search steps | 4 | 7 | 12 | 20 |
| Dust and smoke | Half | Half | Half | Full |
| Maximum dust steps | 48 | 96 | 144 | 192 |
| Shared mirror | 272 × 112 | 544 × 224 | 1,088 × 448 | 1,632 × 672 |
| Post-processing taps | 4 | 8 | 12 | 16 |
| Resident shadows | Cached | Cached | Cached | Cached |
| Lighting detail | Standard | Standard | Enhanced | Enhanced |

Apex uses the Ultra column plus the effects above. The controls can be adjusted independently, with relief size and step count paired. There is also a 48 m near-tree option. The 07 preset matches the earlier quality targets within the new renderer. Light filtering includes an approximate ground bounce at the higher settings. Ultra uses 256 MiB for its depth shadow map and 192 MiB for road relief and scratch storage. Changing sizes can cause a temporary allocation or sky bake. Start with a fixed output size and raise one control at a time.

The renderer tabulates the disk offsets for shadow filtering and the directions for post-processing once per device. Both cameras keep those tables in GPU memory.

**Resident shadows** keeps the 144 m sun view in 32 × 32 pages. It refreshes only newly exposed strips, including on a diagonal or in reverse. A light or resolution change, teleport beyond the window or initial load rebuilds it. The Virek has its own moving 9 m projection, refreshed on every draw. The static pass uses tree silhouettes and the underlying road ribbon. Fine gravel shadows come from the local relief. **Redraw all** renders the same static projection every frame for comparison.

**Enhanced** adds a 1,152 × 288 panorama of nearby tree silhouettes for paint and glass, directional light on needle clusters, soft vehicle shadows, local contact shading, reflected colour from adjacent surfaces, short sun rays over tyre tracks and additional lighting in the dust. The panorama represents foliage within 120 m. The local contact shading uses only surfaces visible on screen. The quarter-width, quarter-height lighting pass gathers diffuse colour from eight neighbours and traces up to twelve shadow samples for forest shafts. It reprojects the previous result with depth rejection. The effect is screen-space and bounded to the local scene. The hubs, steering and compression now locate the tyre contact shadows.

The wake field records which 8 × 4 × 4 blocks need clearing or lighting. Both grids retain their original dimensions. Full-resolution fog reads a single aligned result per output pixel.

On WebGPU open **T → Ultra comparisons** for three matched forest tests, a cockpit switchback and a gravel test. **Switchback** starts at 5,930 m with mirrors and the higher forest load. Its direct query is `?bench&s=5930&tarmac&cam=7&preset=Ultra`. Each link reloads the stage, retains the saved browser preferences and starts a 20 s test at 100% render scale. Save the current CSV before changing runs. The three matched forest tests start from rest at 688 m. The car should be close to 710 m when timing begins.

For an uphill comparison near the start use `?bench&s=688&tarmac&cam=0&preset=Ultra`. Repeat with `&rich=0` to isolate the extra lighting or `&cache=0` to measure the cost of repainting the static map. Keep the same display size. For a reproducible wooded test, use `?bench&s=2170&tarmac&cam=0&preset=07`, then repeat with `preset=High` or `preset=Ultra`. Compare with `preset=High&trees=0` to isolate the cost of the SDF trees. Append `&shadow=8192` to change only the shadow map. Individual level overrides use `trees`, `sky`, `lighting`, `road`, `fog`, `mirror` and `post` from 0 to 3. The sun direction remains `light`. Output scale uses a percentage from the menu, for example `scale=125`. Launch presets start at 100% unless overridden.

The procedural crowns adapt [SamG-Coder’s ProcThreeTree](https://github.com/SamG-Coder/ProcThreeTree) tier and branching approach. Four tree forms with four variations each use the course’s existing roots, heights, canopy widths and tint. A cached neighbourhood and a frustum test select visible groups of 32 parts for one indexed draw. Distant crowns shed the finest sprays, and nearby branches go first to reduce overdraw. Raster bounds restrict fragment work. The shader evaluates tapered distance fields and a precomputed needle distance atlas, then writes surface depth. The renderer reserves up to four rows on each side of each 7 m station band for SDF detail within the roadside corridor. The other trees use impostors. Each row and seed has a separate transition range. On Ultra the fade starts between 77 and 116 m and finishes between 114 and 154 m. Both representations use complementary coverage to avoid a simultaneous cut across the whole forest.

Each of 16 pine shapes supplies 64 images. Sixteen face the horizon. Each hemisphere uses another 12, 8, 3 and 1 at increasing elevation up to the pole. At load time the GPU captures shape, unlit colour, coverage, normals and depth into two texture sheets with five mip levels. The full sheets take about 224 MiB in total after baking, or about 75 MiB on the compact path. No image download is required. The fragment shader blends adjacent views and relights them with the current sun. Distant trees use a cheaper normal approximation past 168–315 m. Procedural sage and grass use fixed intersecting fans, with movement at the tips. Shadow casters and mirrors use impostors throughout. The reported SDF count is the number of submitted near trees, included in Scene time and in the forest total.

## Gravel and dust

Hold **X** to look back from the roofline, then release it to restore the driving camera. Try a clean run on tarmac, put just the right wheels past the edge stripe, then switch to gravel and slide through a bend. Use the front chase view to see the trail rise behind the car. Looking back keeps the demo driver engaged.

The road colour, shallower marks and relative height of the trailing bank are visual interpretations of the supplied race photographs. The [race organiser’s history](https://ppihc.org/paving-pikes-peak-fans/) and the [Forest Service record](https://data.fs.usda.gov/emc/rig/pikespeak/PPH_Report_2013.pdf) describe the old road and gravel maintenance. The [EPA account of unpaved road dust](https://www.epa.gov/sites/default/files/2020-10/documents/13.2.2_unpaved_roads.pdf) describes tyre pickup and turbulent entrainment. The coefficients are tuned for this game. The track data represents the present road alignment.

Each tyre reads the available fines, vertical force and sliding work before the contact writes back to the road. Compacted paths shed less dust. On asphalt the shoulder and scattered grit release dirt, while sustained tyre slip can create grey smoke. Heavy fragments fall independently. A coarse fraction rolls low over the local road plane. Lighter dust rises, spreads and loses density. The air remains in world space through camera and surface changes. Recovery clears the air and leaves the road imprints alone.

The 120 Hz update carries a bounded set of moving volume sources. The car pushes them sideways, entrains them and leaves the wind to advect them, adapting the moving-object wake from Grav Pong. WebGPU reconstructs a truncated signed distance estimate and separate dust and smoke extinction in two nested 128 × 48 × 128 grids. The near field resolves the spray and the coarse field covers the bend. Lighting reuses the sky’s scattering approximation, noise volume and sun, with additional shadowing through the dust and by local geometry. A depth-clipped half- or full-resolution march with early exit resolves against the car and road. Only the solid chips are tiny quads. The dust pass clips its raster area to the projected bounds of the visible wake. If the wake is behind the camera or outside the view, the field update and march are skipped. The sources continue to move. Lite projects the same moving sources into a screen-space density and lighting buffer.

## Inspect a crash

Press **I** to freeze the current car. Drag to rotate the camera and scroll to zoom. Choose **1** for the body, **2** for the cabin and mechanical assemblies, or **3** for the chassis and wheels. Press **B** to compare the original vehicle in the same pose. Press **I** again to resume. **Esc** returns to the pause menu. **R** recovers and repairs the car. Neither changing the road nor turning around in place clears the crush.

To load a repeatable collision, append `?inspect=body&impact=rail`. The game advances the HT15 through 80 physics steps on the actual course. It starts 10,782.3 m up the road at 31 m/s, headed 65 degrees toward the left guardrail. Change `body` to `cabin` or `chassis` to open that layer. Omit `&impact=rail` to inspect an untouched car.

## Browser test

Open the standalone HTML in a hardware-accelerated WebGPU browser. The first start generates both 1,024² road materials and unpacks the complete Virek mesh. Two workers can bake the road concurrently. A time-sliced fallback runs when the browser blocks workers. The road texture cache in IndexedDB is separate from the saved pressure marks.

Use **Ctrl** for gravel, **V** then **C** for the rear wheel. Under **Esc → Graphics → Dust and smoke** select **Off** to see the tyre print. **Half resolution** is the default. **Full resolution** uses one WebGPU volume ray per output pixel. The simulation keeps producing the wake at all three settings.

### Measuring a run

Choose **Benchmark → Run benchmark**. The automatic driver starts in the forest at 688 m by default. After 2.5 seconds of warm-up, the same car runs for 20 measured seconds. Tarmac and gravel alternate every five seconds. The driver, car dynamics and frame log carry through all three changes. Results open on the first completed interval at or after 20 seconds. The four summaries report actual frame rates for each leg. CSV rows include the surface and leg number. These legs follow different bends and speeds. Use the fixed comparisons below for matched scenery.

Select the starting surface or a fixed surface, starting station, direction, camera, light and graphics before running. The graphics controls are shared with Settings. The run resets the car and roadside objects, uses automatic gears and leaves the gravel tracks intact. Steer, use a pedal or press P to take over. Esc interrupts the timed run. **T** pauses a regular drive with the last 4,096 draws after a 0.7 s warm-up. Changes to surface outside the programmed switches, output size, light or graphics start a new sample. Keep the page in the foreground.

* Use `?bench&mixed&tarmac&s=688` for the alternating run. Omitting `mixed` gives a single-surface run.
* Use `?bench&s=10700&cam=4` for a gravel run looking back toward the dust. Append `&fullDust` for full resolution, `&clear` for no air rendering or `&tarmac` for the sealed road.
* The graph groups draws into columns and retains the longest interval per column. The line marks 8.33 ms at 120 Hz. The horizontal axis follows draw order. Orange columns exceed 12.5 ms.
* Frame intervals use browser animation timestamps on callbacks that submitted a frame, including gaps from a busy renderer. No physics-time clamp applies. The monitor's actual presentation schedule is outside this measurement. The average divides frame count by elapsed interval time. The 1% low uses the reciprocal of the mean of the longest 1% of intervals, rounded up to at least one draw.
* CPU time covers the main thread's game and drawing work, including work on skipped callbacks. Submit interval uses the end of successive draw callbacks. The GPU span runs from the start of the first measured pass through the end of the final pass. CPU and GPU work can overlap. Group medians do not add up to a frame. Optional WebGPU timestamp queries use a six-slot asynchronous ring. Missing measurements remain blank. The Lite renderer supplies no GPU measurements.
* **Save CSV** writes per-draw timings, station, vehicle speed, view, light, counted callbacks, physics steps, active sources, draw counts, relief passes and GPU stages. Camera 7 is the cockpit, 8 is temporary look-back and 9 is the drone. The CSV includes actual vertical FOV, body roll, lateral g, rack angle, tyre contact count and all four wheel loads. Mirror time is listed separately when WebGPU pass timing is available. Dust levels 0, 1 and 2 are off, half and full. The CSV includes preset, actual dimensions, quality settings and the per-frame sdf_pines count. Data remains local.
* `gpu_bounce_ms` measures indirect lighting and forest shafts. `shadow_update` records reuse (0), rebuild (1), partial update (2) or forced full redraw (3). `shadow_area` is the fraction of the static map written. `gpu_shadows_ms` includes the moving car. `gpu_vehicle_shadow_ms` is that subset and `gpu_probe_ms` covers the tree reflection pass. `sdf_parts` counts submitted proxy quads, including padding. `prior_in_flight` counts previous pending submissions. `completion_callback_ms` includes queue and browser scheduling time. A late callback alone cannot establish GPU cost. Use GPU span for the 8.33 ms target at 120 Hz and check frame intervals separately.

## Build from source

Rebuild the archived compact test with `python build.py --legacy` (Python 3.9+ with no external packages). It checks the output against 10,000,000 bytes. Use `python build.py --full` to embed the precomputed road and the original car stream for faster cold starts. Both commands write `dist/index.html`.

When upgrading a source checkout, rebuild once to replace any earlier distribution. Build the archived game before starting the launcher. From the project directory on Windows, run **Start-Pikes-Peak.cmd --dist**. It serves only the built page over loopback on port 8769, with an available local port as backup. Keep its window open. The launcher holds a copy of the page, so restart it after a rebuild.

You can also open **dist/index.html** directly in a current desktop browser, or serve the dist directory on localhost. For example, run `python -m http.server 8769 --bind 127.0.0.1 --directory dist` from this folder. All assets and audio are local. No runtime package install is required.

**Try this run.** In the pause menu choose Elk Park, high chase and morning light. Start on asphalt, then tap Ctrl before the first hairpin. Press P to compare the demo driver. Press V for the front tyre, then C for the rear tyre. Press T to pause and compare all four contacts.

| Input | Action |
| --- | --- |
| W / S or up / down | Throttle and brake. Hold brake at rest for reverse in automatic. |
| A / D or left / right | Steer. For a U-turn, move to the outer edge and use full lock at walking pace. |
| F or gamepad Back | Open the course map and set up a free drive or stage |
| U or D-pad down | Stop and turn in place. At a timed stage starting line, switch to a fresh run from the other end. |
| Ctrl or the surface button | Switch between tarmac and old gravel |
| Space | Pull the handbrake |
| Shift, Q and E | Disengage clutch, shift down and shift up. Select sequential for manual shifts. |
| N | [Fly the drone](#drone-camera) or restore the car camera on WebGPU |
| C, drag and wheel | Change camera, orbit and zoom |
| Z | Toggle cockpit view |
| G in cockpit | Test a stone strike on the windscreen |
| [ and ] | Narrow or widen this camera’s vertical field of view |
| Hold X | Look behind the car from any driving camera |
| V | Switch between wheel view and the previous driving view |
| P | Demo driver. Any steering or pedal input takes over. |
| R | Recover and repair in place. Keep elapsed time and ruts. |
| Esc | Pause, choose direction, starting point, steering assist, lighting, camera, gearbox or resolution |
| T, H and M | Open Benchmark, toggle HUD and toggle sound |
| Standard gamepad | Left stick, triggers, A handbrake, B recover, hold X to look back, D-pad right for the next camera, Y surface, bumpers to shift, Start to pause |

Only the map, speed and gear stay visible after driving starts. Controls on touchscreens disappear as you set off. The same regions respond to input, and tapping the top-right corner pauses the game. Audio starts after a keyboard or pointer gesture. The launcher requires Windows PowerShell. Standard browser gamepads are supported. There is no wheel calibration or force feedback in this build.

## Steering and collisions

Balance is the default. Brake gently on entry and feel the weight move forward. To rotate farther, use a short handbrake tap, then ease on the throttle and unwind the steering. If a slide goes too far you can still spin out. Esc → Steering assist offers Grip, Balance and Drift, with separate settings for countersteer, rear breakaway, front slip and stick dead zone. The assist changes the steering rack angle. All three presets use the same body and contact model.

The 1,300 kg car has one orientation, velocity and angular momentum throughout the drive. Its inertia comes from a simplified mass distribution. Each wheel has a spring, damper and a load-dependent grip budget shared between acceleration, cornering and braking. Unequal loads and surface grip generate moments about the centre of mass. A suspended wheel supplies no drive or steering force. Parking at full steering lock reduces throttle to help tight turns.

### Suspension setup

| Parameter | 06 | 07 front | 07 rear |
| --- | ---: | ---: | ---: |
| Wheel spring rate in N/mm | 44 | 70 | 68 |
| Damper coefficient in N·s/m | 3,640 | 5,200 | 5,100 |
| Anti-roll force per mm of left-right travel difference in N/mm | 0 | 13.7 | 12.4 |
| Undamped corner frequency in Hz | 1.85 | 2.34 | 2.30 |

The nominal frequency uses one quarter of the model’s 1,300 kg at each corner and excludes the bars. The bars react only to a difference in travel. Both tyres can ride a common bump without winding the bars up. Progressive stops engage after 66 mm of compression. The lateral force now acts at the moving tyre patch. In 06 the fixed arm could extend below ground as the outer strut compressed, increasing the roll moment. Mass, 0.56 m centre height and tyre grip tables are unchanged.

For scale, Öhlins lists [80/80 N/mm for the GR Yaris](https://www.ohlins.com/automotive/road-and-track/toyota-yaris-gr-2020?v=toyota-gr-yaris-2021) and [60/100 N/mm for the FK8 Civic Type R](https://www.ohlins.com/en-us/automotive/road-and-track/honda-civic-type-r-fk8?v=honda-civic-type-r-2019) Road & Track kits. These are spring rates. [Suspension leverage](https://www.racecompengineering.com/blogs/the-apex-files/spring-rates-part-1-the-motion-ratio) changes the effective rate at the tyre. The game uses effective wheel rates directly and targets the [2.0–2.5 Hz low-downforce range](https://www.racecompengineering.com/blogs/the-apex-files/spring-rates-part-2-suspension-frequencies). This is a gameplay calibration.

At 72 km/h on the uniform tarmac pad, full steering input for 200 ticks at 20% throttle followed by 140 ticks with steering released produced 179.48° peak roll in 06. The same input in 07 gave 2.03° peak roll, 1.08 g peak lateral acceleration and four loaded tyres throughout. Across 224 flat-pad and textured road cases, 07 peaked at 2.75°. Transient manoeuvres can still unload one wheel. A severe oblique impact can still overturn the car.

### Impacts and damage

The road has 63 continuous rail runs with finite height, 126 end caps and 4,602 posts, 24 flagpoles, 329 movable granite stones and 76 concrete blocks. Posts bend or break, rail joints buckle and spans can tear. Stones roll and blocks slide after receiving momentum from the car. Roadside damage stays in the session when you recover or turn around. Starting a new timed stage restores the obstacles. The post test sweeps the relative path against rounded corners and straight edges. A shallow contact dissipates some tangential motion. A deeper strike turns or lifts the car according to the contact point, closing speed and available friction. Bumper and door contacts use the same impulse solver as ground strikes. Extra substeps resolve fast closures. The selected camera stays active during an impact and the tyres continue to respond whenever they have contact. Use R to recover a wreck. U is a deliberate turn-around shortcut.

A rigid body carries the car’s mass, momentum and inertia. A separate cage tracks permanent deformation. Each impact supplies a point, direction and work estimate. A reduced model distributes this load over structural members and nearby sheets. It allows the crash boxes to shorten, folds unsupported spans, and limits stretch at welded joints. The windscreen remains laminated while side and rear glass can drop out under high strain. Wheel mounts move with the cage. The tyre model keeps its original four suspension stations and applies alignment and pressure damage. Collision probes shrink with the crushed profile on later strikes.

Inspection reports maximum displacement from rest among frame nodes and among the cabin safety structure, including door beams, sills, floor, bulkheads, pillars and roof rails. The two groups overlap. Impact work is summed over contacts. These values describe the game state. They have no vehicle crash-test calibration. The solver approximates contact with a reduced hull, so severe folds can still intersect. There is no structural fracture or full sheet-metal self-collision.

The Virek uses all 74 chassis pieces, 16 cabin meshes, 68 mechanical parts, glazing, mirrors, exterior and wheels. The HT15 surfaces are fitted to 2,135 geometry nodes with 6,772 links from the earlier HT10 cage. The skin weights were rebuilt for the HT15. The two WebGPU compute passes update panel vertices and normals only when the deformation changes. They share the resulting mesh with the shadow pass. Each changed pose uploads 25,652 bytes of node and glazing state. Clean driving and unchanged damage skip both passes.

The full forest indexes 252,527 planted trees. A spatial query supplies nearby tapered stems for impact tests against the car, even when a tree is represented by a distant image. Lite follows the separate placements in its own view. Branches and needles remain visual. The narrow gravel bank has a crest you can clear. Outside the driving corridor terrain contact is approximate. Signs and the remaining scattered rocks are scenery. Recover with R if you leave the course.

Design references include [Advanced Gamepad Assist](https://github.com/adam10603/AC-Advanced-Gamepad-Assist) and the wheel contact and slip tables in [VDrift](https://github.com/VDrift/vdrift). The JavaScript implementation and tuning were written for this demo. No VDrift binaries or source files are bundled.

## Repeatable starts

Append `?downhill&gravel` to start on hardpack at the summit. Use `?s=10815&downhill&demo&gravel` for a descent through Elk Park. Append `?s=10700&gravel&demo&cam=3` to the page address to watch the car approach Elk Park. Try `?s=11860&gravel&demo&cam=4` to inspect freshly cut tracks, or `?s=13490&light=1&gravel` for the golden-hour climb. Omit gravel to start on tarmac. Cameras 0 through 6 are chase, hood, bumper, high chase, front chase, front-right tyre and rear-right tyre. Try `?s=10720&gravel&demo&cam=6` to see how the wheel digs in. Reload that link and watch the car settle into its own grooves. Light 0 is morning, 1 is golden hour and 2 is high sun.

## Keeping your tracks

Open **Esc → Gravel tracks**. The storage indicator reports whether the browser can keep a local copy. Back up JSON saves a portable copy of the cuts. Merge JSON keeps the deeper of the two overlapping cuts. Grade gravel asks for confirmation before erasing the course. The road is saved in the browser for this address, with separate records on other devices and sites. Local file storage support varies by browser. Private browsing, clearing site data and storage eviction can remove saves. Back up runs you want to keep.

## Implementation

* **Driving** runs at 120 Hz. Near the edges, the integrator increases the number of substeps to resolve fast contact. The timer measures simulation time with a 250 ms catch-up limit per animation frame. The demo driver sends steering, accelerator and brake inputs, with a speed plan that includes grade and turning grip.
* **Gravel** uses 19 baked load samples from Matter Lab Ground. Wheels write swept contact paths to a 512 × 262,144 field spaced at 25 mm across and 83⅓ mm along the road. A continuous pressure integral removes the spacing between successive wheel stamps. Soft patches, embedded stones and local crumbling vary the depth and spread of each shoulder in road coordinates. Shallow grooves and raised edges share a signed 0.15 mm unit. Cuts saturate locally between 11.25 and 16.8 mm. A lip can rise up to 6 mm. Existing saves keep their paths and relative depth, rescaled to the shallower surface. No clock or maintenance routine levels the course. Later wheel contact can flatten displaced material. Changed pages are packed into browser storage. The first load can import 02 data on the same origin, and the merge command also accepts 02 backups.
* **Tarmac** shares its grit mask with handling, sound and tyre spray. The shader blends three rotated and shifted 1,024² material samples, rotating normals with them. It varies binder colour, repairs, aggregate and worn paint over longer distances. The masks place debris near the shoulders and in intermittent fans at bends. Surface references include [PPIHC race photography](https://ppihc.org/wp-content/uploads/LG1_0110.jpg), [the 2025 course](https://ppihc.org/wp-content/uploads/Tyler-Pappas-2025-BMW-M2-2025-Pikes-Peak-Hill-Climb-pikespeak-prac3-25-07183.jpg) and [historical gravel](https://www.moto1pro.com/sites/default/files/pikes_peak_02.jpg). These guided the procedural materials. No photographs are bundled.
* **WebGPU** uses [Residen3d](https://github.com/palamudin/Residen3d) visibility Wasm and resident buffers. Four compute passes form the bed, apply compression, add aggregate and tread, and calculate slopes and local occlusion. A selectable relief cache ranging from 12.5 × 20.8 mm to 6.25 × 10.42 mm per sample refreshes just the incoming or dirty areas. The pressure pass now uses monotone cubic interpolation to preserve narrow shoulders without overshoot. The near-field shader infers tread blocks from the stored pressure cross-section and blurs them on wide slides. The apparent block detail adds no new physical samples. The nearby road mesh and wheel placement sample the cache. A short ray search handles smaller features. The track carries separate chip instances, projected shadows, sky reflections, a volumetric cloud cache and an HDR finishing pass.
* **Lite** shares the road, contact history and handling. It uses a software surface renderer, pre-rendered body angles and projected wheels, with the 3D mesh for damaged cars and inspection. It simplifies the lighting, terrain, vegetation and car. On a device without hardware WebGPU the credit reads Lite. Use `?lite` to request it or `?gpu` to permit a software WebGPU adapter for diagnostics. Press T to see the renderer, any fallback reason and draw cadence.

## Rebuild and test

For optional GPU checks, install the Node package `webgpu` and run `node meadow-check.mjs` and `node bounce-colour.mjs`. With `@onirenaud/swiftshader-vulkan` also installed, append `--software` for a CPU Vulkan test. The meadow test checks deterministic roots across camera motion, quality changes, bank alignment, trunk and rock exclusion, root distribution, flower geometry and deliberately undersized indirect buffers. The colour test checks a neutral receiver beside a red wall and the weaker indirect return around a step.

Run `node sky-test.cjs` to check the camera rays and four dome layouts. A tightly packed RGBA16F dome readback can be passed as a file argument. Use `node grass-test.cjs` to check the distribution, cell bounds and ground-cover data.

Run `node audio-test.cjs` with Playwright and its Chromium installed, or use `CHROME_BIN` to specify a Chrome executable. The offline render checks stereo balance, surface contrast, cockpit damping, glass, peak levels, pause and mute. The menu test runs both surface orders through the actual game clock with a stubbed renderer. It expects 2,400 intervals at simulated 120 Hz, 600 per leg. Hardware performance must be measured in the game.

Run `python build.py --legacy` with Python 3.9+ in this directory. The precomputed assets include the full HT15 game mesh and bindings. Run `node structure-test.cjs` to check the panel bindings, impact zones, collision envelope, cutaways and repair. Run `node source/aggregate.cjs` before rebuilding to regenerate the road textures. The older materials script also writes the pavement file. If used to regenerate the load table, follow it with the aggregate script.

Run `node highland-test.cjs` to verify the baked slope, light and talus fields. Run `node mountain-test.cjs` to check ground contact, road clearance, geometry totals and the vertex buffer budget.

Run `node drone-test.cjs` for independent flight, tracking, lens interpolation, terrain clearance and 30/120 Hz motion. Run `node drone-culling-test.cjs` for distant ribbons and geometry selection.

Use `node roadside-test.cjs --mesh` to match the collision anchors to terrain vertices and `node obstacle-impact-test.cjs` to check impacts on both sides. `node menu-test.cjs` exercises the tabs and settings.

Run `node sun-cache-test.cjs` for atlas wrapping and invalidation and `node wake-grid-test.cjs` for sparse wake coverage. Use `node forest-bench.cjs` for a synthetic pass, or supply an uphill WebGPU CSV as the first argument to replay its stations. The latter compares submitted pine geometry against the 08 path and tracks static shadow updates. It places the car at the centre of the road without orbit, pitch or collision offsets. These are workload counts. Measure actual GPU timings in the browser.

Run `node pines-test.cjs` for crown variety, needle mips, visible instances, range and shadow rebinding. Run `node glass-test.cjs` for fracture growth, contact location, accumulation, replay, pane coordinates and repair. Run `node suspension-test.cjs` for the 224 handling cases, heave and bar checks. Run `node cockpit-test.cjs` for the wheel mesh, steering, camera location, lens settings, mirror axes and camera continuity in a full roll. Run `node tree-impact-test.cjs` for real and synthetic stem contacts, `node impostors-test.cjs` for view and atlas layout, `node bounce-test.cjs` for history and cut handling and `node wake-scissor-test.cjs` for clipped dust coverage.

Run `node free-drive-test.cjs` for complete out-and-back trips on tarmac and gravel and `node roadend-test.cjs` for individual turn cases. Run `node pacing-test.cjs` for percentiles, callback delays, CSV and warm-up boundaries. Run `node wake-test.cjs` for dust supply, smoke, reversible camera direction, travel, settling and approximate density profiles by car length. Run `node test.cjs` with Node 20+ to check route continuity, surface data, packing, braking, U-turns, countersteer, scrapes, tumbling, persistent tracks, six climbs and three descents. Flat-road stopping distances from 90 km/h were 33.50 m on tarmac and 45.02 m on gravel. These are gameplay measurements. Hardware frame rate depends on the device.

## Data and credits

The 19,988 m road follows a smoothed, rescaled OpenStreetMap centerline and USGS elevations. Markers are approximate. The environment uses a scaled elevation grid with procedural slopes, distant ridgelines, trees, rocks, signs and barriers. This is a driving prototype, unsuitable for navigation.

Road database in source/route.js © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The pause menu exports the modified database as JSON. USGS 3DEP terrain is public domain. The [data archive](https://github.com/Bdev65/Pikes-Peak-Racer/tree/979af69f2175a91c67576d5fcaf94689c4ff1d47/data) supplied the track coordinates and terrain samples. Course references include the [PPIHC maps](https://ppihc.org/maps/).

The Virek 218 HT15 vehicle assets come from Tarmac Lab 024 and the Resident Virek R2 crash benchmark. Relevant notices for Residen3d, AllWeatherJS, ProcThreeTree and the Barlow fonts accompany the distribution. The original public [Matter Lab Relief update](https://github.com/palamudin/Residen3d/commit/140afb918d2b67cf30c1dc355da474bb0efd01ed) is separate from this build.
