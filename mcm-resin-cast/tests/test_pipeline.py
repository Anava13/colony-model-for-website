"""Checks on the pipeline's shared math and on the committed results.

    python -m unittest discover -s tests
"""

import csv
import gzip
import json
import re
import sys
import unittest
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pipeline"))

from packing import CODED, decode_scene, encode_scene  # noqa: E402
from shared import find_atoms_near, fit_rigid  # noqa: E402


def read_table(name):
    """MODEL: Rows of a committed CSV file (TERMINAL)"""
    with open(ROOT / "results" / name, newline="") as handle:
        return list(csv.DictReader(handle))


class Loading(unittest.TestCase):
    def test_the_page_refreshes_every_script_it_runs(self):
        """A script left off the list could stay at an old version beside new ones, which leaves a part blank"""
        found, waiting = set(), [ROOT / "page/controller/page-controller.js"]
        while waiting:
            path = waiting.pop().resolve()
            if path in found:
                continue
            found.add(path)
            if "vendor" not in path.parts:
                waiting += [path.parent / name for name in re.findall(r"(?:from|import\()\s*'(\.[^']+)'", path.read_text())]
        listed = re.findall(r"'([^']+\.js)'", (ROOT / "index.html").read_text().split("function listFiles")[1].split("];")[0])
        self.assertEqual({(ROOT / name).resolve() for name in listed}, found)


    def test_the_recoded_3d_files_return_their_exact_bytes(self):
        """The smaller form must hold the same surfaces to the last bit"""
        for name in ("scene.bin.gz", "partners.bin.gz", "states/pockets.bin.gz", "states/gap.bin.gz", "states/channel.bin.gz"):
            coded = gzip.decompress((ROOT / "data" / name).read_bytes())
            plain = decode_scene(coded)
            self.assertTrue(np.frombuffer(coded, "<u4", 1)[0] & CODED, name)
            self.assertFalse(np.frombuffer(plain, "<u4", 1)[0] & CODED, name)
            self.assertEqual(encode_scene(plain), coded, name)


class SharedMath(unittest.TestCase):
    def test_fit_recovers_a_known_move(self):
        source = np.random.default_rng(1).normal(size=(50, 3)) * 20
        angle = np.radians(40)
        rotation = np.array([[np.cos(angle), -np.sin(angle), 0],
                             [np.sin(angle), np.cos(angle), 0], [0, 0, 1]])
        shift = np.array([5.0, -3.0, 12.0])
        found_rotation, found_shift = fit_rigid(source, source @ rotation.T + shift)
        np.testing.assert_allclose(found_rotation, rotation, atol=1e-9)
        np.testing.assert_allclose(found_shift, shift, atol=1e-9)

    def test_fit_never_mirrors(self):
        source = np.random.default_rng(2).normal(size=(50, 3))
        rotation, _ = fit_rigid(source, source[:, [2, 1, 0]])
        self.assertAlmostEqual(np.linalg.det(rotation), 1.0)

    def test_near_uses_the_cutoff(self):
        atoms = np.array([[0.0, 0.0, 0.0]])
        points = np.array([[1.0, 0.0, 0.0], [3.0, 0.0, 0.0]])
        self.assertEqual(find_atoms_near(points, atoms, 2.0).tolist(), [True, False])


class CommittedResults(unittest.TestCase):
    def test_pocket_table_matches_voxels(self):
        voxels = np.load(ROOT / "data" / "pockets.npz")["voxels"]
        rows = read_table("pocket_summary.csv")
        self.assertEqual(len(rows), 475)
        self.assertEqual(len(np.unique(voxels[:, :2], axis=0)), 475)
        self.assertEqual(len(voxels), sum(float(row["Volume_A3"]) for row in rows))

    def test_corrected_pockets_clear_the_protein(self):
        rows = read_table("pocket_summary.csv")
        self.assertGreater(sum(int(row["Voxels_On_Atoms_As_Exported"]) for row in rows), 40000)
        self.assertLess(sum(int(row["Voxels_On_Atoms_Corrected"]) for row in rows), 10)

    def test_main_overlap_falls_on_a_contacted_subunit(self):
        """Each partner's largest hexamer 1 overlap is on a subunit it touches in its own structure."""
        for protein in ("Cdc45", "PSF2", "PSF3", "Cdc7", "Dbf4", "Cdt1"):
            rows = [row for row in read_table("partner_check.csv")
                    if row["Protein"] == protein and row["Placement"] == "ring"]
            main_row = max(rows, key=lambda row: int(row["Pocket_Atoms_Hex1"]))
            self.assertGreater(int(main_row["Pocket_Atoms_Hex1"]), 0, protein)
            self.assertGreater(int(main_row["Contact_Atoms_In_Source"]), 0, protein)

    def read_scene(self):
        """MODEL: Header and raw bytes of the page's 3D file (TERMINAL)"""
        content = decode_scene(gzip.decompress((ROOT / "data" / "scene.bin.gz").read_bytes()))
        length = int(np.frombuffer(content, "<u4", 1)[0])
        return json.loads(content[4:4 + length]), length, content

    def test_scene_file_holds_the_ring_1_pockets_of_5bk4(self):
        """The animation draws the same cast the browser and every number on the page come from."""
        header, length, content = self.read_scene()
        volumes = {(part["subunit"], part["pocket"]): part["volume"]
                   for part in header["parts"] if part["kind"] == "pocket"}
        details = json.loads((ROOT / "data" / "states" / "details.json").read_text())["5BK4"]
        self.assertEqual(volumes, {(row["subunit"], row["pocket"]): row["volume"] for row in details if row["ring"] == 1})
        expected = (4 + length + sum(6 * (part["points"] + part["triangles"]) for part in header["parts"])
                    + sum(int(np.prod(header[name]["shape"])) for name in ("closed", "trim", "nutTrim")))
        self.assertEqual(len(content), expected)
        self.assertEqual(header["rolling"]["radius"], 15.0)

    def test_animation_counts_match_the_cast(self):
        captions = (ROOT / "animation" / "model" / "chapters.js").read_text()
        details = json.loads((ROOT / "data" / "states" / "details.json").read_text())["5BK4"]
        on = {subunit: sum(row["subunit"] == subunit for row in details) for subunit in (2, 5)}
        self.assertEqual((len(details), on[2], on[5]), (161, 29, 29))
        self.assertIn("161 pockets", captions)
        self.assertIn("The 29 pockets on Mcm2 and the 29 on Mcm5", captions)

    def test_reach_of_the_resin_matches_the_boundary_table(self):
        rows = [row for row in read_table("states/state_boundary.csv")
                if float(row["Rolling_Radius_A"]) == 15 and int(row["Atoms_Touching_MCM"])]
        touching, reached = (sum(int(row[name]) for row in rows) for name in ("Atoms_Touching_MCM", "Atoms_Reached"))
        shares = {row["Partner"]: int(row["Percent_Reached"]) for row in rows}
        self.assertEqual((round(100 * reached / touching), min(shares.values()), max(shares.values())), (63, 32, 81))
        self.assertIn("63% of the atoms of Cdc45, GINS and DDK that touch MCM", (ROOT / "index.html").read_text())

    def test_pockets_reached_per_structure(self):
        reached = {}
        for row in read_table("states/state_partners.csv"):
            reached.setdefault(row["State"], set()).add(row["Pocket"])
        self.assertEqual({state: len(found) for state, found in reached.items()}, {"3jc5": 11, "7p5z": 5, "7p5z-2": 3, "5v8f": 16})
        self.assertEqual({row["Subunit"] for row in read_table("states/state_partners.csv") if row["Partner"] == "Cdt1"}, {"MCM2", "MCM4", "MCM6"})
        page = (ROOT / "index.html").read_text()
        self.assertIn("Cdt1 reaches sixteen pockets", page)
        self.assertIn("The sixteen pockets that Cdt1 reaches are not among the nineteen", page)

    def test_earlier_cast_stays_in_the_advanced_section(self):
        """The lesson moves forward only: a comparison with the earlier cast never enters the story."""
        story, advanced = (ROOT / "index.html").read_text().split('<section class="cast-notes">')
        for phrase in ("first cast", "first map", "earlier cast", "475"):
            self.assertNotIn(phrase, story)
        rows = read_table("states/state_assignment_check.csv")
        self.assertEqual(len(rows), 41)
        self.assertIn("41 times. In 12 of those pairs", advanced)

    def test_browser_details_match_the_result_tables(self):
        details = json.loads((ROOT / "data" / "pocket_details.json").read_text())
        volumes = {(int(row["Subunit"][3:]), int(row["Pocket_ID"])): float(row["Volume_A3"])
                   for row in read_table("pocket_summary.csv")}
        self.assertEqual({(row["subunit"], row["pocket"]): row["volume"] for row in details}, volumes)
        found = {(row["subunit"], row["pocket"], name): atoms
                 for row in details for name, atoms in row["partners"].items()}
        expected = {(int(row["Subunit"][3:]), int(row["Pocket_ID"]), row["Protein"]): int(row["Overlapping_Atoms"])
                    for row in read_table("pocket_intersections.csv")
                    if row["Placement"] == "ring" and row["Hexamer"] == "Hex1" and row["Protein"] != "Cdt1"}
        self.assertEqual(found, expected)

    def test_guide_numbers_match_the_details(self):
        rows = json.loads((ROOT / "data" / "pocket_details.json").read_text())
        details = {(row["subunit"], row["pocket"]): row for row in rows}
        self.assertEqual(max(rows, key=lambda row: row["volume"]), details[2, 1])
        self.assertEqual(details[2, 1]["partners"]["Cdc45"], 80)
        psf3 = [row["partners"]["PSF3"] for row in rows if row["subunit"] == 5 and "PSF3" in row["partners"]]
        self.assertEqual((sum(psf3), len(psf3), max(psf3)), (142, 15, details[5, 5]["partners"]["PSF3"]))
        self.assertEqual(sum(row["edge"] > 0 for row in rows), 461)
        self.assertEqual(details[5, 55]["open"], 0)
        self.assertEqual(sum(row["open"] < 10 for row in rows), 9)

    def test_every_pocket_has_lining_and_classes(self):
        rows = json.loads((ROOT / "data" / "pocket_details.json").read_text())
        for row in rows:
            self.assertTrue(row["lining"], row)
            self.assertEqual(len(row["classes"]), 4)
            self.assertAlmostEqual(sum(row["classes"]), 100, delta=2)

    def test_chemistry_table_covers_every_pocket(self):
        rows = read_table("pocket_chemistry.csv")
        self.assertEqual(len(rows), 475)
        self.assertEqual(sum(int(row["Partner_Atoms"]) > 0 for row in rows), 39)
        for row in read_table("chemistry_compare.csv"):
            self.assertGreater(float(row["Holm_P_Value"]), 0.05, row["Measure"])


class BrowserPages(unittest.TestCase):
    """The numbers written into the browser's text, against the tables they came from."""

    def states(self):
        """MODEL: The per-state pocket records the browser reads (TERMINAL)"""
        return json.loads((ROOT / "data" / "states" / "details.json").read_text())

    def test_guide_numbers_match_the_state_details(self):
        details = self.states()
        by_id = {(entry, row["id"], row["ring"]): row for entry in ("5BK4", "7P5Z", "3JC5")
                 for row in details[entry]}
        self.assertEqual(max(details["5BK4"], key=lambda row: row["volume"])["id"], "M3-001")
        self.assertEqual(by_id["5BK4", "M3-001", 1]["volume"], 23071)
        self.assertEqual(by_id["7P5Z", "M4-001", 1]["partners"]["Cdc7"], 17)
        self.assertEqual(by_id["7P5Z", "M2-010", 2]["partners"]["Dbf4"], 19)
        self.assertEqual(by_id["3JC5", "M2-005", 1]["partners"]["Cdc45"], 121)
        self.assertEqual(by_id["3JC5", "M2-005", 1]["volume"], 3150)
        fate = by_id["5BK4", "M5-018", 1]["states"]["3JC5"]
        self.assertEqual((fate["kept"], fate["relation"], fate["changed"]), (1.63, "divided", "beyond error"))

    def test_marked_pockets_are_counted_right_on_both_pages(self):
        details = self.states()
        marked = {entry: sorted({row["id"] for row in details[entry] for fate in row["states"].values()
                                 if fate.get("changed") == "beyond error"}) for entry in ("5BK4", "3JC5")}
        self.assertEqual({entry: len(ids) for entry, ids in marked.items()}, {"5BK4": 6, "3JC5": 5})
        together = set(marked["5BK4"]) | set(marked["3JC5"])
        self.assertEqual(len(together), 10)
        self.assertIn("Ten pockets do change beyond that error", (ROOT / "index.html").read_text())
        self.assertIn("ten in all because M5-018 is on both lists",
                      (ROOT / "browser" / "view" / "browser-view.js").read_text())

    def test_pages_say_how_often_an_unchanged_pocket_is_marked(self):
        """The 1.55-fold cutoff is the 95th percentile, so one unchanged pocket in twenty passes it."""
        summary = json.loads((ROOT / "results" / "states" / "state_summary.json").read_text())
        self.assertEqual(summary["space"]["routes"]["5bk4 to 3jc5"]["measured"], 146)
        for text in ((ROOT / "index.html").read_text(),
                     (ROOT / "browser" / "view" / "browser-view.js").read_text()):
            self.assertIn("one unchanged pocket in twenty", text)
        self.assertIn("about seven of the 146 compared",
                      (ROOT / "browser" / "view" / "browser-view.js").read_text())

    def test_the_worked_examples_are_the_largest_contacts_measured(self):
        """Each partner example of the guide is the largest partner and pocket contact of its structure."""
        contacts = read_table("states/state_partners.csv")
        rows = [row for row in contacts if row["State"] == "3jc5"]
        largest = max(rows, key=lambda row: int(row["Partner_Atoms_Within_2A"]))
        self.assertEqual((largest["Partner"], largest["Pocket"], largest["Partner_Atoms_Within_2A"]),
                         ("Cdc45", "M2-005", "121"))
        self.assertEqual(round(float(largest["Lining_Touched_Percent"])), 53)
        guide = (ROOT / "browser" / "model" / "guide.js").read_text()
        self.assertIn("Of its atoms, 121 fall inside pocket M2-005", guide)
        self.assertIn("53% of the amino acids lining the pocket", guide)
        self.assertIn("Among the partners of this structure, none places as many atoms", guide)
        cdt1 = max((row for row in contacts if row["Partner"] == "Cdt1"), key=lambda row: int(row["Partner_Atoms_Within_2A"]))
        self.assertEqual((cdt1["Pocket"], cdt1["Partner_Atoms_Within_2A"]), ("M6-003", "194"))
        self.assertIn("The largest share, 194 atoms, lies in the pocket shown here, M6-003", guide)

    def test_page_text_matches_the_state_counts(self):
        details = self.states()
        page = (ROOT / "index.html").read_text()
        for entry, count in (("5V8F", 156), ("5BK4", 161), ("7P5Z", 150), ("3JC5", 172)):
            self.assertEqual(len(details[entry]), count)
            self.assertRegex(page, rf"\b{count}\b")
        self.assertEqual(details["method"]["error_factor"], 1.55)
        self.assertIn("1.55-fold", page)

    def test_page_fates_match_the_table(self):
        """What became of the 161 pockets, and the gap between the rings, as parts 3 and 4 state them."""
        page = (ROOT / "index.html").read_text()
        rows = [row for row in read_table("states/state_fates.csv")
                if row["State"] == "5bk4" and row["Other_State"] == "3jc5"]
        count = {name: sum(row["Relation"] == name for row in rows)
                 for name in ("kept", "joined", "divided", "partly shared", "no counterpart")}
        self.assertEqual(count, {"kept": 50, "joined": 63, "divided": 22, "partly shared": 23, "no counterpart": 3})
        method = self.states()["method"]
        self.assertEqual((method["closed_median"], method["cmg_median"]), (1.13, 1.12))
        relations = method["relations"]
        self.assertEqual(relations["5BK4 to 3JC5"]["joined"], 30)
        self.assertEqual([relations[pair]["joined"] + relations[pair]["divided"]
                          for pair in ("5BK4 to 7P5Z", "5BK4 to 3JC5")], [50, 52])
        gap = {row["Item"]: row["Value"] for row in read_table("states/state_ring_gap.csv")}
        self.assertEqual((gap["5bk4 gap between the rings"], gap["5bk4 whole volume of the pockets that hold it"]),
                         ("36425", "54866"))
        for text in ("50 of the 161 pockets match one to one", "63 pockets merge into 30, another 22 each split",
                     "23 share only part", "50 merges and splits separate the two double hexamers, compared with 52",
                     "typically changes 1.13-fold", "typical change is 1.12-fold", "158 share their lining",
                     "36,425 cubic", "54,866", "radius of 5.6 &Aring; in the inactive double hexamer (5BK4), compared with 4.7", "23% of the space", "77% of the same"):
            self.assertIn(text, page)

    def test_the_page_is_in_parts_with_one_open(self):
        page = (ROOT / "index.html").read_text()
        self.assertEqual(re.findall(r'<details class="unit" id="(\w+)" name="unit"', page),
                         ["make", "explore", "features", "follow", "answer", "detail"])
        self.assertEqual(len(re.findall(r'name="unit" open>', page)), 1)

    def test_page_chemistry_matches_the_state_comparison(self):
        rows = read_table("states/state_chemistry_compare.csv")
        page = (ROOT / "index.html").read_text()
        self.assertEqual({int(row["Occupied_Pockets"]) for row in rows}, {19})
        self.assertEqual({int(row["Other_Pockets"]) for row in rows}, {443})
        self.assertTrue(all(float(row["P_Value"]) > 0.1 for row in rows))
        self.assertIn("Four tests compared nineteen pockets that hold part of a partner protein with the rest", page)
        self.assertIn("The other 443 pockets on those two structures hold no partner", page)

    def test_the_closing_numbers_trace_to_the_result_tables(self):
        """CONTROLLER: every figure in the lesson's close against its own table"""
        page = (ROOT / "index.html").read_text()

        # the shape measures: the spread of the occupied pockets, and the three patches
        with open(ROOT / "results" / "shape" / "shape_summary.json") as handle:
            shape = json.load(handle)
        self.assertEqual(shape["occupied"]["range_A3"], [149.0, 12010.0])
        self.assertEqual(shape["population"]["range_A3"], [100.0, 19880.0])
        self.assertEqual(shape["population"]["pockets"], 462)
        self.assertIn("149 cubic", page)
        self.assertIn("12,010", page)
        self.assertIn("462 pockets spans 100 to 19,880", page)
        self.assertEqual(sorted(patch["size"] for patch in shape["patches"]), [3, 5, 11])
        self.assertEqual(sum(patch["size"] for patch in shape["patches"]), 19)
        self.assertIn("eleven under Cdc45 and GINS", page)
        self.assertIn("five under DDK on one ring of the DDK-bound double hexamer, and three where Dbf4", page)

        # the address CST is left with
        floor = shape["volume_floors"][0]
        self.assertEqual(floor["mcm2_mcm5_5bk4_all"], 58)
        self.assertIn("58 pockets on the two subunits", page)
        self.assertIn("which together carry 58 of the 161 pockets", page)

        # stability: occupied pockets move less, and it is their size
        rows = read_table("states/state_stability_compare.csv")
        as_it_stands = [row for row in rows
                        if row["State"] == "3jc5" and row["Measure"].startswith("occupied against the rest")][0]
        matched = [row for row in rows
                   if row["State"] == "3jc5" and "nearest in size" in row["Measure"]][0]
        self.assertEqual(int(as_it_stands["Occupied"]), 11)
        self.assertEqual(int(as_it_stands["Compared_With"]), 150)
        self.assertEqual(float(as_it_stands["Occupied_Value"]), 1.068)
        self.assertEqual(float(as_it_stands["Other_Value"]), 1.167)
        self.assertGreater(float(matched["P"]), 0.1)
        self.assertIn("other 150, 1.07-fold against 1.17-fold", page)

        # conservation: 508 genera, and where the nineteen sit
        species = read_table("conservation/species.csv")
        self.assertEqual(len(species), 508)
        self.assertIn("508 fungi, one from each genus", page)
        patched = {(patch["state"], pocket)
                   for patch in shape["patches"] for pocket in patch["pockets"]}
        pockets = read_table("conservation/conservation_pockets.csv")
        occupied = [row for row in pockets if (row["Cast"], row["Pocket"]) in patched]
        self.assertEqual(len(occupied), 19)
        self.assertEqual(sum(1 for row in occupied if float(row["ATPase_Half_Percent"]) < 50), 17)
        self.assertIn("seventeen of them lie in the half of the protein", page)
        occupied_test = [row for row in read_table("conservation/conservation_occupied.csv")
                         if row["Compared"] == "main"][0]
        self.assertLess(float(occupied_test["Difference_Within_Subunit"]), 0)
        self.assertGreater(float(occupied_test["Clustered_P_Value"]), 0.05)


if __name__ == "__main__":
    unittest.main()
