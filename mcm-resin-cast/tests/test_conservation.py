"""Checks on the conservation scores and the pocket comparisons made from them.

    python -m unittest discover -s tests
"""

import csv
import gzip
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RESULTS = ROOT / "results"


def read_table(name):
    """MODEL: Rows of a committed CSV file (TERMINAL)"""
    with open(RESULTS / name, newline="") as handle:
        return list(csv.DictReader(handle))


class Alignments(unittest.TestCase):
    def test_same_species_in_every_subunit(self):
        genera = [row["Genus"].replace(" ", "_") for row in read_table("conservation/species.csv")]
        self.assertEqual(len(genera), len(set(genera)))
        for n in range(2, 8):
            blocks = gzip.decompress((ROOT / f"data/conservation/mcm{n}.fasta.gz").read_bytes()).decode().split(">")[1:]
            self.assertEqual([block.split("\n")[0] for block in blocks], genera)
            self.assertNotIn("-", blocks[0].split("\n")[1])

    def test_walker_lysine_is_an_atpase_residue(self):
        rows = {(row["Subunit"], row["Residue_Number"]): row for row in read_table("conservation/residue_conservation.csv")}
        for subunit, number in (("MCM2", 549), ("MCM3", 415), ("MCM4", 574), ("MCM5", 422), ("MCM6", 581), ("MCM7", 466)):
            row = rows[subunit, str(number)]
            self.assertEqual((row["Residue"], row["ATPase_Site"]), ("K", "1"))


class Comparisons(unittest.TestCase):
    def test_occupied_pockets_are_those_the_partners_reach(self):
        reached = {(row["State"], row["Pocket"]) for row in read_table("states/state_partners.csv")
                   if row["State"] != "5v8f"}                 # cast after this comparison was made
        rows = read_table("conservation/conservation_pockets.csv")
        self.assertEqual({(row["Cast"], row["Pocket"]) for row in rows if row["Partners"] and row["Cast"] != "first"}, reached)
        main = read_table("conservation/conservation_occupied.csv")[0]
        self.assertEqual(int(main["Occupied_Pockets"]), len(reached))

    def test_readme_quotes_the_tables(self):
        text = (ROOT / "README.md").read_text()
        rows = {row["Compared"]: row for row in read_table("conservation/conservation_occupied.csv")}
        for name in ("main", "ATPase and DNA residues left out", "tier held", "Saccharomycetaceae"):
            row = rows[name]
            self.assertIn("| {Difference_Within_Subunit} | {P_Value} | {Clustered_P_Value} |".format(**row), text)


if __name__ == "__main__":
    unittest.main()
