## Research and attribution

- [AllWeatherJS](https://github.com/maxliebscher/AllWeatherJS/tree/8e715ffa6f6e8761f96f9fff88a0ad16f54db00a) supplies the MIT solar and atmosphere code in vendor. The cloud renderer is a separate implementation informed by Cloudsurf. The MIT notices are included in the HTML.
- [SmartImposter-WebGPU](https://github.com/SamG-Coder/SmartImposter-WebGPU) informed the depth-aware vegetation work. [Solstice](https://github.com/SamG-Coder/solstice) informed the mix of screen traces and cached light. This implementation uses three regular probe grids and its own signed volumes.
- [CORTAO](https://github.com/carbonengine/CORTAO) and the [November 2026 announcement](https://fenris.com/news/2026/fenris-creations-reveals-cortao-open-source-rendering-technology-for-dynamic-game-worlds) informed the circular-occluder experiment. This smaller implementation uses a facing-disk angular test and has no reference prepass, bent-normal output or reference filter.
- [Three GT-VBAO](https://github.com/norio/three-gtvbao), [screen-space indirect lighting with visibility bitmasks](https://arxiv.org/abs/2301.11376) and [XeGTAO](https://github.com/GameTechDev/XeGTAO) informed the visibility options.
- The [SIGGRAPH 2026 rendering course](https://www.realtimerendering.com/advances/s2026/index.html) and [October 2026 RADIANT paper](https://arxiv.org/abs/2610.32075) were reviewed. The scene uses no trained GI model, neural upscaler or vendor ray-reconstruction SDK.

