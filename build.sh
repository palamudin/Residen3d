#!/bin/sh
# Build: C -> two wasm modules (no Emscripten, no libc), then inline both into one HTML page.
#   sim_st.wasm  single-threaded, owns its memory (works anywhere, e.g. the claude.ai artifact)
#   sim_mt.wasm  imports a *shared* memory so N workers run step() on slices in parallel
#                (needs a cross-origin-isolated page: run `python3 serve.py`)
set -e
cd "$(dirname "$0")"
mkdir -p dist
MEM="-Wl,--initial-memory=134217728 -Wl,--max-memory=134217728"
CF="--target=wasm32 -O3 -msimd128 -ffast-math -fno-builtin -nostdlib -Wl,--no-entry"
clang $CF $MEM -o dist/sim_st.wasm src/sim.c
clang $CF $MEM -matomics -mbulk-memory -Wl,--import-memory -Wl,--shared-memory -o dist/sim_mt.wasm src/sim.c
python3 - <<'PY'
import base64
b = lambda f: base64.b64encode(open(f,'rb').read()).decode()
html = open('src/index.html').read().replace('__SIM_WASM_BASE64__', b('dist/sim_st.wasm')).replace('__SIM_MT_WASM_BASE64__', b('dist/sim_mt.wasm'))
open('dist/index.html','w').write(html)
PY
rm -f dist/sim.wasm
ls -l dist
# Resident2d (dist/2d/index.html) builds alongside: see build2d.sh
sh ./build2d.sh
