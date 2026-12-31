"""Find the amino acids that line each pocket and compare occupied pockets with the rest.

    python line_pockets.py --pockets ../data/pockets.npz --structures <folder>
                           --intersections ../results/pocket_intersections.csv --out ../results

A residue lines a pocket when one of its heavy atoms lies within 4.5 A of a voxel of that
pocket. Each residue carries the number of voxels it is near, so a residue facing a large
part of the pocket counts for more than one touching a corner. Writes

    pocket_residues.csv    one row per pocket and residue, with the voxels it faces
    pocket_chemistry.csv   each pocket's share of hydrophobic, polar, charged and aromatic lining
    chemistry_compare.csv  occupied pockets against the rest, with a rank-sum test, run again
                           against pockets of a similar size

Needs scipy as well as numpy.
"""

import argparse
import csv
from collections import defaultdict
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree
from scipy.stats import mannwhitneyu

from shared import RING_CHAINS, read_cif_atoms

LINING_DISTANCE = 4.5    # Angstroms, residue heavy atom to pocket voxel
MIN_VOXELS = 3           # voxels a residue must face to count as lining
# Four classes that no residue shares, so a pocket's shares add to 100, and aromatic beside them.
CLASSES = {"hydrophobic": "ALA VAL LEU ILE MET PHE TRP PRO GLY CYS".split(),
           "polar": "SER THR ASN GLN TYR".split(),
           "acidic": "ASP GLU".split(),
           "basic": "LYS ARG HIS".split()}
GROUPS = {**CLASSES, "aromatic": "PHE TRP TYR HIS".split()}
MEASURES = list(GROUPS)
# Partners whose place on the ring comes from a structure of that partner bound to Mcm2-7.
PLACED_PARTNERS = ("Cdc45", "PSF2", "PSF3", "Cdc7", "Dbf4")


# === SHARED FUNCTIONS ===


def assign_atoms_to_residues(structure):
    """MODEL: The residue of each heavy atom, by nearest C-alpha within its own chain (TERMINAL)"""
    atoms, owner = [], []
    for subunit in RING_CHAINS:
        chain = structure[subunit]
        numbers = sorted(chain["ca"])
        alphas = np.array([chain["ca"][number][0] for number in numbers])
        xyz = chain["xyz"]
        nearest = cKDTree(alphas).query(xyz, workers=-1)[1]
        atoms.append(xyz)
        owner.extend((int(subunit), numbers[i], chain["ca"][numbers[i]][1]) for i in nearest)
    return np.vstack(atoms), owner


def count_voxels_faced(owners, points, atoms, owner):
    """MODEL: Voxels of each pocket that each residue faces (TERMINAL)"""
    tree = cKDTree(atoms)
    faced = defaultdict(set)
    for voxel, (key, point) in enumerate(zip(map(tuple, owners), points)):
        for atom in tree.query_ball_point(point, LINING_DISTANCE):
            faced[key, owner[atom]].add(voxel)
    return {pair: len(voxels) for pair, voxels in faced.items() if len(voxels) >= MIN_VOXELS}


def main():
    """CONTROLLER: Read the inputs, find the lining, compare the two sets, save three tables"""

    def load_inputs():
        """SUB-CONTROLLER: Read arguments, pockets, the reference structure and the occupied pockets"""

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

        def read_occupied(path):
            """MODEL: Pockets holding atoms of a partner placed from a structure (TERMINAL)"""
            occupied = defaultdict(int)
            with open(path, newline="") as handle:
                for row in csv.DictReader(handle):
                    if (row["Placement"] == "ring" and row["Hexamer"] == "Hex1"
                            and row["Protein"] in PLACED_PARTNERS):
                        occupied[int(row["Subunit"][3:]), int(row["Pocket_ID"])] += int(row["Overlapping_Atoms"])
            return occupied

        arguments = read_arguments()
        structure = read_cif_atoms(arguments.structures / "5bk4.cif")
        return (arguments, *read_pockets(arguments.pockets), structure,
                read_occupied(arguments.intersections))

    def find_lining(owners, points, structure):
        """SUB-CONTROLLER: The residues facing each pocket, and what each pocket's lining is made of"""

        def describe_lining(faced):
            """MODEL: Each pocket's lining as shares of its voxel-weighted residues (TERMINAL)"""
            weight = defaultdict(float)
            for (key, (subunit, number, name)), voxels in faced.items():
                weight[key, name] += voxels
            chemistry = {}
            for key in {key for key, _ in weight}:
                names = {name: value for (pocket, name), value in weight.items() if pocket == key}
                total = sum(names.values())
                chemistry[key] = {measure: 100 * sum(value for name, value in names.items()
                                                     if name in GROUPS[measure]) / total
                                  for measure in MEASURES}
                chemistry[key]["lining_weight"] = total
            return chemistry

        atoms, owner = assign_atoms_to_residues(structure)
        faced = count_voxels_faced(owners, points, atoms, owner)
        return faced, describe_lining(faced)

    def compare_sets(chemistry, volume, occupied):
        """SUB-CONTROLLER: Occupied pockets against the rest, and against pockets of a similar size"""

        def test(measure, inside, outside):
            """MODEL: Medians and a two-sided rank-sum test for one measure (TERMINAL)"""
            first = np.array([chemistry[key][measure] for key in inside])
            second = np.array([chemistry[key][measure] for key in outside])
            statistic, p = mannwhitneyu(first, second, alternative="two-sided")
            return {"Occupied_Median_Percent": round(float(np.median(first)), 1),
                    "Other_Median_Percent": round(float(np.median(second)), 1),
                    "Common_Language_Effect": round(float(statistic) / (len(first) * len(second)), 3),
                    "P_Value": float(f"{p:.3g}")}

        def hold_size_still(inside, outside):
            """MODEL: The pockets of other sizes left out, so size cannot drive a difference (TERMINAL)"""
            low, high = np.percentile([volume[key] for key in inside], [10, 90])
            return [key for key in outside if low <= volume[key] <= high]

        inside = [key for key in chemistry if key in occupied]
        outside = [key for key in chemistry if key not in occupied]
        matched = hold_size_still(inside, outside)
        rows = []
        for measure in MEASURES:
            whole, same_size = test(measure, inside, outside), test(measure, inside, matched)
            rows.append({"Measure": measure, "Occupied_Pockets": len(inside), "Other_Pockets": len(outside),
                         **whole, "Holm_P_Value": None, "Size_Matched_Pockets": len(matched),
                         "Size_Matched_Other_Median_Percent": same_size["Other_Median_Percent"],
                         "Size_Matched_P_Value": same_size["P_Value"]})
        order = np.argsort([row["P_Value"] for row in rows])
        highest = 0.0
        for rank, place in enumerate(order):
            highest = max(highest, min(1.0, rows[place]["P_Value"] * (len(rows) - rank)))
            rows[place]["Holm_P_Value"] = float(f"{highest:.3g}")   # one of six tests
        return rows

    def write_outputs(folder, faced, chemistry, volume, occupied):
        """SUB-CONTROLLER: Save the three tables and print the comparison"""

        def list_residues():
            """MODEL: One row per pocket and residue (TERMINAL)"""
            return [{"Subunit": f"MCM{key[0]}", "Pocket_ID": key[1], "Residue_Subunit": f"MCM{subunit}",
                     "Residue_Number": number, "Residue": name, "Voxels_Faced": voxels}
                    for (key, (subunit, number, name)), voxels in
                    sorted(faced.items(), key=lambda item: (item[0][0], -item[1]))]

        def list_chemistry():
            """MODEL: One row per pocket (TERMINAL)"""
            return [{"Subunit": f"MCM{subunit}", "Pocket_ID": pocket,
                     "Volume_A3": volume[subunit, pocket], "Lining_Weight": int(values["lining_weight"]),
                     "Partner_Atoms": occupied.get((subunit, pocket), 0),
                     **{measure.capitalize() + "_Percent": round(values[measure], 1) for measure in MEASURES}}
                    for (subunit, pocket), values in sorted(chemistry.items())]

        def save_table(name, rows):
            """VIEW: Write rows to a CSV file (TERMINAL)"""
            with open(folder / name, "w", newline="") as handle:
                writer = csv.DictWriter(handle, fieldnames=list(rows[0]), lineterminator="\n")
                writer.writeheader()
                writer.writerows(rows)

        def print_comparison(rows):
            """VIEW: The comparison, one line per measure (TERMINAL)"""
            for row in rows:
                print("{Measure:12} occupied {Occupied_Pockets:3} median {Occupied_Median_Percent:5}%   "
                      "other {Other_Pockets:3} median {Other_Median_Percent:5}%   "
                      "effect {Common_Language_Effect}   p {P_Value}   after Holm {Holm_P_Value}   "
                      "p against {Size_Matched_Pockets} of a similar size {Size_Matched_P_Value}".format(**row))

        folder.mkdir(parents=True, exist_ok=True)
        save_table("pocket_residues.csv", list_residues())
        save_table("pocket_chemistry.csv", list_chemistry())
        comparison = compare_sets(chemistry, volume, occupied)
        save_table("chemistry_compare.csv", comparison)
        print_comparison(comparison)

    arguments, owners, points, structure, occupied = load_inputs()
    keys, counts = np.unique(owners, axis=0, return_counts=True)
    volume = {(int(subunit), int(pocket)): int(count) for (subunit, pocket), count in zip(keys, counts)}
    write_outputs(arguments.out, *find_lining(owners, points, structure), volume, occupied)


if __name__ == "__main__":
    main()
