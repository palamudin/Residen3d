#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${CC:=clang}"
"$CC" --target=wasm32-unknown-unknown -O3 -ffreestanding -nostdlib -Wall -Wextra -Werror \
  -Wl,--no-entry -Wl,--export-memory -Wl,--strip-all \
  -Wl,--initial-memory=131072 -Wl,--max-memory=131072 \
  -Wl,--export=input_ptr -Wl,--export=reflection_ptr -Wl,--export=temporal_ptr \
  -Wl,--export=graph_ptr -Wl,--export=cut -Wl,--export=reinitialize -Wl,--export=plan \
  graph.c -o graph.wasm
