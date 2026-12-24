"""Read the real underwater shaft cache in two frozen Rock garden frames."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

import numpy as np

QA = Path(__file__).resolve().parent


def compare(folder):
    def read(tag):
        name = folder / f"rock-{tag}-0-550.png.f16"
        arr = np.fromfile(name, dtype="<f2").reshape(512, 512, 4)
        assert np.isfinite(arr).all()
        return arr.astype(float)
    # Eye Z moves from -85.4 to -85.75. The grid snaps from -85 to -86 m.
    a, b = read("start"), read("move")
    before, after = a[:-8], b[8:]
    delta = np.abs(before-after)
    print(json.dumps(dict(view="Rock garden", time_s=2.75, z_move_m=-.35,
                          texels=delta.shape[0]*delta.shape[1], channels=delta.shape[2],
                          mean=float(before.mean()), std=float(before.std()),
                          changed_texels=int(np.count_nonzero(delta.max(axis=2))),
                          max_abs=float(delta.max()),
                          unregistered_mean_abs=float(np.abs(a-b).mean())), indent=2))
    assert before.std() > .01 and np.abs(a-b).mean() > .005
    assert delta.max() < .001


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=QA.parent)
    parser.add_argument("--frames", type=Path, help="Keep the readbacks here")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        folder = args.frames or Path(tmp)
        folder.mkdir(exist_ok=True, parents=True)
        env = dict(os.environ, EXT="png", SHAFT_DUMP="1", PREFIX=str(folder / "rock"))
        subprocess.run(["node", str(QA / "render.cjs"), str(args.source), "864",
                        "9:0:0:550:1:start", "9:0:0:550:1:move:-0.35"],
                       env=env, check=True, stdout=sys.stderr)
        compare(folder)
