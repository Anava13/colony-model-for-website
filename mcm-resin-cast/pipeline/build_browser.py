"""Build the two files that the pocket browser adds to the lesson's 3D file.

    python build_browser.py --pockets ../data/pockets.npz --structures <folder>
                            --intersections ../results/pocket_intersections.csv --out ../data

The structures folder needs 5bk4, 3jc5 and 7p5z as .cif files from the PDB. Writes

    pocket_details.json  volume, water access, contact with the edge of the cast, and partner atoms per pocket
    partners.bin.gz      one surface per partner, placed on ring 1 (no atom coordinates)

Cdt1 is left out because its open ring fits the closed ring poorly.
Needs scipy, scikit-image and fast-simplification as well as numpy.
"""

import argparse
import csv
import gzip
import json
from pathlib import Path

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

from meshing import ATOM_RADIUS, CENTER, mesh_field, pack_scene, surface_chain
from shared import fit_rigid, pair_ring_atoms, read_cif_atoms

PARTNERS = {"Cdc45": ("3jc5", "c"), "PSF2": ("3jc5", "B"), "PSF3": ("3jc5", "C"),
            "Cdc7": ("7p5z", "1"), "Dbf4": ("7p5z", "G")}
PARTNER_TRIANGLES = 3000
ATOM_SIZE = 1.7          # Angstroms, one radius for every atom
WATER_RADIUS = 1.4       # Angstroms
WATER_STEP = 0.3         # Angstroms between the places a water molecule is tried


def main():
    """CONTROLLER: Read the inputs, measure the pockets, place the partners, save both files"""

    def load_inputs():
        """SUB-CONTROLLER: Read arguments, pockets, structures and partner counts"""

        def read_arguments():
            """MODEL: Parse the command line (TERMINAL)"""
            parser = argparse.ArgumentParser(description=__doc__,
                                             formatter_class=argparse.RawDescriptionHelpFormatter)
            for name in ("--pockets", "--structures", "--intersections", "--out"):
                parser.add_argument(name, type=Path, required=True)
            return parser.parse_args()

        def read_pockets(path):
            """MODEL: Subunit and pocket of each voxel, and its position (TERMINAL)"""
            stored = np.load(path)
            voxels = stored["voxels"].astype(int)
            return voxels[:, :2], voxels[:, 2:] + stored["origin"]

        def find_structure_files(folder):
            """MODEL: Match PDB IDs to files, ignoring letter case (TERMINAL)"""
            files = {path.stem.lower(): path for path in folder.iterdir() if path.suffix.lower() == ".cif"}
            return {entry: files[entry] for entry in ("5bk4", "3jc5", "7p5z")}

        def read_partner_counts(path):
            """MODEL: Atoms per partner in each ring 1 pocket, from the whole-ring fit (TERMINAL)"""
            counts = {}
            with open(path, newline="") as handle:
                for row in csv.DictReader(handle):
                    if row["Placement"] == "ring" and row["Hexamer"] == "Hex1" and row["Protein"] in PARTNERS:
                        key = int(row["Subunit"][3:]), int(row["Pocket_ID"])
                        counts.setdefault(key, {})[row["Protein"]] = int(row["Overlapping_Atoms"])
            return counts

        arguments = read_arguments()
        structures = {entry: read_cif_atoms(path)
                      for entry, path in find_structure_files(arguments.structures).items()}
        return (arguments, *read_pockets(arguments.pockets), structures,
                read_partner_counts(arguments.intersections))

    def measure_pockets(owners, points, atoms, partner_counts):
        """SUB-CONTROLLER: One row per pocket"""

        def map_outside_water():
            """MODEL: Places a water molecule fits and can reach from outside the protein (TERMINAL)"""
            tree = cKDTree(atoms)
            corner = atoms.min(axis=0) - 6
            size = np.ceil((np.ptp(atoms, axis=0) + 12) / WATER_STEP).astype(int)
            fits = np.zeros(size, dtype=bool)
            y, z = (corner[i] + np.arange(size[i]) * WATER_STEP for i in (1, 2))
            plane = np.stack(np.meshgrid(y, z, indexing="ij"), -1).reshape(-1, 2)
            for i in range(size[0]):
                spots = np.column_stack([np.full(len(plane), corner[0] + i * WATER_STEP), plane])
                distance, _ = tree.query(spots, distance_upper_bound=ATOM_SIZE + WATER_RADIUS, workers=-1)
                fits[i] = np.isinf(distance).reshape(size[1], size[2])
            labels, _ = ndimage.label(fits)
            return labels == labels[0, 0, 0], corner

        def find_reached(outside, corner):
            """MODEL: Flag each voxel that a water molecule from outside can cover (TERMINAL)"""
            index = np.round((points - corner) / WATER_STEP).astype(int)
            low = np.maximum(index.min(axis=0) - 6, 0)
            high = index.max(axis=0) + 7
            block = outside[low[0]:high[0], low[1]:high[1], low[2]:high[2]]
            distance = ndimage.distance_transform_edt(~block, sampling=WATER_STEP)
            return distance[tuple((index - low).T)] <= WATER_RADIUS

        def find_edge():
            """MODEL: Flag each voxel in the outermost layer of the trimmed cast (TERMINAL)"""
            place = points - CENTER
            radius, height = np.hypot(place[:, 0], place[:, 2]), place[:, 1]
            return (radius > radius.max() - 1) | (height < height.min() + 0.5) | (height > height.max() - 0.5)

        def tabulate(reached, edge):
            """MODEL: Volume, water access, edge contact and partner atoms per pocket (TERMINAL)"""
            keys, index = np.unique(owners, axis=0, return_inverse=True)
            index = index.ravel()
            volume = np.bincount(index)
            open_percent = 100 * np.bincount(index, reached) / volume
            edge_count = np.bincount(index, edge)
            return [{"subunit": int(s), "pocket": int(p), "volume": int(volume[i]),
                     "open": round(float(open_percent[i])), "edge": int(edge_count[i]),
                     "partners": partner_counts.get((int(s), int(p)), {})}
                    for i, (s, p) in enumerate(keys)]

        return tabulate(find_reached(*map_outside_water()), find_edge())

    def build_partners(structures):
        """SUB-CONTROLLER: Fit each partner's ring onto ring 1, then mesh the partner"""

        def move(atoms, rotation, translation):
            """MODEL: Apply a rigid move (TERMINAL)"""
            return atoms @ rotation.T + translation

        parts = []
        for name, (entry, chain) in PARTNERS.items():
            fit = fit_rigid(*pair_ring_atoms(structures[entry], structures["5bk4"]))
            field, corner = surface_chain(move(structures[entry][chain]["xyz"], *fit))
            parts.append(({"kind": "partner", "name": name},
                          mesh_field(field, corner, -ATOM_RADIUS, PARTNER_TRIANGLES)))
        return parts

    def save(folder, details, partners):
        """VIEW: Write both files and report what they hold (TERMINAL)"""
        lines = ",\n".join(json.dumps(row, separators=(",", ":")) for row in details)
        (folder / "pocket_details.json").write_text(f"[\n{lines}\n]\n")
        (folder / "partners.bin.gz").write_bytes(gzip.compress(partners, 9, mtime=0))
        print(f"{len(details)} pockets, {sum(row['open'] < 10 for row in details)} under 10% open to outside water, "
              f"{sum(bool(row['partners']) for row in details)} with partner atoms")

    arguments, owners, points, structures, partner_counts = load_inputs()
    atoms = np.vstack([chain["xyz"] for chain in structures["5bk4"].values()])
    save(arguments.out, measure_pockets(owners, points, atoms, partner_counts),
         pack_scene(build_partners(structures)))


if __name__ == "__main__":
    main()
