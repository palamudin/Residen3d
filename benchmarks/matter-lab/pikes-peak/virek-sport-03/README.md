# Virek Sport 03 — body fittings, input scope, Quick Drive roster

Patch the exact Sport02 standalones. The authoring model, packed geometry/materials and all WGSL literals are unchanged. The existing fitted axle stations, suspension rates, tyre/engine law and keyboard rate remain unchanged. The body contact envelope and visual running-gear anchors are updated; this is not a new structural crash calibration.

## Dimensional audit (metres)

| Landmark | HT24 runtime | Sport as authored | Sport02/03 runtime |
|---|---:|---:|---:|
| Nose tip Z | +2.3650 | +2.349 | +2.2690 |
| Tail tip Z | -2.3823 | -2.399 | -2.3190 |
| Body length | 4.7473 | 4.748 | 4.588 |
| Wheelbase | 2.730 | 2.890 | 2.730 |
| Front rim centre track | 1.582 | 1.626 | 1.582 |
| Rear rim centre track | 1.582 | 1.630 | 1.582 |
| Front fender maximum Z | +1.849/1.851 | +2.291 | +2.211 |
| Actual headlamp maximum Z | +2.176 | +2.261 | +2.181 |
| Roof maximum Y | 1.507 | 1.473 | 1.473 |

The Sport import previously translated front/rear axle zones inward by 80 mm to preserve the calibrated 2.730 m wheelbase. The low nose reach at x=0, y=.214 m actually increases from 2.200 to 2.244 m relative to the old model, even though its overall nose tip moves rearward. The new fender goes 360–363 mm farther forward. The lamp comparison uses old part IDs 348/349 and Sport fixed lamp carriers 350/351; those IDs are not interchangeable. Body and aperture geometry is not reshaped again here.

## Fittings
- Stock uses its authored splitter, wheelhouse, tunnel, floor, cradles and exhaust. Remove overlapping procedural HT24 copies and add selectable skid plate only with kits. The Sport already has two working exhaust apertures; legacy four-tip overlays removed rather than clipping through the new valance.
- Independent front/rear bar profile, tag-specific bumper brackets, auxiliary lamps, roof scoop, side guard, wide arch kit, canards, rear diffuser and spoiler feet fitted to measured shell/deck locations. The bars wrap the altered front shoulder; the largest principal bar station correction is approximately 186 mm.
- Running gear retains articulated hub travel, new spring/clevis/inner mounts and lower ball geometry based on the Sport authoring model. Front top hat centre moves from the old x=.538 y=.754 z=1.338 to x=.534 y=.793 z=1.375 (absolute X); rear top hat moves to x=.546 y=.747 z=-1.449. Rotating wheel and tyre parameters retained.
- Measured 13-contact-station-per-side collision profile with 3 mm margin, rear central contact and shoulder included; four wheel contact probes, sparse deformation cage, fracture atlas, island geometry, thresholds and energy laws retained. Front/rear bumper hinge mounts moved to measured carrier beam centres. The envelope remains simplified, not full triangle-accurate collision.
- Default has no generated aero indices, and the renderer short circuits its empty optional draw.

## Controls
- Crash Roulette Q/B only deploy earned road powerups; E/K only fit earned car-kit pickups. No offline free surface/engine/CTRL shortcut in the race. Named-room and offline pickup-only dispatch.
- Quick Drive still uses Q/E for surface and engine and Ctrl for gravel/tarmac. Select the adjacent cycling button before starting, or the Quick Drive car button in paused Car Setup. Default, V8 / Race, Turbo / Rally, I6T / Wet, Blower / Mud, I6 / Chains, I4T / Studs. Existing kit fitment function applies the real engine, transmission, suspension, tyre and body additions; Default restores the ordinary setup. Solo choice is saved separately; room mode does not inherit the solo kit. Both editions use sport3 room version, no mixed-version play. Sport02 keyboard setting remains saved (72% default).
 
## Rebuild exact artifacts
From the source kit directory, with the preceding Sport02 HTMLs at the indicated paths:
```sh
python mounts.py Pikes-Peak-Sport-02.html PP-mounted.html
python controls.py PP-mounted.html Pikes-Peak-Sport-03.html
python mounts.py Crash-Roulette-Sport-02.html CR-mounted.html
python controls.py CR-mounted.html Crash-Roulette-Sport-03.html
python verify-controls.py Pikes-Peak-Sport-03.html Crash-Roulette-Sport-03.html
```
No network fetch at runtime. For a repeatable measurement of the old Quick Keys and new Sport02 draw meshes: `python audit.mjs.py old-Quick-Keys.html Pikes-Peak-Sport-02.html; node old.cjs; node new.cjs; python make-mounts.py`. The two packed original HTMLs are needed, not a low-resolution screenshot. Suspension hardpoints in the mount table are measured source object bounds transformed into the existing game fit. The audit extracts runtime triangles, not the original Blender project.

## Verification
- Both exact files parsed and passed the control action / keyboard / selection harness. Simulated online dispatch only, no live peer session.
- Both exact files retain identical packed car SHA d7bed514... and two shader literals. CPU constructors, all five test strikes and ten detach transforms per renderer path passed in both editions; no NaNs or non-island motion in the isolated detach test. No native gameplay benchmark claim.
- Rest-body mesh: 455,084 -> 437,106 triangles (-17,978 duplicate static triangles); authored 412,442 unchanged. Default aero triangles 1,892 -> 0. Software Vulkan static fit images compare same camera/geometry with optional body kit indices; neutral material lighting, not an in-game lighting screenshot or live suspension clearance proof. 
- Actual hardware 4090 playthrough and multiplayer transport remain to verify. No changes to the source Blender file.
