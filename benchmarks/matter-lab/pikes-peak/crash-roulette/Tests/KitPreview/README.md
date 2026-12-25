# Virek studio

Run from the kit root with Node 24, Python 3.12, NumPy, Pillow with FreeType support for WOFF2, and wgpu-py 0.31. A headless Mesa adapter works. Only give the script a trusted game file. It evaluates the game's mesh and physics code.

```sh
python3 -B Tests/KitPreview/preview.py Pikes-Peak-Residen3d.html Virek.png --sheet
python3 -B Tests/KitPreview/preview.py Pikes-Peak-Residen3d.html Detail.png --kits 03 --views rear front side --width 1152
```

The first command renders an 18-view contact sheet at 2496 × 2654. The second compares Tarmac and Mud. Available indices are 0 Tarmac, 1 Gravel, 2 Rain, 3 Mud, 4 Deep Snow, 5 Ice and 6 stock. Custom widths are per view and must be multiples of 64. Further views include tail, nose and roof. Use `--samples 1` if the adapter lacks 4× multisampling.

The harness extracts the authored body, close wheel set, bolt-on index lists, vehicle shaders, embedded typefaces and grade from the standalone file. It renders each selection on a level floor, with static wheel poses from the fitted tyre radius and ride trim. The parked car uses the same local shadow pass as the game. A virtual softbox lights the floor and supplies the sky reflections. The title and row labels use the game's typefaces.

The studio omits the mountain, weather, dynamic damage, racing camera, motion effects and screen-space lighting. This checks actual kit appearance from reproducible angles. It does not measure frame pacing or test the race's kit-switch controls.

## Compare tree impacts

With the archived R13 alongside the current release, run the following command from the kit root.

```sh
python3 -B Tests/KitPreview/impact.py Pikes-Peak-Residen3d-R13.html Pikes-Peak-Residen3d-R15.html Virek-Impacts-R15.png
```

The [tree fixture](../local-impact.cjs) drives the stock Virek into the same tree at three lateral offsets on dry tarmac. Each run starts at 120 km/h before contact. The sheet measures three-dimensional displacement at two front rail nodes in car coordinates and counts the wheels still attached. An attached wheel can have damaged steering or carry no load.

Each column uses the selected release's solver, WebGPU panel deformation kernels, wheel and glass state, body mesh and shading. The studio fixes the chassis pose, lights and viewing angle within each pair. It omits detached debris, terrain, trees and motion effects so the remaining structure stays visible. This is a comparison of game behaviour. These measurements do not predict damage to a real vehicle.
