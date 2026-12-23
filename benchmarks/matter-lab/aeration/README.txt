Matter Lab Water 04 and Foam 0.13
=================================

Extract the whole ZIP before launching. Use a WebGPU browser with hardware
acceleration. Everything runs locally. Both Windows launchers use Windows
PowerShell on loopback. Closing the console stops the local web server.

1. Start-Water.cmd opens the main experiment. It settles the tank, releases
   a drop and pauses on the first impact. Use the view menu to inspect
   Aeration, Surface foam or Bubble mix. Toggle Show foam cells on the
   Water · SDF view to isolate the surface layer at the same instant.

2. Press Pulse without new air · 35 steps under Air entrainment. This
   disturbs the same water with entrainment set to zero. Look for a drop
   in submerged air while more gas reaches the surface. Use Impact to
   return to the initial test and restore air production.

3. Press Pulse to push the water once. Tick Stir water and drag to push
   the water at different locations. Choose Still water to start with a
   quiet surface. Breaker runs the longer wave and shore test. Copy stats
   copies a sample. Save state downloads the gas field and water inventory.

4. Start-Bubble-Bench.cmd opens the separate 0.13 high-count bubble bench.
   Water caps are smaller. Soap film retains its old scale. This is the
   independent particle benchmark, separate from the actual flume.

For macOS or Linux, use node water/serve.cjs or node bench/serve.cjs.
The water/index.html and bench/index.html files are also standalone if
your browser permits local WebGPU. The source is included in each folder.
See water/README.md for simulation details, checks and modelling limits.
