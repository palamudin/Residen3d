# Matter Lab ground and Camp shade

## Material

Run `python bake/soil.py` with NumPy and SciPy from the scene directory. The deterministic seed creates the 8,388,600-byte `assets/soil` file. The renderer expects binding 27, a repeating, trilinear RGBA8unorm 2D array, 512 × 512 × 6, with ten levels. Data is level-major, largest first. Each level contains six tightly packed slices in index order.

| Slices | Surface | Nominal side length | Height range |
| --- | --- | --- | --- |
| 0 and 1 | Compacted earth, drying cracks and chalk flecks | 2.048 m | ±16 mm |
| 2 and 3 | Loose earth, gravel, twigs and pine litter | 2.048 m | ±16 mm |
| 4 and 5 | Weathered limestone, pits and calcite seams | 3.072 m | ±36 mm |

Even slices carry square-root linear RGB and perceptual roughness. Odd slices carry encoded tangent normal XZ, relative height and ambient visibility. Each lower-resolution level averages diffuse energy in linear space and transfers unresolved slope variance into roughness. The ground shader samples the closest three projections on a triangular lattice. It rotates each normal back to the terrain frame, weights by height and uses world gradients for filtering. A single relief offset gives nearby features parallax. Surface distances, slope and broken-up mineral deposits govern the transition to the existing Matter Lab sand and gravel fields. The 5 mm sand intersection fades as the cells become smaller than the pixel footprint.

Reference photographs guided the surface palette and placement. [Mlaska campsite](https://www.hrcamping.net/croatia-split-dalmatia-county/dalmatia/239-camp-mlaska-sucuraj) and [the cove](https://stellplatz.info/en/rv-park/camping-mlaska) show the pitches and waterline. [Hvar woodland](https://www.wikiloc.com/hiking-trails/trim-staza-20268213) and [rocky paths](https://hiking-hvar.com/activities/napoleon-tour) supplied regional detail references. The texture data is generated locally. Soil composition and subsurface structure are artistic approximations.

## Regression checks

Run `python qa/soil_check.py`. It checks the material dimensions, mip energy, a triangular blend boundary and 16,384 synthetic planar receivers with N·L from 0.16 through 1. The latter test computes weighted bilinear depth comparisons over random subpixel positions. The original fixed bias yielded 12.43% false occlusion over this synthetic distribution. Receiver-plane compensation and a footprint margin yielded 0.00% in the same test. Steep slopes, silhouettes and discontinuous occluders still require visual inspection.

For the camera check, render shot 3, Broken cumulus, mode 0, tick 550, at 1344 × 756. A temporary lighting diagnostic can be inserted immediately before the final return in `surface` in both versions.

```wgsl
if(substrate){lit=vec3f(.15+2.*(light-.65));}
```

Use `node qa/render.cjs . 1344 3:1` after rebuilding each diagnostic. Pass the two diagnostic JPEG paths to `python qa/soil_check.py`, older version first. In an isolated comparison with the same 04 scene, the average absolute difference of vertically adjacent 8-bit luma values in the empty lower-right rectangle decreased from 6.382 to 0.688. The patch spans pixels [930,1280) × [634,746). This measures the visible light striping in that view. Reposition the patch for changed vegetation or framing. The diagnostic is absent from the shipped shader.

