MATTER LAB   /   FRACTURE AND SURFACE STUDIO 0.3

Extract the whole ZIP first. On Windows 10 or 11 double-click Start-Matter-Lab.cmd.
The launcher uses Windows PowerShell and opens the default browser. Keep the
console open while testing. Close it or press Ctrl+C when finished.

The server listens on 127.0.0.1 only. It prefers port 8765 and automatically
selects a free port if needed. Use the address printed in the console to try
another browser. No package install, administrator rights or internet needed.

For an optional alternative, open a terminal in this folder and run
    node serve.cjs
This works on Windows, macOS and Linux with Node.js 18 or newer.

FRACTURE LAB
Replay starts the frozen timber experiment from tick 0. Drag in the
scene to orbit, use right-drag to pan and scroll to zoom. Select a preset
to run it, or click the chart to inspect a tick. Press the left and right
arrows outside a control to step between recorded states.

Try Deep freeze with Press travel set to 0%. Select Volume, move the
timeline to its end, then Pin run. Set Water saturation to 0%. The dashed
line keeps the wet sample visible as a reference. Event matrix explains
the measured changes. Export run saves a picture, settings, cell positions,
bond failure times and the full history. A pinned trace is also included.

The preset and seed define the starting specimen. Editing a parameter
repeats the experiment and returns to the chosen tick. The mechanics
model uses illustrative values and needs WebAssembly SIMD. The 3D view
uses WebGPU where available and falls back to software rendering.

SURFACE STUDIO
Choose Surface studio for the mineral slab and lava. Press L for Lighting
and scroll to Renderer to see the backend. Press G to isolate indirect
light. Use Heat and Cool on the top face. Pause for sharper stills and map
exports. Click Fracture lab to return to the same experiment.

All runs stay in memory. Export results you want to keep before reloading.
See README.md for model details, controls, batch runs and source checks.
