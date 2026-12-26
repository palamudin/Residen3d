# Camp Mlaska 18 · Hvar

**Current release:** [Camp Mlaska 31 · standalone source and run instructions](standalone/). This page documents the previous streamed edition; its launcher remains unchanged.

Select the icon beside **Camp Mlaska** to choose one of nine weather and light presets. The solar hour slider in the picker stays in sync with Settings. The icon responds to manual changes and the sun's position.

**Drone · 7** replaces Overhead. Drag to orbit, right-drag or Shift-drag to pan, and scroll to approach the point of interest. Double-click a new patch of ground or sea to center it. Press **Z** for a vertical inspection and **Home** to reset. WASD moves across the scene, Q/E lowers or raises the eye, and Alt + wheel adjusts the lens. Touch controls include two-finger pan, pinch and double-tap. Focus uses terrain and mean water level, so the camera stays steady while waves pass. It does not lock onto moving boats or vegetation.

**Open water.** Press **N** for a low view across the crests or **O** to inspect the foam from above. [Read the geometry, film tests and research notes](qa/OPEN-WATER.md).

![A breaker over the shingle in the Counterflow camera](qa/views/Breaker.jpg)

Run **[Start-Mlaska.cmd](Start-Mlaska.cmd)** on Windows or `node serve.cjs` in this directory. Open the loopback address printed in the terminal in a desktop WebGPU browser. The repository copy streams [index.html](index.html) and fifteen compressed assets from the local [bank](bank/). No internet connection or npm install is needed. For static hosting, serve the HTML and bank together over HTTPS and preserve the binary files as raw bytes.

**Single-file edition.** Run `node serve.cjs --pack` or use the second URL printed by the launcher to save **Camp-Mlaska-18.html**. Open that file directly in a WebGPU browser. It includes the scene and all 14 sound clips. The repository index expects a server.

## Inspect the breaking front

Choose **Broken cumulus** and press **P** to face the wash. Use **M** to select **Slow motion**. Watch a clear lip turn over, then follow the burst of bubbles as it spreads up the face. Press **L** to see the slower part of the film thin out in the return current. [Trace a swell from the bay to the shingle](qa/SWELL-18.md).

## Check the wash and moving gravel

Press **2** and turn right towards the caravans to follow the rush around the bend. **P** shows the breaking front head on. Use **0** to watch individual stones roll and settle. Switch between **Moonlit bay** and **Passing squall** and allow the next waves to arrive. Use **K** to follow the current splitting at an exposed rock. [See the shoreline comparison, research and four-hour gravel test](qa/SWASH-16.md).

## Check motion at the moorings

Press **Y**, select **Moonlit bay** and watch the lit cabin on the right. Keep the camera still, then pan the hull through each edge. Repeat in **Live** and **Ray**. The reflected lights should break up with the water while the hull pitches. Pause with **Space** and pan again to separate viewpoint changes from motion.

Press **M** to compare **Motion / mirror Hz** with FPS. These count changes of animation time and above-water mirror draws per second. A pause stops motion. A dive removes the mirror. **Simulation speed** measures elapsed simulated time per wall second, so a smooth slow run can be distinguished from physical speed. **Measure 20 s** saves a [pacing audit](qa/FRAME-PACING.md) in the timing JSON.

## Watch the curl and the returning film

Press **U** to look into the curl. Press **M** and choose **Slow motion** under Water speed. With Broken cumulus, the first face rises at about 3.4 s of simulated time. Press **Space** to freeze it. The closely spaced bubbles should stay small on the upright side. Use **L** to follow the foam in the wash, then **K** to see long strands draw apart in the wake as the current reverses. Air capture controls entrainment. Use Wet froth and Drained lattice in Foam view to isolate each phase.

[Read the model and its physical limits](qa/SHORE-FILM.md) · [Check adaptive subdivision](qa/curl.json) · [Compare the water and film motion](qa/strain.json)

## Watch the first impact

Press **P** to look down the beach at the advancing edge. In **M** → **Water speed**, choose **Slow motion** (0.2×). Leave **Broken cumulus** selected. Follow the curling lip into the returning water, then watch the thin wash hit the shingle. **Space** freezes the wave. Switch **Foam view** between **Wet froth** and **Drained lattice** to separate new bubbles from the older film. Change to **Passing squall** and give the next train time to arrive.

The [first-contact checks](qa/NOTES.md#foam-at-first-contact) compare builds 10 and 11 at the same inlet settings. Use **Measure 20 s** on the target GPU for frame times.

## Check the water and grass

- Press **J** for Tufts. Select **Broken cumulus** and pause with **Space**. In Settings, switch **Inspect occlusion** on to see the filtered visibility. Switch it off and compare the default with **Occlusion → Off**. Root contact and canopy shade should remain in both views. Resume and follow a broad leaf through a gust.
- Press **6**, choose **Moonlit bay** and turn toward the moored boats. Pan a dark headland through either edge. Its reflection should continue to the edge, even with the cabin lights visible.
- Press **9** with **Clear Adriatic**, then pause with **Space**. Hold **Ctrl** and move between the rocks. Watch the shafts cross the seabed. The eye moves through the light while the waves stay frozen.
- Press **3** under **Broken cumulus**. Look along the boundary between the canopy shadow and the sunlit tufts. Press **G** to compare the soil around the roots with the exposed trail.

## Check the trees in wind

Press **I** for Windward and choose **Golden hour**. Leave the camera still. Raise Wind to 6.8 m/s and then to 13 m/s. Watch the lower half of a sunlit crown where it overlaps a darker tree. The tips should move without the whole crown changing brightness. The [fixed-camera tests](qa/NOTES.md#fixed-camera-canopy) compare this build with 07.

## Follow a breaker

Press **6** for the incoming curl and select **Passing squall**. Use **K** to follow the split and rejoining flow at a single rock. Give the train several seconds to reach the beach. Press **L** to look down on the surface over the moving bed. In Settings, choose Slow motion and compare Natural, Suspended air, Wet froth and Drained lattice under **Foam view**. Space freezes the same instant for each comparison. On the next crash, set **Air capture** to zero and let the water keep moving. Watch the wet film thin into a network of open cells. Set capture back to 1× to restore the source.

| Fresh froth at 3.57 s | Draining foam at 4.20 s |
|---|---|
| ![Froth over a compressed front](qa/views/Froth.jpg) | ![Thinning film around holes, with the shingle visible beneath](qa/views/Lattice.jpg) |

Both captures are from the same camera under Broken cumulus. The inlet readout shows current and target wave multipliers. **Shore waves** scales the approaching swell and the incoming flow together. **Wind** and **Rain** affect the bay independently. The default film half-life is 3.5 seconds. A second crest can submerge the remaining foam. Air / wet / dry reports equivalent litres of suspended gas, wet foam gas and draining surface gas over the numerical strip. Gas volumes are model outputs, independent of the water-volume check.

| K · Rock wake | I · Windward |
|---|---|
| ![A draining film over the anchor stone at 5.40 seconds](qa/views/Wake.jpg) | ![Tree crowns across the bay](qa/views/Windward.jpg) |

## First visit

Try these views with the display scale set to Native. The bar shows the seven original slots in a single row. The remaining inspection views are keyboard shortcuts.

| Key | Detail | Inspection |
|---|---|---|
| N | Surface | Inspect nearby crests at 6.8 m/s, then raise the wind to 13 m/s. |
| O | Drift | Look down at the same patch. Watch fresh foam separate into thin strands. |
| Y | Moorings | Compare the cabin lights and moving hulls against their reflections. |
| K | Rock wake | Follow the same stone through the rush, slack water and reversal. Look for a split at its upstream edge and threads in its lee. |
| U | Curl | Inspect the falling sheet and scale of its bubbles. |
| P | Impact | Watch the tip of the incoming wash. Spray should break away at the moving edge. |
| J | Tufts | Inspect curved blades, root contacts and light through nearby leaves. |
| I | Windward | Look across the bay. Move Wind from zero to 13 m/s and give the trees a few seconds to respond. |
| L | Foam | Follow a crest through churn, froth and the draining lattice. |
| R | Quay | Choose Clear Adriatic. Press Space, then move forward and back past the pale rocks. Compare the mineral veins with the silhouettes. |
| G | Footfalls | Look across the pressed trail. Lower the sun to see the heel bowls and displaced rims. |
| B | Bark | Check the fork, inner shadow and bark plates while the tree sways. |
| 3 | Camp shade | Choose Broken cumulus. Follow the ground from the foreground into the shadow under the pine. |
| T | Shallows | Watch the caustics from above. Change the hour from noon to evening at the same wind speed to compare settling. |

Press **V** or click **Sound off** to enable audio. Start with **6** for the rolling wave, **0** for the moving stones, **3** for sheltered pines and **9** to dive among the rocks. Use **4** with Moonlit bay for window reflections. In Camp shade, try Dawn, Broken cumulus and Passing squall from the same position. Turn wind down to zero, then raise it slowly. The grass reacts first at small scales. Gusts move across successive trees.

| Control | Action |
|---|---|
| 1, 2, 3, 4, 5 | Velika Mlaska, Shingle, Camp shade, Breakwater, Mala Mlaska |
| 6, 7, 8, 9, 0 | Counterflow, Drone, Afterglow, Rock garden, Swash |
| Drag and wheel | Look around and change the field of view. In Drone, orbit and change distance |
| WASD, Q and E | Move horizontally, descend and rise. Lower the camera offshore to dive |
| Shift, Ctrl | Speed up, move precisely |
| V, M, H | Toggle sound, settings and the overlay |
| Space, Home, F | Pause the simulation and sound, reset the view and toggle fullscreen |

Settings give independent control of the solar hour, wind, cloud cover, haze, rain, snow, light transport, water inlet, physical time scale, volume and render scale. The nine presets seed the wetness and atmosphere. Manual sliders then change them. Time of day stays fixed while the scene plays. Snow is an artistic winter weather override for this coast.

## What drives the scene

**Shoreline.** STING Counterflow 15.1 advances 288 × 40 cells at 5 ms with CFL subdivisions. Its 11.52 × 15 m numerical domain maps to 24 m of curved beach. Returning flow, depth, gas generation and crest clocks vary through the train. The open bay uses five finite-depth FFT bands at 600, 85, 12, 2.1 and 0.37 m. Five further layers carry filtered surface elevation, horizontal displacements and convergence, including two close-range reconstructions. The ten layers share two FFT dispatches. Independent rotations, slowly varying phases, moving gusts and energy-normalized weights break up the common axes. The geometry, slope, mooring and light lookups share these waves. A directional long swell travels through the approach to the main beach, superimposed on the wind waves. The same phase and elevation supply the incoming shallow-water characteristic. The outgoing characteristic comes from the local water column. The local inlet eases toward the weather target over a 1.3 s time constant without restarting the solver. There is no whole-bay mass exchange with the local strip.

**Sea states.** Four phase-aligned JONSWAP spectra at 1.1, 6.8, 13 and 20 m/s share the random modes. The FFT reads the two neighbouring coefficient sets for the current wind. It still needs two compute dispatches. The cove response and directional gust strengths are calibrated for the scene. Rain excites the two shortest bands and adds local expanding ring impacts. Wind raises the long swell and increases crest convergence and whitecaps. The 200 Hz beach receives the incoming swell through a bounded weather gain. Rain contributes at most 0.075 to the inlet multiplier. The model has no measured storm history or live weather feed.

| Weather | Offshore wave height estimate | First inlet crest | Nearshore RMS elevation |
|---|---:|---:|---:|
| Golden hour | 0.097 m | 0.157 m | 0.041 m |
| Broken cumulus | 0.196 m | 0.252 m | 0.061 m |
| Passing squall | 0.552 m | 0.388 m | 0.096 m |

The offshore statistic is four standard deviations of surface elevation at 4.5 m uniform depth, sampled at 8,192 positions on three ticks. The inlet is measured above still water at the first interior cell over the first five seconds, sampled at 10 Hz. Nearshore RMS spans the 0.5–1.5 m strip seaward of the still shoreline over a 12 s run. These are separate diagnostics. See [offshore probes](qa/storm.json) and [twelve shoreline cases](qa/sea-state-18.json).

**Aeration, froth and film.** The beach adapts [Water 04](../aeration/water/) to a depth-averaged strip. Fine and coarse gas, wet foam and drained film cross each face with the same signed flux used by the liquid. A closing lip starts local air capture. Clear wash without a break can run up the gravel without producing new foam. Gas that leaves the moving roller joins the liquid as wet foam and two submerged bubble sizes. Rise and drainage transfer gas between populations. The reference rise speeds are 0.045 and 0.205 m/s. Retreating water vents any unsupported gas. These tracers have no feedback into momentum. Within the central 96 m offshore map, rising wave compression and crest curvature feed an advected fresh and draining film. Distant caps use an instantaneous response. These effects are independent of the beach gas budget.

**First contact.** Pressure locates the incoming rise. The return current deepens the trough, slows the crest and changes its throw. Each section of the cove has one connected overturn. Air capture begins as the descending tip closes on the receiving surface. The part still in flight cannot lift an older wet film out of the backwash. The new froth starts at the landing, climbs the face and sheds bubbles into the returning current. A 5 ms onset stamp keeps the later packet from announcing a strike before it happens.

The solver retains 4 cm cross-shore cells and 40 lanes. A fixed set of 513 profile samples per row keeps the folded surface in register across publications. The worker publishes a 16,640-byte swell chart with every packet. The presentation sampler advances this chart with the same two packets as the rolling face. A bounded loss term drains shallow water into the exposed beach. The renderer subdivides the front and body at each publication. Strong curvature, vertical faces, changes in velocity and impact raise the sampling rate. Panels use 15 cm spacing along the beach at rest, 5 cm on deformed water and 2.5 cm at active edges. Shared boundary samples prevent cracks across density changes. Each end reuses 4.2 m of periodic samples to blend into the bay. Each interval in the rolled profile can split into two or four. Adjacent patches use shared knots and a slope-limited cubic reconstruction. The underlying 288 × 40 finite-volume grid is unchanged. Four contact records and two onset ticks per lane add 4,160 bytes per publication alongside the recycled packet. The spray follows these contacts and the beach curvature. At the five anchor rocks, exposed sectors redirect it up and sideways. Each jet stretches into five sections, thins and breaks apart under gravity and drag. Significant re-entry through a wet surface produces one smaller fan of droplets. Spray is visual and carries no liquid mass away from the solver. Air capture controls gas production independently of spray.

**One film on contact.** Up to 3,072 moving nodes describe the material inside the film. A node records a local reference position, rotation, stretch and bubble seed. It has no opacity or gas of its own. At every publication the worker groups intersecting node footprints into connected shapes. A chain of contacts joins a whole region. The next publication can split it wherever the connecting material has gone. The **Foam shapes / nodes** counter shows connected support regions and the number of internal nodes. A region can contain many holes or isolated visible strands as its gas drains.

**A moving lattice.** The surface follows the signed two-dimensional velocity with a midpoint step at 200 Hz. Every 20 ms each node updates its inverse deformation matrix from the local velocity gradient. Compression packs the foam and extension draws it out. A bounded flow correction around five exposed stones bends trajectories and creates paired wakes. That correction handles detail below the grid scale. The depth solver also removes inward normal momentum over the intercepted width of the five outcrops. It leaves the tangential current free to pass.

**Metric detail.** Distances follow the rolled profile in metres, including the overhang. A bounded local correction keeps the arc added by a distant crest from pulling the texture under the observer. The large-scale film can spread, compress, twist and lose bridges. Bubbles use the rotation of the material transformation with its scale removed. The neutral caps are an optical approximation. An individual foam cell has no rainbow or clock-driven lifetime.

The shader reconstructs a shared outline from the union of the footprints. Inside, a normalized, compact weighting combines signed film thickness, pore shape and cap slopes. The variation in thickness rounds the join. The shader opens holes, resolves bubble borders and shades the resulting surface once. A duplicate footprint adds no white or gas. The shared field retains internal variation instead of rounding two lobes into a single disc. The [Matter Lab cells](../aeration/src/cells.wgsl) supply bubble distances and sheen. The bubble outlines are optical reconstructions. Only the underlying air populations and the moving material nodes retain state.

A 96 × 56 grid of 25 cm bins indexes up to 16 local contributors per bin for shading. A 17th ID redirects the last slot into one of 256 spill blocks with capacity for 16 IDs. The resulting 31 contributors share the same mask. The worker ranks contributions across the rectangle if either limit is exceeded. Connectivity uses a separate uncapped neighbourhood search. The vertex data carries the gas thicknesses, decoded before interpolation. The nodes and bins add 425,984 bytes to the recycled packet, bringing it to 2,060,832 bytes. Features below pixel scale fade into mean coverage. See [connected shapes](qa/foam-union.json), [optical joins](qa/film-union.json) and [motion tests](qa/foam-motion.json).

**Rollover Rig View.** The five files under vendor/rollover have .wasm names and packed data headers. ROK1 and SND1 supply the original worn rock and carved mineral bed. FOM1 supplies film survival, height, sky exposure and gradients. FRT1 uses signed residuals, escape values and a two-axis prefix reconstruction. The compatible asset bank retains 16 height and visibility slices. Active breakers use one fixed cross-section for local slope and a separate film map for pores. No slice sequence is played. BORE holds 192 normalized front responses from four depths, four strengths and twelve ages. At five anchored stones near the main wave, live depth, signed flow and an estimated front age select slopes, aeration and an optical depth correction. These change the rendered surface. The wave train continues to come from the solver.

**Shingle.** There are 131,154 small static stones, 28,672 mobile stones, and a separate population of larger mineral shapes and reef rocks. Small stones use a four-vertex proxy and an analytic ray intersection for depth and shading. The static packing-height field gives contact shade under the shingle. Mineral tints, veins and wet response vary per stone. The near stones fade with projected size. Grain relief remains at distance.

The mobile population integrates every five solver ticks (40 Hz). Positions and unwrapped angles interpolate between packets. Near-bed shear is approximated from depth-averaged velocity. A Shields-style threshold scales with diameter, density contrast and local packing. A stone rolls within a pocket, settles on drying and can change direction with the next surge. Energetic backwash can displace the pocket itself downslope. This drift is bounded and strongest for exposed fine gravel. Deposited stones retain their identity. Travel drives the sound of shifting gravel. Five anchored outcrops turn the actual flow in both directions. Individual loose grains do not exchange momentum with one another or change bed elevation. They may overlap.

**Below the surface.** The sandy centres, irregular darker mouths and rocky margins follow the supplied aerial photographs and the public views linked below. There are 2,723 submerged rock instances in the additional outcrops, plus curved seagrass ribbons, branching colonies and a shoal of 36 fish in the close dive area. The current FFT slopes refract a world-space light field shared by the bottom and underwater shafts. The fine pattern comes from two preintegrated ray-splat maps. A triangular blend changes orientation, scale, offset and drift in each patch. It is an approximation of refracted illumination. A 128 × 128 worker field transports two sediment tracers at 20 Hz. One follows estimated daytime bathing activity. The other responds to actual backwash velocity and depth. They modulate attenuation and mineral backscatter independently. The swimmers and offshore current are procedural proxies. Changing the hour reweights the bathing contribution immediately. During dives a 512 × 512 light map stores four depth samples along the refracted sun direction. Each texel is fixed to a 12.5 cm square on the mean surface. As the diver swims the map shifts in whole metres, retaining the same sample positions across its overlap. Scattering integrates the interpolated light over fixed half-metre planes for the first 12 m. The final interval ends at the rock or surface. A continuous blend between axes keeps the sampling stable at diagonal viewing angles. The underside of the surface uses the water-to-air index ratio and switches to internal reflection outside the escape cone. Off-screen reflected detail is approximate. The layout, bathymetry, organisms and colony locations are artistic reconstructions. The photos cannot establish the species or depth at a specific point.

**Ground.** A variable-density triangle grid carries the shore scours, ruts and three trails of impressions. Plants, stones and the baked distance volumes query the displaced terrain. Near the prints, the cell width is about 11 mm. These imprints are preformed and the camera does not leave new tracks. [Ground 01](https://github.com/palamudin/Residen3d/tree/2e4fa4d714b856d219d29ac657d474b5dac378ac/benchmarks/matter-lab/ground-01) supplies packed earth, litter and limestone. Near the viewer, the fragment shader intersects the relief field, writes the resulting depth and tests occlusion toward the sun. Pure sand uses two triangles per 5 mm cell. Mixed shores sample soil, rock and sand columns. A normal map supplies unresolved grain detail. The relief pass cannot produce overhangs or extend silhouettes beyond the displaced grid. The solver still acts on its own bed in the wet strip.

**Stone and masonry.** A packed mineral index and tint seed stay constant across each rock. Three projections blend in the stone’s coordinate frame using orientation and per-axis gradients. The rolling shingle carries both pores and veins as it turns. Moorings, hulls, moving plants and wind-bent branches use undeformed coordinates for their material detail. Promenade panels have eased corners, chipped edges, mortar recesses, runoff and damp waterlines. Geometric receiver slopes correct the filtered sun depth before each ground shadow comparison.

**Meadow and dry ground.** The grass adapts the sampling and lighting used in Pikes Peak Race Day 03. Tufts vary in height, blade width, dryness and wax. Ribs and highlights soften as a blade becomes smaller than a pixel. Both sides transmit sunlight and receive a diffuse contribution from nearby foliage. Nine bilinear shadow comparisons form a weighted 5 × 5 filter across the blades and adjacent ground. The land mesh stores actual root density and needle litter in two existing vertex attributes. They darken pockets of soil under the plants while leaving open sand and paths exposed. Across the main beach a finer world-space density map follows the individual roots. Short taps toward the sun approximate shelter near the base. Upper stems move without casting separate long shadows.

**Close foliage.** Grass and broad leaves gain three segments per original quad within five metres. Curvature and twist blend back to the straight geometry by 4.85 m. The grass material samples inside the covered part of a pixel at 4× MSAA. Its vein filter still uses derivatives at the pixel centre. The thin-leaf model uses refraction at both interfaces, wavelength-dependent attenuation, a diffuse scattering approximation and a wet cuticle highlight. It varies optical thickness across a leaf and reuses three solar samples from the signed volume for crown density. The crown model fades back to the existing distant response between 7 and 20 m. This local model does not trace images through individual leaves.

**Occlusion.** At mixed grass and soil pixels, the resolved distance can fall between two real surfaces. Large depth changes on both sides of a pixel lower confidence in the reconstructed normal. A depth-weighted 3 × 3 filter upsamples half-resolution visibility and bounce. The HDR pass estimates the diffuse share from brightness and softens extreme attenuation. Brightness is a proxy because this pass has no separate direct-light buffer. See the [fixed-input comparison](qa/NOTES.md#close-foliage-and-occlusion).

**Vegetation.** The grove has 20,456 relit crown clusters and 91,862 ground instances including grass, broad leaves, flowers and fallen needles. The distribution combines three scales of moisture and clumping with exposure, trail, salt and trunk masks. Four species use 96³ signed volumes and 64 depth-aware octahedral views each. The transition runs from 10–18 m in Live and 14.5–26.1 m in Ray and Still, with footprint filtering. Close trunks and large branches intersect closed tapered capsules using the same radii as the signed-distance model. The 3,842 segments share a 1024² bark relief field with crossed projections, parallax and self-shadow. A closed triangle skin covers the distant trunks, shadow and GI passes. Fine twigs retain geometry. A world-space gust field drives the bark, branch attachments, terminal sprays, grass and the listener's wind mix. Root height fixes lower stems. Whole-plant impostors encode the soil pivot in their existing per-instance record. Quadratic bending about this point affects the reconstructed depth and shading normal. Attached branch clusters follow the stem and have a separate tip motion. Large-scale motion persists across the grove. Only the faster flutter is reduced in distant views. The three octahedral views are selected from the resting camera direction, so a gust alone cannot change frames. From 22 to 33 m the renderer progressively holds the impostor plane still and moves the foliage within it. This keeps overlapping crowns in a consistent depth order. By 45 m the depth supplied to occlusion and reflections follows that plane too. The renderer samples the sun map and diffuse probes at each leaf’s rest position while lighting the moving leaf normal. The grass also carries the broad bend to the end of its visible range. A filtered wind integral keeps the gusts continuous during weather changes. Snow damps motion. Sun depth and distance volumes retain the rest pose. This keeps shadow work bounded and can leave a small mismatch under strong wind.

**Water reflections.** The reflected view covers an extra 6.25% of the nominal width and height on each side, rounded outward to whole texels. The central image keeps its original sample density. The wave distortion rolls off inside this extra margin. The mirror stores premultiplied object radiance and coverage. Filtered coverage leaves the remaining area for sky in the reflected direction. At 2560 × 1440 the mirror grows from 1280 × 720 to 1440 × 810, adding 26.6% more mirror pixels. Two smaller levels are filtered from that current image. The MSAA switch applies to both views. Only a submerged camera runs the additional shaft pass. Its RGBA16F map occupies 2 MiB.

**Lighting.** The linear RGBA16F scene combines mirrored shore reflections, screen-space refraction, absorption, forward-scattering crests, froth, wet GGX highlights, foliage transmission, atmospheric scattering and a final display grade. The high-quality ray paths use signed distance volumes with 0.16, 0.625 and 2 m cells. The input remains rasterized, with an explicit depth hit for grain relief and shingle. Moving water and individual leaves are absent from the static ray volumes.

| Mode | Light transport |
|---|---|
| Live | Five FFT bands, current planar reflection, depth searches, 36,864 diffuse probes and selectable occlusion |
| Ray | Longer searches, glossy screen rays, SDF fallback, more samples for clouds and diffuse probes |
| Still | Frozen scene, jittered primary rays, up to four indirect SDF hits per half-resolution sample and 128 progressive samples. Moving the camera restarts accumulation |

Both cameras use the same fractional time as the FFT, moorings, wind, foam and spray. Every above-water submission records both views before the water pass. The renderer reuses visibility lists at a stationary camera. The twelve-slice sky and light caches publish only after all slices finish. Sky and cloud shadow transition together over 100 ms of simulation time. Diffuse probes transition over 120 ms. Weather edits initialize new caches immediately. Adaptive render scale ranges from 55 to 100% per axis. The AO options are alternative estimators. Inspect occlusion shows their output in grayscale.

**Sound.** All 14 CC0 excerpts and source URLs are listed in [audio/CREDITS.md](audio/CREDITS.md). These include Hvar dawn insects, Korčula cicadas, Pakoštane birds, night crickets, bat calls, splashes, beach waves, rolling gravel and distant voices. Weather noise is synthesized by the embedded MIT AllWeatherJS AudioWorklet, with a Web Audio fallback. The mix uses hour, position, view heading, shelter, water depth, wind, rain, snow, surge and measured gravel displacement. The underwater filter closes on descent. The animal calls and people are a spatial ambience. Fish splash recordings are independent of the individual animated fish.

## Measure 120 Hz

Set the display to at least 120 Hz. Use fullscreen, Native, Physical, and check that Settings shows 2560 × 1440. After warm-up, select **Measure 20 s** and **Save JSON**. Repeat for views N, O, 1, 3, J, 6, 9, 0 and a moving camera. The JSON includes `nearTufts` for the subdivided draw. Compare with Adaptive in a separate run. An 8.33 ms GPU p95 alone cannot certify pacing. Check frame p95, skipped submissions, actual pixels and solver ticks per second as well. Physical speed requires 200 ticks per second.

The report includes optional sampled GPU timestamps for water, spectrum, orbital displacement, offshore film, opaque scenery, mirrored shore, sky, cloud shadows, probe updates and occlusion. Timer results are null on unsupported adapters. A conditional pass can have zero samples. The mirror timer includes its two reduction passes. Total GPU time includes cache blending. The two-frame queue cap and bounded solver queue limit latency. The CPU work and presentation fall outside GPU timestamps.

Across the seventeen camera orientations the resident frustum rejected 24.1–80.7% of the 2,172,843 triangles in the terrain, camp and spectral bay partitions. This count excludes independent stone, crown, foliage, local surf and dive-detail draws. See qa/pages.json. It is a geometry count, independent of GPU time. The software adapter used for validation cannot establish a hardware frame rate.

## Source and QA

Run `python build.py` with Python 3.10+ after changing the source. It unpacks any missing local inputs from the bank and writes both the static player and the single-file version. To restore just the derived test inputs, run `python restore_assets.py`. The Windows launcher falls back to a Python build if Node is absent. The installed browser needs WebGPU, Worker, DecompressionStream and recent Web Audio support. The offline scene does not require Node.

| Command | What it checks |
|---|---|
| `node qa/frame.cjs` | Synthetic presentation schedules, pause, starvation, recovery and injected timing faults |
| `node qa/interpolate.cjs --solver` | Packed foam stocks, transient contacts, interpolation and the continuous profile coordinates at ticks 915–920 |
| `node qa/stream.cjs` | Local player, 15 baked assets and byte-for-byte portable build parity |
| `python qa/mirror-edge.py` | Compare both sides of Moonlit bay with the same scene in a wider viewport. Uses the packed player, Chromium, Playwright, NumPy and Pillow. |
| `python qa/shaft-motion.py` | Test camera motion, segment splitting and path reversal on a frozen analytic light field with wgpu-py and NumPy |
| `python qa/shaft-grid.py` | Move through a grid boundary at fixed time. Compare the two overlapping light maps in the packed renderer using Playwright, Chromium and NumPy. |
| `node qa/foam.cjs` | Delayed surfacing after cutoff, half-life, dry cells, seam transport, replay and liquid parity |
| `node qa/rafts.cjs` | Reversing flow, obstruction wakes, patch coverage, lifetime, overlap limits and publication cadence |
| `node qa/foam-stress.cjs` | Compare the strongest retained weights with an unrestricted search in crowded bins |
| `node qa/foam-union.cjs` | Rejoining and separating currents, bridge removal, connectivity under crowding and an independent graph check |
| `python qa/film-union.py` | One continuous contact, a clear gap after separation, order invariance and no brightening under duplication |
| `python qa/foam-motion.py` | Incoming and returning flow around five rocks, fixed and translated lag checks and isolated decay. Add `--frames DIR` to save coverage images |
| `python qa/grove-motion.py` | Root stability, sway to 140 m, grass at 41 m and fixed view selection at a stationary camera |
| `python qa/crown-depth.py` | Draw five overlapping crown pairs separately and together at 1× and 4×. Check visibility under wind and movement at the edges. |
| `node qa/grove-light.cjs` | Sample brightness changes across the shaded Windward canopy with the camera and lighting held fixed. Requires the portable HTML, Playwright and Chromium with WebGPU. |
| `node qa/sea-state.cjs` | Twelve worker trials including all presets, wind limits and a live transition |
| `node qa/drone.cjs` | Camera motion, terrain and water focus, edge constraints and reset |
| `node qa/crest.cjs` and `node qa/whitecaps.cjs` | Open-water geometry and film response on a rendering adapter |
| `node qa/boot-pool.cjs` and `node qa/sea-grid.cjs` | Worker parity, asset loading, mesh boundaries and prediction |
| `python qa/storm.py` | Actual inverse FFT and water projection, crest compression, rain response and dry edge |
| `node test.cjs 60` | 12,000 physics ticks, finite nonnegative depth, mass balance and CFL |
| `node qa/swell.cjs --gpu` | Incoming crest timing at five shader gauges and five solver gauges |
| `node qa/verification18.cjs` | Locate fresh air relative to the visible crest over three waves |
| `node qa/landing.cjs` | First three impacts in the 120 Hz presentation sampler |
| `node qa/edge17.cjs .91` and `node qa/edge17.cjs 1.39975` | Pre-impact air, contact coverage, early return and subframe timing |
| `node qa/swash.cjs` and `node qa/swash.cjs 1.39975` | Shoreline excursion, second wave, sampling continuity and liquid budget |
| `node qa/shore-jets.cjs` and `node qa/reentry.cjs --solver` | Jet placement, reuse, wet re-entry and secondary spray |
| `node qa/rock-turn.cjs` | Flow separation at all five anchors in both directions |
| `node qa/shingle16.cjs` and `node qa/shingle-soak.cjs` | Size response, exact sampling and four hours of accelerated bedload transport |
| `node qa/mobility.cjs` | 12 seconds of stone transport, direction changes, settling and travel bounds |
| `node qa/pages.cjs` | Frustum rejection and matching triangle fingerprints before and after grouping |
| `python qa/rock-ids.py` | Flat material selection under camera motion |
| `python qa/terrain-check.py` | Winding, footprint relief and watertight interior edges after `node bake/export.cjs` |
| `python qa/soil_check.py` and `node qa/soil-module.mjs` | Material energy, tile boundaries and receiver-plane shadows |
| `python qa/bed-check.py` | Height and depth agreement across sand, rock, hardpack and transitions |
| `python qa/wood-check.py` and `python qa/trees5.py` | Sealed trunk joints and view-dependent foliage depth |
| `node qa/silt.cjs` | Suspended load, advected pulses, drying and buffer reuse |
| `python qa/check-chop.py` and `python qa/check-focus.py` | Repetition of slope and caustic patterns |
| `node qa/compile.mjs` | WGSL diagnostics using Dawn |
| `node qa/validate.mjs` and `node qa/validate.mjs wall` | WebGPU commands, both timing paths, probe and sky refresh, Still convergence and reset |
| `python qa/borecheck.py` | Rock-front shader on positive, negative, dry, stationary and deeply submerged inputs |
| `python qa/check-spectrum.py` | Eight GPU layers against scalar and NumPy inverse transforms |
| `node qa/sound.cjs` | Browser audio decode, signal peaks, playback and suspension. Set FALLBACK=1 to test the alternate path |
| `node qa/render.cjs . 1344 6:0 9:0 4:6 10:1:0:645` | Colour buffer export. Each view specifies camera, climate, optional mode, tick and frame count. Use 10 for key 0. The inspection views T, R, G, B, L, K and I are 11 through 17. Two optional fields append an output suffix and a world Z offset. Ticks advance the actual solver and must be non-decreasing |

For optional validation use Node 24, webgpu 0.6.2, Playwright with a WebGPU-capable Chromium, NumPy and wgpu-py 0.31.1. The included JSON and QA notes are sample results. The Dawn null backend checks commands only. QA frames were rendered on Chromium's software WebGPU implementation with the controls omitted.

### Optional asset regeneration

Install NumPy, SciPy and Pillow and make Node 24 available on PATH. Run `python bake-all.py --check` to regenerate all fifteen derived assets in isolation and compare them with the installed build. Run `python bake-all.py --html` to update them and repack the HTML. Add `--keep-work` to retain the volume inputs for the geometry checks. The source kit includes all vendor inputs. The baked caps, mineral maps, foliage, light and distance data are generated locally. The 272-byte view block is in render.wgsl. Build order is in build.py.

## Foam and vegetation references

- [Masnadi et al.](https://doi.org/10.1029/2020JC016511) distinguish the active breaker from its residual whitecap. [Callaghan et al.](https://doi.org/10.1002/2017JC012809) describe foam strips, rising plumes and the outward transport of existing foam. These observations motivate the separate gas and surface stages. There is no surface chemistry calculation here.
- [Guided Bubbles and Wet Foam for Realistic Whitewater Simulation](https://alexey.stomakhin.com/research/siggraph2022_whitewater.pdf) discusses transporting foam on the liquid surface. The demo uses its own lightweight patch model. The supplied Rollover Rig View experiment informed the persistent material coordinates and order of rupture.
- The stiNG tree cards in `poc/world/trees.js` and `poc/world/gpu/forest.js` separate tree rocking from local leaf movement. The grass implementation in `poc/world/gpu/grass.js` inspired the continuous wind phase and variable bend response. Mlaska implements this in WGSL, including depth-aware impostors.

## Provenance and photographic checks

- The [Residen3d Ridge](https://github.com/palamudin/Residen3d/tree/5ae57b6/benchmarks/ridge-flight) command Wasm module provides projection planes for page culling. Relief 01 supplies the granular substrate. The signed-distance volume baker and WebGPU shaders are adapted for this scene. See vendor/relief and its license.
- The tree recipes build on [ProcThreeTree](https://github.com/SamG-Coder/ProcThreeTree), with its MIT notice included. Previous work on coverage, visibility and grading is credited in REFERENCES.md.
- [AllWeatherJS](https://github.com/maxliebscher/AllWeatherJS) provides the solar and atmosphere modules and embedded audio processor. Rain and snow use a depth-gated visual approximation of its fall speeds and wind response. Snow tint and ground wetness are weather controls. There is no snowpack or per-drop collision solver.
- [Avtokampi](https://avtokampi.si/campsites/camping-mlaska?action=no-rd), [Stellplatz](https://stellplatz.info/en/rv-park/camping-mlaska), [Camping.info](https://www.camping.info/en/campsite/camping-mlaska) and the supplied aerial views informed the two-cove outline, light sand, stone margins, jetty, caravan spacing and darker offshore patches.
- [Campsite photographs](https://www.24ur.com/novice/tujina/namesto-dopust-izgon-iz-kampa-v-kampu-mlaska-tudi-policija.html) and [Hvar coastal pines](https://photos.tpn.to/tr/gp/mr/ej/653x490.jpg) informed the canopy shape and brown understory. The sea-floor reference was an [Adriatic meadow](https://static.slobodnadalmacija.hr/images/slike/2025/08/26/o_30056910_1024.jpg). The shingle coverage is deliberately enhanced in the main wash for this experiment. The scene contains no redistributed reference photographs.

- The [stiNG world water code](https://github.com/palamudin/stiNG/blob/aa7a1cf/poc/world/water3/surface.js) informed the wave blending. [Pikes Peak 14](https://github.com/palamudin/Residen3d/blob/716ee87f211d18d28ee61b0e0400aee73e1befc2/benchmarks/matter-lab/pikes-peak/source/meadow.wgsl) informed the growth masks. Ground references and map formats are in [qa/soil.md](qa/soil.md).
