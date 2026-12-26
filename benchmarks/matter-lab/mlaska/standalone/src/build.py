"""Assemble the standalone Camp Mlaska page using only the standard library."""
import base64
import gzip
import hashlib
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent


def read(name):
    return (ROOT / name).read_text(encoding="utf-8")


def expand(name):
    # Include the controls and shader fragments before encoding script strings.
    return re.sub(r"%%([A-Za-z0-9_.-]+)%%", lambda m: read(m[1]), read(name))


def encode_file(path):
    return base64.b64encode(path.read_bytes()).decode("ascii")


def bank_source(name):
    # Standalone archive inputs take precedence. A Git checkout reuses the
    # same public asset bytes rather than duplicating them as base64 blobs.
    if (ROOT / name).is_file():
        return read(name)
    shared = ROOT.parent.parent
    if name == "blob222":
        order = ("atlas", "bed", "rock", "near", "far", "sky", "puffs",
                 "island", "foam", "bore", "focus", "soil", "arbor", "boughs", "rind")
        assets = {key: encode_file(shared / "bank" / (key + ".bin")) for key in order}
        assets["sim"] = (shared / "assets" / "sim.b64").read_text(encoding="ascii").strip()
        return "const assets=" + json.dumps(assets, separators=(",", ":")) + ";"
    order = ("bats", "birds", "blackbird", "camp", "cicadas", "crickets", "fish",
             "hvar", "lap", "patio", "pond", "roll", "shingle", "shore")
    clips = {key: encode_file(shared / "audio" / (key + ".mp3")) for key in order}
    return "const mlaskaClips=" + json.dumps(clips, separators=(", ", ": ")) + ";"


def load(match):
    name = match[1]
    if name == "blob222":
        data = bank_source(name)
        assert data.endswith("};")
        atlas = (ROOT / "silt.bin").read_bytes()
        assert len(atlas) == 4 * 256 * 256 * 4
        payload = bytearray(gzip.compress(atlas, compresslevel=9, mtime=0))
        payload[9] = 3  # Keep the gzip platform byte identical across OSes.
        encoded = base64.b64encode(payload).decode("ascii")
        return data[:-2] + ',"silt":"' + encoded + '"};'
    if name == "blob226":
        return bank_source(name)
    if name.startswith("blob"):
        return read(name)
    return json.dumps(expand(name) if name == "wgsl" else read(name), ensure_ascii=False)


if __name__ == "__main__":
    target = Path(sys.argv[1] if len(sys.argv) > 1 else "Camp-Mlaska-32.html")
    page = re.sub(r"@@([A-Za-z0-9]+)@@", load, expand("main.html"))
    assert "<title>Camp Mlaska · Residen3d</title>" in page
    raw = page.encode("utf-8")
    target.write_bytes(raw)
    print(target.name, len(raw), hashlib.sha256(raw).hexdigest())
