# Mlaska 13 frame pacing

## What a frame means

One submitted image represents one camera pose and one simulation time. The FFT runs before both opaque views. The mooring shader samples that spectrum in both passes. The reflected view, two roughness levels, eye view, surface, occlusion and finish run in order on one WebGPU queue. The mirror is omitted underwater. A stationary camera can reuse its conservative visibility lists. A saturated two-frame queue defers the entire draw.

The water worker integrates at 200 steps per simulated second. It emits an endpoint every five steps and buffers up to four intervals ahead, or 100 ms of simulation. Changes to wave forcing can therefore take up to this much extra simulated time to arrive. The renderer samples the bracketing packets at a fractional tick. It interpolates stone positions and roll, wetness, silt, wave vertices, contacts and matching foam carriers. It decodes the two packed film stocks separately. It takes discrete bin membership from the nearer packet. At a grid remap it also uses the nearer surface, avoiding interpolation between unrelated vertices. Fluid forces and collisions still run at their own fixed rates.

If less than 50 ms of solved water remains, the clock eases playback down and reserves part of the last interval. Physical speed may drop under sustained CPU load. A long stall can still exhaust useful motion. Pause and Still hold time even if a worker reply arrives. A returning tab consumes at most 60 ms on the first draw.

## Reflections

The mirror stores object radiance with coverage in alpha. Its clear colour is transparent black. A sky ray fills uncovered area after filtering. This avoids classifying an averaged depth between a hull and the former 5000 m sky sentinel. The eye buffer keeps radial depth for queries. The mirror uses the same MSAA switch as the eye view. A three-tap filter uses unresolved FFT slope variance and footprint to choose a continuous level in a three-level pyramid.

Ray mode adapts the [Pikes Peak reflection search](../../pikes-peak/source/reflections.wgsl) to metric range. It bisects the first crossing, checks depth error and viewport margins, and filters neighbours with compatible depth. Reprojecting the hit into the mirrored view reduces confidence in a second, displaced highlight. The screen hit and signed-distance fallback fade into the current planar result. Thin, occluded and off-screen objects can still be approximate. No previous colour image is blended over moving geometry.

## Read a capture

Run **Y · Moorings** with **Moonlit bay**, **Native** resolution and **Physical** speed. Take a stationary 20-second capture, then repeat while panning. Repeat in Ray, with rough weather, and with the camera underwater. Save the JSON after each capture. Use the same resolution, camera and settings for comparisons.

| Field | How to interpret it |
|---|---|
| `pacing.mirrorDraws`, `pacing.aboveWater` | Must match. Both are zero for a fully submerged run. |
| `pacing.unpairedOrStale`, `pacing.maxUniformSkewMs` | Expect zero. These compare the two view packets, wind and simulation clock. |
| `pacing.heldAnimationFrames`, `pacing.longestHoldFrames` | Repeated shader times while animation was requested. Target zero. |
| `pacing.solverLimitedFrames`, `pacing.solverLeadP05Ms` | Slowed advances and low-end remaining solved time. Check both if the scene slows down. |
| `displayedTicksPerSecond`, `solverStepsPerSecond` | Presented motion versus worker throughput. Physical playback targets 200. The two counts can differ by queued work. |
| `p95FrameMs`, `skips`, `gpuP95Ms` | Check the 8.33 ms target and backpressure alongside GPU cost. The browser callback interval is a submission proxy. GPU completion and monitor delivery are separate measurements. |
| `gpuPassMs.reflection` | Sampled mirror plus roughness pyramid time. The pass now runs on every above-water submission. |

## Applying the test to Tarmac Lab

Carry the pose timestamp through the vehicle, wheels, cockpit, mirrors, shadows and motion vectors. Permit cached lighting only when the transition is shared by all views. Count skipped submissions separately from repeated poses. Test a parked camera with traffic, a moving camera passing reflective barriers, and a stressed physics worker. A high callback rate alone cannot establish smooth motion.

Run `node qa/frame.cjs` and `node qa/interpolate.cjs --solver` from the demo directory. With Dawn installed, run `node qa/validate.mjs` and `node qa/validate.mjs wall` against a packed build. These inspect the command order, both view clocks, the benchmark export, Still convergence, mode changes and resource validation. They do not measure display speed.
