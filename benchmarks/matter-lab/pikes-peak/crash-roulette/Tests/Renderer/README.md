# Opponent rendering checks

Run with Node 24 and the matching Pikes Peak HTML. All three harnesses execute embedded game code. The full driver checks use a mock DOM, canvas and GPU command sink with real world generation, rendering decisions and workers. They do not measure browser frame rate or image quality.

```sh
node draw.cjs ../../Pikes-Peak-Residen3d.html
node draw.cjs ../../Pikes-Peak-Residen3d.html "?inspect&impact=tear"
node draw.cjs ../../Pikes-Peak-Residen3d.html "?inspect&impact=contact"
node lite.cjs ../../Pikes-Peak-Residen3d.html '?lite&s=688'
node lite.cjs ../../Pikes-Peak-Residen3d.html '?lite&weather=mud&s=688'
node wake.cjs ../../Pikes-Peak-Residen3d.html
```

- **draw.cjs** loads the game and puts seven other cars around a cockpit camera. Four should enter the front view and three the rear mirror. The test validates per-car metadata and eight non-overlapping shadow tiles. Two independent dents generate separate output buffers. Repair restores the shared stock mesh. Removing the other drivers restores the solo shadow setup.
- **lite.cjs** checks projection and sprite selection with the reduced graphics renderer in bumper and look-back views. Canvas draws are intercepted.
- **wake.cjs** checks six surface combinations, reverse, braking, parking, unloaded wheels, distance gating, adherence to the shared emitter budget and the separation between rendering and car data. A second file argument can point to the original Surface 06 build. With this argument the case also compares the single-player particle data between versions.

Spray is a local camera effect. Each camera uses its existing volume and lighting. It estimates wheel scrub from transmitted steering, velocity, yaw and wheel spin. The solver never receives particle effects as input. The Lite path uses side-aware sprites and coarse depth sorting. The WebGPU path shares the original indexed Virek mesh across healthy cars. Each damaged visible rival requires an additional deformation output of about 16 MiB. Remote glass can break, but detailed cracks remain local to the driver.

## Tyre geometry

Run `python3 contact-gpu.py ../../Pikes-Peak-Residen3d.html` with Python, wgpu-py and Node. This executes the wheel vertex transform in isolation, with unused scenery texture reads replaced for software GPU compatibility. It samples the original rim sector and seven bands of the tyre against the reported bed at each impact. The release shader is unchanged by this diagnostic.

## Mud height and film coverage

Run `python3 mudshade-gpu.py ../../Pikes-Peak-Residen3d.html` with wgpu-py. The test executes the shader against known pressure values on both bases and compares height against an independent implementation of the film equation.
