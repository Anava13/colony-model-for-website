"""Compare the lining chemistry of pockets a partner reaches against the rest, in the
structure each partner was solved in.

    python states_chemistry.py --results results/states --out results/states

The first cast placed every partner on one closed double hexamer, which moves the protein
5 to 7 A where the CMG partners sit. Here each partner is counted in its own structure, so
the occupied set is smaller and does not depend on that move.

Reads state_residues.csv and state_partners.csv, writes state_chemistry.csv and
state_chemistry_compare.csv.

Needs scipy as well as numpy.
"""

import argparse
import csv
from pathlib import Path

import numpy as np
from scipy.stats import mannwhitneyu

from line_pockets import GROUPS, MEASURES

WITH_PARTNERS = ("7p5z", "7p5z-2", "3jc5")   # the states that hold a partner protein


def main():
    """CONTROLLER: Read the state tables, measure each pocket's lining, compare the two sets"""

    def load_inputs():
        """SUB-CONTROLLER: Read arguments, lining residues and partner contacts"""

        def read_arguments():
            """MODEL: Parse the command line (TERMINAL)"""
            parser = argparse.ArgumentParser(description=__doc__,
                                             formatter_class=argparse.RawDescriptionHelpFormatter)
            for name in ("--results", "--out"):
                parser.add_argument(name, type=Path, required=True)
            return parser.parse_args()

        def read_table(path):
            """MODEL: One CSV file as a list of rows (TERMINAL)"""
            with open(path, newline="") as handle:
                return list(csv.DictReader(handle))

        arguments = read_arguments()
        return (arguments,
                read_table(arguments.results / "state_residues.csv"),
                read_table(arguments.results / "state_partners.csv"),
                read_table(arguments.results / "state_pockets.csv"))

    def measure_pockets(residues, partners, pockets):
        """SUB-CONTROLLER: A chemistry share and a volume for every pocket of the states with partners"""

        def weigh_lining(residues):
            """MODEL: Voxels faced by each class of residue, per pocket (TERMINAL)"""
            weights = {}
            for row in residues:
                if row["State"] not in WITH_PARTNERS:
                    continue
                key = (row["State"], row["Pocket"])
                held = weights.setdefault(key, {measure: 0.0 for measure in MEASURES} | {"all": 0.0})
                faced = float(row["Voxels_Faced"])
                held["all"] += faced
                for measure, names in GROUPS.items():
                    if row["Residue"] in names:
                        held[measure] += faced
            return weights

        def share_out(weights):
            """MODEL: Each class as a percentage of the lining a pocket faces (TERMINAL)"""
            return {key: {measure: 100 * held[measure] / held["all"] for measure in MEASURES}
                    for key, held in weights.items() if held["all"] > 0}

        def read_volumes(pockets):
            """MODEL: Volume of every pocket of the states with partners (TERMINAL)"""
            return {(row["State"], row["Pocket"]): int(row["Volume_A3"])
                    for row in pockets if row["State"] in WITH_PARTNERS}

        def read_occupied(partners):
            """MODEL: Partner atoms in every pocket a partner reaches (TERMINAL)"""
            counts = {}
            for row in partners:
                key = (row["State"], row["Pocket"])
                counts[key] = counts.get(key, 0) + int(row["Partner_Atoms_Within_2A"])
            return counts

        return share_out(weigh_lining(residues)), read_volumes(pockets), read_occupied(partners)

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
            rows[place]["Holm_P_Value"] = float(f"{highest:.3g}")
        return rows

    def write_outputs(folder, chemistry, volume, occupied):
        """SUB-CONTROLLER: Save both tables and print the comparison"""

        def list_chemistry():
            """MODEL: One row per pocket (TERMINAL)"""
            return [{"State": state, "Pocket": pocket, "Volume_A3": volume[state, pocket],
                     "Partner_Atoms": occupied.get((state, pocket), 0),
                     **{measure.capitalize() + "_Percent": round(values[measure], 1) for measure in MEASURES}}
                    for (state, pocket), values in sorted(chemistry.items())]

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
        save_table("state_chemistry.csv", list_chemistry())
        comparison = compare_sets(chemistry, volume, occupied)
        save_table("state_chemistry_compare.csv", comparison)
        print_comparison(comparison)

    arguments, residues, partners, pockets = load_inputs()
    write_outputs(arguments.out, *measure_pockets(residues, partners, pockets))


if __name__ == "__main__":
    main()
