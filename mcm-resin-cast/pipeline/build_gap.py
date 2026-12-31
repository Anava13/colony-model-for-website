"""Build the files the pocket browser reads for the gap between the two rings.

    python build_gap.py --states ../data/states --structures <folder> --results ../results/states --out ../data/states

Run it after measure_ring_gap.py. The gap spans both rings, whereas the browser's other files hold ring 1
of 5BK4 alone, so the gap and its ring 2 pockets have files of their own:

    gap.json            the gap as a whole, then the pockets it was divided into. A pocket on ring 1 is named
                        and keeps its record in details.json; a pocket on ring 2 has its full record here
    gap.bin.gz          the surface of the gap, then of each ring 2 pocket, packed as the page's other 3D files are
    gap_surface.bin.gz  two bytes per surface point: the class of the nearest amino acid, as in surface.bin.gz,
                        then 0, because no partner protein is bound in 5BK4

Needs scipy, scikit-image and fast-simplification as well as numpy.
"""

import argparse
import csv
import gzip
import json
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from line_pockets import CLASSES
from meshing import mesh_field, pack_scene, smooth_voxels
from shared import CENTER, RING_CHAINS, SECOND_RING_CHAINS, find_structure_file, read_cif_atoms

ENTRY = "5bk4"
OPEN_DISTANCE = 4.5      # Angstroms, beyond this from any Mcm atom a surface point is the resin's open face
TOP_RESIDUES = 8
POCKET_TRIANGLES = 1800  # the same ceiling as every other pocket
GAP_TRIANGLES = 4000


def main():
    """CONTROLLER: Read the tables, describe the gap, mesh and mark it, save three files"""

    def read_arguments():
        """MODEL: Parse the command line (TERMINAL)"""
        parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
        for name in ("--states", "--structures", "--results", "--out"):
            parser.add_argument(name, type=Path, required=True)
        return parser.parse_args()

    def read_table(name):
        """MODEL: Rows of one result table (TERMINAL)"""
        with open(arguments.results / name, newline="") as handle:
            return list(csv.DictReader(handle))

    def describe_gap(items, rows, residues):
        """MODEL: The record of the gap, with one record per pocket inside it (TERMINAL)"""
        facing = {}
        for row in residues:
            facing.setdefault(row["Pocket"], []).append(
                f"{row['Residue']} {row['Residue_Number']} of Mcm{row['Residue_Subunit'][3:]} on ring {row['Ring']}")
        faced = {}
        for row in residues:
            if row["Pocket"] == "gap":
                subunit = int(row["Residue_Subunit"][3:])
                faced[subunit] = faced.get(subunit, 0) + int(row["Voxels_Faced"])
        held = sorted(faced.items(), key=lambda item: -item[1])
        pockets = []
        for row in rows:
            subunit, first = int(row["Subunit"][3:]), row["Home_Ring"] == "1"
            record = {"id": row["Pocket"], "ring": int(row["Home_Ring"]), "subunit": subunit,
                      "pocket": int(row["Pocket"][3:]), "volume": int(row["Volume_A3"]), "share": float(row["Percent_Of_Gap"])}
            pockets.append(record if first else {
                **record, "home": subunit, "cast": int(row["Cast_Number"]), "lining": facing[row["Pocket"]][:TOP_RESIDUES],
                "residues": int(row["Lining_Residues"]), "classes": [round(float(row[f"{name.capitalize()}_Percent"])) for name in CLASSES],
                "partners": {}, "states": {}, "rank": int(row["Rank_On_Subunit"]), "of": int(row["Pockets_On_Subunit"])})
        value = {row["Item"]: row["Value"] for row in items}
        return {"entry": ENTRY.upper(), "volume": int(value["5bk4 gap between the rings"]),
                "total": int(value["5bk4 whole volume of the pockets that hold it"]),
                "radius": float(value["5bk4 widest sphere from outside to the axis, radius"]),
                "pocketed": {"7P5Z": float(value["5bk4 gap that is pocket in 7p5z"])},
                "subunits": [[subunit, round(100 * count / sum(faced.values()))] for subunit, count in held],
                "lining": facing["gap"][:TOP_RESIDUES], "residues": int(value["5bk4 residues lining the gap"]),
                "classes": [round(float(value[f"5bk4 gap lining that is {name}"])) for name in CLASSES], "pockets": pockets}

    def index_atoms(cast):
        """MODEL: Mcm atoms in the common frame, with the class of each one's amino acid (TERMINAL)"""
        chains = read_cif_atoms(find_structure_file(arguments.structures, ENTRY))
        names = list(RING_CHAINS) + list(SECOND_RING_CHAINS.values())
        order = {name: i for i, members in enumerate(CLASSES.values()) for name in members}
        atoms = np.vstack([chains[name]["xyz"] for name in names]) @ cast["rotation"].T + cast["translation"]
        return cKDTree(atoms), np.array([order[chains[name]["ca"][number][1]] for name in names
                                         for number in chains[name]["number"].tolist()], np.uint8)

    def collect_shapes(record, cast):
        """MODEL: Header, voxels, origin and triangle budget of the gap and of each ring 2 pocket (TERMINAL)"""
        whole = np.load(arguments.states / f"{ENTRY}_gap.npz")
        shapes = [({"kind": "gap", "entry": record["entry"], "volume": record["volume"]}, whole["voxels"].astype(int),
                   whole["origin"], GAP_TRIANGLES)]
        for row in record["pockets"]:
            if row["ring"] == 2:
                chosen = cast["voxels"][cast["voxels"][:, 0] == row["cast"], 1:].astype(int)
                budget = int(np.clip(4 * len(chosen) ** (2 / 3), 40, POCKET_TRIANGLES))
                shapes.append(({"kind": "pocket", "entry": record["entry"], "subunit": row["subunit"], "pocket": row["pocket"],
                                "ring": 2, "volume": row["volume"]}, chosen, cast["origin"], budget))
        return shapes

    def mesh_shape(voxels, origin, budget):
        """SUB-CONTROLLER: The surface of one set of voxels"""
        field, corner, level = smooth_voxels(voxels, origin)
        return mesh_field(field, corner, level, budget)

    def mark_points(points, tree, classes):
        """MODEL: Class of the nearest amino acid, or 4 on the open face, then 0 for partners (TERMINAL)"""
        distance, nearest = tree.query(points + CENTER, workers=4)
        return np.column_stack([np.where(distance > OPEN_DISTANCE, 4, classes[nearest]), np.zeros(len(points))]).astype(np.uint8)

    def save(record, parts, marks):
        """VIEW: Write the three files and report their sizes (TERMINAL)"""
        (arguments.out / "gap.json").write_text(json.dumps(record, indent=1) + "\n", newline="\n")
        (arguments.out / "gap.bin.gz").write_bytes(gzip.compress(pack_scene(parts), 9, mtime=0))
        (arguments.out / "gap_surface.bin.gz").write_bytes(gzip.compress(np.vstack(marks).tobytes(), 9, mtime=0))
        print({name: (arguments.out / name).stat().st_size for name in ("gap.json", "gap.bin.gz", "gap_surface.bin.gz")})

    arguments = read_arguments()
    cast = dict(np.load(arguments.states / f"{ENTRY}.npz"))
    record = describe_gap(read_table("state_ring_gap.csv"), read_table("state_ring_gap_pockets.csv"),
                          read_table("state_ring_gap_residues.csv"))
    tree, classes = index_atoms(cast)
    parts = [(header, mesh_shape(voxels, origin, budget)) for header, voxels, origin, budget in collect_shapes(record, cast)]
    save(record, parts, [mark_points(points, tree, classes) for _, (points, _) in parts])


if __name__ == "__main__":
    main()
