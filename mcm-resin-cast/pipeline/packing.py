"""Exact recoding of the page's 3D files, so that gzip makes them smaller.

    python packing.py ../data/scene.bin.gz ../data/partners.bin.gz ...

Nothing is rounded or dropped. Each coordinate, corner number and trim cell is stored as its
difference from the one before it, which leaves many small numbers that compress well. Adding
them up again returns the same bytes, and `encode_scene` checks that before it returns.
animation/model/scene-file.js undoes the same steps in the browser.

A recoded file sets the top bit of its first four bytes, the header's length. A page from
before the change then reports that the part can't start, where it would otherwise draw noise.
"""

import argparse
import gzip
import json
from pathlib import Path

import numpy as np

CODED = 0x80000000


def encode_scene(content):
    """CONTROLLER: A packed scene in its smaller form"""

    def encode_rows(block):
        """MODEL: Rows of three 16-bit numbers as differences from the row above, low bytes apart from high (TERMINAL)"""
        rows = np.frombuffer(block, "<i2").reshape(-1, 3)
        steps = np.diff(rows, axis=0, prepend=np.zeros((1, 3), "<i2"))
        folded = ((steps << 1) ^ (steps >> 15)).astype("<u2").T        # small either way becomes small and positive
        return b"".join((column & 255).astype("u1").tobytes() + (column >> 8).astype("u1").tobytes() for column in folded)

    def encode_cells(block, shape):
        """MODEL: Bytes of a map as differences along x, then y, then z (TERMINAL)"""
        cells = np.frombuffer(block, "u1").reshape(shape[::-1])
        for axis in (2, 1, 0):
            cells = np.diff(cells, axis=axis, prepend=np.uint8(0))
        return cells.tobytes()

    layout = read_layout(content)
    if layout["coded"]:
        return content
    coded = b"".join([
        np.array([layout["header"] | CODED], "<u4").tobytes(), content[4:layout["points"]],
        encode_rows(content[layout["points"]:layout["faces"]]),
        encode_rows(content[layout["faces"]:layout["maps"]]),
        content[layout["maps"]:layout["trim"]],
        encode_cells(content[layout["trim"]:layout["rest"]], layout["shape"]),
        content[layout["rest"]:]])
    if decode_scene(coded) != content:
        raise ValueError("The recoded scene does not return the original bytes.")
    return coded


def decode_scene(content):
    """CONTROLLER: The bytes `encode_scene` was given; a plain scene comes back as it is"""

    def decode_rows(block):
        """MODEL: The rows `encode_rows` was given (TERMINAL)"""
        low, high = np.frombuffer(block, "u1").reshape(3, 2, -1).transpose(1, 0, 2).astype("<u2")
        folded = low | (high << 8)
        steps = (folded >> 1) ^ (0 - (folded & 1)).astype("<u2")
        return np.cumsum(steps, axis=1, dtype="<u2").T.tobytes()

    def decode_cells(block, shape):
        """MODEL: The map `encode_cells` was given (TERMINAL)"""
        cells = np.frombuffer(block, "u1").reshape(shape[::-1])
        for axis in (0, 1, 2):
            cells = np.cumsum(cells, axis=axis, dtype="u1")
        return cells.tobytes()

    layout = read_layout(content)
    if not layout["coded"]:
        return content
    return b"".join([
        np.array([layout["header"]], "<u4").tobytes(), content[4:layout["points"]],
        decode_rows(content[layout["points"]:layout["faces"]]),
        decode_rows(content[layout["faces"]:layout["maps"]]),
        content[layout["maps"]:layout["trim"]],
        decode_cells(content[layout["trim"]:layout["rest"]], layout["shape"]),
        content[layout["rest"]:]])


def main():
    """CONTROLLER: Recode files that are already built"""
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("files", nargs="+", type=Path)
    for path in parser.parse_args().files:
        before = path.stat().st_size
        path.write_bytes(gzip.compress(encode_scene(gzip.decompress(path.read_bytes())), 9, mtime=0))
        print(f"{path.name}: {before // 1000} KB to {path.stat().st_size // 1000} KB")


# === SHARED FUNCTIONS ===

def read_layout(content):
    """MODEL: Where each block of a packed scene starts; without maps the last blocks are empty (TERMINAL)"""
    first = int(np.frombuffer(content, "<u4", 1)[0])
    length = first & ~CODED
    header = json.loads(content[4:4 + length])
    points = 4 + length
    faces = points + 6 * sum(part["points"] for part in header["parts"])
    maps = faces + 6 * sum(part["triangles"] for part in header["parts"])
    closed, trim = (int(np.prod(header[name]["shape"])) if name in header else 0 for name in ("closed", "trim"))
    return {"coded": bool(first & CODED), "header": length, "points": points, "faces": faces, "maps": maps,
            "trim": maps + closed, "rest": maps + closed + trim, "shape": header.get("trim", {"shape": [0, 0, 0]})["shape"]}


if __name__ == "__main__":
    main()
