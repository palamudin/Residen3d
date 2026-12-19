# GPU pixel classification

The [SDF planet](../sdf-planet/) uses this WebGPU module to spend full ray marches on edges and uncertain pixels. All decisions come from the current view. The camera can cut, turn around or change resolution without reprojecting an old image.

## What runs

1. The guide pass traces every other pixel, alternating the horizontal offset on successive rows. Each RG32Uint texel holds a display RGB8 value, an eight-bit material ID and the bits of a linear f32 distance.
2. An 8×8 workgroup checks the four axial neighbors of each remaining pixel. Different IDs, out-of-range neighbors, nonpositive depths, depth spans over 32 projected pixel widths or color spans over 20 levels in any channel request a full trace. Stable surfaces use the four-color average. Four sky samples must also pass a wider silhouette check before the sky shader runs on the current ray.
3. Each group reserves a contiguous range in a storage buffer. The same dispatch writes the number of 128-thread blocks for a subsequent indirect dispatch. A full queue holds one job per guide texel. No CPU count readback, sort or overflowing edge pool is needed.
4. A final screen triangle interleaves guides and results. The optional diagnostic colors the four actions.

An isolated feature that misses all tested neighbors can disappear. Display-space averaging can soften texture or highlight detail and produce shimmer in motion. Use a full-rate reference for comparisons. The estimates are unsuitable for physics, collision, object picking or a depth buffer.

## Applying it to another renderer

Combine the scene WGSL, [dispatch.wgsl](dispatch.wgsl) and a scene adapter when creating the shader module. The [planet adapter](../sdf-planet/checkerboard.wgsl) implements the required functions. Positions are full-resolution pixel centers.

| Function | Contract |
| --- | --- |
| `vertex` | Draw a full-screen triangle from three vertex indices. |
| `pixelView()` | Return the full output size, the projected width of one pixel at unit distance, and a flag for the diagnostic view. |
| `sampleSurface(pos)` | Return a shaded guide. Use ID 0 for a miss and IDs 1–255 for surfaces. Distance is linear along the ray. |
| `sampleSky(pos)` | Evaluate the background without a surface trace. |
| `tracePixel(pos)` | Trace and shade an uncertain pixel from scratch. |

Keep scene bindings in group 0 at indices 0–8. Pass `createPixelWork` in [pipeline.mjs](pipeline.mjs) the combined module, presentation format, optional shader constant variants, and the `sky` and `view` bind entries used by the classifier and presentation pass. A scene has immutable full-trace `entries` and a zero-based `variant`. Use explicit texture LODs because the deferred trace runs in compute.

Call `select(width,height)` on resize. If it returns null, use full-rate rendering. Otherwise `encode(encoder,scene,firstTimestamp)` records the guide, classification and deferred work and returns the pipeline and bind group for the final triangle. End timing there. Dispose the module when the renderer is released.

The allocation is `16 × ceil(width / 2) × height + 16` bytes before driver padding. That is 15.82 MiB at 1080p and 63.28 MiB at 4K. The size check covers texture, buffer, binding and dispatch limits. The [hardware test](../sdf-planet/pixels-check.cjs) includes odd and one-pixel targets, 4K all-edges frames, material, depth and lighting discontinuities, and repeated camera cuts.
