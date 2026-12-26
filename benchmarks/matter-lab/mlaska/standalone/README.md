# Mlaska 32 · shingle air and foam turnover

Standalone WebGPU **review candidate**, not a native game integration. Open Camp-Mlaska-32.html in a WebGPU browser. Press **P** for impact, **L** for retreat, **Space** to pause, and **.** for a 5 ms step. Under **M → Foam layers → Shingle birth / foam stock**, orange identifies recent local birth; cyan is total wet plus drained surface stock, not an age marker.

The **Shingle entrainment** toggle switches only the added local source. Turning it off leaves the water and existing film intact; for a clean comparison reload with the switch off before the first wash. Air capture = 0 disables all gas births. Neither changes the liquid solver. The verified v31 build remains the starting baseline.

### What changed

Positive local wet discharge, velocity head, exposed height and coverage drive new air, without requiring a tracked lip. Air budgets are bounded by the available gas capacity; real collision and roller deposition take precedence in overlapping cells. Any dry, deep, weak or merely seaward flow cannot emit via this source. Existing fine and coarse bubbles rise, wet froth drains into lace, and both are transported and lost by the pre-existing solver. A fragment chart redistributes already-existing foam around packing edges during fresh run-up without painting another white return layer.

The packing map condenses the **static** shingle atlas into 23,040 bytes once at startup. It is effective bed roughness, not a per-pebble solve. Animated clasts and optional presentation density do not update the emitter map. Material/threshold and tide settings are tuned simulations, not a field calibration. Gas litres are ambient-equivalent solver units, not measured real volumes. Neither smoothness on a target RTX GPU nor photoreal parity is claimed.

### Reproduce

Run from this archive root:

    python3 src/build.py
    sha256sum -c SHA256SUMS
    node qa/layers32.cjs Camp-Mlaska-32.html
    node qa/arrival31.cjs Camp-Mlaska-32.html
    node qa/foam-front.cjs Camp-Mlaska-32.html
    node qa/shore32.cjs Camp-Mlaska-32.html
    node qa/wash32.cjs Camp-Mlaska-32.html
    node qa/cohort32.cjs Camp-Mlaska-32.html

The matched 13-second worker replay preserves the liquid state arrays, mass budget, contact sites and onset ticks exactly as this source toggles. The 0.5-second thin-sheet test over the actual packed shore has no tracked lip. With a nominal initial 1.02 m/s, local shingle adds 36.83 modeled L and leaves 374 active cells; 0.14 m/s and reverse 0.78 m/s produce zero in that same test.

The cohort test marks existing gas at 20 s and mirrors each phase transfer and moving face in the exact worker using QA-only instrumentation. By 48 s only 3.29 of the original 254.48 modeled L are still present with new births continuing, inside 297.12 L of total stock. Cutting all births at 20 s leaves 3.28 L at 48 s with the same water trajectory. Mean occupancy above the 0.35 mm equivalent film threshold for late wet shoulder cells was 82.9% with births versus 11.8% without. Those are solver-cell fractions, not white-pixel estimates.

### Paired screenshots

Use the same local browser and static-pebble tier. The control is the **same** build with its actual checkbox switched off. Avoid concurrent SwiftShader captures.

    python3 qa/view.py Camp-Mlaska-32.html --chromium /path/to/chromium --size 480 270 --query pebbles=off --tag candidate32 --shots breaker:5.2 backwash:6.35 --layers 19 --warm 0 --out qa/final-views
    python3 qa/view.py Camp-Mlaska-32.html --chromium /path/to/chromium --size 480 270 --query pebbles=off --tag control32 --shots breaker:5.2 backwash:6.35 --layers 19 --warm 0 --click shingleFoam --out qa/final-views
    python3 qa/compare32.py

See README-31.md for the original tide, spectra and asset lineage.
