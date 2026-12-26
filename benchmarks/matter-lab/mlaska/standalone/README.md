# Camp Mlaska · Residen3d

Build 31 separates wind chop from incoming swell, removes the extra foam pass during retreat and adds an inspector for the water, spray and collision data. The single HTML file includes the renderer, shoreline worker, motion banks, audio and environment assets.

## Build and host

From the top of this extracted directory, run the following in Python 3.12 with the standard library.

```sh
python3 src/build.py
sha256sum -c SHA256SUMS
python3 -m http.server 8080 --bind 127.0.0.1
```

Open <http://127.0.0.1:8080/Camp-Mlaska-31.html> in a WebGPU browser. On a public host use HTTPS. The HTML can be renamed to the site's usual filename. The tab reads **Camp Mlaska · Residen3d**. No sibling asset directory is needed. To choose a different output path, pass it to the build script. The hash is for the reference build using Python 3.12.16. Different zlib versions can encode the same data differently.

## Trace a single splash

Use **P** for impact or **L** for backwash. Pause with **Space** and open **M → Foam layers**. Each inspection mode keeps the original solver state. The tag above the viewport shows the selected layer and, while paused, the simulation time. Press **[** and **]** to cycle through the dropdown. Close the menu with **M**. Advance by **.** for 5 ms or **Shift + .** for 25 ms.

1. Compare **All layers** (0) with **Water only** (5). The same stones still divert water. The second view suppresses the foam and spray contributions.
2. Compare **Contact** (16) with **Air release** (17) to locate a hit and the gas it releases. **Flow direction** (18) shows inland motion in orange and seaward motion in blue. These are solver diagnostics on the rendered surface.
3. Use **Impact front** (6), **Bubble volume** (7) and **Crest streaks** (8) to follow the visible response. Move close for the individual bubbles. **Suspended air** (1) shows the distribution below the surface.
4. Follow **Wet froth** (2) into **Drained lattice** (3). These are optical contributions from the same transported film. An existing patch can move seaward. The pebble pass now moves water without seeding a new bubble field or replaying a copy of the draining foam. A collision with the next wave can still release air.
5. **Wind caps** (9), **Rock fringe** (10) and **Rain splash** (15) depend on the location and weather. Use **C** for rocky shoreline. Compare beach and rock jets (11, 12) with the near and distant Flume recordings (13, 14). A quiet time or an unsuitable camera distance can leave a solo view empty.

**Show mask** reveals the coverage of eligible water layers. The combined mask excludes airborne spray. Selecting a spray pass shows its rendered particles. Return to **All layers** and uncheck **Show mask** for normal rendering.

## Local chop and incoming swell

The five STING FFT patches span 128, 32, 8, 1.8 and 0.37 m. The 1.1 km effective wind fetch is a visual tuning choice. The three wind response times are 0.38, 2.9 and 18 seconds during growth. The simulation uses longer decay for the two slower bands. A filtered slope pyramid reduces aliasing in overhead reflections. The incident swell keeps its own phase and amplitude history.

Set **Swell strength** once to enter Manual mode. Change wind or weather to see wind chop with the same incoming swell. Select **Weather preset** to restore scenario-driven swell. After startup, changes travel for seven simulation seconds to the beach solver inlet. Allow additional time for run-up. These clocks are compressed for preview.

## Tide and sediment

- Press **M** and find **Sea & tide**. The default starts on the ebb with an 8 cm amplitude and a 120× clock. Select **600×** to see a full tide in 74.52 simulation seconds. Wave, wind and spray speeds stay independent of the tide clock. The scene's global playback speed affects them all.
- Use **High**, **Ebb**, **Low** and **Flood** to move smoothly to a phase. **Hold level** keeps the selected phase after the transition. Leave playback running during the change. At zero amplitude the boundary settles back to mean sea level. A phase button restores 8 cm if the amplitude was zero.
- **K** isolates rock wakes and **C** cycles the west rocks.
- Press **T** for the shallows. Compare July at 14:00 and 19:30 with the same weather, tide and suspended matter. Change the solar hour through the weather icon. Let the existing plume clear in playback. Change to January to see the seasonal response. **Weather preset** restores the original preset calendar. An explicit month also changes the sun path.
- **Foam layers → Silt & sand** displays fine suspension in cyan and heavier bed material in amber. **Suspended matter** controls optical strength from 0 to 3×. Setting it to zero keeps the tracer simulation alive. **Sea tint** allows a manual colour bias while retaining scattering and absorption.

## What moves

The tide follows the 44,712-second harmonic from the World v3 rig. The moving inlet uses the outgoing water state of the solved beach. Changes at the inlet propagate up the beach. The water level and a smoothed, signed current travel in the same packets as wave contacts. The cove, moorings, reflected view and immersion tests consume that level. The tide clock changes phase speed independently of solar time.

Foam entrainment uses relative front speed and local depth. One collision shares a gas supply between the lip, leading edge and pressure signal. A tagged opposing flow can still make a second real impact. A slope limiter helps retain thin foam during transport. Foam on rocks and the precomputed Flume splashes remain active.

The 200 Hz shore solver updates a two-channel transport field every tenth step. Fine material responds to daytime activity, current, weather and bed shear. Coarser material responds to shallow orbital motion and return flow. Both settle. The optical model adds a seasonal biological tint and samples the uploaded SLT1 eddies along the refracted water column. The bulk transport is live. Fine eddy detail uses a repeating source played at two orientations, scales and rates.

The clock, amplitudes, bathers, seasonal curve and optical settings describe a visual simulation. They have no calibration to observed tides or measured water quality at Mlaska. The tide has a single constituent and a local phase origin. A fast preview exaggerates the rate of water-level change. The overlaid circulation has a bounded strength.

## Source map

- `src/main.html`, `src/bay-controls.html`, `src/bay.js` and `src/hud.js` hold the app, controls, seasonal response and state updates.
- `src/foam-controls.html` defines the dropdown. `src/foam-inspect.js` holds mask and spray selection. The water shader applies the layer selection before merging coverage.
- `src/workerJS` contains the shore solver, foam transport, contacts, makeSilt and seaCycle. `src/worldJS` and `src/grainJS` supply the world and pebble workers.
- `src/wgsl` includes `src/optics.wgsl`, `src/column.wgsl` and `src/silt.wgsl`. Four additional atlas layers occupy the existing froth texture array.
- `src/blob222` and `src/blob226` hold the existing asset and audio banks in the source archive. In this repository, the build reconstructs both from the identical shared banks one directory up. `src/blob4368`, `src/blob4369`, `src/blob4371` and `src/blob4372` hold the two Flume recordings and view atlases. The optional C++ sources in `bakes` are included for further work on particle recordings and camera bakes. The standard build uses the ready banks.
- `src/silt.bin` is ready to embed. To regenerate it with NumPy run `python3 qa/silt_pack.py`. The original Rollover Rig View (3) input (not included in this checkout) is gzip-wrapped SLT1 data. The packer reads it as data. The baked field is included and sufficient for exact builds. No external WASM runtime is required.

This kit builds from the Camp Mlaska Backwash release. It draws on the saved STING Counterflow, Backwash and World material and the supplied Rollover Rig View (3) source. It does not require a GitHub checkout.

## Regression checks

Run the following with Node 24 against a trusted copy of the built page. The tests execute the worker or page code. The full tide check advances 14,904 physics steps.

```sh
page=Camp-Mlaska-31.html
node qa/layers31.cjs "$page"
node qa/arrival31.cjs "$page"
node qa/tide.cjs "$page"
node qa/bay.cjs "$page"
node qa/full-cycle.cjs "$page"
node qa/foam-front.cjs "$page"
node qa/waves.cjs "$page" 0.91 1 33
node qa/bootcheck.cjs "$page"
```

The boot test uses a stand-in DOM and GPU. The shader checks below require Python, wgpu 0.33.0, NumPy, Node and a working adapter. Browser inspections require Python Playwright and a Chromium executable with WebGPU and SwiftShader. The inspection script steps the real scene at controlled times with limited history. Its settings apply to the harness only.

```sh
python3 qa/native.py "$page" --all --draw
python3 qa/spectrum31.py "$page" --frames 48
python3 qa/coast.py "$page"
python3 qa/flow.py "$page"
python3 qa/layout.py "$page" /path/to/chromium
python3 qa/view.py "$page" --chromium /path/to/chromium --tag test --shots breaker:4.45 backwash:6.35 --layers 5 6 1 2 3 16 17 18 --mask
```

The spectrum logs compare four times the standard deviation of visible wind-only displacement on fixed patches. The 24 m eye height measurement includes geometry filtering. It excludes swell, shore impacts and bottom relief. Wave MSS in the 2.5 m eye height row measures the local mean square slope for shading.

The optional chart comparison takes the previous Backwash HTML as its first argument and the new page as its second. The previous build is separate. Logs in `qa` record the reference tests. The original kit paths in the logs refer to the copies now in `qa`. Native shader validation and browser checks used software Vulkan. They provide no timing estimate for a target GPU.
