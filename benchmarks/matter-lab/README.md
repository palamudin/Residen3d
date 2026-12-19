# Matter Lab Studio

Grow a mineral slab, cut through the grains, then heat a patch of basalt and watch its surface change as it cools. The 160 × 160 × 84 lattice drives the material. A 160 × 160 film handles heat, flow and crust formation. Lighting uses a separate cache of surface interactions.

![Granite under studio lighting and molten basalt under the Ember rig](preview.jpg)

## Run the lab

Double-click **Start-Matter-Lab.cmd** on Windows. On any platform with Node.js 18 or newer, run this from the repository root.

```sh
node benchmarks/matter-lab/serve.cjs
```

Both launchers serve the self-contained [index.html](index.html) on the loopback interface and open your default browser. They prefer port 8765 and choose a free port when it is busy. Press Ctrl+C to stop. The lab runs offline and needs no npm install.

1. Pick **Basalt**, select **Heat** and drag across the top. Select **Cool** to quench a section. Use **Run** to let the film evolve or step it once.
2. Press **L** for the studio controls. Select **Light** and drag to change the key light. Press **G** to see indirect diffuse light at 3× gain.
3. Pause flow for a still. **Export maps** saves either a material ZIP, a selected channel or a lit viewport PNG up to 4,096 pixels on its long edge. Export painted edits before reloading.

## Bake maps for another renderer

Use Node.js 24 to generate the same six raw material maps offline. Run these examples from the repository root. The arguments select the recipe, seed, output width and optional number of lava steps.

```sh
node benchmarks/matter-lab/bake.cjs basalt 218 1024
node benchmarks/matter-lab/bake.cjs lava 218 2048 20
node benchmarks/matter-lab/bake.cjs all 218 1024 20
```

Recipes are `granite`, `basalt`, `porphyry`, `lava` and `all`. Choose a seed from 0 through 999999 and a size of 512, 1024 or 2048. Each recipe writes its maps and a small `Material.json` manifest to `materials/<Recipe>-<seed>-<size>-s<steps>/` in this directory. Repeating a command replaces that recipe's outputs. The step count affects only lava. Use the browser ZIP for hand-painted variants and custom cooling histories.

| File | Sampling | Interpretation |
| --- | --- | --- |
| Basecolor.png | sRGB | Diffuse colour before lighting |
| Normal.png | Linear | Tangent space, +Y. Remap RGB to −1 through +1 and normalize. |
| Height.png | Linear | Multiply normalized red by 6 and subtract 3 for displacement in lattice cells. |
| Roughness.png | Linear | Red is roughness. Invert for smoothness. |
| Occlusion.png | Linear | White is unoccluded. Apply to ambient light. |
| Emission.png | sRGB | Glowing material colour. Set radiance scale in the receiving renderer. |

Use repeat addressing and generate mipmaps for distant surfaces. Normalize filtered normals before shading. Keep studio lighting out of the base colour so the receiving scene can light the material. The manifest records generation settings and surface statistics. The PNGs hold the baked state.

## Performance and scope

The WebGPU renderer keeps a 30 MiB mineral field on the device. Each of 98,304 surface samples caches 16 neighbour weights. A lamp change can reuse these weights for both diffuse bounces. Camera changes upload a 256-byte packet. Crossing to another visible side refreshes lighting. A changed thermal film adds 400 KiB and invalidates the transfer table. Static views stop submitting work after refinement.

**Cloudsurf integration target** — Reserve 0.20 ms for material work and 0.80 ms for the rest of a 1 ms GPU frame. Measure the incremental cost on the same camera path, resolution and hardware with materials enabled and disabled. This is a proposed budget. The lab timer reports an asynchronous GPU sample from the compute passes through the fullscreen resolve. CPU simulation, staging uploads and display presentation fall outside that interval. The integrated flight scene needs its own measurements.

The height-field renderer uses GGX highlights, soft shadows, two local diffuse bounces per face, filtered emission and an approximate floor reflection. The side glow extrapolates the film. The model uses illustrative coefficients and omits full-scene path tracing. Browsers without WebGPU can use the SIMD WebAssembly renderer.

## Build and check

Run the following from `benchmarks/matter-lab` with Node.js 24.

- `node build.cjs` bundles the UI, simulation, WebGPU shader and precompiled WebAssembly into the standalone page.
- `node build.cjs --check` verifies that the page matches the source files.
- `node build.cjs --compile` rebuilds the kernels and page with Zig 0.14.1 on PATH. Alternatively set `ZIG` to the executable. The shared numeric source is [src/studio.k](src/studio.k). [src/compile.cjs](src/compile.cjs) emits C and WGSL using the language-specific wrappers.
- `node bench.cjs` verifies cached vs full relighting and strip vs full-frame captures, measures SIMD kernel medians and writes local test fixtures.
- On Linux x64, after generating fixtures, run `npm ci --prefix studio-check` then `node studio-check/validate.mjs`. Fifteen cases compare Dawn with SwiftShader against a full SIMD recomputation. The checks cover GPU uploads, cache states and RGB mean absolute error with a 0.05 threshold on an 8-bit scale. Software Vulkan timings are only useful for validation.

The [Resident renderer](../../src/index.html) supplies the staging ring and timer in [src/resident.js](src/resident.js). The [MIT notice](LICENSE-Resident.txt) is also included in the standalone page.
