#!/bin/sh
# Build Resident2d: C -> one wasm module (no Emscripten, no libc), inlined into one HTML page.
#   src/2d/sim2d.c + src/2d/index.html  ->  dist/2d/index.html  (open at /2d/ next to Resident3d)
set -e
cd "$(dirname "$0")"
mkdir -p dist/2d
clang --target=wasm32 -O3 -msimd128 -ffast-math -fno-builtin -nostdlib -Wl,--no-entry \
  -Wl,--initial-memory=67108864 -Wl,--max-memory=67108864 -o dist/2d/sim2d.wasm src/2d/sim2d.c
python3 - <<'PY'
import base64
b = base64.b64encode(open('dist/2d/sim2d.wasm', 'rb').read()).decode()
open('dist/2d/index.html', 'w').write(open('src/2d/index.html').read().replace('__SIM2D_WASM_BASE64__', b))
PY
ls -l dist/2d
