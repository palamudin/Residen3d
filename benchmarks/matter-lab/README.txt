MATTER LAB STUDIO   /   LOCAL EDITION

Extract the whole ZIP first. On Windows 10 or 11 double-click Start-Matter-Lab.cmd.
The launcher uses Windows PowerShell and opens the default browser. Keep the
console open while testing. Close it or press Ctrl+C when finished.

The server listens on 127.0.0.1 only. It prefers port 8765 and automatically
selects a free port if needed. Use the address printed in the console to try
another browser. No package install, administrator rights or internet needed.

For an optional alternative, open a terminal in this folder and run
    node serve.cjs
This works on Windows, macOS and Linux with Node.js 18 or newer.

Press L for Lighting and scroll to Renderer to see the active backend.
Resident / WebGPU indicates GPU rendering. Wasm / SIMD128 is the CPU fallback.
Press G to isolate indirect illumination. Use Heat to paint the top of the
granite slab. Pause flow for still refinement and up to 4,096 px PNG exports.

The single page is the unchanged Matter Lab Studio 0.2 build. Changes to a
sample live in the tab. Export what you want to keep before reloading.
