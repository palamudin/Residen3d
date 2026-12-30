# Virek 218 Sport browser review candidate

Base: exact Quick Keys HTML from review/pikes-shared-surface at c617366c2d1dee77bb3d69ddbb066e09549daf55. Both editions use the same reduced body packet. No private Tarmac vehicle or tyre solver and no full authoring file are included in this repository recipe.

## Rebuild
Use Blender 5.1.2 on the supplied Sport authoring file, then run:
```
blender -b "Virek 218 - Sport.blend" -P export.py
python pack.py Pikes-Peak-Quick-Keys.html
python patch.py Pikes-Peak-Quick-Keys.html Pikes-Peak-Sport.html
python patch.py Crash-Roulette-Quick-Keys.html Crash-Roulette-Sport.html
python test.py
node test.cjs
```
Python packer requires NumPy and SciPy. For the exact delivered candidate, the companion private source kit contains the generated gzip packet, atlas and island bindings; skip export and pack when using that kit. Do not use the standard (non-Sport) blend as source.

## Geometry
The source wheelbase is 2.890 m; the game has 2.730 m. The body is fit by a smooth 80 mm translation per axle zone, blending in the central region, preserving the established tyre contact stations. Source Sport wheels are represented by the authored alloy geometry fit to the existing nominal radial rim; procedural tyres/brakes/suspension and compound swaps remain. 1,450 reduced components and 383,360 imported triangles, 426,002 base mesh triangles including procedural gear (GPU close gear is additional). The private original is unchanged. Materials use the existing game's tags and colour values, not a full Blender node transplant. The existing Lite cockpit illustration remains a fallback, not the authored 3D cockpit.

Deformation is retargeted to the existing 1,000+ node cage by component-local skinning with normalized weights; the cage solver itself is unchanged, and this is not a new structural simulation. Detachable groups use actual Sport bounds, hinge approximations and 80 sampled collision points per island. All eight glass projections are recalculated; the native GPU cockpit steering pivot, ring axis and eye are updated. The old face-index body masks and trim overlays are removed. Optional existing kit add-ons still require visual fit inspection. Multiplayer room version separates new appearance and attachment contract.

## Evidence and limitations
Exact game CPU mesh constructors exercised for both Lite and WebGPU data paths. 383,360 imported triangles passed packet decode and normalized body skin checks. Five synthetic 40 kJ contact hits (front, rear, left, right, roof) deformed finite meshes; eight glass projections are mapped, windshield fracture exercised. All ten loose-part transforms were individually replayed on both mesh paths (20 tests), moving only the assigned island; maximum translation error below 0.000001 m. Procedural running gear retains its prior partial travel weights; 12,832 partially weighted rows in the full data are not a Sport packet error.

Local Chrome could not complete startup for either old Quick Keys or the candidate, stopping at preparing tarmac and gravel in the restricted execution environment. No browser or native WebGPU visual, pacing, or drive playthrough claim. Offline geometry render checked the exact packed rest mesh with approximate studio materials; it is not a game screenshot.
