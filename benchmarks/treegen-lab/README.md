# TreeGen vegetation lab

This component lives in the same Residen3d checkout. It keeps SamG's original **Studio/playback** baseline separate from the Residen3d **asset ingestion** seam. It is not the final multi-biome scene and not a GPU speed benchmark.

## Run the author's own Studio

```powershell
node .\benchmarks\treegen-lab\run.mjs --studio
```

Git and Node 24 LTS are sufficient. This fetches the unmodified [ProcThreeTree v2.19.0](https://github.com/SamG-Coder/ProcThreeTree/releases/tag/v2.19.0) source at `8623be3`, installs its own lockfile, and opens the original application server. Use the localhost URL printed by Vite (starting at 8767; a busy port is skipped unless you supply `--port=...`). Its original editor, rendering options, shaders and optimizations are not rewritten by this launcher. This pin is separate from the original Ridge app's v2.14.0 dependency.

## Generate and verify Residen3d vegetation packets

Add CMake 3.28+ and a C++23 compiler to the machine running this check. For example, Visual Studio's C++ build tools on Windows or a recent GCC on Linux. No C++ or GPU test runs during the normal Studio launcher. Then:

```powershell
node .\benchmarks\treegen-lab\run.mjs --verify
```

The launcher fetches SamG's original [treegen-native](https://github.com/SamG-Coder/treegen-native/tree/bd580c71343e392be4e3b0e17b71cc99918298d3), generates fresh complete JavaScript reference assets with the author's golden tool, builds the Residen3d adapter against the original C ABI, then tests every emitted mesh attribute, full index buffer and every texture mip. Cache or packages from a different revision are not silently substituted. The mixed palette spans temperate, conifer, gum tree and coastal/meadow flower specimens. Default verification uses the author's ordinary 256-pixel fixture size; it does not claim that is Studio's highest texture quality.

Add **`--max-map`** to include an English Oak close-up with seed 814, all six 4096×4096 maps and the original 13-level foliage-albedo mip chain. This single case alone writes roughly 0.9 GB of reference/candidate output; allow additional room for the author checkout, compiler artifacts and the other fixtures. Large binaries are generated locally and not committed. The 4K install verification used ~1.45 GiB of peak process RSS and 37.3 s wall in the cloud: that includes regenerating the original JS sidecar and scanning both inflated files, not steady-state memory or per-frame cost. The adapter then aliases the owned packet; disk read and GPU upload remain copies. For the pin used here, GCC gets the missing standard fixed-width-integer include as a build flag; original sources and thread/optimization policy are unchanged.

The output directory printed after verification contains an audited `summary.json` and the `.rta` packets. The [receipts](./receipts) from the cloud verify the reference generator and adapter. Authored tolerance, not byte-perfect cross-generator equivalence, is reported: exactly matching indices but small permitted floating-point and per-channel image differences. A failed tolerance check is not releasable as a matched asset. No timing measurements are taken.

## Renderer seam

`installVerifiedPlant(originalTree, {golden, packet})` accepts a fresh original TreeGen object created from the exact recipe. It validates the candidate against the complete authored golden, verifies the original object matches that golden, then installs position/normal/color/UV and texture mip views backed by the Residen3d packet. There is no geometry decimation, texture conversion, or second material. It intentionally retains the author's exact index buffer/type, material/shadow objects, wind sidecar, and original texture sampler settings. It refuses a tree whose LODs or impostors have already been built; derive them after attaching the accepted asset. This avoids silently dropping author features that the native C ABI does not export. GPU upload still incurs the host/GPU transfer. This is asset ownership/transport, not a wholly independent renderer or an independent port of editor wind/rig/LOD generation.

A controlled software WebGL2 check rendered Common Poppy and English Oak at 512×288 from the original 256-map fixture, preserving the author-owned material shader/wind and a fixed shared light and camera: both images were byte-identical across author and packet lanes. It was not Studio/4K raster proof. Target GPU and intended integrated-scene verification are still needed. Both comparison lanes must consume the same exact world, shader pathways and sequence before performance is compared.

SamG-Coder and contributors wrote the original [ProcThreeTree](https://github.com/SamG-Coder/ProcThreeTree) and [treegen-native](https://github.com/SamG-Coder/treegen-native) programs, both MIT. The launcher keeps their notices and sources in their pinned checkouts without vendoring them.
