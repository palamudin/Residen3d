#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${CC:=clang}"
"$CC" --target=wasm32-unknown-unknown -O3 -nostdlib -Wall -Wextra -Werror \
  -Wl,--no-entry -Wl,--export-memory -Wl,--strip-all \
  -Wl,--initial-memory=1179648 -Wl,--max-memory=1179648 \
  -Wl,--export=route_ptr -Wl,--export=max_poses -Wl,--export=seal_route \
  -Wl,--export=frame_ptr -Wl,--export=frame_for_elapsed flight.c -o flight.wasm
