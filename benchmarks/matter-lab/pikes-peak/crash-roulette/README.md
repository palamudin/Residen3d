# Pikes Peak · Residen3d

## Current review build: Sport 07

Open this checkout's `Crash-Roulette.html` or run `python ../build.py` and open `../dist/Crash-Roulette.html`. Sport 07 uses the corrected Sport(2) mesh, measured tyre and rim dimensions, lower road stance, and current per-fitment Lite atlases. [Verification](../virek-sport-07/README.md). Quick Drive K/Shift+K cycles tunes; Crash Roulette E/K still require an earned kit pickup. The sections below document previous releases and their archived links.

## Crash Roulette Arcade · R37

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

### R37 driver view and suspension

Press **J** during a race to enter the cockpit and open the controls. Scroll over a dial, drag it or click a direction label. Each step moves the eye 1 cm or changes the vertical field of view by 1°. Scroll over the road to adjust the lens independently. **J**, **Done** or **Esc** closes the panel. **Reset** restores all four defaults. The browser saves the settings on this origin when storage is available.

The default eye moved 19 cm forward, 8 cm inboard and 2.3 cm up. The vertical field of view is 54°. The steering wheel and pillar geometry are unchanged. On a level 16:9 view the left edge of the windscreen at mid-height moves from 37.5% to 24.2% of the frame. Lite uses a separate dashboard overlay.

The dampers now see relative motion between the wheel support and the body. Corrugations on gravel, snow depth, displaced clay and the local tyre track all affect the ride. Loose clay can take the wheel below the visible waterline. The cockpit responds to the motion of the car at the physics rate and interpolates between steps. The overhead camera keeps its fixed heading.

On the 1,268–1,310 m section, the Rally setup entered at 104 km/h and coasted with the clutch open. The first 10 m are excluded. These are gameplay measurements in the local road frame.

| Surface | R36 vertical RMS acceleration (m/s²) | R37 vertical RMS acceleration (m/s²) | R37 eye height standard deviation (mm) |
| --- | ---: | ---: | ---: |
| Dry tarmac | 0.159 | 0.268 | 1.80 |
| Wet tarmac | 0.193 | 0.338 | 2.27 |
| Gravel | 0.381 | 1.088 | 5.53 |
| Mud on gravel | 0.351 | 0.776 | 5.48 |
| Snow | 0.161 | 0.816 | 7.27 |
| Deep snow | 0.211 | 1.260 | 12.83 |

A second pass over compacted deep snow measured 0.792 m/s². Reproduce with `test37.cjs` below. Its full material sweep includes conditions outside the six pickup presets.

### R36 startup

The four embedded AVIFs use a single camera and starting order. The loader decodes them while the game prepares the scene, including on devices using Lite. Drag in both directions or use the arrow keys. Hold Shift for larger steps and press Enter to re-centre.

The camera recipe lives in [Work/camera36.json](Work/camera36.json). To shoot fresh PNGs with Playwright, Chromium and WebGPU, run `python Work/capture36.py Crash-Roulette.html new-stills`. The camera controls only the photo session. This command writes separate files and leaves the player untouched.

Changing road detail above the default now creates the road cache on the GPU device. A local plume density variable previously hid that device in the graphics settings handler.

For a road-detail comparison, append `?road=2&bed=1&material=0&dsr=2` to the hosted player URL. This selects the R26–28 default road relief and contact bed with fixed sampling. For maximum detail use `?road=3&bed=1&material=1&dsr=2`. Use the same surface, tyres and view when comparing. Mud on gravel is driven by tyre pressure history. Contact Bed applies to dry gravel, snow and ice. The standalone keeps medium relief and base shading by default for overhead racing.

### Test R37

Run these from the crash-roulette folder. The browser tests require Python, Playwright and Chromium. Set `CHROMIUM` to select a local executable. The network test uses three in-memory peers.

```sh
node Tests/test37.cjs Crash-Roulette.html --kit=1
node Tests/seat37.cjs Crash-Roulette.html
node Tests/glass37.cjs Crash-Roulette.html
python Tests/jog37_check.py Crash-Roulette.html
python Tests/mud37_check.py Crash-Roulette.html
node Tests/configure36.cjs Crash-Roulette.html
python Tests/loader36.py Crash-Roulette.html
node Tests/link35.cjs Crash-Roulette.html
node Tests/camera33.cjs Crash-Roulette.html
node Tests/grip33.cjs Crash-Roulette.html
node Tests/bench33.cjs Crash-Roulette.html probe 1 15
python Tests/controls35.py Crash-Roulette.html
python Tests/end35.py Crash-Roulette.html
python Tests/scene34.py Crash-Roulette.html
python Tests/pickup35.py Crash-Roulette.html
python Tests/heat35.py Crash-Roulette.html
node Tests/corner35.cjs Crash-Roulette.html --hard --all
```

The grip test compares throttle assistance on and off within R37. R32 uses different road support and no longer yields identical unassisted trajectories. To compare two versions numerically, supply both files to `test37.cjs`. Use `--kit=0` through `--kit=5` to hold a single vehicle setup across surfaces. Add `--json` for machine-readable results. The clay check requires WebGPU and compares the shader with a double-precision reference.

The hard corner check starts at 112 km/h and 20° of sideways slip. It holds 82% steering at full throttle for 80 simulation steps, then releases steering for 40. It tests left and right bends, the best and worst kit on each surface, and reports angles in degrees, offsets in metres and exit speed in km/h. Omit `--hard` for the 100 km/h check. Pass a second HTML file to compare builds.

The browser checks step the simulation without drawing by default. The drone test uses synthetic GPU timestamps to check the CSV export. Use the in-game benchmark for hardware timings.

## Archived Crash Roulette Arcade · R33

[Download Crash Roulette Arcade R33](https://github.com/palamudin/Residen3d/raw/refs/heads/main/benchmarks/matter-lab/pikes-peak/crash-roulette/Pikes-Peak-Residen3d-R33.html) for a dedicated race menu, top-down driving and extra grip under power. Press **T** to switch between overhead and chase, or **C** to cycle cameras. Watch mode keeps the broadcast director.

**Race** starts overhead. Scroll to frame the car, drag horizontally to rotate, and double-click to reset. D-pad right cycles views. Use **Graphics** at the start or during a pause. Road relief defaults to seven steps with base contact shading. R33 keeps its graphics choices separate from R32.

**Grouped wake** has controls for density, shading, tint and overhead boost. These affect the WebGPU image. The renderer reconstructs the plume using scene depth, shades its interior and reduces the contribution of car-edge effects through dense smoke.

**Benchmark / Tune your rig → Wake drones → Pack tour** uses 20 seconds per surface. It looks back from the leader for 7 seconds, follows one mid-pack driver from above for 6 seconds regardless of rank changes, then looks forward from behind the last car for 7 seconds. The old lead and wide shots remain available. The CSV reports each camera, driver ID and current rank.

Live drivers and bots get more grip on driven tyres as throttle increases. Scripted comparisons use baseline handling for repeatability. Use F8 in a live race to capture arcade handling. For multiplayer, host the HTML over HTTPS and use R33 on every machine. Arcade rooms are separate from R32 rooms.

### Check the arcade release

From this folder run the following with Node 24. The drone replay uses the actual simulation and a virtual clock. Its synthetic GPU timestamps exercise the exporter only.

```sh
node Tests/camera33.cjs Pikes-Peak-Residen3d-R33.html
node Tests/grip33.cjs Pikes-Peak-Residen3d-R33.html Pikes-Peak-Residen3d-R32.html
node Tests/bench33.cjs Pikes-Peak-Residen3d-R33.html probe 0 15
```

With Python, Playwright and Chromium, run `python Tests/depth33.py` to compile the shader and exercise 80 synthetic depth samples. For frame timings use the in-game benchmark on your GPU.

## Crash Roulette · R32

Open **Pikes-Peak-Residen3d-R32.html** for **Race**, **Watch race** or **Benchmark / Tune your rig**. You can rename the single HTML for hosting. Use HTTPS for WebGPU. Press **Back** for the main menu.

The regular **Pikes-Peak-Residen3d.html** opens the full title screen. The same race chooser is available from Home, Multiplayer and the Pause footer. The files differ only in where they start. The older Surface 06 HTML under Source is an assembly input.

If your host rewrites query strings, use `#roulette=watch` or `#roulette=race` at the end of the URL. A room name in a Roulette link fills the name field and leaves the decision to join with the driver. Use `?menu` to start at Home on either version.


Open **Crash Roulette** from the title screen. Leave the room empty and choose **Watch race** to record seven bots with no HUD. For a direct start append `?roulette=watch` to the HTML URL. Press **M** if the browser is waiting for interaction before enabling audio. The heats repeat automatically with a new grid order and pickup timing. Keep the tab visible for recording.

Choose **Race** to drive against six bots. The direct start for this is `?roulette=race`. Use `?roulette` to open the mode menu. The first course is an uphill sprint from 688 m to 1,950 m. The starting order rotates between heats. Crossing the line locks your time and place, releases the controls and hands the camera to the director. Your car coasts, then brakes where it is pointing. Even a stopped finisher can take a hit and cause a pileup. All cars stay in play through the results until the grid resets. The rest of the field gets up to 50 seconds to finish, followed by six seconds of results.

### R28 grouped wakes

Grouped wakes are the WebGPU default for solo driving, racing and spectating. Passing cars disturb the same field of suspended material. The wake keeps moving and fading after the tyres leave the road. Individual stones and large droplets still follow their own paths.

### R32 pacing and Dynamic Surface Resolution

Choose **Benchmark / Tune your rig → Wake drones → Compare · R31 then R32** to replay the same seven-car heat. The lead drone looks back for ten seconds and the wide camera follows the largest plume for ten seconds. Choose **Compare · Full then Auto** to isolate adaptive sampling. Set the frame budget to match the target display rate. Export both CSVs for the per-camera and per-frame measurements.

R32 distributes wake transport across adjacent physics ticks. Auto can reduce distant surface sampling and retain weak transfers in their nearest cell independently. Both adaptations leave output resolution fixed. A target of 120 Hz gives each frame 8.33 ms. Hardware and browser limits still apply.

For the seven-car test, choose **Benchmark / Tune your rig → Wake A/B · R27 vs Grouped** or append `?roulette=bench&test=wake28` to the game URL. Choose one surface or **All five**, set **5 seconds** or **10 seconds** per run and select **Run benchmark**. Keep the tab visible at one size. Open **Scaling** to see matched results. Export **Summary CSV** and **Frames CSV** to inspect individual runs and spikes.

Each surface runs R27, Grouped, Grouped, then R27. Each leg has 4.5 seconds of warm-up, followed by chase, side and in-wake views on a fixed schedule. A 5-second sweep takes 38 seconds of simulation per surface plus setup and readback. The clock follows simulation time, so wall time can vary. The comparison changes only wake transport and drawing. It uses this build's track, cars, physics and vegetation throughout.

The table compares GPU times only for ticks present in all four runs, with matching camera, pose and release histories. Negative deltas favour Grouped. A dash means no measurement. Without timestamp queries you still get CPU cost, frame pacing and field counts. To use the previous wake in normal play, add `?wake28=r27`. The Lite renderer retains its existing effects.

[Validation and test commands](RESULTS.md) · [Archived R15 standalone](Pikes-Peak-Residen3d-R15.html)

### R15 surface and kit changes

For a quick preview, leave the room blank and choose **Watch race**. Look for the edge of the new road moving past other cars. The front starts at the driver who triggered it, stays put during camera cuts and spreads across the verge and trees. Snow brings a burst of powder, then flakes and frost. In free drive try **Ctrl** for the road base and **Y** for its cover. Photo studio comparisons still show each selected surface fully settled.

Drive close to the shoulder for the clearest view of loose stones casting small shadows. On mud, compare the tread in the exposed banks with the smooth, opaque water filling the low spots. On ice, look for differences between polished tracks and rough frost.

A kit pickup strips the previous paint from nose to tail. The fragments follow the bent panels before scattering into embers. Recovery and a fresh starting grid skip the effect. The race still applies handling, grip and suspension together on the original simulation tick. The visual wave can reach a distant car after its grip changes. Lite keeps its simpler presentation. Use WebGPU to see the new effects.

### R14 collision changes

[Compare three tree impacts at 120 km/h](Research/Virek-Impacts-R14.png). A left or right hit now folds the struck rail first. A square hit still loads both. The bumper, bonnet and boot can stay attached at one side until a later strike pulls the remaining mounts free. A wheel can lose drive while it is still attached.

If you lose one wheel, ease off the brakes and give yourself space to steer. A remaining tyre must carry load to provide grip. Try the green service strip on the right. See the [impact and recovery tests](RESULTS.md#impact-localisation) for the two three-wheel approaches.

### Race with friends

Put the single **Pikes-Peak-Residen3d.html** file on HTTPS. Everyone opens **Crash Roulette**, types the same room name and chooses **Race** or **Watch race**. A driver joining mid-heat takes over a bot, including its current speed, tyres, damage and held switch. A full grid puts the next arrival in the audience until a seat opens. There are seven cars and up to eight connected browsers with the default settings. The other **Multiplayer** menu entry still leads to free drive.

Anyone with the name can enter. Use a distinctive room name and share it privately. The existing WebRTC discovery and STUN settings apply to named rooms. Each peer can see other peers’ network addresses. Same-browser tabs can use BroadcastChannel. Cross-device play depends on broker availability and network routing. See [peerlink.md](peerlink.md) for configuration. Keep the room owner's tab visible because browsers may suspend hidden tabs. A clean disconnect transfers ownership to the next peer.

The oldest connected browser advances the whole field at 120 physics ticks per second. It shares car poses at 30 Hz and samples remote commands at up to 60 Hz with immediate edges. Missing commands hold briefly, then the car brakes. The owner resolves contacts, pickups, track pressure, repairs, finishing order and AI. Peers extrapolate briefly and smooth corrections. Dropped packets do not rewind the simulation. Peers receive compressed structural shapes and missing-part masks. Loose fragments follow local animation and can differ between screens.

### Winning a heat

Eight pairs of pickups sit on the road. Each colour means the same condition on both shapes. Watch the left and right previews as you approach.

| Colour | Diamond changes the road | Hexagon changes your Virek |
| --- | --- | --- |
| Red | Dry tarmac | 5.0 V8, Race box, semi-slicks |
| Amber | Loose gravel | 2.0 turbo four, Rally box, gravel tyres |
| Blue | Rain on tarmac | 3.0 turbo six, Sport box, wet tyres |
| Lime | Mud on gravel | 6.2 supercharged V8, Rally box, mud tyres |
| White | Deep snow on tarmac | 3.2 six, Rally box, chains |
| Violet | Ice on tarmac | 2.0 turbo four, Sport box, studs |

Open **Kit matchups** in the race panel to compare all 36 combinations. Read across a row to choose a road for your car or down a column to choose a car for the road. A star means Best, a dot means Usable and a minus means Poor. When a switch is pending, the hexagon hint rates the car for the incoming road. Try banking mud while driving the crawler, then deploy it just before the pack reaches an uphill section.

Look for the red race splitter and high wing, amber rally lamp pods and mud flaps, blue wet kit with a ducktail, lime crawler with exposed guards and no wing, white chain kit with orange trim, or violet stud kit with a compact wing. Numbers stay with the entry through kit changes. The full paint and bolt-on kit details use WebGPU. Lite simplifies paint and uses colour-tinted distant cars. The six-way race balance applies to Crash Roulette. Free drive keeps its regular car and fitment.

A diamond fills one slot. Deploy it deliberately. Everyone gets 1.5 seconds to react before the switch takes effect. A switch lasts eight seconds unless superseded. The room accepts a new switch five seconds after the previous one was armed. A hexagon installs a complete package immediately, including suspension and ride height. Momentum and damage carry through the swap. The weather controls from free drive are locked for the race.

The two green service lanes are on the right at 1,048–1,116 m and 1,755–1,812 m. Aim for 60 km/h or slower to give the crew time. Full repair needs three seconds in the strip. Keep moving forward above 1 m/s with at least one tyre on the road. A partial pass retains completed work. The repair restores wheel function, winds back saved deformation states and clears the glass last. A fresh hit starts a new repair job. Recovery moves you at least 16 m back on the sprint, costs 1.2 seconds and clears your held switch. A tow can fit a rolling spare while keeping collision damage.

| Action | Keyboard | Standard gamepad |
| --- | --- | --- |
| Deploy stored road switch | B | D-pad left or top face |
| Recover | R | Right face |
| Next driving view | C | D-pad right |
| Watch the previous or next driver | [ or ] | D-pad left or right |
| Choose the next shot | C | Top face |
| Resume automatic direction | A | Bottom face |
| Toggle spectator overlays | H | Back / View |
| Pause locally or open the online leave menu | Esc | Start |

### Camera controls for Watch race

The director follows battles, overtakes, sector records, repairs, impacts and finishes. Start in Watch race for automatic coverage. Use **Esc** for the camera and driver selectors. Choosing a camera pins the current driver. **[** and **]** select another driver. Press **A** to give both decisions back to the director.

| Key | View | Key | View |
| --- | --- | --- | --- |
| 1 | Helicopter | 6 | Lead car |
| 2 | Drone chase | 7 | Service |
| 3 | Roadside wide, fixed view | 8 or O | Orbit, drag to aim |
| 4 | Roadside pan, fixed position | 9 | Wheel |
| 5 | Duel | 0 | Reverse |

**C** cycles all twelve views, including Impact and Overhead. Scroll to frame any lens. The field of view stays fixed through the take and remembers your adjustment for that camera. Double-click or press **Backspace** to reset that lens. Only Orbit accepts a drag in Watch race. H toggles the timing display.

[Studio renders of all six kits](Research/Virek-R13.png) show the game meshes and paint from three angles under studio lighting. See the [original concept art and broadcast references](Research/R12.md) and [studio rendering instructions](Tests/KitPreview/README.md).

### Contact

Cars can collide with other racers, including a finisher still rolling beyond the line. The recorded finish time stays locked. The room owner resolves the hit once and sends damage to the field. Hitting an exposed rail end squarely pushes the head along the beam and folds the steel away. An offset brush can still leave room for a save.

Rivals have a positional engine mix with distance filtering, stereo placement and pitch change on a pass. A cut resets the distance history to avoid an artificial pitch spike. The featured car retains its normal engine and gearbox sound.

### Driver notes

Vesna goes hunting for gravel before turn-in. Theo takes his chances on clean asphalt. Aya watches for a pack of slicks before making it rain. Rafe remembers who hit him and can sacrifice a position to get even. Liv gives a slide room and attacks the exit. Bo wants to get home to finish a kart with the kids and will pit early. Nina saves ice for a vulnerable leader. Their driving decisions use the same car contacts and available grip as a player.

### Mountain weather

The Mlaska 19 pass brings crosswind and flutter to snow and sleet, two scales of rain impacts, tree reflections in wet road film, wet stone highlights, wind shared across vegetation distances, cabin rain and contact-dependent wheel spray. The precipitation uses the existing single draw. The track markers use one additional depth-tested draw when visible on WebGPU. The Lite renderer projects the same geometry through its software camera.

Run `node Tests/roulette.cjs` with Node 24 from this folder for the mode tests. Use `node Tests/roulette-cues.cjs` for a scripted mid-pack battle and a faster sector. Run `node Tests/run.cjs --studio` for the main regression and photo studio checks. The [test record](RESULTS.md) describes what was measured.

## Drive the turbo four on gravel

Open **Esc → Car setup** and select **2.0 L inline-four · Turbo** and **Rally**. Use **Ctrl** to change road type. For a repeatable start, append `?s=688&gravel&box=rally&engine=i4t` to the hosted game URL. The default remains the 3.0 L turbo six on Sport. The browser remembers selections when storage is available. A valid URL selection takes precedence at launch.

Try a rolling start at **38 km/h** in second. Lift long enough for the boost gauge to fall, then go to full throttle. Try it again in third. In second the engine starts around 3,560 rpm, close to peak torque. In third it starts around 2,610 rpm and takes longer to build pressure. A short upshift retains more pressure than a sustained lift.

### Engines

**J** or **D-pad up** swaps the engine while driving. Each change replaces the torque curve, throttle response, coast drag, inertia, idle, rev limit and sound. The car keeps its motion, clears stored boost and chooses a taller gear if necessary to avoid over-revving. On the setup graph the white dot marks peak torque and the dashed red line marks the limiter. Engine torque and boost appear in telemetry. The driving HUD shows boost in bar when applicable.

| Clip start | Engine | Peak Nm | Peak kW | Idle rpm | Limit rpm | Max boost | URL |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | --- |
| 0 s | 2.0 L I4 | 245 at 6,200 | 182 | 980 | 8,050 | — | `?engine=i4` |
| 8 s | 2.0 L I4 turbo | 425 at 3,700 | 248 | 1,040 | 7,400 | 1.45 bar | `?engine=i4t` |
| 16 s | 3.2 L I6 | 354 at 5,100 | 232 | 870 | 7,750 | — | `?engine=i6` |
| 24 s | 3.0 L I6 turbo | 535 at 3,800 | 322 | 950 | 7,140 | 1.18 bar | `?engine=i6t` |
| 32 s | 5.0 L V8 | 565 at 4,600 | 346 | 840 | 7,500 | — | `?engine=v8` |
| 40 s | 4.4 L V8 turbo | 760 at 3,650 | 416 | 810 | 6,850 | 1.10 bar | `?engine=v8t` |
| 48 s | 6.2 L V8 supercharged | 740 at 4,400 | 429 | 890 | 6,650 | 0.84 bar | `?engine=v8sc` |

These are fictional tunes for the same 1,300 kg chassis. Output figures are crank values at sustained full throttle. The contact solver determines how much drive reaches the road. Loose gravel can favour short gears at low engine speed, then cap the benefit as the tyres spin.

Compare [Rally on gravel](Tests/Pikes-Peak-Rally.wav) with [Sport on tarmac](Tests/Pikes-Peak-Engines.wav). Each eight-second segment includes two seconds at idle followed by an independent drive, with the transmission sound muted. The turbo four starts eight seconds into either file. The simulation and sound share RPM, throttle demand, boost, torque and shift state.

### Gearbox

Use the same road and car to compare ratios, then toggle **Gearbox sound** to isolate the mechanical layer. This switch leaves the ratios, engine sound and tyre noise alone. Both manual and automatic driving use the chosen box. Changing road surface keeps the box.

| [Listen](Tests/Pikes-Peak-Gearboxes.wav) | Box | Sound | Shift | 1st | 2nd | 3rd | 4th | 5th | 6th |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 s | City | Silent transmission | 215 ms | 71 | 115 | 155 | 187 | 212 | 234 |
| 8 s | Sport | Subdued gear mesh | 118 ms | 65 | 108 | 148 | 187 | 227 | 266 |
| 16 s | Race | Higher mesh frequency, fast shifts | 68 ms | 83 | 130 | 169 | 209 | 248 | 288 |
| 24 s | Rally | Prominent final drive and shift clack | 82 ms | 50 | 79 | 108 | 137 | 162 | 187 |

The six columns give rounded km/h at the turbo six’s 7,140 rpm limit on 338 mm tyres. The menu updates the speeds for the selected rev limit. Actual rolling radius also changes them. Grip, incline and available power determine whether you can reach the limit.

Each box has its own ratios, reverse, shift interruption and automatic shift points. City shifts earlier under light throttle. Shorter gears multiply drive force and change engine braking. Rally can run out of traction earlier on a loose surface. Race needs more speed to pull its taller first gear. Use `?box=city`, `?box=sport`, `?box=race` or `?box=rally` to start directly.

### Browser audio

The build measures 36 firing intervals from the CC0 engine recording by domasx2. At runtime a single crank clock drives the recorded pulse shapes, small changes in timing and strength, intake events and pressure returns in the exhaust. These are seven acoustic interpretations of one donor. Each has its own firing order or induction details. Turbo speed follows demand and vents on a lift. Supercharger pitch follows the crank.

The browser uses a local AudioWorklet where available and buffered audio elsewhere. The HTML contains all required sound data. The WAVs are optional comparisons. Use the same release on the timed host and clients so that each driver’s gearing is applied on the correct input tick. See [test results](RESULTS.md).

## Dry rubber, gravel and the upper road

Try `?s=1568&tarmac` in dry conditions. Brake hard from about 100 km/h, or load the outside tyres in a turn until they scrub. Use **O** to inspect the line. A rolling tyre leaves little or no rubber. A hard slide transfers more, and another pass darkens the same line. Use **Fresh layer** in solo play to clear the active surface. Switch to gravel with **Ctrl** and repeat to see compressed fines and stone along the lips.

| Where to look | What to check |
| --- | --- |
| `?s=8320&gravel` | Dark reclaimed material around 8.34 km |
| `?s=19416&tarmac` | The suspension working over the approach to Cog Cut |
| `?s=19536&tarmac` | A resurfaced lane with an older edge alongside it |
| `?s=19670&tarmac` | Transverse heaves and smaller branches cutting across the paint |

The vehicle and road renderer use a shared elevation and crossfall profile. Dry rubber changes the appearance of the road and leaves grip and height unchanged. Cracks and milling marks add surface detail. The larger undulations, gravel cuts and weather deposits affect contact. The WebGPU renderer shows the full material detail. Lite uses a simpler shaded road with rubber and the same underlying profiles. Use this version on every client for shared rubber.

The route is a reconstruction. See the [survey references and alignment checks](Research/road-evidence.md), [braking and gravel views](Tests/Visual/Pikes-Peak-Surface.png), [road wear views](Tests/Visual/Pikes-Peak-Road.png) and [test record](RESULTS.md). Both comparisons put the old shader on the left and the new one on the right.

## Mud and snow ruts

Open `?s=1568&weather=mud`, make a pass, then press **O** to inspect it. Compare the exposed road paint, darker wet patches, tread residue and clumps on the outside of the rut. Repeat with **Snow** and **Deep snow**. On **Gravel**, the tyre cuts deeper into the loose bed.

WebGPU uses the signed pressure history twice. The original height field still displaces the road. A bounded cubic filter reads the local slope to shade narrower sidewalls and loose ridges. Nearby prints follow the centre of the compacted strip. Clods interrupt the fine grooves, and a broad skid loses the print. Finer features fade as they become smaller than a pixel. These details are optical. The fine tread pattern adds no extra cells or multiplayer fields. Lite sharpens the patch and compaction masks using its existing filtered surface data. The relief and groove shader runs in WebGPU.

The earlier mud and snow update is documented in the [paired renders](Tests/Visual/Pikes-Peak-Ruts.png) and [measurements](RESULTS.md). The older build is on the left. The rows show muddy tarmac from chase distance, a close mud cut and a close snow cut.

## Summit and roadside update

For an orbit check, start near station 19,670 m. Watch individual roots while moving the camera across the verge in Race day with Enhanced lighting. The folds stay aligned to the plant. Gusts, passing vehicles and tyre pressure still affect the tips. Compare the shoulder and the bottom of a red post against the same view in the other lighting modes.

The mountain now supplies 99,041 static stone contacts. Small stones can support individual tyres. Larger rocks interact with the deformed body on the shoulder and in free terrain. The 329 movable stones keep their separate impulse and damage handling. For repeatable tests, see [RESULTS.md](RESULTS.md).

## Multiplayer free drive

Put **Pikes-Peak-Residen3d.html** on a static HTTPS site. Give everyone the same version. Each driver opens **Multiplayer**, types the same room name and presses **Enter** or **Drive**. The car starts immediately at the forest section, 688 metres from the base. Connections form while you drive. Any driver can switch conditions. Pause with **Esc** for **Copy invite**, driver names, connection status and road traffic. Open an invite and press **Drive** to confirm the prefilled name.

There is no designated host. Names ignore case, spacing at the ends and repeated internal spaces. A name identifies a shared session on the fixed Pikes Peak course. Any driver who knows it can enter. Use a distinctive name you share privately. Up to eight drivers can join a fully connected session. Each driver resolves contacts against nearby moving cars from their latest shared state. Overlapping spawns must separate before they can collide. Drivers share rubber marks and feel the displaced material in loose tracks. Crash physics against the environment run locally. Scenery damage stays on each machine. The shared road lasts while at least one connected driver stays. Your solo road is restored when you leave.

Each client simulates its own car at 120 Hz. Remote poses extrapolate briefly if updates are missing. Only the visual correction blends back. The game sends absolute pressure values from changed strips, keyed by road, weather, station and cross-track position. Two tyres at different positions in a strip both survive the merge. For simultaneous edits to a single cell, the deeper cut wins. A later wheel can compress that merged cell again. Rain tracks refill. A new peer receives nearby changes first and older strips in the background.

**Connections.** The default route uses a public test broker for encrypted WebRTC discovery. The broker sees network metadata. Browsers exchange gameplay directly with one another using WebRTC. Another tab on the same origin and profile uses BroadcastChannel. Solo play never joins a discovery room. If discovery fails, check the room status and that the site uses HTTPS. Some networks need a TURN relay, which is not bundled. See [peerlink.md](peerlink.md) for configuration and [mesh.md](mesh.md) for merge rules, timeouts and resource limits.

## Free drive controls

| Action | Keyboard | Standard gamepad |
| --- | --- | --- |
| Cycle dry, rain, sleet, snow, mud, deep snow, ice | Y | D-pad left |
| Change tarmac or gravel | Ctrl | Y / top face |
| Change camera | C | D-pad right |
| Look back | Hold X | Hold X / left face |
| Change engine | J | D-pad up |
| Turn around in solo play | U | D-pad down |
| Pause | Esc | Start |
| Open course map in solo play | F | Back |

A held D-pad direction only advances once. On the course map, D-pad left and right still move 100 metres. **Ctrl** changes only the road. **Y** changes only the covering. Seven Y presses return you to the starting covering on the same road. From mud, three Y presses take you through deep snow and ice to dry. The gamepad equivalents are the top face button for the road and D-pad left for the covering.

## Mud on the two roads

Append `?weather=mud` to the game URL for muddy tarmac or `?gravel&weather=mud` for muddy gravel. In Free Drive, choose **Base road** and **Covering** independently. You can also compare them in Photo Studio and the benchmark.

On tarmac the tyre sweeps a dense film across a hard bed. The thickest patches hold water. The tyre pushes sediment into ridges, and the direction of a slide shifts which side collects more of it. Repeated passes uncover road paint and improve grip while leaving a thin smear. Gravel allows deeper cuts and has more rolling resistance. Both use the open-lug tyre in Auto.

Mud stays in place between passes. **Fresh layer** clears only the selected combination in solo play. Switching roads and back restores the original tracks. Use the same build on all peers so everyone recognises both mud layers.

## Chase and orbit

The three chase views hold their heading through a violent spin and ease back along the shorter arc once the car settles. The cockpit, bumper, hood and tyre mounts move with the vehicle.

Drag in a chase view to hold a world angle. Scroll to zoom. Banks can shorten the distance temporarily. Double-click to resume chase, or change cameras. X looks back temporarily. Photo mode can edit its own copy of the view.

## Tyre contact after a hit

For a quick check, append `?inspect&impact=contact` to the HTML address. The game loads deep snow, fits chains and applies a 37.5 kJ strike to the front-right corner. The normal solver runs for one tick before pausing. The inspection banner shows the clearance. Orbit the car, compare the original geometry with **B**, then resume to watch the weight shift.

**Esc → Telemetry → Contact map** shows the force on each corner in kN, inner, centre and outer tread coverage, and the gap in mm. A dashed wheel has no load. A cross marks a detached wheel. The contact percentage scales the tyre force limit. It stays at zero during a sidewall or rim scrape, even if that corner still supports some weight. A zero gap can occur when the rubber touches the bed but the strut carries no load.

Intact cars retain the original calibrated spring model. After a hit, seven bands across each attached wheel sample the surface beneath the displaced mount. The damaged sector rotates with the rim. A partial footprint reduces grip and narrows the track. An unsupported wheel leaves no rut, spray or smoke. The solver rechecks after movement so a tyre can touch down again as the body settles. The contact types and spring rates are game approximations. Individual chain links and rubber blocks do not have separate collision bodies. The detailed map is local to the driver. Peers continue to exchange poses, wheel loads, part flags and road changes.

## Crash inspection

Append `?inspect&impact=tear` to the HTML address for a paused impact at Elk Park. The car starts at 165.6 km/h and the normal solver advances 58 ticks. Drag to orbit, scroll to zoom and switch between the outer body, chassis and cabin. **Original** switches to the undamaged car at the same pose. The comparison leaves the damage intact. Try `?inspect=chassis&impact=tear` for the exposed frame or `?inspect&impact=roll` for a roof strike.

Light impacts leave local dents. Larger impacts load each of the four rail ends independently, twist the floor and strain the welds. Joints can open in tension or shear. Covers, doors, wings, bonnet and boot can move at their fasteners and separate. Damage at a wheel changes its toe, camber, drive and steering response. Losing a wheel removes its load, braking and traction. A setup change cannot restore a wheel. Recovery repairs the car and clears loose pieces.

The car leaves the road coordinate system during a fall. World terrain supports the shell on either side of a switchback. Telemetry during a crash shows full speed, vertical velocity and spin. The driving speedometer continues to show speed across the ground.

These are game-tuned thresholds. The main rigid body keeps its reference mass and inertia. Detached pieces inherit motion and collide with terrain independently. They do not hit cars or each other. Peers exchange the missing-part flags in their existing pose packets. Loose debris trajectories are local.

## Tyres and suspension

Use **Drive** while paused or open **Car Setup**. Both **Auto** boxes start checked. Clear either one to hold that component across surface changes. Choose an alternative in the list. Rechecking Auto restores the current surface preset. Individual preferences persist in local browser storage when available.

Tyres change tread, pressure, diameter and grip. Suspension changes spring rates, damping, roll bars and ride height. With mismatched parts the display combines the suspension trim with the difference in rolling radius. The road still governs the available grip. Mismatched grip percentages in Source/mp/manual.js are gameplay estimates. Use matching builds for all drivers to see their manual selections.

### Automatic fitment

| Road | Tyre | Width / rim | Ride trim | Drive / brake / lateral μ |
| --- | --- | ---: | ---: | ---: |
| Dry tarmac | Semi-slick | 265 mm / 19 in | −26 mm | 1.20 / 1.22 / 1.10 |
| Rain on tarmac | Grooved wet | 245 mm / 18 in | −12 mm | 0.88 / 0.90 / 0.86 |
| Dry gravel | Rally | 220 mm / 15 in | +39 mm | 0.86 / 0.81 / 0.78 |
| Rain on gravel | Rally | 220 mm / 15 in | +39 mm | 0.63 / 0.61 / 0.56 |
| Sleet | Studs, slush response | 202 mm / 15 in | +28 mm | 0.30 / 0.27 / 0.28 |
| Snow | Winter | 205 mm / 16 in | +47 mm | 0.36 / 0.37 / 0.38 |
| Deep snow | Diamond chains | 225 mm / 16 in | +76 mm | 0.47 / 0.42 / 0.34 |
| Ice | Studs, ice response | 202 mm / 15 in | +12 mm | 0.22 / 0.23 / 0.21 |
| Mud on either road | Open lug | 255 mm / 16 in | +87 mm | 0.41 / 0.39 / 0.32 |

Ride trim is relative to the original car. The suspension moves toward each target while the body keeps its momentum. The model also changes wheel rates, damping, roll bars, effective gearing and footprint. A damaged wheel keeps its pressure loss. Use Settings and Telemetry to check the fitment. The WebGPU tyre shader shares geometry between the car, its shadow and opponents. Chain and stud details use relief shading. Lite has simpler art.

The coefficients are design estimates for the Virek. Published tests used different cars, tyres and ground. [Dry and wet](Research/wet-dry.md), [gravel and mud](Research/gravel-mud.md) and [winter](Research/snow-ice.md) link the source studies and separate their measurements from game tuning. [Calibration.csv](Research/Calibration.csv) contains every legal combination and its simulation results.

## Photo studio

The loader, main menu and studio use one two-axis handle. The top row is muddy gravel and deep snow on tarmac. The bottom row is dry gravel and rain on tarmac. The initial screen uses four 2048 × 1152 stills from the game's Lite renderer. At the menu, the selected renderer draws all four surfaces at one frozen pose. Moving the handle changes the crop. Double-click or press Enter to centre it. Arrow keys move 1%, Shift moves 10%.

Press **O** to open the studio at the current pose in solo play. Choose one of 14 base and covering combinations, two columns, four quadrants, an unrestricted mix, or an original versus edited grade. Drag away from the handle to orbit. Scroll for field of view. **H** hides the controls. **Save PNG** leaves out the labels and guides.

## Optional timed racing

Use this separate mode for a starting grid, shared car impacts, authoritative results and stage restarts. Extract the archive and run `node server.cjs` with Node.js 22 or newer. On Windows use **Start-Windows.cmd**. Open [the local race menu](http://127.0.0.1:8787/?race), then Multiplayer. Use **Create room** and **Copy invite**. For a local worker and two windows use `?local`. The default URL always opens the peer build.

The optional server binds to loopback. For a trusted LAN use `node server.cjs --lan` with the same LAN address on each PC and append `?race`. For HTTPS configure TLS_KEY and TLS_CERT or use a reverse proxy and set PUBLIC_ORIGIN to the browser origin. Forward /race upgrades. This server is a private test tool. Restrict access to your group.

## Build and verify

The standalone HTML already contains the game assets and audio. The extra files are for development and optional timed races. From the extracted folder run `node Tests/run.cjs --studio` using Node 24. Use `--full` for the extra renderer, server and cadence tests. No external service is contacted by the default test suite.

For extended descents use `node Tests/descent-test.cjs Pikes-Peak-Residen3d.html`. Set the SECONDS_TEST environment variable to 150 to match the long run. A separate synthetic launch begins at 601 km/h and runs for 15 seconds. With Python and wgpu installed, run `python3 Tests/Renderer/panels-gpu.py Pikes-Peak-Residen3d.html` to dispatch the panel kernel on a local compute adapter.

With Python 3 and Node 24 on PATH, run `python3 mp/assemble.py` from the Source directory to rebuild the HTML using the included Surface 06 base, patches and encoded loading plates. It writes both HTML editions into mp. Copy both to the kit root to run the tests. Use `node Tests/roulette-start.cjs` for launch checks. To regenerate the plates, install @napi-rs/canvas and sharp, run `node mp/plates.cjs mp/Pikes-Peak-Residen3d.html` in Source and rebuild. See [RESULTS.md](RESULTS.md) for test scope.


## Checking terrain changes

Assembly reads the random generator state just after tree placement. Keep the seed extraction and terrain patches together. The renderer fits the static collision data while emitting each object. Lite and the authoritative server skip the terrain mesh buffers and retain the same placements. The HTML includes everything required for driving.

Run these from the extracted kit. The worker parity test builds one entire terrain in memory, so allow about 1 GB free in addition to the Node process. The grass test needs Python with wgpu and NumPy and a compute adapter.

```sh
node Tests/rocks-test.cjs Pikes-Peak-Residen3d.html
node Tests/rock-worker.cjs Pikes-Peak-Residen3d.html
node Tests/verge-test.cjs Pikes-Peak-Residen3d.html
node Tests/projection-test.cjs Pikes-Peak-Residen3d.html
python3 Tests/Renderer/meadow-gpu.py Pikes-Peak-Residen3d.html
```


## Repeat the surface checks

Use a trusted game build, Node, Python 3, wgpu-py, NumPy, Pillow and ImageMagick. Run from the kit directory with a working WebGPU adapter. For the headless GL fixture on Linux, set `WGPU_BACKEND_TYPE=OpenGL` and `EGL_PLATFORM=surfaceless`. The viewer writes to a new `RutViews` directory. It leaves an existing directory untouched. Omit the last argument of the viewer command to render only the current game.

```sh
python3 Tests/Renderer/cover-gpu.py Pikes-Peak-Residen3d.html
python3 Tests/Renderer/mudshade-gpu.py Pikes-Peak-Residen3d.html
python3 Tests/Renderer/rut-view.py Pikes-Peak-Residen3d.html /path/to/previous.html
python3 Tests/Renderer/rut-edge.py RutViews/*-top-*.png
```

To check the included measurements without rendering again, run `python3 Tests/Renderer/rut-edge.py Tests/Visual/*-top-*.png` in a shell that expands wildcards.
