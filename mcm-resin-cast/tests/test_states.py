"""Checks on the pockets cast from each Mcm2-7 state and on how they were matched.

    python -m unittest discover -s tests
"""

import csv
import gzip
import json
import re
import sys
import unittest
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
STATES, RESULTS = ROOT / "data" / "states", ROOT / "results" / "states"
ENTRIES = ("5BK4", "7P5Z", "3JC5")
sys.path.insert(0, str(ROOT / "pipeline"))

from packing import decode_scene  # noqa: E402


def read_table(name):
    """MODEL: Rows of a committed CSV file (TERMINAL)"""
    with open(RESULTS / name, newline="") as handle:
        return list(csv.DictReader(handle))


def read_parts(name):
    """MODEL: The list of meshes in one of the page's 3D files (TERMINAL)"""
    content = decode_scene(gzip.decompress((STATES / name).read_bytes()))
    return json.loads(content[4:4 + int(np.frombuffer(content, "<u4", 1)[0])])["parts"]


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


    def test_the_gap_between_the_rings_is_in_the_pockets(self):
        """The 5 A ball leaves the bore of 5BK4 there, and that space once went out with the channel."""
        rows = {(row["State"], row["Pocket"]): int(row["Volume_A3"]) for row in read_table("state_pockets.csv")}
        for name, volume in (("M6-006", 8775), ("M2-031", 5552), ("M5-016", 5162)):
            self.assertEqual(rows["5bk4", name], volume)
            self.assertIn(("7p5z", name), rows)
        coverage = {row["Entry"]: row for row in read_table("state_surface_coverage.csv")}
        self.assertEqual([coverage[entry]["Pocket_Percent"] for entry in ENTRIES], ["74.7", "76.8", "75.1"])

    def test_the_gap_table_agrees_with_the_casts(self):
        items = {row["Item"]: float(row["Value"]) for row in read_table("state_ring_gap.csv") if row["Unit"]}
        rows = read_table("state_ring_gap_pockets.csv")
        counts = np.bincount(np.load(STATES / "5bk4.npz")["voxels"][:, 0])
        for row in rows:
            self.assertEqual(int(row["Volume_A3"]), counts[int(row["Cast_Number"])])
            self.assertLessEqual(int(row["Gap_Volume_A3"]), int(row["Volume_A3"]))
        self.assertEqual([row["Pocket"] for row in rows if row["Home_Ring"] == "1"], ["M6-006", "M2-031", "M5-016"])
        self.assertEqual(items["5bk4 pockets the gap was divided into"], len(rows))
        held = sum(int(row["Gap_Volume_A3"]) for row in rows)
        self.assertLess(items["5bk4 gap between the rings"] - held, 100)      # stray voxels in three other pockets
        self.assertGreater(items["5bk4 widest sphere from outside to the axis, radius"], 5)
        self.assertLess(items["7p5z widest sphere from outside to the axis, radius"], 5)

    def test_one_rule_measures_the_gap_in_both_structures(self):
        items = {row["Item"]: float(row["Value"]) for row in read_table("state_ring_gap.csv") if row["Unit"]}
        radii = {(row["State"], row["Sphere_Radius_A"]): int(row["Gap_A3"]) for row in read_table("state_ring_gap_radius.csv")}
        for entry in ("5bk4", "7p5z"):
            volume = items[f"{entry} gap between the rings"]
            self.assertEqual(volume, radii[entry, "5.0"])
            for radius in ("4.8", "5.2"):
                self.assertLess(abs(radii[entry, radius] - volume), 0.03 * volume)
        rows = read_table("state_ring_gap_elsewhere.csv")
        counts = np.bincount(np.load(STATES / "7p5z.npz")["voxels"][:, 0])
        held = [row for row in rows if float(row["Percent_Of_7P5Z_Gap"]) >= 1]
        self.assertEqual(len(held), items["7p5z pockets the gap was divided into"])
        self.assertEqual(sum(counts[int(row["Cast_Number"])] for row in held), items["7p5z whole volume of the pockets that hold it"])

    def test_the_gap_files_agree_with_the_tables(self):
        gap = json.loads((STATES / "gap.json").read_text())
        rows = {row["Pocket"]: row for row in read_table("state_ring_gap_pockets.csv")}
        items = {row["Item"]: row["Value"] for row in read_table("state_ring_gap.csv")}
        self.assertEqual(gap["volume"], int(items["5bk4 gap between the rings"]))
        self.assertEqual(gap["volume"], len(np.load(STATES / "5bk4_gap.npz")["voxels"]))
        self.assertEqual({row["id"]: row["volume"] for row in gap["pockets"]}, {name: int(row["Volume_A3"]) for name, row in rows.items()})
        listed = {row["id"]: row for row in json.loads((STATES / "details.json").read_text())["5BK4"]}
        for name, row in rows.items():
            if row["Home_Ring"] == "1":
                peers = [one for one in listed.values() if one["subunit"] == int(name[1])]
                self.assertEqual(int(row["Rank_On_Subunit"]), 1 + sum(one["volume"] > int(row["Volume_A3"]) for one in peers))
        content = decode_scene(gzip.decompress((STATES / "gap.bin.gz").read_bytes()))
        parts = json.loads(content[4:4 + int(np.frombuffer(content, "<u4", 1)[0])])["parts"]
        self.assertEqual([(part["kind"], part["entry"]) for part in parts],
                         [("gap", "5BK4")] + [("pocket", "5BK4")] * 4 + [("pocket", "7P5Z")] * 2 + [("gap", "7P5Z")])
        second = gap["elsewhere"]["7P5Z"]["gap"]
        self.assertEqual(second["volume"], int(items["7p5z gap between the rings"]))
        self.assertEqual(second["volume"], len(np.load(STATES / "7p5z_gap.npz")["voxels"]))
        self.assertEqual(parts[-1]["volume"], second["volume"])
        other = {(row["ring"], row["id"]): row["listed"] for row in gap["elsewhere"]["7P5Z"]["pockets"]}
        known = {(row["ring"], row["id"]) for row in json.loads((STATES / "details.json").read_text())["7P5Z"]}
        self.assertEqual(other, {(int(row["Home_Ring"]), row["Pocket"]): (int(row["Home_Ring"]), row["Pocket"]) in known
                                 for row in read_table("state_ring_gap_elsewhere.csv")})
        marks = gzip.decompress((STATES / "gap_surface.bin.gz").read_bytes())
        self.assertEqual(len(marks), 2 * sum(part["points"] for part in parts))

    def test_the_browser_opens_the_gap_with_its_measured_figures(self):
        gap = json.loads((STATES / "gap.json").read_text())
        details = json.loads((STATES / "details.json").read_text())
        other = gap["elsewhere"]["7P5Z"]
        self.assertEqual((len(gap["pockets"]), len(other["pockets"])), (7, 6))
        listed = {(entry, row["id"], row["ring"]) for entry in ENTRIES for row in details[entry]}
        for entry, rows in (("5BK4", gap["pockets"]), ("7P5Z", other["pockets"])):
            for row in rows:                                         # each one opens: in the tables, or with a record of its own
                self.assertTrue((entry, row["id"], row["ring"]) in listed or {"lining", "classes", "rank", "of"} <= set(row))
        self.assertEqual([row.get("match") for row in gap["pockets"] if row["ring"] == 2], ["M6-006", None, "M2-031", "M5-016"])
        self.assertGreater(sum(sorted(row["own"] for row in other["pockets"])[-3:]), 98)        # "nearly all" in three of the six
        view = (ROOT / "browser/view/browser-view.js").read_text()
        text = f"{gap['volume']:,} Å³ in the inactive double hexamer and {other['gap']['volume']:,} Å³ in the DDK-bound one"
        self.assertIn(text, view)
        self.assertEqual((round(2 * gap["radius"]), round(2 * other["radius"])), (11, 9))
        self.assertIn("about 9 Å against 11 Å", view)
        rows = {(row["State"], row["Sphere_Radius_A"]): row for row in read_table("state_ring_gap_radius.csv")}
        self.assertEqual((rows["7p5z", "4.6"]["Pockets"], rows["5bk4", "5.4"]["Pockets"]), ("24", "1"))
        self.assertIn("At 4.6 Å the ball floods into 24 pockets", view)

    def test_the_side_channel_files_agree_with_the_tables(self):
        channel = json.loads((STATES / "channel.json").read_text())
        items = {row["Item"]: row["Value"] for row in read_table("state_side_channel.csv")}
        table = read_table("state_side_channel_pockets.csv")
        details = json.loads((STATES / "details.json").read_text())
        self.assertEqual(set(channel), set(ENTRIES))
        for entry, one in channel.items():
            name = f"{entry.lower()} ring 1"
            self.assertEqual(one["volume"], int(items[f"{name} side channel"]))
            self.assertEqual(one["volume"], len(np.load(STATES / f"{entry.lower()}_channel.npz")["ring1"]))
            self.assertEqual(one["arc"], int(items[f"{name} way round the ring it covers"]))
            self.assertEqual(one["unbroken"], int(items[f"{name} way round the ring that piece covers"]))
            self.assertEqual(one["radius"], float(items[f"{name} widest sphere from outside to the central channel, radius"]))
            self.assertEqual(" and ".join(f"MCM{i}" for i in one["between"]), items[f"{name} that sphere passes between"])
            listed = {(row["id"], row["ring"]): row["volume"] for row in details[entry]}
            self.assertEqual(one["total"], sum(listed[row["id"], row["ring"]] for row in one["pockets"]))
            self.assertTrue(all(row["share"] >= 1 for row in one["pockets"]))
            self.assertEqual({row["id"] for row in one["pockets"]},
                             {row["Pocket"] for row in table if row["State"] == entry.lower()})
        content = decode_scene(gzip.decompress((STATES / "channel.bin.gz").read_bytes()))
        parts = json.loads(content[4:4 + int(np.frombuffer(content, "<u4", 1)[0])])["parts"]
        self.assertEqual([(part["kind"], part["entry"], part["ring"]) for part in parts],
                         [("channel", "5BK4", 1), ("channel", "5BK4", 2), ("channel", "7P5Z", 1), ("channel", "7P5Z", 2), ("channel", "3JC5", 1)])
        marks = gzip.decompress((STATES / "channel_surface.bin.gz").read_bytes())
        self.assertEqual(len(marks), 2 * sum(part["points"] for part in parts))

    def test_the_lesson_states_the_side_channel_as_measured(self):
        channel = json.loads((STATES / "channel.json").read_text())
        page, view, guide = [(ROOT / name).read_text() for name in ("index.html", "browser/view/browser-view.js", "browser/model/guide.js")]
        inactive, bound, active = [channel[entry] for entry in ("5BK4", "7P5Z", "3JC5")]
        self.assertIn(f"covers {inactive['arc']}&deg; of the 360&deg; around ring 1, although it narrows at several places. It holds {inactive['volume']:,} cubic", page)
        self.assertIn(f"{bound['volume']:,} in the DDK-bound double hexamer (7P5Z) and {active['volume']:,} in the active", page)
        self.assertEqual([len(one["pockets"]) for one in (inactive, bound, active)], [15, 16, 17])
        self.assertIn("into 15, 16 and 17 pockets. Eight of those pockets keep the same name in all three", page)
        self.assertEqual(len(set.intersection(*({row["id"] for row in one["pockets"]} for one in channel.values()))), 8)
        self.assertIn(f"{inactive['volume']:,} Å³ in the inactive double hexamer, {bound['volume']:,} Å³ in the DDK-bound one and {active['volume']:,} Å³", view)
        self.assertEqual((inactive["pockets"][0]["id"], round(inactive["pockets"][0]["share"]), active["arc"]), ("M3-001", 18, 360))
        missing = read_table("state_side_channel_missing.csv")
        fewest = [min(int(row["Residues"]) for row in missing if row["Subunit"] == name) for name in ("MCM2", "MCM6")]
        self.assertEqual({row["State"] for row in missing if row["Subunit"] == "MCM2"}, {"5bk4", "7p5z", "3jc5"})
        self.assertIn("at least {} amino acids of Mcm2 and {} of Mcm6".format(*fewest), view)
        self.assertIn(f"holds {active['volume']:,} Å³, compared with {inactive['volume']:,} Å³", guide)
        rows = {(row["State"], float(row["Sphere_Radius_A"]), float(row["Reach_A"])): row for row in read_table("state_side_channel_radius.csv")}
        self.assertIn(f"8 &Aring; gives {int(rows['5bk4', 5.0, 8.0]['Channel_A3']):,} &Aring;&sup3;, whereas 12 &Aring; gives {int(rows['5bk4', 5.0, 12.0]['Channel_A3']):,}", page)
        for entry, one in channel.items():
            at = lambda radius, reach: int(rows[entry.lower(), radius, reach]["Channel_A3"]) / one["volume"]
            self.assertTrue(all(abs(at(radius, 10.0) - 1) < 0.04 for radius in (4.8, 5.2)))
            self.assertTrue(0.45 < at(5.0, 8.0) < 0.55 and 1.45 < at(5.0, 12.0) < 1.55)          # "halves" and "raises it by half"
            self.assertTrue(all(int(rows[entry.lower(), 5.0, reach]["Way_Round_Degrees"]) >= 350 for reach in (8.0, 10.0, 12.0)))


class Gate(unittest.TestCase):
    """The gate between Mcm2 and Mcm5: its tables, its files, and the page's figures."""

    def test_the_gate_pockets_follow_the_linings(self):
        faced, total = defaultdict(lambda: defaultdict(int)), Counter()
        for row in read_table("state_residues.csv"):
            total[row["State"], row["Pocket"]] += int(row["Voxels_Faced"])
            faced[row["State"], row["Pocket"]][row["Ring"], row["Residue_Subunit"]] += int(row["Voxels_Faced"])
        for cutoff in (10, 20, 30):
            for state in ("5v8f", "5bk4", "7p5z", "3jc5"):
                held = {pocket for (entry, pocket), counts in faced.items() if entry == state
                        and min(counts["1", "MCM2"], counts["1", "MCM5"]) >= cutoff / 100 * total[entry, pocket]}
                listed = next(row for row in read_table("state_gate_counts.csv") if (row["State"], row["Cutoff_Percent"]) == (state, str(cutoff)))
                self.assertEqual(len(held), int(listed["Pockets"]), (state, cutoff))
                if cutoff == 20:
                    self.assertEqual(held, {row["Pocket"] for row in read_table("state_gate_pockets.csv") if row["State"] == state and row["In_Gate"] == "True"})

    def test_the_gate_files_agree_with_the_tables(self):
        gate, details = (json.loads((STATES / name).read_text()) for name in ("gate.json", "details.json"))
        for entry, one in gate.items():
            if entry != "open":
                volumes = {row["id"]: row["volume"] for row in details[entry] if row["ring"] == 1}
                self.assertEqual(one["volume"], sum(volumes[row["id"]] for row in one["pockets"]))
                self.assertEqual(one["counts"]["20"], len(one["pockets"]))
        self.assertEqual([(part["kind"], part["entry"], part["subunit"]) for part in read_parts("gate.bin.gz")],
                         [("scaffold", "5XF8", subunit) for subunit in range(2, 8)])

    def test_the_lesson_states_the_gate_as_measured(self):
        gate, channel, gap = (json.loads((STATES / name).read_text()) for name in ("gate.json", "channel.json", "gap.json"))
        page, view, guide = [(ROOT / name).read_text() for name in ("index.html", "browser/view/browser-view.js", "browser/model/guide.js")]
        order = ("5V8F", "5BK4", "7P5Z", "3JC5")
        names = [{row["id"] for row in gate[entry]["pockets"]} for entry in order]
        self.assertEqual([len(found) for found in names], [7, 12, 10, 17])
        self.assertEqual(set.intersection(*names), {"M2-001", "M2-011", "M2-013", "M5-016"})
        self.assertIn("7 pockets in the loading single hexamer, 12 in the inactive double hexamer, 10 in the DDK-bound double hexamer and 17 in the active", page)
        self.assertIn("7 pockets in the loading single hexamer, 12 in the inactive double hexamer, 10 in the DDK-bound one and 17", view)
        self.assertEqual([gate[entry]["counts"]["30"] for entry in order], [4, 9, 7, 10])
        self.assertIn("A cutoff of 30% would give 4, 9, 7 and 10", page)
        self.assertEqual(gate["5BK4"]["counts"]["10"], 16)
        self.assertIn("At 10% it has 16, and at 30% it has 9", page)
        touching = [sum(gate[entry]["seam"][tier]["touching"] for tier in ("tip", "motor")) for entry in ("open", "5V8F", "5BK4")]
        self.assertIn("gives {} across the open gate, {} across the partly open one and {} in the inactive".format(*touching), page)
        self.assertEqual([gate[entry]["seam"]["tip"]["touching"] for entry in ("5V8F", "5BK4")], [7, 26])
        self.assertIn("7 amino acids touch across the gate, compared with 26", guide)
        self.assertEqual((gate["open"]["seam"]["tip"]["gate"], gate["5BK4"]["seam"]["tip"]["gate"]), (13.7, 3.3))
        self.assertIn("13.7 &Aring;", page)
        inside = lambda feature, entry: {row["id"] for row in feature[entry]["pockets"] if row["ring"] == 1}
        self.assertEqual(names[1] & inside(channel, "5BK4"), {"M2-001"})
        self.assertEqual(names[1] & inside({"5BK4": gap}, "5BK4"), {"M5-016"})
        matched = {row["Second"]: float(row["Matched_Percent"]) for row in read_table("state_gate_backbone.csv")}
        self.assertEqual(matched, {"5bk4 backbone only": 64.5, "5v8f": 56.2, "7p5z": 72.1, "3jc5": 65.5})
        pairs = json.loads((RESULTS / "state_summary.json").read_text())["pairs"]
        for second in ("5v8f", "7p5z", "3jc5"):                    # the same rule as match_states.py
            self.assertEqual(round(100 * pairs[f"5bk4 to {second}"]["mutual_share"]), round(matched[second]))

    def test_the_lesson_states_the_atp_sites_as_measured(self):
        page, guide = (ROOT / "index.html").read_text(), (ROOT / "browser" / "model" / "guide.js").read_text()
        held = [row for row in read_table("state_atp_sites.csv") if row["Nucleotide"]]
        shares = {(row["State"], row["Site"]): int(row["Atoms_In_Pockets"]) / int(row["Atoms"]) for row in held}
        self.assertEqual(Counter(row["State"] for row in held), {"7p5z": 5, "5v8f": 4, "5bk4": 4})
        self.assertEqual([site for site, share in shares.items() if share < 0.74], [("5bk4", "MCM3-MCM5")])
        self.assertEqual(shares["5bk4", "MCM3-MCM5"], 0)
        self.assertIn("For twelve of them, at least 74% of the atoms lie inside pockets", page)
        gate = next(row for row in held if (row["State"], row["Site"]) == ("5bk4", "MCM5-MCM2"))
        self.assertEqual((gate["Atoms"], gate["Pocket"], gate["Atoms_In_That_Pocket"]), ("27", "M5-011", "27"))
        in_gate = {row["Pocket"] for row in read_table("state_gate_pockets.csv") if row["State"].upper() == "5BK4" and row["In_Gate"] == "True"}
        self.assertIn("M5-011", in_gate)
        self.assertEqual(len(in_gate), 12)
        self.assertIn("all 27 atoms of its ADP lie in M5-011, one of the twelve gate pockets", page)
        self.assertIn("all 27 atoms of that ADP fall inside this pocket", guide)

    def test_the_lesson_states_the_channel_width_as_measured(self):
        page, across = (ROOT / "index.html").read_text(), defaultdict(set)
        for row in read_table("state_channel_width.csv"):
            across[row["State"], row["Winged_Helix_Removed"]].add(round(2 * float(row["Widest_Ball_Radius_A"])))
        self.assertEqual(across, {("5v8f", "False"): {9}, ("5bk4", "False"): {15}, ("7p5z", "False"): {17},
                                  ("3jc5", "False"): {7}, ("3jc5", "True"): {14}})
        for text in ("is 7 &Aring; across", "a ball 14 &Aring; across", "a ball 15 &Aring; across", "17 &Aring; across in the DDK-bound"):
            self.assertIn(text, page)

    def test_every_gate_pocket_has_a_shade(self):
        palette = (ROOT / "browser/model/palette.js").read_text()
        shades = palette.split("const SHADES = [")[1].split("]")[0].count(",") + 1
        for feature in ("gate.json", "channel.json"):
            for one in json.loads((STATES / feature).read_text()).values():
                self.assertLessEqual(max(Counter(row["id"][:2] for row in one.get("pockets", [{"id": "M0"}])).values()), shades)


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
        self.assertGreater(min(route["lowest_ratio"] for name, route in space["routes"].items() if "5v8f" not in name), 0.25)


class Fates(unittest.TestCase):
    """What the side-by-side view says, against the tables it is built from."""

    def test_size_cutoff_is_not_why_pockets_go_missing(self):
        for row in read_table("state_fates.csv"):
            if row["Relation"] == "no counterpart" and row["In_Below_Cutoff_Percent"]:
                self.assertLess(float(row["In_Below_Cutoff_Percent"]), 3)

    def test_places_add_up(self):
        for row in read_table("state_fates.csv"):
            if row["In_Pocket_Percent"]:
                self.assertAlmostEqual(sum(float(row[name]) for name in row if name.startswith("In_")), 100, delta=0.4)
                self.assertAlmostEqual(sum(float(row[name]) for name in row if name.startswith("Filled_By_")),
                                       float(row["In_Protein_Percent"]), delta=0.3)

    def test_the_one_pocket_that_closes(self):
        lost = [row for row in read_table("state_fates.csv") if (row["State"], row["Other_State"]) == ("5bk4", "3jc5")
                and row["Relation"] == "no counterpart"]
        self.assertEqual(sorted(row["Pocket"] for row in lost), ["M4-025", "M7-020", "M7-024"])
        self.assertEqual([row["Pocket"] for row in lost if row["In_Pocket_Percent"]], ["M7-024"])   # the others are not modeled
        self.assertGreater(float(lost[-1]["Filled_By_Own_Walls_Percent"]), 95)

    def test_groups_cover_every_row_of_the_match_table(self):
        groups = json.loads((STATES / "fates.json").read_text())
        groups.pop("all three")
        for pair, records in groups.items():
            first, second = pair.lower().split(" to ")
            rows = {(row["Relation"], row["First_Pockets"], row["Second_Pockets"]) for row in read_table("state_matches.csv")
                    if (row["First"], row["Second"]) == (first, second)}
            self.assertEqual(rows, {(record["relation"], *(" ".join(names) for names in record["pockets"])) for record in records})

    def test_one_residue_per_surface_point(self):
        codes = np.frombuffer(gzip.decompress((STATES / "residues.bin.gz").read_bytes()), "<u2")
        marks = gzip.decompress((STATES / "surface.bin.gz").read_bytes())
        parts = read_parts("pockets.bin.gz")
        compared = [part["entry"] in ENTRIES for part in parts]
        self.assertEqual(compared, sorted(compared, reverse=True))          # the view reads the codes from the start of the file
        self.assertEqual(len(codes), sum(part["points"] for part in parts if part["entry"] in ENTRIES))
        self.assertEqual(sum(part["points"] for part in parts), len(marks) // 2)

    def test_merges_without_a_change_of_state(self):
        """The view warns that a single merge or split is no evidence; the counts must keep supporting that."""
        groups = json.loads((STATES / "fates.json").read_text())
        groups.pop("all three")
        count = {pair: sum(record["relation"] in ("joined", "divided") for record in records) for pair, records in groups.items()}
        self.assertEqual((count["5BK4 to 7P5Z"], count["5BK4 to 3JC5"]), (50, 52))

    def test_one_structure_standing_apart(self):
        """The three-way view says the active ring stands apart little more often than an inactive structure."""
        rows = [row for row in read_table("state_three_way.csv") if row["Outcome"] == "apart"]
        self.assertEqual([sum(row["Odd_One"] == state for row in rows) for state in ("5bk4", "7p5z", "3jc5")], [12, 9, 16])
        chance = json.loads((ROOT / "results/states/state_fate_summary.json").read_text())["three_way"]["chance_3jc5_at_least"]
        self.assertGreater(chance, 0.05)
        kinds = {(row["First"], row["Second"], row["Relation"], name) for row in read_table("state_matches.csv")
                 for name in (row["First_Pockets"] + " " + row["Second_Pockets"]).split()}
        for row in rows:                                        # every such place is a merge or split in both pairs
            for first, second in (("5bk4", "7p5z"), ("5bk4", "3jc5"), ("7p5z", "3jc5")):
                if row["Odd_One"] in (first, second):
                    for name in row[f"{row['Odd_One']}_Pockets"].split():
                        self.assertTrue({(first, second, kind, name) for kind in ("joined", "divided")} & kinds)

    def test_every_pocket_is_in_the_three_way_view(self):
        rows = read_table("state_three_way.csv")
        for state in ("5bk4", "7p5z", "3jc5"):
            shown = {name for row in rows for name in row[f"{state}_Pockets"].split()}
            self.assertEqual({row["Pocket"] for row in read_table("state_pockets.csv") if row["State"] == state} - shown, set())

    def test_the_lesson_steps_match_the_tables(self):
        lesson = (ROOT / "browser/compare/model/lesson.js").read_text()
        rows = read_table("state_three_way.csv")
        same = next(row for row in rows if row["Outcome"] == "same" and row["5bk4_Pockets"] == "M7-007")
        self.assertIn(f"Of the {same['Residues_In_Any']} amino acids that line it in any of them, {same['Residues_In_All']} line it in all three", lesson)
        apart = {(row["Odd_One"], row["5bk4_Pockets"], row["7p5z_Pockets"], row["3jc5_Pockets"]) for row in rows if row["Outcome"] == "apart"}
        self.assertIn(("3jc5", "M2-002 M2-008", "M2-002 M2-008", "M2-002"), apart)
        self.assertIn(("5bk4", "M6-003 M6-007", "M6-003", "M6-003"), apart)
        closed = {row["Other_State"]: row for row in read_table("state_fates.csv") if (row["State"], row["Pocket"]) == ("5bk4", "M7-024")}
        self.assertEqual(closed["7p5z"]["Counterparts"], "M7-002")
        self.assertEqual(round(float(closed["3jc5"]["In_Protein_Percent"])), 99)
        self.assertEqual(float(closed["3jc5"]["In_Below_Cutoff_Percent"]), 0)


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


class Stability(unittest.TestCase):
    def test_occupied_pockets_are_the_large_ones(self):
        rows = [row for row in read_table("state_stability.csv") if row["State"] == "3jc5"]
        space = {flag: [int(row["Volume_A3"]) for row in rows if bool(row["Occupied"]) is flag]
                 for flag in (True, False)}
        self.assertEqual(len(space[True]), 11)
        self.assertGreater(np.median(space[True]), 3 * np.median(space[False]))

    def test_size_matching_removes_the_difference(self):
        rows = {(row["State"], row["Measure"]): row for row in read_table("state_stability_compare.csv")}
        plain = rows["3jc5", "occupied against the rest, as it stands"]
        matched = rows["3jc5", "occupied against the 5 unoccupied pockets nearest in size"]
        self.assertLess(float(plain["P"]), 0.05)
        self.assertLess(float(plain["High"]), 0)                     # occupied move less, before the control
        self.assertGreater(float(matched["P"]), 0.5)
        self.assertLess(float(matched["Low"]), 0)                    # and the matched interval spans zero
        self.assertGreater(float(matched["High"]), 0)

    def test_space_and_change_go_together_without_a_partner(self):
        rows = {row["State"]: row for row in read_table("state_stability_compare.csv")
                if row["Measure"].startswith("space against change")}
        for state in ("5bk4", "7p5z", "3jc5"):
            self.assertLess(float(rows[state]["Effect"]), -0.25)
            self.assertLess(float(rows[state]["P"]), 0.001)

    def test_no_flagged_pocket_is_a_partner_site(self):
        rows = {row["Item"]: row for row in read_table("state_changed_partners.csv")}
        self.assertEqual(rows["flagged pockets that a partner reaches"]["Value"], "3jc5 0 of 5")
        flagged = [row for name, row in rows.items() if name.startswith(("3jc5 M", "5bk4 M"))]
        modeled = [name for name, row in rows.items()
                   if name.startswith(("3jc5 M", "5bk4 M")) and "fully modeled" in row["Note"]]
        self.assertEqual(len(flagged), 18)
        self.assertEqual(len(modeled), 11)                           # ten pockets; M5-018 is on both lists
        self.assertEqual(len({name.split()[1] for name in modeled}), 10)
        for row in flagged:
            self.assertNotIn("reached by", row["Note"])


class PageFiles(unittest.TestCase):
    def test_meshes_marks_and_details_agree(self):
        details = json.loads((STATES / "details.json").read_text())
        content = decode_scene(gzip.decompress((STATES / "pockets.bin.gz").read_bytes()))
        length = int(np.frombuffer(content, "<u4", 1)[0])
        parts = json.loads(content[4:4 + length])["parts"]
        records = [(entry, row["subunit"], row["pocket"], row["ring"], row["volume"]) for entry in (*ENTRIES, "5V8F") for row in details[entry]]
        self.assertEqual([(part["entry"], part["subunit"], part["pocket"], part["ring"], part["volume"]) for part in parts], records)
        marks = np.frombuffer(gzip.decompress((STATES / "surface.bin.gz").read_bytes()), np.uint8).reshape(-1, 2)
        self.assertEqual(len(marks), sum(part["points"] for part in parts))
        self.assertLessEqual(marks[:, 0].max(), 4)
        self.assertEqual(len(content), 4 + length + sum(6 * (part["points"] + part["triangles"]) for part in parts))

    def test_changed_pockets_are_marked_once_each_way(self):
        details = json.loads((STATES / "details.json").read_text())
        found = {entry: {row["id"] for row in details[entry] for fate in row["states"].values()
                         if fate.get("changed") == "beyond error"} for entry in ENTRIES}
        self.assertEqual({entry: len(ids) for entry, ids in found.items()}, {"5BK4": 6, "7P5Z": 0, "3JC5": 5})


if __name__ == "__main__":
    unittest.main()


def test_the_phone_layout_suits_a_frame_as_tall_as_the_page():
    # inside the Showit frame, vh grows with the page and sticky never sticks
    root = Path(__file__).resolve().parent.parent
    rules = re.sub(r"/\*.*?\*/", "", (root / "phone.css").read_text(encoding="utf-8"), flags=re.S)
    assert not re.search(r"\d(vh|dvh|svh|lvh)\b|position:\s*sticky", rules)
    page = (root / "index.html").read_text(encoding="utf-8")
    assert page.index('href="phone.css"') > page.index('href="browser/compare/compare.css"')
    assert "'phone.css'" in page


def test_every_set_of_pictures_has_a_place_in_the_lesson_and_in_the_explorer():
    page = (Path(__file__).resolve().parent.parent / "index.html").read_text(encoding="utf-8")
    for slot, root in (("pockets", "browser"), ("features", "feature-browser"), ("compare", "compare")):
        assert f'<div class="lesson-slot" data-slot="{slot}"><div id="{root}"></div></div>' in page
        assert f'<div class="tool-slot" data-slot="{slot}"></div>' in page
        assert f'data-tool="{slot}"' in page
