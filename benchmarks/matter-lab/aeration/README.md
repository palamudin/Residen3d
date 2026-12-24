# Matter Lab · Aerated water

[Water 04](water/) couples the air inventory to the moving water in a 3D flume. [Foam 0.13](bench/) is the separate particle benchmark. Both run locally in a WebGPU browser.

| Experiment | Windows launcher | Node.js from this folder | Self-contained page |
| --- | --- | --- | --- |
| Water 04 | `Start-Water.cmd` | `node water/serve.cjs` | [water/index.html](water/index.html) |
| Foam 0.13 | `Start-Bubble-Bench.cmd` | `node bench/serve.cjs` | [bench/index.html](bench/index.html) |

## Coastal demonstration

[Camp Mlaska 12](../mlaska/) adapts the four gas populations to moving shoreline columns. Press **6** for the impact and **L** for the draining bubble network. Press **K** to follow foam as it splits around a rock. The depth-averaged beach uses the flume’s power-cell geometry in [a single film wherever patches join](../mlaska/foam.wgsl). See the [contact tests](../mlaska/qa/film-union.json) and [backwash checks](../mlaska/qa/foam-motion.json). The 3D impact experiment below remains available for comparison.

## Watch trapped air become foam

Let **Impact** pause at step 75. Compare **Aeration** and **Surface foam**, then choose **Pulse without new air · 35 steps**. The pulse pushes water down. Gas already in the water can still reach the surface. **Impact** restarts the test and restores the air supply.

| Drop impact at step 75 | After the pulse at step 110 |
| --- | --- |
| ![Aerated ring at impact](water/checks/impact-on.png) | ![Foam spreading as gas rises](water/checks/impact-afterflow.png) |

The [recorded run](water/checks/impact.json) shows submerged air decreasing from 5.30 to 3.46 mL as the foam gas inventory increases from 1.62 to 2.58 mL. These are model outputs. The gas follows the water in a one-way coupling. The [model notes](water/README.md) describe the assumptions, controls and checks.

## Rebuild

Run `python -B water/src/build.py` with Python 3.10 or later and `node bench/build.cjs` for the bubble bench. Keep the sibling `src/cells.wgsl` shader when rebuilding the water page. The prebuilt pages include their assets.
