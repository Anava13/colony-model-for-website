"""Build the files the pocket browser reads for the pockets of each state.

    python build_states.py --states ../data/states --structures <folder> --results ../results/states --out ../data/states

Writes, for 5BK4, 7P5Z, 3JC5 and 5V8F together:

    details.json        one list per PDB entry, and the error of the method under "method": volume, lining, classes, partners, and what became of the
                        pocket in each other state
    pockets.bin.gz      one surface per pocket, packed as the page's other 3D files are
    surface.bin.gz      two bytes per surface point, in the same order: the class of the nearest amino acid
                        (0 to 3, or 4 where no protein is near, which is the open face of the resin), and
                        one bit per partner within reach, in the order of PARTNERS

Pockets on ring 2 of 7P5Z are included only where DDK reaches them, with "ring": 2.
Needs scipy, scikit-image and fast-simplification as well as numpy.
"""

import argparse
import csv
import gzip
import json
from collections import defaultdict
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from line_pockets import CLASSES
from meshing import mesh_field, pack_scene, smooth_voxels
from shared import CENTER, RING_CHAINS, find_second_ring, find_structure_file, read_cif_atoms

ENTRIES = ("5bk4", "7p5z", "3jc5", "5v8f")
PARTNERS = {"Cdc45": ("3jc5", "c"), "PSF2": ("3jc5", "B"), "PSF3": ("3jc5", "C"),
            "Cdc7": ("7p5z", "1"), "Dbf4": ("7p5z", "G"), "PSF1": ("3jc5", "A"), "Cdt1": ("5v8f", "8")}
CONTACT_DISTANCE = 4.0   # Angstroms, pocket surface point to a partner atom
OPEN_DISTANCE = 4.5      # Angstroms, beyond this from any Mcm atom a surface point is the resin's open face
TOP_RESIDUES = 8


def main():
    """CONTROLLER: Read the casts and tables, mesh and mark every pocket, save three files"""

    def read_arguments():
        """MODEL: Parse the command line (TERMINAL)"""
        parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
        for name in ("--states", "--structures", "--results", "--out"):
            parser.add_argument(name, type=Path, required=True)
        return parser.parse_args()

    def read_table(folder, name):
        """MODEL: Rows of one result table (TERMINAL)"""
        with open(folder / name, newline="") as handle:
            return list(csv.DictReader(handle))

    def build_details(folder):
        """SUB-CONTROLLER: One record per pocket and state, in the order of the pocket table"""

        def split_name(name):
            """MODEL: Subunit and number from an ID such as M5-018 (TERMINAL)"""
            return int(name[1]), int(name[3:])

        def index_tables():
            """MODEL: Linings, partners, carried space and relations, by state and pocket (TERMINAL)"""
            linings, partners = defaultdict(list), defaultdict(dict)
            for row in read_table(folder, "state_residues.csv"):
                linings[row["State"], row["Pocket"]].append(row)
            for row in read_table(folder, "state_partners.csv"):
                partners[row["State"], row["Pocket"]][row["Partner"]] = int(row["Partner_Atoms_Within_2A"])
            # A change with residues missing from one of the models beside it may come from the gap.
            gaps = {state: {name: "gap in a model" if change["residues_in_one_model_only"] else "beyond error"
                            for name, change in found.items()}
                    for state, found in summary["space"]["changed_in_cmg"].items()}
            fates = defaultdict(dict)
            for row in read_table(folder, "state_carried.csv"):
                fates[row["State"], row["Pocket"]][row["Carried_To"]] = {
                    "kept": float(row["Ratio"]) if row["Ratio"] else None,
                    "modeled": round(float(row["Lining_Modeled_Percent"])),
                    **({"changed": gaps[row["State"]][row["Pocket"]]} if row["Beyond_Error"] == "True" else {})}
            for row in read_table(folder, "state_matches.csv"):
                sides = ((row["First"], row["First_Pockets"].split(), row["Second"], row["Second_Pockets"].split(), row["Relation"]),
                         (row["Second"], row["Second_Pockets"].split(), row["First"], row["First_Pockets"].split(),
                          {"divided": "joined", "joined": "divided"}.get(row["Relation"], row["Relation"])))
                for here, mine, there, theirs, relation in sides:
                    for name in mine:
                        # A pocket can be the second-best partner of several others; its own row comes first.
                        fate = fates[here, name].setdefault(there, {})
                        if "relation" not in fate:
                            fate.update({"relation": relation, "pockets": theirs,
                                         **({"reason": row["Reason"]} if row["Reason"] else {})})
            return linings, partners, fates

        def find_factor(fate):
            """MODEL: Resin facing this lining here, against 5BK4 (TERMINAL)"""
            kept = fate.get("5bk4", {}).get("kept")
            return round(1 / kept, 2) if kept else None

        summary = json.loads((folder / "state_summary.json").read_text())
        linings, partners, fates = index_tables()
        details = {entry: [] for entry in ENTRIES}
        for row in read_table(folder, "state_pockets.csv"):
            entry, second = row["State"][:4], row["State"].endswith("-2")
            key = row["State"], row["Pocket"]
            if second and not partners.get(key):
                continue
            subunit, number = split_name(row["Pocket"])
            facing = sorted(linings[key], key=lambda item: -int(item["Voxels_Faced"]))[:TOP_RESIDUES]
            details[entry].append({
                "id": row["Pocket"], "subunit": subunit, "pocket": number, "home": int(row["Subunit"][3:]),
                "ring": 2 if second else 1, "cast": int(row["Cast_Number"]), "volume": int(row["Volume_A3"]),
                "lining": [f"{item['Residue']} {item['Residue_Number']} of Mcm{item['Residue_Subunit'][3:]}" for item in facing],
                "residues": int(row["Lining_Residues"]),
                "classes": [round(float(row[f"{name.capitalize()}_Percent"])) for name in CLASSES],
                "partners": partners.get(key, {}),
                "factor": None if second else find_factor(fates[key]),
                "states": {} if second else {state.upper(): fate for state, fate in fates[key].items() if state in ENTRIES}})
        method = {"error_factor": summary["space"]["error_factor_95th_percentile"],
                  "closed_median": summary["space"]["routes"]["5bk4 to 7p5z"]["median_change_factor"],
                  "cmg_median": summary["space"]["routes"]["5bk4 to 3jc5"]["median_change_factor"],
                  "relations": {pair.upper().replace(" TO ", " to "): values["relations"] for pair, values in summary["pairs"].items()}}
        return details, method

    def mesh_and_mark(entry, rows, cast, chains):
        """SUB-CONTROLLER: The surface of each listed pocket, and two bytes for each of its points"""

        def index_atoms():
            """MODEL: Mcm atoms in the common frame, with the class of each one's amino acid (TERMINAL)"""
            names = list(RING_CHAINS) + list(find_second_ring(chains).values())
            order = {name: i for i, members in enumerate(CLASSES.values()) for name in members}
            atoms = np.vstack([chains[name]["xyz"] for name in names]) @ cast["rotation"].T + cast["translation"]
            return cKDTree(atoms), np.array([order[chains[name]["ca"][number][1]] for name in names
                                             for number in chains[name]["number"].tolist()], np.uint8)

        def mark_points(place, tree, classes, reach):
            """MODEL: Class of the nearest amino acid, and the partners within reach (TERMINAL)"""
            distance, nearest = tree.query(place, workers=4)
            found = np.where(distance > OPEN_DISTANCE, 4, classes[nearest]).astype(np.uint8)
            touched = np.zeros(len(place), np.uint8)
            for bit, name in enumerate(PARTNERS):
                if name in reach:
                    touched |= (np.uint8(1 << bit) * (reach[name].query(place)[0] <= CONTACT_DISTANCE)).astype(np.uint8)
            return np.column_stack([found, touched])

        tree, classes = index_atoms()
        reach = {name: cKDTree(chains[chain]["xyz"] @ cast["rotation"].T + cast["translation"])
                 for name, (source, chain) in PARTNERS.items() if source == entry}
        voxels = cast["voxels"].astype(int)
        parts, marks = [], []
        for row in rows:
            chosen = voxels[voxels[:, 0] == row["cast"], 1:]
            field, corner, level = smooth_voxels(chosen, cast["origin"])
            budget = int(np.clip(4 * len(chosen) ** (2 / 3), 40, 1800))
            points, faces = mesh_field(field, corner, level, budget)
            parts.append(({"kind": "pocket", "entry": entry.upper(), "subunit": row["subunit"], "pocket": row["pocket"],
                           "ring": row["ring"], "volume": row["volume"]}, (points, faces)))
            marks.append(mark_points(points + CENTER, tree, classes, reach))
        return parts, marks

    def save(folder, details, method, parts, marks):
        """VIEW: Write the three files and report their sizes (TERMINAL)"""
        body = ",\n".join(f'"{entry.upper()}": [\n' + ",\n".join(json.dumps(row, separators=(",", ":")) for row in rows) + "\n]"
                          for entry, rows in details.items())
        (folder / "details.json").write_text('{\n"method": ' + json.dumps(method) + ",\n" + body + "\n}\n", newline="\n")
        (folder / "pockets.bin.gz").write_bytes(gzip.compress(pack_scene(parts), 9, mtime=0))
        (folder / "surface.bin.gz").write_bytes(gzip.compress(np.vstack(marks).tobytes(), 9, mtime=0))
        print({entry: len(rows) for entry, rows in details.items()},
              {name: (folder / name).stat().st_size for name in ("details.json", "pockets.bin.gz", "surface.bin.gz")})

    arguments = read_arguments()
    details, method = build_details(arguments.results)
    parts, marks = [], []
    for entry in ENTRIES:
        cast = dict(np.load(arguments.states / f"{entry}.npz"))
        chains = read_cif_atoms(find_structure_file(arguments.structures, entry))
        found = mesh_and_mark(entry, details[entry], cast, chains)
        parts += found[0]
        marks += found[1]
    save(arguments.out, details, method, parts, marks)


if __name__ == "__main__":
    main()
