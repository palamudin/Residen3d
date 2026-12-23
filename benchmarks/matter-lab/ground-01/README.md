# Matter Lab ground 01 · Dalmatian pine floor and karst

## Material

Run `python bake/soil.py` with NumPy and SciPy from the material directory. The deterministic seed creates the 8,388,600-byte `assets/soil` file. The renderer expects binding 27, a repeating, trilinear RGBA8unorm 2D array, 512 × 512 × 6, with ten levels. Data is level-major, largest first. Each level contains six tightly packed slices in index order.

| Slices | Surface | Nominal side length | Height range |
| --- | --- | --- | --- |
| 0 and 1 | Compacted earth, drying cracks and chalk flecks | 2.048 m | ±16 mm |
| 2 and 3 | Loose earth, gravel, twigs and pine litter | 2.048 m | ±16 mm |
| 4 and 5 | Weathered limestone, pits and calcite seams | 3.072 m | ±36 mm |

Even slices carry square-root linear RGB and perceptual roughness. Odd slices carry encoded tangent normal XZ, relative height and ambient visibility. Each lower-resolution level averages diffuse energy in linear space and transfers unresolved slope variance into roughness. The ground shader samples the closest three projections on a triangular lattice. It rotates each normal back to the terrain frame, weights by height and uses world gradients for filtering. A single relief offset gives nearby features parallax. Surface distances, slope and broken-up mineral deposits govern the transition to the existing Matter Lab sand and gravel fields. The 5 mm sand intersection fades as the cells become smaller than the pixel footprint.

Reference photographs guided the surface palette and placement. [Mlaska campsite](https://www.hrcamping.net/croatia-split-dalmatia-county/dalmatia/239-camp-mlaska-sucuraj) and [the cove](https://stellplatz.info/en/rv-park/camping-mlaska) show the pitches and waterline. [Hvar woodland](https://www.wikiloc.com/hiking-trails/trim-staza-20268213) and [rocky paths](https://hiking-hvar.com/activities/napoleon-tour) supplied regional detail references. The texture data is generated locally. Soil composition and subsurface structure are artistic approximations.

## Reuse in a WebGPU renderer

Run these commands from the material directory. The standalone material has no dependency on the cove renderer. Python 3.10 or later, NumPy and SciPy are required for the bake. The optional module validation uses Node and Dawn.

```sh
python bake/soil.py
python qa/soil_check.py
npm install --no-save --package-lock=false webgpu
node qa/soil-module.mjs
```

Load `matter-ground.js` as a classic script. Pass the bytes from `assets/soil` to `uploadMatterGround(device, bytes)`. Keep the returned GPUTexture for as long as required. At group 0, bind a repeating linear mip sampler at 2 and the two-dimensional array view at 27. Include `soil.wgsl` with your shader. When using `groundVisibility`, add the depth map at 3 and a linear less-equal comparison sampler at 4. The test in `qa/soil-module.mjs` shows both bindings in a minimal pipeline.

```wgsl
// Compute derivatives before any divergent material selection.
let uv = world.xz + world.y * vec2f(.53, -.47);
let dx = dpdx(uv);
let dy = dpdy(uv);
let foot = max(length(dx), length(dy));
let parallax = view.xz * (.032 / max(.27, dot(normal, view))) *
               (1. - smoothstep(.003, .017, foot));
let soil = matterGround(uv, dx, dy, parallax, limestoneMask,
                        1. - smoothstep(.093, .35, foot));
let albedo = soil.attr.rgb * soil.attr.rgb;
let roughness = soil.attr.a;
let slope = vec3f(soil.shape.x, dot(soil.shape.xy, vec2f(.53,-.47)), soil.shape.y);
let bumped = normalize(normal + slope - normal * dot(normal, slope));
let occlusion = soil.shape.a;
```

Use a continuous limestone mask in [0, 1]. In Mlaska 05 the terrain selects limestone on exposed faces, pine litter and packed earth on campsites, and keeps the original grain relief in loose beach sand. Wetness pools first in the low parts of the height channel. Vegetation is a separate pass.

The optional shadow helper assumes a square orthographic map with normalized depth and a centered edge fade. Its arguments are the receiver UV and depth, the derivatives of receiver depth with respect to UV, and a constant normalized depth margin. Use the geometric surface normal for that gradient. The Mlaska pass has 176 m lateral coverage, 270 m depth range and a 9 mm margin. For another projection, recalculate the gradient and bias.

## Regression checks

Run `python qa/soil_check.py`. It checks the material dimensions, mip energy, a triangular blend boundary and 16,384 synthetic planar receivers with N·L from 0.16 through 1. The latter test computes weighted bilinear depth comparisons over random subpixel positions. The original fixed bias yielded 12.43% false occlusion over this synthetic distribution. Receiver-plane compensation and a footprint margin yielded 0.00% in the same test. Steep slopes, silhouettes and discontinuous occluders still require visual inspection.

The full Camp Mlaska 05 demo uses this module in the terrain pass. Camera 3 with Broken cumulus at simulation tick 550 reproduces the previous banding in build 04. In the same lighting-only crop, mean absolute vertical luminance difference fell from 6.382 to 0.688 on an 8-bit scale. This diagnostic excludes surface colour and relief. The full demo and its recording bank are packaged separately.

## Close terrain with depth

For the depth path, concatenate `soil.wgsl` with `relief.wgsl` and declare `@group(0) @binding(1) var tiles:texture_2d_array<f32>;`. The sand input is layer 9 of a 512 × 512 array. Each RGBA texel stores the height at four corners of a 5 mm cell, ordered (0,0), (1,0), (0,1), (1,1). Values decode as (channel − 0.5) × 0.0113635 metres. The two triangles split along u + v = 1. The close path uses the first surface crossing along the viewing ray and measures directional screening toward the sun. It fades with pixel footprint, camera distance and grazing angle.

```wgsl
let uv0 = p.xz + BED_AXIS * p.y;
let gx = dpdx(uv0);
let gy = dpdy(uv0);
let foot = max(length(dpdx(p)),length(dpdy(p)));
let h = resolveBed(p,normalize(eye-p),upwardNormal,sun,gx,gy,foot,
                   distance(eye,p),limestoneMask,solidCover);
let finish = matterGround(h.uv,gx,gy,vec2f(0.),limestoneMask,1.);
let clip = viewProjection * vec4f(h.p,1.);
let fragmentDepth = clamp(clip.z/clip.w,0.,1.);
```

Write the new depth through `@builtin(frag_depth)`. Use `h.n` for the base normal, `h.sun` for direct visibility and `h.ao` for contact occlusion. Mix sand with the finish using `solidCover` (0 for sand, 1 for solid). Supply a zero parallax offset to avoid applying displacement twice. Lateral silhouettes and deep depressions still belong in the underlying geometry. Mlaska 05 subdivides the shoreline and builds the footprint bowls, rims and ruts before applying the ray intersection.

Run `python qa/bed-check.py` after the soil bake with NumPy, wgpu-py and an adapter. It checks 49,152 samples across four surface mixtures, using a synthetic sand field when the scene atlas is absent. The 95th percentile vertical residual must be less than 0.5 mm. This is a consistency test, not a measurement of real beach topography.

## Preventing material changes during camera motion

Keep a packed rock type and seed flat across each primitive. Run `python qa/rock-ids.py` to exercise perspective interpolation on sloping faces. On some GPUs a smoothly interpolated integer can land one floating-point step below its intended value. Applying floor at that point can select the previous texture layer. Take the integer part of a flat per-instance input and keep interpolated object coordinates in a separate varying. The 41-view check requires zero incorrect selections or same-face switches from the flat path.
