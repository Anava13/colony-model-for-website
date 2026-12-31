"""Measure the gate, the seam between Mcm2 and Mcm5 where the ring opens.

    python measure_gate.py --states ../data/states --structures <folder> --results ../results/states

The structures folder needs 5bk4, 7p5z, 3jc5, 5v8f, 5xf8, 6wgf and 6wgg as .cif files. Every measurement is on ring 1.

    seam       distance between the nearest backbone atoms of two neighboring subunits, in each tier of the ring.
               Backbone and C-beta atoms are used in every entry, because 5XF8 holds no others. The other five
               seams are measured the same way, so the gate can be read against seams that stay shut. One loop can bridge
               an open seam, as in the N-terminal tier of 5V8F, so the amino acids of either side with a backbone atom
               within CONTACT of the other side are counted as well.
    pockets    a pocket belongs to the gate when Mcm2 and Mcm5 each make up at least CUTOFF percent of its lining.
               A pocket is a continuous mix, so the cutoff is a choice, and the counts at two others are kept beside it.
    backbone   5BK4 cast again from its backbone and C-beta atoms alone, then matched with 5BK4 cast whole, by the
               rule of match_states.py. It shows how far a cast of 5XF8 could be compared with the others.

Writes state_gate_seams.csv, state_gate_pockets.csv, state_gate_counts.csv, state_gate_residues.csv and
state_gate_backbone.csv. Run it after match_states.py and measure_side_channel.py. Needs scipy and scikit-image as well as numpy.
"""

import argparse
import csv
import subprocess
import sys
import tempfile
from collections import defaultdict
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from cast_states import BACKBONE
from match_states import LINK_RESIDUES, LINK_SHARE
from shared import find_structure_file, read_cif_atoms

CAST = ("5v8f", "5bk4", "7p5z", "3jc5")          # in the order an origin fires
OPEN = ("5xf8", "6wgf", "6wgg")                 # open rings, without a cast
AROUND = "264735"                               # the subunits in their order around the ring; Mcm5 meets Mcm2 again
GATE = ("MCM2", "MCM5")
CUTOFF, OTHER_CUTOFFS = 20, (10, 30)            # percent of a pocket's lining
CONTACT = 6.0                                   # Angstroms between backbone or C-beta atoms


def main():
    """CONTROLLER: Measure the seams, pick the pockets, test the backbone cast, save five tables"""

    def read_arguments():
        """MODEL: Parse the command line (TERMINAL)"""
        parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
        for name in ("--states", "--structures", "--results"):
            parser.add_argument(name, type=Path, required=True)
        return parser.parse_args()

    def read_table(name):
        """MODEL: Rows of one result table (TERMINAL)"""
        with open(arguments.results / name, newline="") as handle:
            return list(csv.DictReader(handle))

    def measure_seams(tiers):
        """SUB-CONTROLLER: Every seam of every entry, in both tiers"""

        def split_backbone(chain, start):
            """MODEL: Backbone atoms and residue numbers of one subunit, by tier (TERMINAL)"""
            kept = np.isin(chain["atom"], BACKBONE)
            motor = chain["number"] >= start
            return {tier: (chain["xyz"][kept & side], chain["number"][kept & side])
                    for tier, side in (("N-terminal", ~motor), ("motor", motor))}

        def find_nearest(first, second):
            """MODEL: The nearest pair of atoms of two sets, their residues, and how many residues touch (TERMINAL)"""
            distance, index = cKDTree(second[0]).query(first[0])
            at = int(np.argmin(distance))
            back = cKDTree(first[0]).query(second[0])[0]
            touching = len(set(first[1][distance <= CONTACT])) + len(set(second[1][back <= CONTACT]))
            return float(distance[at]), int(first[1][at]), int(second[1][index[at]]), touching

        rows = []
        for entry in OPEN + CAST:
            chains = read_cif_atoms(find_structure_file(arguments.structures, entry))
            sides = {subunit: split_backbone(chains[subunit], tiers[subunit]) for subunit in AROUND}
            for one, two in zip(AROUND, AROUND[1:] + AROUND[0]):
                for tier in ("N-terminal", "motor"):
                    distance, here, there, touching = find_nearest(sides[one][tier], sides[two][tier])
                    rows.append({"Entry": entry, "Seam": f"MCM{one}-MCM{two}", "Gate": {one, two} == {"2", "5"}, "Tier": tier,
                                 "Nearest_Backbone_A": round(distance, 1), "First_Residue": here, "Second_Residue": there,
                                 "Residues_Touching": touching})
        return rows

    def pick_pockets(residues, volumes):
        """MODEL: Pockets that Mcm2 and Mcm5 of ring 1 both line, down to the lowest cutoff (TERMINAL)"""
        faced, total = defaultdict(lambda: defaultdict(int)), defaultdict(int)
        for row in residues:
            key = row["State"], row["Pocket"]
            total[key] += int(row["Voxels_Faced"])
            if row["Ring"] == "1":
                faced[key][row["Residue_Subunit"]] += int(row["Voxels_Faced"])
        rows = []
        for entry in CAST:
            for (state, pocket), counts in faced.items():
                shares = [100 * counts[name] / total[state, pocket] for name in GATE]
                if state == entry and min(shares) >= min(OTHER_CUTOFFS):
                    rows.append({"State": state, "Pocket": pocket, "Volume_A3": volumes[state, pocket],
                                 "Mcm2_Percent": round(shares[0], 1), "Mcm5_Percent": round(shares[1], 1),
                                 "In_Gate": min(shares) >= CUTOFF})
        return sorted(rows, key=lambda row: (CAST.index(row["State"]), -row["Volume_A3"]))

    def count_pockets(pockets):
        """MODEL: How many pockets the gate holds at each cutoff, and their volume (TERMINAL)"""
        rows = []
        for entry in CAST:
            for cutoff in sorted((CUTOFF, *OTHER_CUTOFFS)):
                held = [row for row in pockets if row["State"] == entry and min(row["Mcm2_Percent"], row["Mcm5_Percent"]) >= cutoff]
                rows.append({"State": entry, "Cutoff_Percent": cutoff, "Pockets": len(held), "Volume_A3": sum(row["Volume_A3"] for row in held)})
        return rows

    def pool_residues(residues, pockets):
        """MODEL: The Mcm2 and Mcm5 amino acids lining the pockets of the gate, most faced first (TERMINAL)"""
        held = {(row["State"], row["Pocket"]) for row in pockets if row["In_Gate"]}
        faced = defaultdict(int)
        for row in residues:
            if (row["State"], row["Pocket"]) in held:
                faced[row["State"], row["Ring"], row["Residue_Subunit"], row["Residue_Number"], row["Residue"]] += int(row["Voxels_Faced"])
        return [{"State": state, "Ring": ring, "Residue_Subunit": subunit, "Residue_Number": number, "Residue": name, "Voxels_Faced": count}
                for (state, ring, subunit, number, name), count in sorted(faced.items(), key=lambda item: (CAST.index(item[0][0]), -item[1], item[0]))]

    def test_backbone():
        """SUB-CONTROLLER: Match 5BK4 with itself stripped to its backbone, beside the matches between whole structures"""

        def cast_backbone(folder):
            """MODEL: The cast of 5BK4 from backbone atoms alone, by the script that made the others (TERMINAL)"""
            subprocess.run([sys.executable, str(Path(__file__).with_name("cast_states.py")), "--entry", "5bk4", "--backbone",
                            "--structures", str(arguments.structures), "--out", str(folder)], check=True, stdout=subprocess.DEVNULL)
            return Path(folder) / "5bk4_backbone.npz"

        def read_linings(path):
            """MODEL: Lining of each ring 1 pocket, and the residues modeled (TERMINAL)"""
            stored = np.load(path)
            linings, owners = defaultdict(dict), defaultdict(lambda: defaultdict(int))
            for pocket, ring, subunit, number, faces in stored["linings"].tolist():
                linings[pocket][ring, subunit, number] = faces
                owners[pocket][ring, subunit] += faces
            kept = {pocket: lining for pocket, lining in linings.items() if max(owners[pocket], key=owners[pocket].get)[0] == 1}
            return kept, {tuple(residue) for residue in stored["modeled"].tolist()}

        def count_mutual(first, second):
            """MODEL: Pairs of pockets that are each other's best match, by the rule of match_states.py (TERMINAL)"""
            common, best = first[1] & second[1], {}
            left, right = ({pocket: {residue: faces for residue, faces in lining.items() if residue in common}
                            for pocket, lining in one[0].items()} for one in (first, second))
            for one, mine in left.items():
                for two, theirs in right.items():
                    shared = mine.keys() & theirs.keys()
                    if len(shared) < LINK_RESIDUES:
                        continue
                    here = sum(mine[residue] for residue in shared) / sum(mine.values())
                    there = sum(theirs[residue] for residue in shared) / sum(theirs.values())
                    score = 2 * here * there / (here + there)
                    for key in ((0, one), (1, two)):
                        if score > best.get(key, (0, None))[0]:
                            best[key] = (score, (one, two))
            return sum(1 for (side, _), (score, pair) in best.items() if side == 0 and score >= LINK_SHARE and best[1, pair[1]][1] == pair)

        with tempfile.TemporaryDirectory() as folder:
            stripped = read_linings(cast_backbone(folder))
        whole = {entry: read_linings(arguments.states / f"{entry}.npz") for entry in CAST}
        rows = []
        for name, other in (("5bk4 backbone only", stripped), *((entry, whole[entry]) for entry in CAST if entry != "5bk4")):
            pairs, counts = count_mutual(whole["5bk4"], other), (len(whole["5bk4"][0]), len(other[0]))
            rows.append({"First": "5bk4", "Second": name, "First_Pockets": counts[0], "Second_Pockets": counts[1],
                         "Best_Match_Pairs": pairs, "Matched_Percent": round(200 * pairs / sum(counts), 1)})
        return rows

    def save_table(name, rows):
        """VIEW: Write rows to a CSV file (TERMINAL)"""
        with open(arguments.results / name, "w", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=list(rows[0]), lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)

    arguments = read_arguments()
    residues = read_table("state_residues.csv")
    volumes = {(row["State"], row["Pocket"]): int(row["Volume_A3"]) for row in read_table("state_pockets.csv")}
    tiers = {row["Subunit"][3:]: int(row["First_Residue_Of_Motor_Tier"]) for row in read_table("state_side_channel_tiers.csv")}
    pockets = pick_pockets(residues, volumes)
    save_table("state_gate_seams.csv", measure_seams(tiers))
    save_table("state_gate_pockets.csv", pockets)
    save_table("state_gate_counts.csv", count_pockets(pockets))
    save_table("state_gate_residues.csv", pool_residues(residues, pockets))
    save_table("state_gate_backbone.csv", test_backbone())


if __name__ == "__main__":
    main()
