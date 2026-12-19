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

## Author Mud on the shared Ridge device (untimed)

```sh
node benchmarks/ridge-flight/run.mjs --world-mud
# Open the printed URL with /world.html?quality=high.
# Preview Mud from Meadow; switch lanes with Frame graph while the image is frozen.
```

This is the exact author **5 × 5 m concrete slab** (not yet terrain-wide mud), with the authored slow-drag scenario at a stable Meadow site visible at flight pose 500. The launcher pins `SamG-Coder/Mud@3e440e034ce74adcdd35e0850c00fc0e4548a1bb` and checks the exact pristine author Git revision, then re-compiles and byte-compares all **16 original nonrender CUDA kernel artifacts**. It changes only the CUDA-render camera, screen footprint, display coverage and distance outputs before compiling the 17th kernel. Its complete heightfield march, concrete, objects, colour, mips and material/shading sections remain intact. It retains the original 512² mud/water solver, 1024² live material maps and all three fully mipmapped 4096² authored atlases (one **268,435,452-byte** GPU storage buffer). The exact original author host update and dispatch code uses two 120 Hz base steps per 60 Hz Ridge pose, four substeps per base step where the original slow-drag code requests them, and the original one fine material-advection pass per pair. The application adds fixed replay ticks; renderer switches do not advance or reset them.

Both lanes consume the same color/depth buffer handles and device. The dedicated post-weather world stage compares the Mud hit against real Ridge opaque/water depth and passes the nearer hit to fire clipping and the existing temporal resolve. No GPU→CPU material copy is needed; the camera upload and original dispatch settings still have CPU-side traffic. Exact author studio illumination is kept on the slab; shared lighting/reflections/shadows across the scene remain post-integration work, as do vegetation transitions, natural shoreline sediment and visual scene acceptance. Full author material needs an adapter supporting **at least 12 compute storage bindings, 268,435,452 bytes for storage binding and max buffer size**, plus enough total memory for Ridge itself; no automatic composition with smaller textures. The production build refuses inadequate adapters. `--world-fire` keeps the original separate fire-only review profile and default device limits.

Verification here: original Mud check and 17-kernel Pages package, exact source tests, real authored terrain attachment and camera ray checks, depth/canvas source checks, production builds. Shader-module and compositor pipeline checks can run on Dawn null, but its 8-buffer/128-MiB storage limits prevent allocating the full original Mud workstation. No full Mud screenshot, GPU parity, or timings are claimed. Do not use these previews to compare renderer speed.

### Run the exact original references separately

From the same repository root, **open one original at a time**. These are pristine visual and functional originals, not A/B timings or substitute scene assets:

| Command | Original profile |
|---|---|
| `node benchmarks/ridge-flight/run.mjs --source=mud` | **Fine · 1280 × 832** (highest original); same 512² and 1024² simulation and three 4096² atlases. |
| `node benchmarks/ridge-flight/run.mjs --source=sand` | **Wind & light → High**, not automatic: 320 mesh segments, 8,000 animated wind particles, authored transmission and full lighting. |
| `node benchmarks/ridge-flight/run.mjs --source=water` | Original CUDA/WebGPU Clearwater (SamG-Coder and Lumaris); select **Resolution → 1440p (2560 wide)** for the highest authored output. Original FFT, foam, clouds and independent weather. Native CUDA build is not started by this command. |

SandDune and Clearwater have been checked with their unchanged build/test commands, not integrated in the combined world. The original SandDune shaders are WebGL2 and its authored glass-box workload is not a coastline render. The world still shows the original Ridge sea; it does not count that as a Clearwater port. The runner fetches upstream revisions on demand. No large demo packs, private paths, textures or cached packages are added to Residen3d.
