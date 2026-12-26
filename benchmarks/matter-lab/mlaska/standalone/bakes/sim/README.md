# Mlaska local flume

This tool simulates two short 3D impacts for the beach renderer. Each run starts with a moving crest, projects the flow against a fixed collision bed, and records the exposed liquid and airborne droplets.

Run from the `sim` directory on a little-endian Linux host with C++17. The optional proof plots require Python, NumPy and Pillow.

```sh
g++ -O3 -ffp-contract=off -std=c++17 -Wall flume.cpp -o flume
./flume impact.f32 > impact.log
./flume --shingle spill.f32 > spill.log
python3 proof.py impact.f32
python3 proof.py spill.f32
```

The seed is fixed. The reference files were built with GCC 14.2. Changing floating-point contraction, compiler or math library can change the fine spray. The two optional arguments after the filename are grid pitch in metres and the number of pressure iterations. A fast tuning run can use `./flume --shingle test.f32 0.018 18`. Keep the defaults when regenerating the shipping data.

## Recorded motion

| Property | Rock impact | Shingle spill |
| --- | --- | --- |
| File | `impact.f32` | `spill.f32` |
| Collision bed | 10 overlapping rock lobes and toes | 19 pebbles on a rising bed |
| Initial parcels | 157,478 | 107,904 |
| Initial volume | 90.15 L | 47.95 L |
| Fine drops created | 2,972 | 11,021 |
| Recorded liquid + fine tracks | 5,735 + 2,457 | 4,096 + 4,096 |
| Main motion | Up, then out to sea | Forward through the gaps between pebbles |
| Height fade range | 0.62 to 0.75 m | 0.27 to 0.34 m |

Both files contain 32 consecutive frames of 8,192 tracks with four little-endian 32-bit floats per track, in X, Y, Z, radius order. Distances are metres, Y points up, X runs along the shore, and positive Z points uphill. Frames are 25 ms apart from 0 through 775 ms. The first and last frames have zero radius. A track keeps its index throughout the recording. Interpolate the position and the radius together. Outside a visible interval the position stays at the nearest endpoint or bridges a masked gap. A zero radius means invisible.

The plots show projected particle density before shading. The proof script checks size, finite values, bounds, per-track motion, active frames, peak timing and fade. The X/Z view of the spill shows the sheet splitting into fingers as it crosses the pebbles.

## How the solver works

- Each substep scatters mass and momentum to a staggered 13.5 mm grid. Gravity, solid boundaries and a 30-pass projected successive over-relaxation pressure solve update the face velocities. Cells open to air have zero exterior pressure. Clamping tension lets thin jets detach from the rock.
- The motion update combines FLIP velocity increments with a small density-dependent PIC blend. Liquid parcels split or merge as they cross depth bands. Nominal spacing near the surface is 6.75 mm, increasing to 13.5 mm in the deepest band. Each deep parcel carries up to eight times the water of a surface parcel.
- Exposed, fast, strained liquid may shed a smaller ballistic droplet. The parent loses the transferred mass and takes recoil. Detached droplets experience gravity and size-dependent drag. The log reports mass balance across liquid, spray and outflow, including droplets absorbed at the bed.
- A weighted sample of whole trajectories retains only the visible part of the event. The carrier radius is an optical reconstruction radius. The visibility fade, speed limits and secondary breakup are tuned visual approximations. The reservoir, bed and static obstacles are absent from the clips.
- Both bakes depict a local impact against representative fixed obstacles. Replay uses the local orientation and scale of the live event. This tool does not solve collisions with each moving scene pebble during playback.
