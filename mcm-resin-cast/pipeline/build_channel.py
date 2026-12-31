"""Build the files the page reads for the side channel, the space between the two tiers of a ring.

    python build_channel.py --states ../data/states --structures <folder> --results ../results/states --out ../data/states

Run it after measure_side_channel.py. Every pocket of the channel is on ring 1 and already has its record in
details.json and its surface in pockets.bin.gz, so only the channel itself needs files:

    channel.json            one record per structure: its size, how far round the ring it runs, its widest way
                            in, its lining, and the share of it that each pocket holds
    channel.bin.gz          its surface, one per ring, for 5BK4, 7P5Z and 3JC5, packed as the page's other 3D files are
    channel_surface.bin.gz  two bytes per surface point: the class of the nearest amino acid, as in surface.bin.gz,
                            then 0, because partners are marked on the pockets

Needs scipy, scikit-image and fast-simplification as well as numpy.
"""

import argparse
import csv
import gzip
import json
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from build_states import OPEN_DISTANCE
from line_pockets import CLASSES
from meshing import mesh_field, pack_scene, smooth_voxels
from shared import CENTER, RING_CHAINS, SECOND_RING_CHAINS, find_structure_file, read_cif_atoms

ENTRIES = {"5bk4": (1, 2), "7p5z": (1, 2), "3jc5": (1,)}
TOP_RESIDUES = 8
TRIANGLES = 6000


def main():
    """CONTROLLER: Read the tables, describe the channel, mesh and mark it, save three files"""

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

    def describe(entry, value, pockets, residues, known):
        """MODEL: The record of one structure's channel (TERMINAL)"""
        mine = [row for row in pockets if row["State"] == entry]
        missing = [row["Pocket"] for row in mine if (int(row["Home_Ring"]), row["Pocket"]) not in known]
        if missing:
            raise ValueError(f"No record in details.json for {missing} of {entry}")
        one = f"{entry} ring 1"
        return {"entry": entry.upper(), "volume": int(value[f"{one} side channel"]), "arc": int(value[f"{one} way round the ring it covers"]),
                "unbroken": int(value[f"{one} way round the ring that piece covers"]),
                "radius": float(value[f"{one} widest sphere from outside to the central channel, radius"]),
                "between": [int(name[3:]) for name in value[f"{one} that sphere passes between"].split(" and ")],
                "total": int(value[f"{entry} whole volume of those pockets"]), "residues": int(value[f"{entry} residues lining the channel"]),
                "classes": [round(float(value[f"{entry} channel lining that is {name}"])) for name in CLASSES],
                "lining": [f"{row['Residue']} {row['Residue_Number']} of Mcm{row['Residue_Subunit'][3:]}"
                           for row in residues if row["State"] == entry][:TOP_RESIDUES],
                "pockets": [{"id": row["Pocket"], "ring": int(row["Home_Ring"]), "share": float(row["Percent_Of_Channel"])} for row in mine]}

    def index_atoms(entry, cast):
        """MODEL: Mcm atoms in the common frame, and the class of each one's amino acid (TERMINAL)"""
        chains = read_cif_atoms(find_structure_file(arguments.structures, entry))
        names = list(RING_CHAINS) + (list(SECOND_RING_CHAINS.values()) if 2 in ENTRIES[entry] else [])
        order = {name: i for i, members in enumerate(CLASSES.values()) for name in members}
        atoms = np.vstack([chains[name]["xyz"] for name in names]) @ cast["rotation"].T + cast["translation"]
        return cKDTree(atoms), np.array([order[chains[name]["ca"][number][1]] for name in names
                                         for number in chains[name]["number"].tolist()], np.uint8)

    def mesh_channel(voxels, origin):
        """SUB-CONTROLLER: The surface of the channel of one ring"""
        field, corner, level = smooth_voxels(voxels, origin)
        return mesh_field(field, corner, level, TRIANGLES)

    def mark_points(points, tree, classes):
        """MODEL: Class of the nearest amino acid, or 4 on the open face, then 0 (TERMINAL)"""
        distance, nearest = tree.query(points + CENTER, workers=4)
        return np.column_stack([np.where(distance > OPEN_DISTANCE, 4, classes[nearest]).astype(np.uint8), np.zeros(len(points), np.uint8)])

    def save(records, parts, marks):
        """VIEW: Write the three files and report their sizes (TERMINAL)"""
        (arguments.out / "channel.json").write_text(json.dumps(records, indent=1) + "\n", newline="\n")
        (arguments.out / "channel.bin.gz").write_bytes(gzip.compress(pack_scene(parts), 9, mtime=0))
        (arguments.out / "channel_surface.bin.gz").write_bytes(gzip.compress(np.vstack(marks).tobytes(), 9, mtime=0))
        print({name: (arguments.out / name).stat().st_size for name in ("channel.json", "channel.bin.gz", "channel_surface.bin.gz")})

    arguments = read_arguments()
    value = {row["Item"]: row["Value"] for row in read_table("state_side_channel.csv")}
    pockets, residues = read_table("state_side_channel_pockets.csv"), read_table("state_side_channel_residues.csv")
    details = json.loads((arguments.states / "details.json").read_text())
    records, parts, marks = {}, [], []
    for entry, rings in ENTRIES.items():
        known = {(row["ring"], row["id"]) for row in details[entry.upper()]}
        records[entry.upper()] = describe(entry, value, pockets, residues, known)
        tree, classes = index_atoms(entry, np.load(arguments.states / f"{entry}.npz"))
        shape = np.load(arguments.states / f"{entry}_channel.npz")
        for ring in rings:
            points, faces = mesh_channel(shape[f"ring{ring}"].astype(int), shape["origin"])
            parts.append(({"kind": "channel", "entry": entry.upper(), "ring": ring, "volume": len(shape[f"ring{ring}"])}, (points, faces)))
            marks.append(mark_points(points, tree, classes))
    save(records, parts, marks)


if __name__ == "__main__":
    main()
