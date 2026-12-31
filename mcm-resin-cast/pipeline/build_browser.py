"""Build the two files that the pocket browser adds to the lesson's 3D file.

    python build_browser.py --pockets ../data/pockets.npz --structures <folder>
                            --intersections ../results/pocket_intersections.csv --out ../data

The structures folder needs 5bk4, 3jc5, 7p5z and 5v8f as .cif files from the PDB. Writes

    pocket_details.json  volume, water access, edge contact, lining residues and partner atoms per pocket
    partners.bin.gz      one surface per partner, placed on ring 1, and the Mcm ring of each
                         partner's own structure, fitted the same way (no atom coordinates)
    pocket_surface.bin.gz  two bytes for each point of each pocket surface in scene.bin.gz: the class of
                         the nearest amino acid, and which partners reach that point

Cdt1 comes from 5V8F, whose ring fits the closed ring poorly, so it is drawn on its own ring and never on another.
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

from line_pockets import CLASSES, assign_atoms_to_residues, count_voxels_faced
from meshing import ATOM_RADIUS, CENTER, mesh_field, pack_scene, smooth_voxels, surface_chain
from shared import RING_CHAINS, find_second_ring, fit_rigid, pair_ring_atoms, read_cif_atoms

PARTNERS = {"Cdc45": ("3jc5", "c"), "PSF2": ("3jc5", "B"), "PSF3": ("3jc5", "C"),
            "Cdc7": ("7p5z", "1"), "Dbf4": ("7p5z", "G"), "PSF1": ("3jc5", "A"), "Cdt1": ("5v8f", "8")}
ON_CLOSED_RING = [name for name, (entry, _) in PARTNERS.items() if entry != "5v8f"]   # placed on the earlier cast of 5BK4
CONTACT_DISTANCE = 4.0   # Angstroms, pocket surface point to a placed partner atom
TOP_RESIDUES = 8         # lining residues named for each pocket
PARTNER_TRIANGLES = 3000
SCAFFOLD_TRIANGLES = 4000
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
            return voxels[:, :2], voxels[:, 2:] + stored["origin"], stored["origin"]

        def find_structure_files(folder):
            """MODEL: Match PDB IDs to files, ignoring letter case (TERMINAL)"""
            files = {path.stem.lower(): path for path in folder.iterdir() if path.suffix.lower() == ".cif"}
            return {entry: files[entry] for entry in ("5bk4", "3jc5", "7p5z", "5v8f")}

        def read_partner_counts(path):
            """MODEL: Atoms per partner in each ring 1 pocket, from the whole-ring fit (TERMINAL)"""
            counts = {}
            with open(path, newline="") as handle:
                for row in csv.DictReader(handle):
                    if row["Placement"] == "ring" and row["Hexamer"] == "Hex1" and row["Protein"] in ON_CLOSED_RING:
                        key = int(row["Subunit"][3:]), int(row["Pocket_ID"])
                        counts.setdefault(key, {})[row["Protein"]] = int(row["Overlapping_Atoms"])
            return counts

        arguments = read_arguments()
        structures = {entry: read_cif_atoms(path)
                      for entry, path in find_structure_files(arguments.structures).items()}
        return (arguments, *read_pockets(arguments.pockets), structures,
                read_partner_counts(arguments.intersections))

    def measure_pockets(owners, points, atoms, partner_counts, lining):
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

        def describe_lining(key):
            """MODEL: The residues facing most of one pocket, and the share of each class (TERMINAL)"""
            facing = sorted(((voxels, residue) for (pocket, residue), voxels in lining.items() if pocket == key),
                            reverse=True)
            total = sum(voxels for voxels, _ in facing)
            return ([f"{name} {number} of Mcm{subunit}" for _, (subunit, number, name) in facing[:TOP_RESIDUES]],
                    [round(100 * sum(voxels for voxels, (_, _, name) in facing if name in members) / total)
                     for members in CLASSES.values()])

        def tabulate(reached, edge):
            """MODEL: Volume, water access, edge contact, lining and partner atoms per pocket (TERMINAL)"""
            keys, index = np.unique(owners, axis=0, return_inverse=True)
            index = index.ravel()
            volume = np.bincount(index)
            open_percent = 100 * np.bincount(index, reached) / volume
            edge_count = np.bincount(index, edge)
            rows = []
            for i, (s, p) in enumerate(keys):
                residues, classes = describe_lining((int(s), int(p)))
                rows.append({"subunit": int(s), "pocket": int(p), "volume": int(volume[i]),
                             "open": round(float(open_percent[i])), "edge": int(edge_count[i]),
                             "lining": residues, "classes": classes,
                             "partners": partner_counts.get((int(s), int(p)), {})})
            return rows

        return tabulate(find_reached(*map_outside_water()), find_edge())

    def describe_surfaces(owners, points, origin, structure, placements):
        """SUB-CONTROLLER: Two bytes for every point of every pocket surface, in the order scene.bin.gz holds them"""

        def rebuild_surfaces():
            """MODEL: The pocket surfaces again, by the code that wrote the scene file (TERMINAL)"""
            surfaces = []
            for subunit, number in np.unique(owners, axis=0):
                chosen = points[(owners[:, 0] == subunit) & (owners[:, 1] == number)]
                field, corner, level = smooth_voxels(np.round(chosen - origin).astype(int), origin)
                budget = int(np.clip(5 * len(chosen) ** (2 / 3), 40, 1800))
                surfaces.append((int(subunit), int(number), mesh_field(field, corner, level, budget)[0] + CENTER))
            return surfaces

        def classify_residues():
            """MODEL: The class of the amino acid each ring 1 atom belongs to, 0 to 3 (TERMINAL)"""
            atoms, owner = assign_atoms_to_residues(structure)
            classes = list(CLASSES)
            return atoms, np.array([classes.index(next(name for name, members in CLASSES.items()
                                                       if residue[2] in members)) for residue in owner], np.uint8)

        def mark_points(surfaces, atoms, classes, reach):
            """MODEL: Nearest amino acid class, and the partners within reach, for each surface point (TERMINAL)"""
            nearest = cKDTree(atoms)
            marks = []
            for subunit, number, place in surfaces:
                found = classes[nearest.query(place, workers=-1)[1]]
                touched = np.zeros(len(place), np.uint8)
                for bit, (name, tree) in enumerate(reach.items()):
                    touched |= np.uint8(1 << bit) * (tree.query(place, distance_upper_bound=CONTACT_DISTANCE,
                                                                workers=-1)[1] < tree.n)
                marks.append(np.column_stack([found, touched]))
            return np.vstack(marks).tobytes()

        reach = {placement["name"]: cKDTree(placement["atoms"]) for placement in placements
                 if placement["name"] in ON_CLOSED_RING}
        return mark_points(rebuild_surfaces(), *classify_residues(), reach)

    def build_partners(structures):
        """SUB-CONTROLLER: Fit each partner's own structure onto ring 1, and carry both over"""

        placements, scaffolds = [], {}
        for name, (entry, chain) in PARTNERS.items():
            rotation, translation = fit_rigid(*pair_ring_atoms(structures[entry], structures["5bk4"]))
            placements.append({"name": name, "entry": entry,
                               "atoms": structures[entry][chain]["xyz"] @ rotation.T + translation})
            rings = [(1, {chain: chain for chain in RING_CHAINS})]
            second = find_second_ring(structures[entry])   # none where those chain names are other proteins
            if second:
                rings.append((2, second))
            scaffolds.setdefault(entry, [(ring, int(subunit), structures[entry][chain]["xyz"] @ rotation.T + translation)
                                         for ring, names in rings for subunit, chain in names.items()])
        return placements, scaffolds

    def mesh_partners(placements, scaffolds):
        """MODEL: A surface per partner, and per chain of the ring each partner was solved with (TERMINAL)

        The ring a partner was solved with is not the ring the cast was made from, so the page can
        draw the partner on the surface it actually sits on.
        """
        parts = [({"kind": "partner", "name": placement["name"], "entry": placement["entry"].upper()},
                  mesh_field(*surface_chain(placement["atoms"]), -ATOM_RADIUS, PARTNER_TRIANGLES))
                 for placement in placements]
        return parts + [({"kind": "scaffold", "entry": entry.upper(), "ring": ring, "subunit": subunit},
                         mesh_field(*surface_chain(atoms), -ATOM_RADIUS, SCAFFOLD_TRIANGLES))
                        for entry, chains in scaffolds.items() for ring, subunit, atoms in chains]

    def save(folder, details, partners, surfaces):
        """VIEW: Write the three files and report what they hold (TERMINAL)"""
        lines = ",\n".join(json.dumps(row, separators=(",", ":")) for row in details)
        (folder / "pocket_details.json").write_text(f"[\n{lines}\n]\n")
        (folder / "partners.bin.gz").write_bytes(gzip.compress(partners, 9, mtime=0))
        (folder / "pocket_surface.bin.gz").write_bytes(gzip.compress(surfaces, 9, mtime=0))
        print(f"{len(details)} pockets, {sum(row['open'] < 10 for row in details)} under 10% open to outside water, "
              f"{sum(bool(row['partners']) for row in details)} with partner atoms, "
              f"{len(surfaces) // 2} surface points marked")
        print(f"partners.bin.gz: {len(partners) // 1000} KB before gzip")

    arguments, owners, points, origin, structures, partner_counts = load_inputs()
    atoms = np.vstack([chain["xyz"] for chain in structures["5bk4"].values()])
    lining = count_voxels_faced(owners, points, *assign_atoms_to_residues(structures["5bk4"]))
    placements, scaffolds = build_partners(structures)
    save(arguments.out, measure_pockets(owners, points, atoms, partner_counts, lining),
         pack_scene(mesh_partners(placements, scaffolds)),
         describe_surfaces(owners, points, origin, structures["5bk4"], placements))


if __name__ == "__main__":
    main()
