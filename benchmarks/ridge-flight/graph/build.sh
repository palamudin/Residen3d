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
"$CC" --target=wasm32-unknown-unknown -O3 -ffreestanding -ffp-contract=off -fno-math-errno -nostdlib -Wall -Wextra -Werror \
  -Wl,--no-entry -Wl,--export-memory -Wl,--strip-all -Wl,--initial-memory=131072 \
  -Wl,--export=__heap_base -Wl,--export=forest_camera -Wl,--export=forest_select \
  forest.c -o forest.wasm
"$CC" --target=wasm32-unknown-unknown -O3 -ffreestanding -ffp-contract=off -fno-math-errno -nostdlib -Wall -Wextra -Werror \
  -Wl,--no-entry -Wl,--export-memory -Wl,--strip-all \
  -Wl,--initial-memory=983040 -Wl,--max-memory=983040 \
  -Wl,--export=grass_heights_ptr -Wl,--export=grass_blades_ptr -Wl,--export=grass_flowers_ptr \
  -Wl,--export=grass_flower_count -Wl,--export=grass_grow grass.c -o grass.wasm
"$CC" --target=wasm32-unknown-unknown -O3 -ffreestanding -ffp-contract=off -fno-math-errno -nostdlib -Wall -Wextra -Werror \
  -Wl,--no-entry -Wl,--export-memory -Wl,--strip-all -Wl,--initial-memory=131072 -Wl,--max-memory=131072 \
  -Wl,--export=camera_pose_ptr -Wl,--export=camera_clip_ptr -Wl,--export=camera_packet_ptr \
  -Wl,--export=camera_prepare camera.c -o camera.wasm
