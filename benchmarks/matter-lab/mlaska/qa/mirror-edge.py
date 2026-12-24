"""Compare the water at the viewport sides against the same rays in a wider view.

Requires an offline build, Node + Playwright/Chromium, NumPy and Pillow.
Run from the demo root. Optional --source selects an earlier packed build.
The same time, eye, vertical FOV and pixel height keep both crops registered.
"""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image

QA = Path(__file__).resolve().parent
SHOT = ["Moorings", [2.65, 1.36, -1.68], [11.25, -3.0, -101.68], 0.96]
WIDTH, WIDE, HEIGHT = 896, 1120, 504
MODES = {"live": "1", "ray": "ray"}


def capture(source, prefix, width):
    env = dict(os.environ, RENDER_SHOT=json.dumps(SHOT), RENDER_HEIGHT=str(HEIGHT),
               EXT="png", PREFIX=str(prefix))
    subprocess.run(["node", str(QA / "render.cjs"), str(source), str(width),
                    "1:6:0:550", "1:6:1:550:1:ray"], check=True, env=env,
                   stdout=sys.stderr)


def frame(prefix, suffix, w):
    with Image.open(f"{prefix}-{suffix}-6-550.png") as im:
        assert im.size == (w, HEIGHT)
        start = (w - WIDTH) // 2
        return np.asarray(im, dtype=np.float64)[:, start:start+WIDTH, :3]


def measure(narrow, wide):
    luma = np.array([.2126, .7152, .0722])
    # The water under both dark headlands, below the boats and above the surf.
    delta = (narrow[257:286] - wide[257:286]) @ luma
    result = {}
    for name, region in [("left", delta[:, :32]), ("right", delta[:, -32:])]:
        result[name] = dict(mean_bias=round(float(region.mean()), 3),
                            mean_abs_error=round(float(np.abs(region).mean()), 3))
    # A broad black mask would also suppress a bright edge. Check that the
    # warm window reflections and the reflected shore are still present.
    lamps = narrow[244:260, 590:710]
    result["warm_pixels"] = int(np.count_nonzero((lamps[:, :, 0] > 90) &
                                                 (lamps[:, :, 0] > lamps[:, :, 2] + 35)))
    result["passed"] = (all(result[s]["mean_abs_error"] < 5 for s in ["left", "right"])
                        and result["warm_pixels"] > 12)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=QA.parent)
    parser.add_argument("--frames", type=Path, help="Keep the four PNG readbacks here")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        folder = args.frames or Path(tmp)
        folder.mkdir(exist_ok=True, parents=True)
        narrow, wide = folder / "edge", folder / "wide"
        capture(args.source, narrow, WIDTH)
        capture(args.source, wide, WIDE)
        data = report(narrow, wide)
        print(json.dumps(data, indent=2))
        if not all(row["passed"] for row in data["results"].values()):
            raise SystemExit(1)


def report(narrow, wide):
    return dict(shot=SHOT, tick=550, weather="Moonlit bay", width=WIDTH,
                reference_width=WIDE, height=HEIGHT, rows=[257, 286], edge_width=32,
                results={mode: measure(frame(narrow, suffix, WIDTH), frame(wide, suffix, WIDE))
                         for mode, suffix in MODES.items()})


if __name__ == "__main__":
    main()
