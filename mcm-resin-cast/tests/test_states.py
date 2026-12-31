"""Checks on the pockets cast from each Mcm2-7 state and on how they were matched.

    python -m unittest discover -s tests
"""

import csv
import gzip
import json
import unittest
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
STATES, RESULTS = ROOT / "data" / "states", ROOT / "results" / "states"
ENTRIES = ("5BK4", "7P5Z", "3JC5")


def read_table(name):
    """MODEL: Rows of a committed CSV file (TERMINAL)"""
    with open(RESULTS / name, newline="") as handle:
        return list(csv.DictReader(handle))


class Casts(unittest.TestCase):
    def test_volumes_match_the_voxels(self):
        volumes = {(row["State"], int(row["Cast_Number"])): int(row["Volume_A3"]) for row in read_table("state_pockets.csv")}
        for entry in ENTRIES:
            counts = np.bincount(np.load(STATES / f"{entry.lower()}.npz")["voxels"][:, 0])
            for (state, pocket), volume in volumes.items():
                if state[:4] == entry.lower():
                    self.assertEqual(volume, counts[pocket])

    def test_one_id_per_pocket_in_each_state(self):
        ids = Counter((row["State"], row["Pocket"]) for row in read_table("state_pockets.csv"))
        self.assertEqual(max(ids.values()), 1)


class Matches(unittest.TestCase):
    def test_every_pocket_is_accounted_for(self):
        pockets = defaultdict(set)
        for row in read_table("state_pockets.csv"):
            pockets[row["State"]].add(row["Pocket"])
        listed = defaultdict(set)
        for row in read_table("state_matches.csv"):
            pair = row["First"], row["Second"]
            listed[pair, 0].update(row["First_Pockets"].split())
            listed[pair, 1].update(row["Second_Pockets"].split())
        for (pair, side), names in listed.items():
            self.assertEqual(names, pockets[pair[side]], pair)

    def test_no_counterpart_always_has_a_reason(self):
        for row in read_table("state_matches.csv"):
            alone = not row["First_Pockets"] or not row["Second_Pockets"]
            self.assertEqual(alone, row["Relation"] == "no counterpart")
            self.assertEqual(alone, bool(row["Reason"]))

    def test_cmg_changes_no_more_than_the_method_does(self):
        """The result the page states. If this fails, the page's text has to change with it."""
        space = json.loads((RESULTS / "state_summary.json").read_text())["space"]
        self.assertGreater(space["p_cmg_change_exceeds_closed"], 0.05)
        self.assertGreater(min(route["lowest_ratio"] for route in space["routes"].values()), 0.25)


class Partners(unittest.TestCase):
    def test_partners_reach_the_subunits_they_are_known_to_touch(self):
        reached = defaultdict(set)
        for row in read_table("state_partners.csv"):
            reached[row["Partner"]].add((row["State"], row["Subunit"]))
        self.assertIn(("7p5z", "MCM4"), reached["Cdc7"])
        self.assertIn(("7p5z-2", "MCM2"), reached["Dbf4"])     # the second ring
        self.assertIn(("3jc5", "MCM5"), reached["Cdc45"])
        self.assertIn(("3jc5", "MCM2"), reached["Cdc45"])
        self.assertIn(("3jc5", "MCM5"), reached["PSF3"])


class Boundary(unittest.TestCase):
    def test_reach_figures_the_pages_quote(self):
        reach = {(row["Partner"], row["Rolling_Radius_A"]): row for row in read_table("state_boundary.csv")}
        for partner, radius, percent in (("Cdc45", "15", 81), ("Cdc45", "8", 61), ("PSF3", "15", 69), ("PSF3", "8", 37)):
            row = reach[partner, radius]
            self.assertEqual(round(100 * int(row["Atoms_Reached"]) / int(row["Atoms_Touching_MCM"])), percent)
            self.assertEqual(int(row["Percent_Reached"]), percent)


class PageFiles(unittest.TestCase):
    def test_meshes_marks_and_details_agree(self):
        details = json.loads((STATES / "details.json").read_text())
        content = gzip.decompress((STATES / "pockets.bin.gz").read_bytes())
        length = int(np.frombuffer(content, "<u4", 1)[0])
        parts = json.loads(content[4:4 + length])["parts"]
        records = [(entry, row["subunit"], row["pocket"], row["ring"], row["volume"]) for entry in ENTRIES for row in details[entry]]
        self.assertEqual([(part["entry"], part["subunit"], part["pocket"], part["ring"], part["volume"]) for part in parts], records)
        marks = np.frombuffer(gzip.decompress((STATES / "surface.bin.gz").read_bytes()), np.uint8).reshape(-1, 2)
        self.assertEqual(len(marks), sum(part["points"] for part in parts))
        self.assertLessEqual(marks[:, 0].max(), 4)
        self.assertEqual(len(content), 4 + length + sum(6 * (part["points"] + part["triangles"]) for part in parts))

    def test_changed_pockets_are_marked_once_each_way(self):
        details = json.loads((STATES / "details.json").read_text())
        found = {entry: {row["id"] for row in details[entry] for fate in row["states"].values()
                         if fate.get("changed") == "beyond error"} for entry in ENTRIES}
        self.assertEqual({entry: len(ids) for entry, ids in found.items()}, {"5BK4": 5, "7P5Z": 0, "3JC5": 5})


if __name__ == "__main__":
    unittest.main()
