# Exact Three WebGPU seam (private development)

This validates one real renderer boundary. The experimental Wingsuit hardware comparison is available at /wingsuit.html?showcase=1&three=1 under **Review Three opaque vs Residen3d**, and does not produce GPU timings. The standard coast review is unchanged.

Three **r187** `WebGPURenderer.render()` handles a normal `Scene` of the shared streamed terrain, mesh foliage, depth-impostor and grass packets. Scene enumeration, RenderObjects, interleaved attribute/index allocation, pipeline creation and caching, target ownership, and GPU command emission are original Three. Material construction uses the pinned node-builder hook to attach the same literal WGSL module and the backend entry-point hooks to keep its exact `vertex` and `pixel` names. There is no TSL recreation of density, material or lighting maths. Existing scene GPUResource groups enter through explicit imported BindGroups; the renderer does not rebuild these buffers or duplicate their uploads.

A retained 4× MSAA `rgba16float` opaque attachment, `rgba8unorm` ambient fraction and `depth24plus` depth are exposed as the same underlying texture handles. `resolveColorBuffer` and `resolveDepthBuffer` are off. Short-range contact and other downstream passes can sample those 4× textures without an inserted copy, screenshot or implicit resolve. The bridge only supports the pinned core WebGPU path and fails if Three falls back to compatibility/WebGL or a format or sample count differs.

`node --test showcase/engine-three/terrain-test.mjs` runs the original Three code with a strict command descriptor recorder. The recorder validates the exact assembled shader, pipeline entry points, two imported groups, render target formats/counts and clear alpha, draw ordering/counts, byte-exact vertex/index payloads and shared-index lifetime through page changes. Nothing rasterizes.

## Scope and remaining acceptance gate

- Three owns opaque scene rendering; shadow, reflection, native FFT/GI/contact/cloud compute, water and temporal grade remain shared. Three writes the common 4× attachments before native weather/post begin. Device submission order is part of each backend's actual work, not normalized for timing.
- The command recorder verifies exact compiled shader source and imported authored vegetation command shapes, and traces the moving coast's active terrain and shared post against the C-owned source path. The visual flow rejects differences in full position/input/shader/geometry or final checkpoints. It has not run a driver/motion comparison.

- Keep the shared sun/ambient/optics compute kernels byte-identical and feed them from engine-owned opaque/depth resources. Three's backend can consume an explicitly passed device, but core-feature capability must be checked when requesting that device in **both** lanes. Three should not fall back or force an extra resolve.
- Verify a full tree/grass/coastal route on actual hardware, with matching commands, resource hashes, captures, temporal history, and identical 1920 × 1080 settings. Neither this terrain scope nor the existing raw Ridge/Residen3d scheduler A/B is a complete engine comparison.
