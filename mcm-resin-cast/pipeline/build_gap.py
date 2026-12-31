"""Build the files the pocket browser reads for the gap between the two rings.

    python build_gap.py --states ../data/states --structures <folder> --results ../results/states --out ../data/states

Run it after measure_ring_gap.py. The gap spans both rings, whereas the browser's other files hold ring 1
of 5BK4 and only the ring 2 pockets of 7P5Z that DDK reaches, so the gap and its other ring 2 pockets have
files of their own:

    gap.json            the gap as a whole, then the pockets it was divided into. A pocket on ring 1 is named
                        and keeps its record in details.json; a pocket on ring 2 has its full record here. "elsewhere"
                        lists the 7P5Z pockets that fill the same space, with "listed" true where details.json
                        already holds the record and pockets.bin.gz the surface, and its own gap under "gap",
                        measured by the same rule. "own" is the share of the 7P5Z gap a pocket holds
    gap.bin.gz          the surface of the 5BK4 gap, then of each ring 2 pocket not in pockets.bin.gz, then of the 7P5Z gap,
                        packed as the page's other 3D files are
    gap_surface.bin.gz  two bytes per surface point: the class of the nearest amino acid, as in surface.bin.gz,
                        then one bit per partner within 4 A. That byte is 0 in 5BK4, which has no partner bound

Needs scipy, scikit-image and fast-simplification as well as numpy.
"""

import argparse
import csv
import gzip
import json
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from build_states import CONTACT_DISTANCE, OPEN_DISTANCE, PARTNERS
from line_pockets import CLASSES
from meshing import mesh_field, pack_scene, smooth_voxels
from shared import CENTER, RING_CHAINS, SECOND_RING_CHAINS, find_structure_file, read_cif_atoms

ENTRY, OTHER = "5bk4", "7p5z"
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

    def describe_space(entry, items, residues):
        """MODEL: Volume, lining and classes of one structure's gap (TERMINAL)"""
        value = {row["Item"]: row["Value"] for row in items}
        facing = [row for row in residues if row["Pocket"] == "gap" and row["State"] == entry]
        faced = {}
        for row in facing:
            subunit = int(row["Residue_Subunit"][3:])
            faced[subunit] = faced.get(subunit, 0) + int(row["Voxels_Faced"])
        return {"entry": entry.upper(), "volume": int(value[f"{entry} gap between the rings"]),
                "total": int(value[f"{entry} whole volume of the pockets that hold it"]),
                "radius": float(value[f"{entry} widest sphere from outside to the axis, radius"]),
                "subunits": [[subunit, round(100 * count / sum(faced.values()))]
                             for subunit, count in sorted(faced.items(), key=lambda item: -item[1])],
                "lining": [f"{row['Residue']} {row['Residue_Number']} of Mcm{row['Residue_Subunit'][3:]} on ring {row['Ring']}"
                           for row in facing[:TOP_RESIDUES]],
                "residues": int(value[f"{entry} residues lining the gap"]),
                "classes": [round(float(value[f"{entry} gap lining that is {name}"])) for name in CLASSES]}

    def describe_pockets(rows, residues):
        """MODEL: One record per pocket inside the 5BK4 gap (TERMINAL)"""
        facing = {}
        for row in residues:
            facing.setdefault(row["Pocket"], []).append(
                f"{row['Residue']} {row['Residue_Number']} of Mcm{row['Residue_Subunit'][3:]} on ring {row['Ring']}")
        pockets = []
        for row in rows:
            subunit, first = int(row["Subunit"][3:]), row["Home_Ring"] == "1"
            record = {"id": row["Pocket"], "ring": int(row["Home_Ring"]), "subunit": subunit,
                      "pocket": int(row["Pocket"][3:]), "volume": int(row["Volume_A3"]), "share": float(row["Percent_Of_Gap"])}
            pockets.append(record if first else {
                **record, "home": subunit, "cast": int(row["Cast_Number"]), "lining": facing[row["Pocket"]][:TOP_RESIDUES],
                "residues": int(row["Lining_Residues"]), "classes": [round(float(row[f"{name.capitalize()}_Percent"])) for name in CLASSES],
                "partners": {}, "states": {}, "rank": int(row["Rank_On_Subunit"]), "of": int(row["Pockets_On_Subunit"]),
                "match": row["Ring_1_Match"] or None})
        return pockets

    def describe_elsewhere(items, rows, pockets, residues, details):
        """MODEL: The 7P5Z pockets that fill the same space, in full where the page has no record of them (TERMINAL)"""
        value = {row["Item"]: row["Value"] for row in items}
        table = {(2 if row["State"].endswith("-2") else 1, row["Pocket"]): row for row in pockets if row["State"][:4] == OTHER}
        known = {(row["ring"], row["id"]) for row in details[OTHER.upper()]}
        records = []
        for row in rows:
            ring, name = int(row["Home_Ring"]), row["Pocket"]
            record = {"id": name, "ring": ring, "subunit": int(name[1]), "pocket": int(name[3:]), "volume": int(row["Volume_A3"]),
                      "share": float(row["Percent_Of_Gap"]), "own": float(row["Percent_Of_7P5Z_Gap"]), "listed": (ring, name) in known}
            if not record["listed"]:
                source = table[ring, name]
                peers = [int(one["Volume_A3"]) for (side, _), one in table.items() if side == ring and one["Pocket"][1] == name[1]]
                facing = sorted((one for one in residues if one["State"] == source["State"] and one["Pocket"] == name),
                                key=lambda one: -int(one["Voxels_Faced"]))[:TOP_RESIDUES]
                record.update({"home": int(source["Subunit"][3:]), "cast": int(source["Cast_Number"]),
                               "lining": [f"{one['Residue']} {one['Residue_Number']} of Mcm{one['Residue_Subunit'][3:]} on ring {one['Ring']}"
                                          for one in facing],
                               "residues": int(source["Lining_Residues"]),
                               "classes": [round(float(source[f"{kind.capitalize()}_Percent"])) for kind in CLASSES],
                               "partners": {}, "states": {}, "rank": 1 + sum(volume > record["volume"] for volume in peers), "of": len(peers)})
            records.append(record)
        return {OTHER.upper(): {"radius": float(value["7p5z widest sphere from outside to the axis, radius"]),
                                "pocketed": float(value["5bk4 gap that is pocket in 7p5z"]), "pockets": records}}

    def index_atoms(entry, cast):
        """MODEL: Mcm atoms in the common frame, the class of each one's amino acid, and the partners (TERMINAL)"""
        chains = read_cif_atoms(find_structure_file(arguments.structures, entry))
        names = list(RING_CHAINS) + list(SECOND_RING_CHAINS.values())
        order = {name: i for i, members in enumerate(CLASSES.values()) for name in members}
        atoms = np.vstack([chains[name]["xyz"] for name in names]) @ cast["rotation"].T + cast["translation"]
        return cKDTree(atoms), np.array([order[chains[name]["ca"][number][1]] for name in names
                                         for number in chains[name]["number"].tolist()], np.uint8), {
            name: cKDTree(chains[chain]["xyz"] @ cast["rotation"].T + cast["translation"])
            for name, (source, chain) in PARTNERS.items() if source == entry}

    def shape_gap(entry, record):
        """MODEL: Header, voxels, origin and triangle budget of the gap itself (TERMINAL)"""
        whole = np.load(arguments.states / f"{entry}_gap.npz")
        return ({"kind": "gap", "entry": record["entry"], "volume": record["volume"]}, whole["voxels"].astype(int),
                whole["origin"], GAP_TRIANGLES)

    def shape_pockets(entry, rows, cast):
        """MODEL: The same four things for each pocket whose full record is in gap.json (TERMINAL)"""
        shapes = []
        for row in rows:
            if "cast" in row:
                chosen = cast["voxels"][cast["voxels"][:, 0] == row["cast"], 1:].astype(int)
                budget = int(np.clip(4 * len(chosen) ** (2 / 3), 40, POCKET_TRIANGLES))
                shapes.append(({"kind": "pocket", "entry": entry.upper(), "subunit": row["subunit"], "pocket": row["pocket"],
                                "ring": 2, "volume": row["volume"]}, chosen, cast["origin"], budget))
        return shapes

    def mesh_shape(voxels, origin, budget):
        """SUB-CONTROLLER: The surface of one set of voxels"""
        field, corner, level = smooth_voxels(voxels, origin)
        return mesh_field(field, corner, level, budget)

    def mark_points(points, tree, classes, reach):
        """MODEL: Class of the nearest amino acid, or 4 on the open face, then the partners within reach (TERMINAL)"""
        distance, nearest = tree.query(points + CENTER, workers=4)
        touched = np.zeros(len(points), np.uint8)
        for bit, name in enumerate(PARTNERS):
            if name in reach:
                touched |= (np.uint8(1 << bit) * (reach[name].query(points + CENTER)[0] <= CONTACT_DISTANCE)).astype(np.uint8)
        return np.column_stack([np.where(distance > OPEN_DISTANCE, 4, classes[nearest]).astype(np.uint8), touched])

    def save(record, parts, marks):
        """VIEW: Write the three files and report their sizes (TERMINAL)"""
        (arguments.out / "gap.json").write_text(json.dumps(record, indent=1) + "\n", newline="\n")
        (arguments.out / "gap.bin.gz").write_bytes(gzip.compress(pack_scene(parts), 9, mtime=0))
        (arguments.out / "gap_surface.bin.gz").write_bytes(gzip.compress(np.vstack(marks).tobytes(), 9, mtime=0))
        print({name: (arguments.out / name).stat().st_size for name in ("gap.json", "gap.bin.gz", "gap_surface.bin.gz")})

    arguments = read_arguments()
    items = read_table("state_ring_gap.csv")
    facing = read_table("state_ring_gap_residues.csv")
    record = describe_space(ENTRY, items, facing)
    record["pocketed"] = {OTHER.upper(): next(float(row["Value"]) for row in items if row["Item"] == "5bk4 gap that is pocket in 7p5z")}
    record["pockets"] = describe_pockets(read_table("state_ring_gap_pockets.csv"), facing)
    record["elsewhere"] = describe_elsewhere(items, read_table("state_ring_gap_elsewhere.csv"), read_table("state_pockets.csv"),
                                             read_table("state_residues.csv"), json.loads((arguments.states / "details.json").read_text()))
    record["elsewhere"][OTHER.upper()]["gap"] = describe_space(OTHER, items, facing)
    parts, marks = [], []
    for entry, rows in ((ENTRY, record["pockets"]), (OTHER, record["elsewhere"][OTHER.upper()]["pockets"])):
        cast = dict(np.load(arguments.states / f"{entry}.npz"))
        tree, classes, reach = index_atoms(entry, cast)
        pockets = shape_pockets(entry, rows, cast)
        shapes = ([shape_gap(ENTRY, record)] + pockets if entry == ENTRY
                  else pockets + [shape_gap(OTHER, record["elsewhere"][OTHER.upper()]["gap"])])
        for header, voxels, origin, budget in shapes:
            points, faces = mesh_shape(voxels, origin, budget)
            parts.append((header, (points, faces)))
            marks.append(mark_points(points, tree, classes, reach))
    save(record, parts, marks)


if __name__ == "__main__":
    main()
