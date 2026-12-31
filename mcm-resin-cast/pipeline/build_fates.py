"""Build the files behind the side-by-side view of pockets in two structures.

    python build_fates.py --states ../data/states --structures <folder> --results ../results/states --out ../data/states

Run it after match_states.py, trace_pockets.py and build_states.py, whose tables and surfaces it reads.

    fates.json          for each pair of structures, one record per group of linked pockets: what became of it, the
                        pockets on each side, and what the other inactive structure shows; under "all three",
                        the same for 5BK4, 7P5Z and 3JC5 read together
    residues.bin.gz     two bytes per surface point of pockets.bin.gz, in the same order: the nearest amino acid as
                        ((ring - 1) * 6 + subunit - 2) * 1100 + residue number, so the page can color a pocket by
                        the pockets of another structure that the same amino acids line

Needs scipy as well as numpy.
"""

import argparse
import csv
import gzip
import json
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from cast_states import collect_mcm
from packing import decode_scene
from shared import CENTER, find_structure_file, read_cif_atoms

PAIRS = (("5bk4", "3jc5"), ("5bk4", "7p5z"), ("7p5z", "3jc5"))
WITNESS = {("5bk4", "3jc5"): "7p5z", ("7p5z", "3jc5"): "5bk4"}   # the inactive structure left out of the pair
THREE = ("5bk4", "7p5z", "3jc5")
RESIDUE_SPAN = 1100


def main():
    """CONTROLLER: Read the tables and surfaces, write the groups and the residue of every point"""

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

    def group_pockets(matches, fates, events):
        """MODEL: One record per group and pair of structures, largest first (TERMINAL)"""
        fate = {(row["State"], row["Pocket"], row["Other_State"]): row for row in fates}
        event = {(row["5bk4_Pockets"], row["3jc5_Pockets"]): row for row in events}
        groups = {}
        for pair in PAIRS:
            found = {}
            for row in matches:
                if (row["First"], row["Second"]) != pair:
                    continue
                sides = row["First_Pockets"].split(), row["Second_Pockets"].split()
                record = {"relation": row["Relation"], "pockets": sides,
                          "volumes": [int(row["First_Volume_A3"]), int(row["Second_Volume_A3"])],
                          "residues": [int(row[name]) for name in ("Residues_In_Both", "Residues_Lost", "Residues_Gained")]}
                if row["Relation"] in ("partly shared", "no counterpart"):
                    owners = [side for side in (0, 1) if sides[side] and
                              fate[pair[side], sides[side][0], pair[1 - side]]["Relation"] == row["Relation"]]
                    record["subject"] = owners[0]
                    own = fate[pair[owners[0]], sides[owners[0]][0], pair[1 - owners[0]]]
                    if own["In_Pocket_Percent"]:
                        record["places"] = {name: float(own[name]) for name in own if name.endswith("_Percent")}
                    if row["Reason"]:
                        record["reason"] = row["Reason"]
                        record["nearby"] = [part.split(":")[0] for part in own["Lining_Now_Faces"].split()]
                    witness = WITNESS.get(pair)
                    if witness:
                        seen = fate[pair[owners[0]], sides[owners[0]][0], witness]
                        record["witness"] = {"entry": witness.upper(), "open": float(seen["In_Pocket_Percent"] or 0)}
                if row["Relation"] == "kept":
                    record["same"] = fate[pair[0], sides[0][0], pair[1]]["Same_Residues"] == "True"
                key = row["First_Pockets"], row["Second_Pockets"]
                if pair == ("5bk4", "3jc5") and key in event:
                    record["elsewhere"] = [event[key]["Pieces_In_7p5z"], event[key]["Pieces_In_7p5z-2"]]
                    record["only"] = event[key]["Only_In_3jc5"] == "True"
                found.setdefault((row["Relation"], *key), record)
            groups[" to ".join(pair).upper().replace("TO", "to")] = sorted(
                found.values(), key=lambda record: -(record["volumes"][record["subject"]] if "subject" in record else max(record["volumes"])))
        return groups

    def group_three(rows, pockets):
        """MODEL: One record per place in the three structures read together, largest first (TERMINAL)"""
        volume = {(row["State"], row["Pocket"]): int(row["Volume_A3"]) for row in pockets}
        records = []
        for row in rows:
            sides = [row[f"{state}_Pockets"].split() for state in THREE]
            record = {"outcome": row["Outcome"], "pockets": sides,
                      "volumes": [sum(volume[state, name] for name in names) for state, names in zip(THREE, sides)],
                      "residues": [int(row["Residues_In_All"]), int(row["Residues_In_Any"])]}
            if row["Odd_One"]:
                record.update(odd=THREE.index(row["Odd_One"]), form=row["Odd_One_Has"])
            if row["Subject"]:
                record.update(subject=THREE.index(row["Subject"]), relations=[row[f"Subject_In_{state}"] for state in THREE])
            records.append(record)
        return sorted(records, key=lambda record: -(record["volumes"][record["subject"]] if "subject" in record else max(record["volumes"])))

    def read_surfaces(path):
        """MODEL: The points of every pocket surface with the structure each belongs to (TERMINAL)"""
        data = decode_scene(gzip.decompress(path.read_bytes()))
        length = int(np.frombuffer(data, "<u4", 1)[0])
        header = json.loads(data[4:4 + length])
        header["parts"] = [part for part in header["parts"] if part["entry"].lower() in THREE]   # 5V8F comes last and is not compared
        total = sum(part["points"] for part in header["parts"])
        points = np.frombuffer(data, "<i2", total * 3, 4 + length).reshape(-1, 3) * header["unit"] + CENTER
        return points, np.repeat([part["entry"] for part in header["parts"]], [part["points"] for part in header["parts"]])

    def name_residues(points, entries):
        """MODEL: The code of the nearest amino acid to every surface point (TERMINAL)"""
        codes = np.zeros(len(points), "<u2")
        for entry in np.unique(entries):
            cast = np.load(arguments.states / f"{entry.lower()}.npz")
            chains = read_cif_atoms(find_structure_file(arguments.structures, entry))
            atoms, owners = collect_mcm(chains, cast["rotation"], cast["translation"])
            ring, subunit, number = owners[cKDTree(atoms).query(points[entries == entry], workers=4)[1]].T
            codes[entries == entry] = ((ring - 1) * 6 + subunit - 2) * RESIDUE_SPAN + number
        return codes

    def save(groups, codes):
        """VIEW: Write both files and report their sizes (TERMINAL)"""
        body = ",\n".join(f'"{pair}": [\n' + ",\n".join(json.dumps(record, separators=(",", ":")) for record in records) + "\n]"
                          for pair, records in groups.items())
        (arguments.out / "fates.json").write_text("{\n" + body + "\n}\n", newline="\n")
        (arguments.out / "residues.bin.gz").write_bytes(gzip.compress(codes.tobytes(), 9, mtime=0))
        print({pair: len(records) for pair, records in groups.items()},
              {name: (arguments.out / name).stat().st_size for name in ("fates.json", "residues.bin.gz")})

    arguments = read_arguments()
    groups = group_pockets(read_table("state_matches.csv"), read_table("state_fates.csv"), read_table("state_events.csv"))
    groups["all three"] = group_three(read_table("state_three_way.csv"), read_table("state_pockets.csv"))
    save(groups, name_residues(*read_surfaces(arguments.out / "pockets.bin.gz")))


if __name__ == "__main__":
    main()
