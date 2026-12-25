# Virek studio

Run from the kit root with Node 24, Python 3.12, NumPy, Pillow with FreeType support for WOFF2, and wgpu-py 0.31. A headless Mesa adapter works. Only give the script a trusted game file. It evaluates the game's mesh and physics code.

```sh
python3 -B Tests/KitPreview/preview.py Pikes-Peak-Residen3d.html Virek.png --sheet
python3 -B Tests/KitPreview/preview.py Pikes-Peak-Residen3d.html Detail.png --kits 03 --views rear front side --width 1152
```

The first command renders an 18-view contact sheet at 2496 × 2654. The second compares Tarmac and Mud. Available indices are 0 Tarmac, 1 Gravel, 2 Rain, 3 Mud, 4 Deep Snow, 5 Ice and 6 stock. Custom widths are per view and must be multiples of 64. Further views include tail, nose and roof. Use `--samples 1` if the adapter lacks 4× multisampling.

The harness extracts the authored body, close wheel set, bolt-on index lists, vehicle shaders, embedded typefaces and grade from the standalone file. It renders each selection on a level floor, with static wheel poses from the fitted tyre radius and ride trim. The parked car uses the same local shadow pass as the game. A virtual softbox lights the floor and supplies the sky reflections. The title and row labels use the game's typefaces.

The studio omits the mountain, weather, dynamic damage, racing camera, motion effects and screen-space lighting. This checks actual kit appearance from reproducible angles. It does not measure frame pacing or test the race's kit-switch controls.
