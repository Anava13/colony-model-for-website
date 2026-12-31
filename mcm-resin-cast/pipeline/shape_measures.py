"""Measure the shape of every pocket in the structures that hold a partner protein.

    python shape_measures.py --states ../data/states --structures <folder> --results ../results/states --out ../results/shape

Ten measures per pocket, all from the cast itself and the Mcm atoms of its own structure:

    volume          voxels, one cubic Angstrom each
    protein area    boundary faces whose midpoint lies within 4.5 A of an Mcm atom
    mouth area      boundary faces beyond that distance, the opening onto solvent
    enclosure       protein area as a share of protein area plus mouth area
    area per volume boundary area, faces onto a neighbouring pocket included, divided by volume
    sphericity      the area of a sphere of the same volume divided by the boundary area
    depth           the longest path inside the pocket from a face on the mouth
    widest probe    the largest sphere that fits inside the pocket
    elongation      the long principal axis of the voxels divided by the short one
    flatness        the middle principal axis divided by the short one
    mean curvature  the protein-facing wall, from the divergence of the normal of a smoothed cast

A face onto a neighbouring pocket is a division made by the watershed and not a surface, so it
counts in the area but in neither the protein area nor the mouth.

5BK4 holds no partner, so none of its pockets can carry a label either way; its rows are measured
the same way and marked In_Comparison 0, for applying a score to the Mcm2 and Mcm5 pockets CST
names. Writes pocket_shape.csv, one row per pocket and state.

Needs scipy as well as numpy.
"""

import argparse
import csv
from pathlib import Path

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

from cast_states import ATOM_SIZE, collect_mcm
from shared import RING_CHAINS, SECOND_RING_CHAINS, find_structure_file, read_cif_atoms

ENTRIES = ("5bk4", "7p5z", "3jc5")
STATES = {"5bk4": ("5bk4",), "7p5z": ("7p5z", "7p5z-2"), "3jc5": ("3jc5",)}
WITH_PARTNERS = ("7p5z", "7p5z-2", "3jc5")   # the states a comparison can use
OPEN_DISTANCE = 4.5      # Angstroms, face midpoint to the nearest Mcm atom
SMOOTHING = 2.0          # Angstroms, applied to the cast before measuring curvature
NEIGHBOURS = ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))
MEASURES = ("Volume_A3", "Protein_Area_A2", "Mouth_Area_A2", "Enclosure", "Area_Per_Volume",
            "Sphericity", "Depth_A", "Widest_Probe_A", "Elongation", "Flatness", "Mean_Curvature")


def main():
    """CONTROLLER: Read each cast, measure every pocket of it, write one table"""

    def load_inputs():
        """MODEL: Parse the command line (TERMINAL)"""
        parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
        for name in ("--states", "--structures", "--results", "--out"):
            parser.add_argument(name, type=Path, required=True)
        return parser.parse_args()

    def read_pocket_table(results):
        """MODEL: Cast number and partner atoms for every pocket of the states with a partner (TERMINAL)"""
        with open(results / "state_pockets.csv", newline="") as handle:
            pockets = [row for row in csv.DictReader(handle)
                       if any(row["State"] in states for states in STATES.values())]
        with open(results / "state_partners.csv", newline="") as handle:
            atoms = {}
            for row in csv.DictReader(handle):
                key = (row["State"], row["Pocket"])
                atoms[key] = atoms.get(key, 0) + int(row["Partner_Atoms_Within_2A"])
        return pockets, atoms

    def write_neighbours(folder, rows, pockets, neighbours):
        """VIEW: Save every pair of pockets that share a face, by name (TERMINAL)"""
        named = {}
        for row in pockets:
            entry = row["State"].split("-")[0]
            named[(entry, int(row["Cast_Number"]))] = (row["State"], row["Pocket"])
        pairs = []
        for entry, touching in neighbours:
            for one, other in touching:
                first, second = named.get((entry, one)), named.get((entry, other))
                if first and second and first[0] == second[0]:
                    pairs.append({"State": first[0], "Pocket": first[1], "Neighbour": second[1]})
        with open(folder / "pocket_neighbours.csv", "w", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=["State", "Pocket", "Neighbour"], lineterminator="\n")
            writer.writeheader()
            writer.writerows(pairs)
        print(f"{len(pairs)} pairs of pockets share a face")

    def measure_entry(entry, arguments, pockets):
        """SUB-CONTROLLER: Every pocket of one structure, in the order of the pocket table"""

        def load_cast():
            """MODEL: Pocket labels on their grid, the grid origin, and the Mcm atoms in the same frame (TERMINAL)"""
            cast = np.load(arguments.states / f"{entry}.npz")
            voxels, origin = cast["voxels"].astype(int), cast["origin"]
            chains = read_cif_atoms(find_structure_file(arguments.structures, entry))
            atoms, _ = collect_mcm(chains, cast["rotation"], cast["translation"])
            shape = voxels[:, 1:].max(axis=0) + 3
            labels = np.zeros(shape, dtype=np.int32)
            labels[tuple((voxels[:, 1:] + 1).T)] = voxels[:, 0]
            return labels, origin - 1, atoms

        def place_faces(labels, origin, atoms):
            """MODEL: For every boundary face, its pocket, and whether protein or solvent lies beyond (TERMINAL)"""
            inside = np.argwhere(labels > 0)
            tree = cKDTree(atoms)
            owner, protein, cells = [], [], []
            for step in NEIGHBOURS:
                outside = labels[tuple((inside + step).T)] == 0
                face = inside[outside] + 0.5 * np.array(step)
                owner.append(labels[tuple(inside[outside].T)])
                protein.append(tree.query(face + origin, workers=4)[0] <= OPEN_DISTANCE)
                cells.append(inside[outside])
            return np.concatenate(owner), np.concatenate(protein), np.vstack(cells)

        def measure_pocket(label):
            """SUB-CONTROLLER: The ten measures of one pocket"""

            def cut_out():
                """MODEL: The pocket on its own small grid, with its offset into the cast (TERMINAL)"""
                box = boxes[label - 1]
                corner = np.array([axis.start for axis in box]) - 2
                shape = np.array([axis.stop for axis in box]) - corner + 2
                block = np.zeros(shape, dtype=bool)
                place = np.argwhere(labels[box] == label) + (np.array([axis.start for axis in box]) - corner)
                block[tuple(place.T)] = True
                return block, corner

            def count_areas():
                """MODEL: Boundary area split into protein-facing, mouth, and faces onto a neighbour (TERMINAL)"""
                owner, protein, _ = faces
                mine = owner == label
                return (float(protein[mine].sum()), float((~protein[mine]).sum()),
                        float(mine.sum() + neighbour_pairs[label]))

            def measure_axes(block):
                """MODEL: The principal axis ratios of the voxels (TERMINAL)"""
                place = np.argwhere(block).astype(float)
                spread = np.linalg.eigvalsh(np.cov(place - place.mean(axis=0), rowvar=False))[::-1]
                spread = np.sqrt(np.clip(spread, 1e-6, None))
                return float(spread[0] / spread[2]), float(spread[1] / spread[2])

            def measure_curvature(block, protein_cells):
                """MODEL: Mean curvature of the protein-facing wall, from a smoothed cast (TERMINAL)"""
                if not len(protein_cells):
                    return float("nan")
                field = ndimage.gaussian_filter(block.astype(np.float32), SMOOTHING)
                gradient = np.stack(np.gradient(field))
                size = np.sqrt((gradient ** 2).sum(axis=0)) + 1e-8
                normal = gradient / size
                divergence = sum(np.gradient(normal[axis], axis=axis) for axis in range(3))
                return float(np.mean(divergence[tuple(protein_cells.T)]))

            def measure_probe(block, corner):
                """MODEL: The radius of the largest sphere that fits in the pocket (TERMINAL)"""
                place = np.argwhere(block) + corner + origin
                return float(tree.query(place, workers=4)[0].max() - ATOM_SIZE)

            volume = int(sizes[label])
            protein_area, mouth_area, total_area = count_areas()
            block, corner = cut_out()
            owner, protein, cells = faces
            mine = owner == label
            local = cells[mine] - corner
            elongation, flatness = measure_axes(block)
            return {"Volume_A3": volume, "Protein_Area_A2": protein_area, "Mouth_Area_A2": mouth_area,
                    "Enclosure": protein_area / (protein_area + mouth_area) if protein_area + mouth_area else 0.0,
                    "Area_Per_Volume": total_area / volume,
                    "Sphericity": float(np.pi ** (1 / 3) * (6 * volume) ** (2 / 3) / total_area),
                    "Depth_A": walk_inward(block, local[~protein[mine]]),
                    "Widest_Probe_A": measure_probe(block, corner),
                    "Elongation": elongation, "Flatness": flatness,
                    "Mean_Curvature": measure_curvature(block, local[protein[mine]])}

        labels, origin, atoms = load_cast()
        sizes = np.bincount(labels.ravel())
        boxes = ndimage.find_objects(labels)
        neighbour_pairs = count_touching(labels)
        faces = place_faces(labels, origin, atoms)
        tree = cKDTree(atoms)
        neighbours.append((entry, list_touching(labels)))
        rows = []
        for row in pockets:
            if row["State"] not in STATES[entry]:
                continue
            rows.append({"State": row["State"], "Pocket": row["Pocket"], "Subunit": row["Subunit"],
                         **measure_pocket(int(row["Cast_Number"]))})
        return rows

    def write_table(folder, rows, atoms):
        """VIEW: Save one row per pocket and report the two sets (TERMINAL)"""
        folder.mkdir(parents=True, exist_ok=True)
        for row in rows:
            row["Partner_Atoms"] = atoms.get((row["State"], row["Pocket"]), 0)
            row["Occupied"] = int(row["Partner_Atoms"] > 0)
            row["In_Comparison"] = int(row["State"] in WITH_PARTNERS)
            for name in MEASURES:
                row[name] = float(f"{row[name]:.4g}")
        with open(folder / "pocket_shape.csv", "w", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=list(rows[0]), lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)
        occupied = sum(row["Occupied"] for row in rows)
        compared = sum(row["In_Comparison"] for row in rows)
        print(f"{len(rows)} pockets measured, {compared} in structures that hold a partner: "
              f"{occupied} occupied and {compared - occupied} unlabelled")

    arguments = load_inputs()
    pockets, atoms = read_pocket_table(arguments.results)
    rows, neighbours = [], []
    for entry in ENTRIES:
        rows += measure_entry(entry, arguments, pockets)
    write_table(arguments.out, rows, atoms)
    write_neighbours(arguments.out, rows, pockets, neighbours)


def list_touching(labels):
    """MODEL: Every pair of different pockets that share a face (TERMINAL)"""
    pairs = set()
    for axis in range(3):
        first = labels.take(np.arange(labels.shape[axis] - 1), axis=axis)
        second = labels.take(np.arange(1, labels.shape[axis]), axis=axis)
        touching = (first > 0) & (second > 0) & (first != second)
        for one, other in zip(first[touching], second[touching]):
            pairs.add((min(one, other), max(one, other)))
    return sorted(pairs)


def count_touching(labels):
    """MODEL: Faces each pocket shares with a different pocket, per pocket (TERMINAL)"""
    shared = np.zeros(labels.max() + 1, dtype=np.int64)
    for axis in range(3):
        first = labels.take(np.arange(labels.shape[axis] - 1), axis=axis)
        second = labels.take(np.arange(1, labels.shape[axis]), axis=axis)
        touching = (first > 0) & (second > 0) & (first != second)
        shared += np.bincount(first[touching], minlength=len(shared))
        shared += np.bincount(second[touching], minlength=len(shared))
    return shared


def walk_inward(block, mouth_cells):
    """MODEL: The longest path through the pocket from a voxel that opens onto solvent (TERMINAL)"""
    if not len(mouth_cells):
        return float("nan")
    reached = np.zeros(block.shape, dtype=bool)
    reached[tuple(mouth_cells.T)] = True
    reached &= block
    if not reached.any():
        return float("nan")
    steps = 0
    while True:
        grown = ndimage.binary_dilation(reached) & block
        if grown.sum() == reached.sum():
            return float(steps)
        reached = grown
        steps += 1


if __name__ == "__main__":
    main()
