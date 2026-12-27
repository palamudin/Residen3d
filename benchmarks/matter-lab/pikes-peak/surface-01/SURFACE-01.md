# Pikes Peak · Surface 01 (review, not main)
 
Open **Pikes-Peak-Surface-01.html** in desktop Chrome or Edge. It starts at 400 m on warm-lit wet gravel. The normal steering and throttle inputs work. Drive once, turn around, cross the two lines again. **Crash-Roulette-Surface-01.html** preserves the race menu; use a local run, not a mixed-version room. The original HT24 Virek model and keyboard settings are unchanged.

## One surface state

The route profile, signed dry ruts and existing wheel-authored mud pressure in road coordinates feed one definition of solid bed height, local water level, compaction and banked material. The vehicle reads the solid bed for support, not the pool's optical surface. Free water feeds grip and drag; existing movement and the tyre stamps cut and pile the bed. New rendered ruts and wet coverage use the same numeric inputs. The GPU reuses the existing Matter Lab mineral columns (2.5 mm detail), shaded bank material, sky lighting and reflections. Mineral relief is suppressed in standing water and fades with distance; the wheels do not react to pixel-scale stones individually. A puddle forms where the local surface is below the water level. This is not a lateral water-flow solver or measured soil calibration. Live mud marks are session state. Dry gravel's existing saved-rut path is unchanged.

## Matched rendering cost

In the **Pikes Peak** HTML append `?surfaceBench` to the file URL, click **Run surface benchmark**, then repeat at `?surfaceBench&surface=stock`. Keep the viewport, device and browser fixed. The harness uses the stock driver for both four-second fixed-step setup tapes, then records the same fixed car pose and 144 pressure samples, with identical chase and low camera sequences. Five warm-up images per view are discarded. Repeat each mode three times, alternating order. If the JSON says **Lite** or there are no GPU samples, it is not a GPU score. Compare GPU span, `scene`/road/`bed` passes, mineral uploads, and CPU submission p50/p95. This measures steady-state and camera-change rendering, not overall driving FPS; use F8 in ordinary play to check frame pacing separately. The shared/stock driving responses intentionally differ, so they are not the basis for the matched GPU comparison. 

This review build does not alter the core vehicle solver, Unity, or use Astra's new mesh. Whole-scene WebGPU capture and the Matter Lab visual comparison remain to be done on the hardware renderer. The software renderer is only a functional check, not the quality bar.

## Rebuild from source

From the root of this review branch, with Python 3:

```sh
python benchmarks/matter-lab/pikes-peak/surface-01/install.py benchmarks/matter-lab/pikes-peak/index.html Pikes-Peak-Surface-01.html
python benchmarks/matter-lab/pikes-peak/surface-01/install.py benchmarks/matter-lab/pikes-peak/crash-roulette/Crash-Roulette.html Crash-Roulette-Surface-01.html
```

The source entry points are inherited untouched from keyboard review commit `5f3d8f12fca962935aa993532d7474cacb916044`. The generated files are self-contained. Test programs use Python Playwright or Node with Dawn (`webgpu`); `VULKAN=1` enables the numerical dispatch in `validate.mjs`. Node/Dawn does not test the browser surface or full runtime rendering.
