# Authored Ridge + RealFire integration (untimed)

This is an opt-in shared scene, not the requested whole-world renderer benchmark.
It retains Ridge terrain, authored foliage, sea, sky and render-graph defaults.
RealFireThreeJS by Samuel Grahame is pinned to `7a1f993a80726dd694d2384ee2dd3c24ada5682d` and kept unmodified. Its standalone Studio is a separate author quality reference, with its own studio floor, settings and post processing.

```sh
node benchmarks/ridge-flight/run.mjs --fire-reference
# Open the printed URL with /?quality=high for the author's reference.
node benchmarks/ridge-flight/run.mjs --world-fire
# Open the printed URL with /world.html?quality=high for the untimed combined preview.
```

Both combined lanes share one adapter/device, one Ridge scene, one flight clock, and the same two original RealFire solver states (Hearth and Smolder at seeded Beach ridge tree roots). The preview begins at the Beach anchor (pose 1800); the flight starts at pose zero and runs the same 5,580-pose authored route. In a fixed paused preview comparison, switching lane changes only the scheduler and cuts temporal history; it does not reset or advance fire. High is the author preset, not a cloud-friendly substitute: each volume is 64 × 128 × 64, uses the original 24 pressure iterations, the 0.035 m ray step and four shadow samples. Renderer-only browser APIs use a GPU handle to the original Three solver buffer on the same device; neither density nor temperature is read back to the CPU. Original vertex/light transport properties are not intentionally adjusted. These are fixed tree-root emitters, not a model of spreading fire.

The fire pass reads Ridge's resolved color and per-pixel multisampled opaque/water depth and composites both volumes in per-ray entry order before temporal resolve. It clips the actual authored volumetric light march at world depth, in place of the studio floor plane; the studio camera/floor, background and tonemapping cannot be carried unchanged into the scene. The present color transfer/compositor is provisional: no matched author-bloom/HDR acceptance, terrain/canopy illumination from fire, inter-plume shadowing, or fire spread. Thin glass/transparency, partial coverage at geometry edges and motion history need independent verification. No visual or performance claim for a renderer derived from this page. The world flag explicitly rejects the original Ridge workload, checkpoint or timing recorders so an incomplete workload cannot be reported as equivalent.

Verification: untouched upstream npm build, production Ridge and Ridge+Fire builds, deterministic fixed and replay clock assertions, two exact author-volume source extractions, native C/stock graph insertion at the same stage, and the original 5,580-frame seeded scene command trace unchanged without the option. Dawn null-device validation compiled the two-volume optical/compositor pipeline; this does not render. `world/fire-gpu-seam-receipt.json` is a narrower earlier cloud test (one emitter, synthetic opaque depth); it validates actual compute+original optical payload and full opaque occlusion, not the current dual-emitter Ridge image. Full combined hardware visuals and workload equivalence remain unverified; timing stays disabled.
