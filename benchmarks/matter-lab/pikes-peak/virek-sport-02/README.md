# Virek Sport 02 — material and control correction

Apply to the exact two Sport 01 standalone HTMLs delivered at the 9498e6e0 source handoff. No original Blender file, private Tarmac solver, tyre handling, gearing, road, or weather settings changed. The converted packet belongs to the private delivery source kit; the repository contains build and verification instructions.

## Corrections
- Canonical game red paint code (230,43,20) deliberately overrides the neutral Pearl swatch on the 106,921 painted triangles. The paint class drives the existing colour selection and Crash Roulette vinyl/peel path. Painted surfaces are not identified by RGB brightness.
- Every actually exported authoring material is mapped explicitly: glass and privacy panes, painted seams, alloy/chrome, lamp/indicator, red tail pipe/brake, passive reflector, mirror, dashboard materials and emissions. Lamp/lens/clear-red/instrument glass are separate classes; actual covers use the blended optical draw instead of opaque white or fake glare, and do not cast opaque shadows. The rear-view texture maps only to the three modeled reflector surfaces. Close visible rivals get the cover draw too.
- Removed HT24 coordinate-defined dash gauges, fake navigation projection, steering-wheel logo/rings, dashboard stripe, artificial fascia stitching and mirror mask, and old windshield frit/demister overlays. The model's own geometry is the sole shape authority. Restore full authoring detail for the small instrument, navigation and climate components where decimation degraded tiny markings. The real tach/speedometer needles receive rpm and vehicle speed in their actual planes; the live speed/gear digits are restricted to the existing trip screen instead of displaying the modeled "70 / D 3". Static nav artwork and temperature label remain authoring content.
- Lite now renders the actual 3D cabin rather than the old cockpit illustration. Lite omits transparent instrument/lamp covers (no fake opaque covers) and retains crack pixels; the 3D needles turn. Live digital speed/gear are available in WebGPU and the usual HUD; Lite does not substitute the old fixed digits.
- Keyboard default 90% -> 72% of the old Balanced rate. Previous user slider values migrate once by 0.8, with a 40–150% range; both setup screens stay synchronized. Gamepad, pilot/bots, steering lock and release code stayed the same. The room version updates so older clients cannot silently disagree over the extended rate range.

## Rebuild
For the exact private kit, copy the previous two Sport 01 HTMLs and the old packed car to the parent directory; retain the files from this kit here:
```
python fix.py ../Pikes-Peak-Sport.html Pikes-Peak-Sport-02.html
python fix.py ../Crash-Roulette-Sport.html Crash-Roulette-Sport-02.html
```
If generating from the original Sport authoring file instead, use Blender 5.1.2:
```
blender -b "Virek 218 - Sport.blend" -P export.py
python pack.py <exact Pikes-Peak-Quick-Keys.html>
```
The source bind/hinge/atlas data are unchanged. The same package construction and material class code applies to both editions. No dependency is downloaded at runtime.

## Evidence
- Packet comparison against Sport 01: 1,411 of 1,450 component geometry/weights/index payloads identical; only 39 cockpit detail components use restored authored tessellation. All wheel faces unchanged. 412,442 imported triangles; unchanged fracture atlas and detach island tables. Source model untouched.
- Actual CPU body constructors for both renderer mesh paths; five synthetic 40 kJ hits, windshield fracture and ten detachable assemblies per path pass finite-state/isolated translation tests. These are not structural crash calibration or full game playtests.
- Exact WGSL with runtime substitutions compiled on Dawn. Both old and new cabin, glass, vehicle shadow and exterior colour pipeline variants validated against their actual bind group lists. The former navigation's unused road-spine binding was removed.
- Matched synthetic software Vulkan raster of the actual mesh/shader, fixed artificial lighting: old white bonnet median RGB [.9526,.9966,1.0566], corrected red [.3809,.0646,.0762], green race livery [.2914,.5139,.0835]. Paint stage captured before restoring cabin tessellation; the exterior is byte-identical to that stage. Separate actual gauge crop verifies the authored shapes/labels and live needles; this is not a photo of the fully rendered track.
- Actual steering controller: first 120 Hz keyboard step absolute stick 0.0375 -> 0.0300 in both directions/editions, gamepad and pilot replay unchanged. Stored rates migrate exactly once and both menu displays agree.
- Full WebGPU application startup/RTX 4090 performance remains user-side verification. The earlier cloud browser failed in unchanged terrain setup; isolated Dawn Vulkan verification is not a full renderer benchmark.

See the small JSON reports and source tests. To run shader tests, install Node webgpu in a sibling validator directory and extract the original shader literal from Sport 01 into ../sport-shader.wgsl (the fixture inserts the same runtime lookup text). The geometry test uses Python + Node and requires the prior kit for packet comparison.
