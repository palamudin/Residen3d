# Surface 03 · Read the road ahead

**What went wrong:** The expensive material columns are a small cache around the near view, and the fragment shader fades that close treatment from 9 to 14 m and with the projected pixel footprint. Mud's older mid-distance mineral fallback also removes the pebble shapes when its longest footprint gets too wide. The result in the wheel screenshot is a line where stone shape and sheen collapse into the base texture. Enlarging the columns alone would be expensive, and cannot make a physically subpixel pebble visible at a grazing angle.

**What changed:** The near treatment and contact geometry stay in place. The road shader now carries forward visible differences in highlight, grain and material rather than carrying the whole close mesh-equivalent:
 
- **Gravel / wet gravel:** world-anchored pale stones and sun-facing facets bridge the near fade. At grazing angles, fewer individual pebbles resolve. The shader filters into larger patches of pale aggregate, not bigger fake pebbles or random point sparkles. Physical rut pressure suppresses loose aggregate; the free-water read masks it in puddles.
- **Wet hard road:** grazing sky highlights are confined to reconstructed free-water ribbons. Damp material is not a second diffuse puddle mask.
- **Ice / snow:** blue-grey reflective glaze and dull frost remain distinct from bright diffuse powder and its compressed tracks. The new cues follow the existing weather and tread field. They do not alter its coefficients.

No new atlas, extra full-screen pass, enlarged relief cache or camera-dependent change to traction. Handbrake and manual assist from Surface 02 are preserved. This is a material readability change, not a pedestrian or gameplay change.

## Driver review

Open the main standalone, press **Z** for the cockpit or cycle **C** to the two wheel views. Compare the same approach first with the normal file, then with `?noReadAhead` appended. The direct Crash Roulette edition retains its race menu. In a local run use the same road and lighting and check transition visibility before steering or braking. Compare dry gravel, wet gravel, a wet paved ribbon, ice and snow. Reject any result that adds sparkle flicker, shifts pebble patches during a camera cut, or confuses ice with snow.

## Evidence and scope

- The complete packed shader validates in both modes, and the original CPU/WGSL surface math regression still passes.
- The software WebGPU **cue-only** test drives the real shader functions against a projected cockpit-height footprint. Pale aggregate samples remain above threshold at 18–44 m and metre-scale variations reach farther; **not** a claim that individual pebble geometry is resolved at 44 m. The test also rebases the road origin by 128 m without moving the pattern.
- Chromium Lite exercises pickup of both cockpit and wheel cameras and uses the existing stone texture to carry a cheaper contrast cue. It verifies the drive and 120 contact samples are identical with the new display cues on or off. Lite is not a full visual comparison.
- Full-view hardware WebGPU timing and perceptual sign-off are still pending. The intended gain is reading the material earlier, not a claimed FPS increase.

Rebuild: use the Surface 02 installer and control patch first. Then run the Surface 03 installer, for example:

```sh
python benchmarks/matter-lab/pikes-peak/surface-03/install.py Pikes-Peak-Surface-02.html Pikes-Peak-Surface-03.html
```

Use the corresponding input for Crash Roulette. For software shader checks use Node/Dawn (`webgpu`), a Vulkan adapter, and `VULKAN=1`. For the per-file browser checks set the optional `CHROMIUM` executable path and run `browser-check.py`.
