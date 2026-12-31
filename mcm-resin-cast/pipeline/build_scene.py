"""Build the 3D scene file that the web page loads.

    python build_scene.py --structures <folder> --states ../data/states --out ../data/scene.bin.gz

The cast on the page is the one the pockets come from: 5BK4, cast by cast_states.py. The file holds
one mesh per Mcm chain, one for the DNA, one per pocket of ring 1, the central channel, and three
maps the page draws its resin from:

    closed    where resin can't go: the protein, gaps too narrow for water, and the channel
    trim      how far each point lies past the limit set by the rolling sphere, 0 at the limit
    nutTrim   the same for the castle nuts, folded into one twelfth of their outline and half their height

It also holds the path of the sphere's center around each object at the height where it is drawn.
Coordinates are centered on the cylinder drawn around the protein. No atom coordinates are included.

Needs scipy, scikit-image and fast-simplification as well as numpy.
"""

import argparse
import gzip
import json
from pathlib import Path

import numpy as np
from scipy import ndimage

from cast_states import ATOM_SIZE, REFERENCE, ROLLING_RADIUS, collect_mcm, sweep_spaces
from meshing import ATOM_RADIUS, CENTER, mesh_field, pack_scene, smooth_voxels, surface_chain
from shared import RING_CHAINS, SECOND_RING_CHAINS, find_structure_file, read_cif_atoms

HALF_WIDTH, HALF_HEIGHT = 92, 120     # Angstroms, the box the maps cover
CHAIN_TRIANGLES = 6000
DNA_CHAINS = ("S", "O")
TRIM_LOW, TRIM_HIGH = -6.0, 45.0      # Angstroms past the limit, stored as 0 to 255
PATH_POINTS = 72
PATH_HEIGHT = {"mcm": -36.0, "nuts": 0.0}


def main():
    """CONTROLLER: Read the inputs, build every part, save one file"""

    def load_inputs():
        """SUB-CONTROLLER: Read arguments, structure, cast and the names of its pockets"""

        def read_arguments():
            """MODEL: Parse the command line (TERMINAL)"""
            parser = argparse.ArgumentParser(description=__doc__,
                                             formatter_class=argparse.RawDescriptionHelpFormatter)
            for name in ("--structures", "--states", "--out"):
                parser.add_argument(name, type=Path, required=True)
            return parser.parse_args()

        def read_pockets(folder):
            """MODEL: Voxels of the 5BK4 cast, and the ring 1 records that name its pockets (TERMINAL)"""
            stored = np.load(folder / f"{REFERENCE}.npz")
            records = json.loads((folder / "details.json").read_text())[REFERENCE.upper()]
            return stored["voxels"].astype(int), stored["origin"], [row for row in records if row["ring"] == 1]

        arguments = read_arguments()
        return (arguments, read_cif_atoms(find_structure_file(arguments.structures, REFERENCE)),
                *read_pockets(arguments.states))

    def build_protein_maps(chains):
        """SUB-CONTROLLER: The spaces of the cast, resampled on a 2 Angstrom grid around the cylinder"""

        def place_in_box(field, origin, fill):
            """MODEL: A field of the cast on the page's 1 Angstrom box, filled where the cast has no grid (TERMINAL)"""
            low = np.round(CENTER - origin).astype(int) - (HALF_WIDTH, HALF_HEIGHT, HALF_WIDTH)
            size = 2 * np.array([HALF_WIDTH, HALF_HEIGHT, HALF_WIDTH])
            box = np.full(size, fill, dtype=np.float32)
            start, stop = np.maximum(-low, 0), np.minimum(size, np.array(field.shape) - low)
            target = tuple(slice(a, b) for a, b in zip(start, stop))
            box[target] = field[tuple(slice(a + c, b + c) for a, b, c in zip(start, stop, low))]
            return box, origin + low - CENTER

        def halve(field):
            """MODEL: Mean of each 2 Angstrom cell (TERMINAL)"""
            nx, ny, nz = (n // 2 for n in field.shape)
            return field.reshape(nx, 2, ny, 2, nz, 2).mean(axis=(1, 3, 5))

        def measure_past_limit(outside):
            """MODEL: Signed distance past the rolling sphere's limit, positive where the sphere reaches (TERMINAL)"""
            return (ndimage.distance_transform_edt(outside) - ndimage.distance_transform_edt(~outside)).astype(np.float32)

        def trace_path(distance, origin):
            """MODEL: Radius of the sphere's center around the axis when it rests on the protein (TERMINAL)"""
            radii = np.arange(140, 20, -0.5)
            angles = np.arange(PATH_POINTS) * 2 * np.pi / PATH_POINTS
            path = []
            for angle in angles:
                place = np.column_stack([radii * np.cos(angle), np.full(len(radii), PATH_HEIGHT["mcm"]),
                                         radii * np.sin(angle)]) + CENTER - origin
                found = ndimage.map_coordinates(distance, place.T, order=1, mode="nearest")
                path.append(float(radii[np.argmax(found < ATOM_SIZE + ROLLING_RADIUS)]))
            return path

        identity = np.eye(3), np.zeros(3)
        watered, outside, channel, distance, origin = sweep_spaces(collect_mcm(chains, *identity)[0])
        closed, corner = place_in_box((~watered | channel).astype(np.float32), origin, 0)
        x, y, z = (np.arange(n) + corner[i] for i, n in enumerate(closed.shape))
        closed[~((x[:, None, None] ** 2 + z[None, None, :] ** 2 < 84 ** 2) & (np.abs(y)[None, :, None] < 111))] = 0
        past, _ = place_in_box(measure_past_limit(outside), origin, TRIM_HIGH)
        closed = np.round(halve(ndimage.gaussian_filter(closed, 0.8)) * 31) * 255 / 31
        trim = (halve(ndimage.gaussian_filter(past, 0.8)) - TRIM_LOW) / (TRIM_HIGH - TRIM_LOW) * 255
        return ({"closed": (closed.astype(np.uint8), 2, corner + 0.5),
                 "trim": (np.round(np.clip(trim, 0, 255)).astype(np.uint8), 2, corner + 0.5)},
                np.argwhere(channel), origin, trace_path(distance, origin))

    def build_nut_map():
        """SUB-CONTROLLER: The rolling sphere's limit around the castle nuts, by the same rule"""

        def fill_nuts():
            """MODEL: Voxels inside the outline of two castle nuts, holes closed; shape as in shaders.js (TERMINAL)"""
            x, y, z = np.meshgrid(np.arange(-112, 113), np.arange(0, 141), np.arange(-112, 113), indexing="ij")
            r, around = np.hypot(x, z), np.arctan2(z, x)
            sector = (np.mod(around / (np.pi / 3), 1) - 0.5) * np.pi / 3
            flat = np.maximum.reduce([np.abs(x * np.cos(a) + z * np.sin(a)) for a in np.pi / 6 + np.arange(3) * np.pi / 3])
            body = np.maximum(flat - 55, np.abs(y - 69) - 31)
            body = np.maximum(body, (r - 63.5 + np.abs(y - 69) - 24) * 0.7071)
            slot = np.maximum(np.abs(r * np.sin(sector)) - 7.5, y - 27.0)
            crown = np.maximum(np.maximum(r - 49, np.abs(y - 21) - 21), -slot)
            return np.minimum(body, crown) < 0

        def measure_past_limit(solid):
            """MODEL: Signed distance past the limit of a rolling sphere, both nuts at once (TERMINAL)"""
            both = np.concatenate([solid[:, :0:-1], solid], axis=1)
            free = ndimage.distance_transform_edt(~both)
            outside = ndimage.distance_transform_edt(free < ROLLING_RADIUS) <= ROLLING_RADIUS
            return (ndimage.distance_transform_edt(outside) - ndimage.distance_transform_edt(~outside)), free

        def fold(past):
            """MODEL: The field over radius 30 to 92, height 0 to 118 and angle 0 to 30 degrees from a notch (TERMINAL)"""
            r, y, a = np.meshgrid(np.arange(32) * 2 + 30, np.arange(60) * 2, np.arange(24) * np.pi / 6 / 23, indexing="ij")
            place = [r * np.cos(np.pi / 6 + a) + 112, y + 140, r * np.sin(np.pi / 6 + a) + 112]
            found = ndimage.map_coordinates(past, place, order=1, mode="nearest")
            return np.round(np.clip((found - TRIM_LOW) / (TRIM_HIGH - TRIM_LOW) * 255, 0, 255)).astype(np.uint8)

        def trace_path(free):
            """MODEL: Radius of the sphere's center when it rests on the crowns (TERMINAL)"""
            radii = np.arange(110, 30, -0.25)
            path = []
            for angle in np.arange(PATH_POINTS) * 2 * np.pi / PATH_POINTS:
                place = [radii * np.cos(angle) + 112, np.full(len(radii), 140), radii * np.sin(angle) + 112]
                found = ndimage.map_coordinates(free, place, order=1)
                path.append(float(radii[np.argmax(found < ROLLING_RADIUS)]))
            return path

        past, free = measure_past_limit(fill_nuts())
        return {"nutTrim": (fold(past), 2, np.zeros(3))}, trace_path(free)

    def build_meshes(chains, voxels, origin, records, channel, cast_origin):
        """SUB-CONTROLLER: One mesh per chain, pocket, the DNA and the channel"""

        parts = []
        for ring, names in ((1, {c: c for c in RING_CHAINS}), (2, SECOND_RING_CHAINS)):
            for subunit, name in names.items():
                field, corner = surface_chain(chains[name]["xyz"])
                parts.append(({"kind": "chain", "ring": ring, "subunit": int(subunit)},
                              mesh_field(field, corner, -ATOM_RADIUS, CHAIN_TRIANGLES)))
        field, corner = surface_chain(np.vstack([chains[name]["xyz"] for name in DNA_CHAINS]))
        parts.append(({"kind": "dna"}, mesh_field(field, corner, -ATOM_RADIUS, CHAIN_TRIANGLES)))
        for row in records:
            chosen = voxels[voxels[:, 0] == row["cast"], 1:]
            field, corner, level = smooth_voxels(chosen, origin)
            budget = int(np.clip(5 * len(chosen) ** (2 / 3), 60, 2400))
            parts.append(({"kind": "pocket", "subunit": row["subunit"], "pocket": row["pocket"],
                           "volume": len(chosen)}, mesh_field(field, corner, level, budget)))
        field, corner, level = smooth_voxels(channel, cast_origin)
        parts.append(({"kind": "channel", "volume": len(channel)}, mesh_field(field, corner, level, 6000)))
        return parts

    def save_scene(path, parts, content):
        """VIEW: Save the compressed file and report its size (TERMINAL)"""
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(gzip.compress(content, 9, mtime=0))
        triangles = sum(len(faces) for _, (_, faces) in parts)
        print(f"{len(parts)} meshes, {triangles} triangles, {path.stat().st_size / 1e6:.2f} MB")

    arguments, chains, voxels, origin, records = load_inputs()
    maps, channel, cast_origin, protein_path = build_protein_maps(chains)
    nut_map, nut_path = build_nut_map()
    parts = build_meshes(chains, voxels, origin, records, channel, cast_origin)
    rolling = {"radius": ROLLING_RADIUS, "low": TRIM_LOW, "high": TRIM_HIGH,
               "mcm": {"height": PATH_HEIGHT["mcm"], "path": protein_path},
               "nuts": {"height": PATH_HEIGHT["nuts"], "path": nut_path}}
    save_scene(arguments.out, parts, pack_scene(parts, {**maps, **nut_map}, {"rolling": rolling}))


if __name__ == "__main__":
    main()
