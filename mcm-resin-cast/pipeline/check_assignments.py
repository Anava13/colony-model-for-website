"""Test the pockets each partner was given on 5BK4 against that partner's own structure.

    python check_assignments.py --structures <folder> --results ../results

On 5BK4 a partner was given every pocket its atoms fell in, after its ring was laid over that one.
An assignment holds up when the partner, in the structure it was solved in, touches at least one of
the residues that line the pocket. Residues keep their numbers, so no fit is involved in the test.
Writes states/state_assignment_check.csv. Needs scipy as well as numpy.
"""

import argparse
import csv
from collections import defaultdict
from pathlib import Path

from scipy.spatial import cKDTree

from shared import RING_CHAINS, find_structure_file, read_cif_atoms

PARTNERS = {"Cdc45": ("3jc5", "c"), "PSF2": ("3jc5", "B"), "PSF3": ("3jc5", "C"),
            "Cdc7": ("7p5z", "1"), "Dbf4": ("7p5z", "G")}
CONTACT_DISTANCE = 4.5   # Angstroms, partner atom to Mcm atom


def main():
    """CONTROLLER: Read the old tables and the structures, test each assignment, save"""

    def read_arguments():
        """MODEL: Parse the command line (TERMINAL)"""
        parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
        for name in ("--structures", "--results"):
            parser.add_argument(name, type=Path, required=True)
        return parser.parse_args()

    def read_old_tables(folder):
        """MODEL: Lining residues of each old pocket, and the pockets each partner was given (TERMINAL)"""
        linings, given = defaultdict(set), defaultdict(dict)
        with open(folder / "pocket_residues.csv", newline="") as handle:
            for row in csv.DictReader(handle):
                linings[row["Subunit"], int(row["Pocket_ID"])].add((row["Residue_Subunit"], int(row["Residue_Number"])))
        with open(folder / "pocket_intersections.csv", newline="") as handle:
            for row in csv.DictReader(handle):
                if row["Placement"] == "ring" and row["Hexamer"] == "Hex1" and row["Protein"] in PARTNERS:
                    given[row["Protein"]][row["Subunit"], int(row["Pocket_ID"])] = int(row["Overlapping_Atoms"])
        return linings, given

    def find_touched(structure, chain):
        """MODEL: Ring 1 residues a partner touches in its own structure (TERMINAL)"""
        tree = cKDTree(structure[chain]["xyz"])
        return {(name, int(number)) for mcm, name in RING_CHAINS.items()
                for number in structure[mcm]["number"][tree.query(structure[mcm]["xyz"])[0] <= CONTACT_DISTANCE]}

    def save(path, rows):
        """VIEW: Write the table and print the totals (TERMINAL)"""
        with open(path, "w", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=list(rows[0]), lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)
        for partner in PARTNERS:
            mine = [row for row in rows if row["Partner"] == partner]
            print(f"{partner:6} given {len(mine)} pockets, {sum(row['Holds_Up'] for row in mine)} hold up")

    arguments = read_arguments()
    linings, given = read_old_tables(arguments.results)
    structures = {entry: read_cif_atoms(find_structure_file(arguments.structures, entry)) for entry in ("3jc5", "7p5z")}
    rows = []
    for partner, (entry, chain) in PARTNERS.items():
        touched = find_touched(structures[entry], chain)
        for (subunit, pocket), atoms in sorted(given[partner].items(), key=lambda item: -item[1]):
            shared = len(linings[subunit, pocket] & touched)
            rows.append({"Partner": partner, "Source_PDB": entry.upper(), "Subunit": subunit, "Pocket_ID": pocket,
                         "Partner_Atoms": atoms, "Lining_Residues": len(linings[subunit, pocket]),
                         "Lining_Residues_Touched": shared, "Holds_Up": shared > 0})
    save(arguments.results / "states" / "state_assignment_check.csv", rows)


if __name__ == "__main__":
    main()
