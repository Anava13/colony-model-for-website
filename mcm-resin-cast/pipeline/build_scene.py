"""Build the 3D scene file that the web page loads.

    python build_scene.py --structure <5bk4.cif> --mold <mcm_external_mold_spheres.mrc>
                          --pockets ../data/pockets.npz --out ../data/scene.bin.gz

The file holds one mesh per Mcm chain, one for the DNA, one per pocket, the central channel, and
a 2 Angstrom map of the space closed to the drawn resin: the channel, the protein,
and the gaps between atoms that are too narrow for a water molecule. Coordinates are centered on
the cylinder used for the cast. No atom coordinates are included.

Needs scipy, scikit-image and fast-simplification as well as numpy.
"""

import argparse
import gzip
import json
from pathlib import Path

import fast_simplification
import numpy as np
from scipy import ndimage
from skimage.measure import marching_cubes

from shared import RING_CHAINS, SECOND_RING_CHAINS, read_cif_atoms

CENTER = np.array([139.3, 139.2, 132.3])  # axis and middle of the casting cylinder
RADIUS, HALF_HEIGHT = 88.75, 115.8
ATOM_RADIUS = 2.5        # Angstroms, atom center to protein surface
WATER_RADIUS = 1.4       # Angstroms, gaps a water molecule can't enter are drawn closed
CHAIN_TRIANGLES = 6000
DNA_CHAINS = ("S", "O")
UNIT = 0.01              # Angstroms per stored coordinate step


def main():
    """CONTROLLER: Read the inputs, build every part, save one file"""

    def load_inputs():
        """SUB-CONTROLLER: Read arguments, structure, mold and pockets"""

        def read_arguments():
            """MODEL: Parse the command line (TERMINAL)"""
            parser = argparse.ArgumentParser(description=__doc__,
                                             formatter_class=argparse.RawDescriptionHelpFormatter)
            for name in ("--structure", "--mold", "--pockets", "--out"):
                parser.add_argument(name, type=Path, required=True)
            return parser.parse_args()

        def read_pockets(path):
            """MODEL: Pocket table and grid (TERMINAL)"""
            stored = np.load(path)
            return stored["voxels"].astype(int), tuple(stored["shape"]), stored["origin"]

        def read_mold(path, shape):
            """MODEL: The external cast as an x, y, z mask (TERMINAL)"""
            data = np.fromfile(path, dtype="<f4", offset=1024)
            return data.reshape(shape[::-1]).transpose(2, 1, 0) > 0.5

        arguments = read_arguments()
        voxels, shape, origin = read_pockets(arguments.pockets)
        return (arguments, read_cif_atoms(arguments.structure), voxels, origin,
                read_mold(arguments.mold, shape))

    def build_volumes(chains, mold, origin):
        """SUB-CONTROLLER: Find the channel and the space closed to resin"""

        def measure_distance_to_protein():
            """MODEL: Distance from each voxel to the nearest Mcm atom, without DNA (TERMINAL)"""
            names = list(RING_CHAINS) + list(SECOND_RING_CHAINS.values())
            atoms = np.vstack([chains[name]["xyz"] for name in names])
            empty = np.ones(mold.shape, dtype=bool)
            empty[tuple(np.round(atoms - origin).astype(int).T)] = False
            return ndimage.distance_transform_edt(empty)

        def find_channel(distance):
            """MODEL: The largest space inside the cylinder that the external cast left out (TERMINAL)"""
            x, y, z = (np.arange(n) + origin[i] - CENTER[i] for i, n in enumerate(mold.shape))
            inside = ((x[:, None, None] ** 2 + z[None, None, :] ** 2 < RADIUS ** 2)
                      & (np.abs(y)[None, :, None] < HALF_HEIGHT))
            labels, _ = ndimage.label(inside & ~mold & (distance > ATOM_RADIUS))
            return labels == 1 + np.argmax(np.bincount(labels.ravel())[1:])

        def map_closed_space():
            """MODEL: Fraction of each 2 Angstrom cell closed to the outer resin, 0 to 255 (TERMINAL)"""
            x, y, z = (np.arange(n) + origin[i] - CENTER[i] for i, n in enumerate(mold.shape))
            within = ((x[:, None, None] ** 2 + z[None, None, :] ** 2 < (RADIUS - 5) ** 2)
                      & (np.abs(y)[None, :, None] < HALF_HEIGHT - 5))
            reached = distance > ATOM_RADIUS + WATER_RADIUS       # where a water molecule's center fits
            protein = ndimage.distance_transform_edt(~reached) > WATER_RADIUS
            closed = ndimage.gaussian_filter((within & (protein | channel)).astype(np.float32), 0.8)
            nx, ny, nz = (n // 2 for n in closed.shape)
            cells = closed.reshape(nx, 2, ny, 2, nz, 2).mean(axis=(1, 3, 5))
            return (np.round(cells * 31) * 255 / 31).astype(np.uint8)

        distance = measure_distance_to_protein()
        channel = find_channel(distance)
        return channel, map_closed_space()

    def build_meshes(chains, voxels, origin, channel):
        """SUB-CONTROLLER: One mesh per chain, pocket, the DNA and the channel"""

        def surface_chain(atoms):
            """MODEL: Distance field of one chain on a 1 Angstrom grid, negated so inside is high (TERMINAL)"""
            corner = np.floor(atoms.min(axis=0)) - 6
            size = np.ceil(np.ptp(atoms, axis=0)).astype(int) + 13
            empty = np.ones(size, dtype=bool)
            empty[tuple(np.round(atoms - corner).astype(int).T)] = False
            return ndimage.gaussian_filter(-ndimage.distance_transform_edt(empty), 1.0), corner

        def smooth_voxels(indices):
            """MODEL: Smoothed voxels, and the level that keeps their volume (TERMINAL)"""
            corner = indices.min(axis=0) - 3
            field = np.zeros(np.ptp(indices, axis=0) + 7, dtype=np.float32)
            field[tuple((indices - corner).T)] = 1
            field = ndimage.gaussian_filter(field, 0.8)
            ranked = np.sort(field.ravel())[::-1]
            return field, corner + origin, float(ranked[len(indices) - 1:len(indices) + 1].mean())

        def mesh_field(field, corner, level, triangles):
            """MODEL: Surface at one level, simplified and centered (TERMINAL)"""
            points, faces, _, _ = marching_cubes(field, level)
            faces = faces[:, ::-1]
            if len(faces) > triangles:
                points, faces = fast_simplification.simplify(
                    points.astype(np.float32), faces.astype(np.int32),
                    target_count=triangles)
            edges = points[faces]
            signed = np.einsum("ij,ij->i", edges[:, 0], np.cross(edges[:, 1], edges[:, 2])).sum()
            return points + corner - CENTER, faces if signed > 0 else faces[:, ::-1]

        parts = []
        for ring, names in ((1, {c: c for c in RING_CHAINS}), (2, SECOND_RING_CHAINS)):
            for subunit, name in names.items():
                field, corner = surface_chain(chains[name]["xyz"])
                parts.append(({"kind": "chain", "ring": ring, "subunit": int(subunit)},
                              mesh_field(field, corner, -ATOM_RADIUS, CHAIN_TRIANGLES)))
        field, corner = surface_chain(np.vstack([chains[name]["xyz"] for name in DNA_CHAINS]))
        parts.append(({"kind": "dna"}, mesh_field(field, corner, -ATOM_RADIUS, CHAIN_TRIANGLES)))
        for subunit, number in np.unique(voxels[:, :2], axis=0):
            chosen = voxels[(voxels[:, 0] == subunit) & (voxels[:, 1] == number), 2:]
            field, corner, level = smooth_voxels(chosen)
            budget = int(np.clip(5 * len(chosen) ** (2 / 3), 40, 1800))
            parts.append(({"kind": "pocket", "subunit": int(subunit), "pocket": int(number),
                           "volume": len(chosen)}, mesh_field(field, corner, level, budget)))
        field, corner, level = smooth_voxels(np.argwhere(channel))
        parts.append(({"kind": "channel", "volume": int(channel.sum())},
                      mesh_field(field, corner, level, 6000)))
        return parts

    def save_scene(path, parts, closed, origin):
        """SUB-CONTROLLER: Pack the parts and write the file"""

        def pack():
            """MODEL: JSON header, then positions, indices and the closed-space map (TERMINAL)"""
            header, points, faces = {"unit": UNIT, "parts": []}, [], []
            for info, (xyz, triangles) in parts:
                header["parts"].append({**info, "points": len(xyz), "triangles": len(triangles)})
                points.append(np.round(xyz / UNIT).astype("<i2"))
                faces.append(triangles.astype("<u2"))
            header["closed"] = {"shape": list(closed.shape), "step": 2,
                                "origin": [round(float(v), 3) for v in origin + 0.5 - CENTER]}
            text = json.dumps(header, separators=(",", ":")).encode()
            text += b" " * (-(4 + len(text)) % 4)
            return b"".join([np.array([len(text)], "<u4").tobytes(), text,
                             np.vstack(points).tobytes(), np.vstack(faces).tobytes(),
                             closed.transpose(2, 1, 0).tobytes()])

        def write(content):
            """VIEW: Save the compressed file and report its size (TERMINAL)"""
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(gzip.compress(content, 9, mtime=0))
            triangles = sum(len(faces) for _, (_, faces) in parts)
            print(f"{len(parts)} meshes, {triangles} triangles, {path.stat().st_size / 1e6:.2f} MB")

        write(pack())

    arguments, chains, voxels, origin, mold = load_inputs()
    channel, closed = build_volumes(chains, mold, origin)
    save_scene(arguments.out, build_meshes(chains, voxels, origin, channel), closed, origin)


if __name__ == "__main__":
    main()
