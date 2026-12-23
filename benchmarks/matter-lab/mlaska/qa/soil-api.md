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
