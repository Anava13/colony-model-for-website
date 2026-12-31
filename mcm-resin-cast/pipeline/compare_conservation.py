"""Ask whether pocket linings are conserved, and whether occupied pockets are more conserved than the rest.

    python compare_conservation.py --results results --structures <folder> --out results/conservation

A residue's value is its conservation score ranked among the surface residues of its own subunit in the
same structure, so 50 is an ordinary surface residue of that subunit. Only surface residues are counted.

Linings    conservation_linings.csv: surface residues that line a pocket against surface residues that line
           none, per structure and subunit, then with residues of similar exposure held together, because a
           residue in a cavity is more buried than one outside it. The null slides the conservation
           profile along the sequence of each subunit, which keeps runs of conserved residues whole.
Contacts   conservation_contacts.csv: the same test on residues a partner touches in its own structure. It
           asks whether known interfaces are conserved at all, before any pocket is involved.
           The ATPase sites and the DNA contacts are run first, as sites known to be conserved.
Pockets    conservation_pockets.csv: one value per pocket, the mean over its surface lining, each residue
           weighted by the pocket voxels it faces, as in the chemistry comparison.
Occupied   conservation_occupied.csv: occupied pockets against the other pockets of the same subunit in the
           same structure. The null reshuffles which pockets of a subunit are occupied, so a difference
           between subunits cannot enter. The first row is the test; the others vary one choice each.
           Pockets one partner reaches are neighbours, and neighbours share conserved or variable
           surface, so that null treats a few places as many. Clustered_P_Value repeats it with
           each subunit's occupied pockets replaced by the same number of adjacent pockets elsewhere
           on the subunit. "tier held" ranks each residue among surface residues of its own tier, the
           N-terminal half or the ATPase half, since the ATPase half is the more conserved of the two.
           An unoccupied pocket has no assigned partner, which does not mean it has none.

Needs numpy only, and the structures for where each pocket sits.
"""

import argparse
import csv
from collections import defaultdict
from pathlib import Path

import numpy as np

from shared import RING_CHAINS, SECOND_RING_CHAINS, find_structure_file, read_cif_atoms

WITH_PARTNERS = ("7p5z", "7p5z-2", "3jc5")
SHUFFLES = 20000
SITE_SHARE = 20.0        # percent of a lining on ATPase residues that makes it an ATPase pocket
EXPOSURE_BINS = 5
# first residue of the ATPase half, "MCM C-terminal AAA(+) ATPase" domain in UniProt release 2026_04
ATPASE_START = {"MCM2": 476, "MCM3": 342, "MCM4": 501, "MCM5": 349, "MCM6": 508, "MCM7": 393}
REAL_TOUCH = 10.0        # percent of the lining a partner must touch in the stricter test
LATER = "5v8f"            # cast after these comparisons were made, and left out of them


def main():
    """CONTROLLER: Read the tables, run the three comparisons, save"""

    def load_inputs():
        """SUB-CONTROLLER: Arguments and every table the comparisons read"""

        def read_arguments():
            """MODEL: Parse the command line (TERMINAL)"""
            parser = argparse.ArgumentParser(description=__doc__,
                                             formatter_class=argparse.RawDescriptionHelpFormatter)
            for name in ("--results", "--structures", "--out"):
                parser.add_argument(name, type=Path, required=True)
            return parser.parse_args()

        def read_table(path):
            """MODEL: One CSV file as a list of rows (TERMINAL)"""
            with open(path, newline="") as handle:
                return [row for row in csv.DictReader(handle) if LATER not in (row.get("State"), row.get("Carried_To"))]

        def read_carbons(path):
            """MODEL: The C-alpha position of every Mcm residue by (ring, subunit, number) (TERMINAL)"""
            chains = read_cif_atoms(path)
            layout = [(chain, 1, name) for chain, name in RING_CHAINS.items()]
            if all(chain in chains for chain in SECOND_RING_CHAINS.values()):
                layout += [(chain, 2, f"MCM{subunit}") for subunit, chain in SECOND_RING_CHAINS.items()]
            return {(ring, subunit, str(number)): xyz for chain, ring, subunit in layout
                    for number, (xyz, _) in chains[chain]["ca"].items()}

        arguments = read_arguments()
        names = {"scores": "conservation/residue_conservation.csv", "places": "conservation/residue_places.csv",
                 "linings": "states/state_residues.csv", "partners": "states/state_partners.csv",
                 "pockets": "states/state_pockets.csv", "first_linings": "pocket_residues.csv",
                 "first_partners": "pocket_intersections.csv", "first_pockets": "pocket_summary.csv"}
        tables = {key: read_table(arguments.results / name) for key, name in names.items()}
        return arguments, tables, {
            state: read_carbons(find_structure_file(arguments.structures, state)) for state in ("5bk4", "7p5z", "3jc5")}

    def rank_surface(tables):
        """SUB-CONTROLLER: Surface residues of each structure with a percentile for every score"""

        def collect_surface(places, scores):
            """MODEL: Surface residues by (structure, ring, subunit), in sequence order (TERMINAL)"""
            lookup = {(row["Subunit"], row["Residue_Number"]): row for row in scores}
            chains = defaultdict(list)
            for row in places:
                if row["Surface"] == "1":
                    chains[row["State"], int(row["Ring"]), row["Subunit"]].append(
                        {**lookup[row["Subunit"], row["Residue_Number"]], **row})
            return chains

        def add_percentiles(chains):
            """MODEL: Rank every score within its chain, and again within residues of similar exposure (TERMINAL)"""
            for rows in chains.values():
                exposure = np.array([float(row["Exposed_Percent"]) for row in rows])
                bins = np.searchsorted(np.quantile(exposure, np.linspace(0, 1, EXPOSURE_BINS + 1)[1:-1]), exposure)
                tier = np.array([int(row["Residue_Number"]) >= ATPASE_START[row["Subunit"]] for row in rows]).astype(int)
                for row, half in zip(rows, tier):
                    row["ATPase_Half"] = str(half)
                for name in ("Fungi", "Dikarya", "Saccharomycotina", "Saccharomycetaceae", "Entropy_Fungi"):
                    values = np.array([float(row[name]) for row in rows])
                    for label, groups in ((name, np.zeros(len(rows), int)), (name + "_Exposure_Held", bins),
                                          (name + "_Tier_Held", tier)):
                        for group in np.unique(groups):
                            held = np.sort(values[groups == group])
                            for place in np.flatnonzero(groups == group):
                                rank = (np.searchsorted(held, values[place], "left")
                                        + np.searchsorted(held, values[place], "right")) / 2
                                rows[place]["P_" + label] = 100 * rank / len(held)
            return chains

        return add_percentiles(collect_surface(tables["places"], tables["scores"]))

    def compare_residues(chains, linings, first_linings):
        """SUB-CONTROLLER: Lining residues, then partner contacts, against the rest of the surface"""

        def mark_first_lining(chains, linings):
            """MODEL: The same for the first cast, on ring 1 of 5BK4 (TERMINAL)"""
            lined = {(row["Residue_Subunit"], row["Residue_Number"]) for row in linings}
            return {key: np.array([(key[2], row["Residue_Number"]) in lined for row in rows])
                    for key, rows in chains.items()}

        def mark_lining(chains, linings):
            """MODEL: For each chain, which surface residues line a pocket (TERMINAL)"""
            lined = {(row["State"][:4], int(row["Ring"]), row["Residue_Subunit"], int(row["Residue_Number"]))
                     for row in linings if not row["State"].endswith("-2")}
            return {key: np.array([(*key, int(row["Residue_Number"])) in lined for row in rows])
                    for key, rows in chains.items()}

        def mark_column(chains, column):
            """MODEL: For each chain, which surface residues carry a 1 in a column (TERMINAL)"""
            return {key: np.array([row[column] == "1" for row in rows]) for key, rows in chains.items()}

        def mark_contacts(chains, partner):
            """MODEL: For each chain, which surface residues a partner touches; None is any partner (TERMINAL)"""
            return {key: np.array([bool(row["Partners"]) if partner is None else partner in row["Partners"].split()
                                   for row in rows]) for key, rows in chains.items()}

        def test_marks(chains, marks, keys, measure, drop_sites):
            """MODEL: Mean percentile difference, marked minus unmarked within each chain, and its null (TERMINAL)

            Each chain counts by its number of marked residues. The null slides each chain's percentiles
            around its sequence by a random step.
            """
            random = np.random.default_rng(0)
            total, observed, null, marked_values, other_values = 0, 0.0, np.zeros(SHUFFLES), [], []
            for key in keys:
                keep = np.array([not (drop_sites and (row["ATPase_Site"] == "1" or row["Near_DNA"] == "1"))
                                 for row in chains[key]])
                values = np.array([row[measure] for row in chains[key]])[keep]
                mark = marks[key][keep]
                if not mark.any() or mark.all():
                    continue
                count, size = mark.sum(), len(mark)
                sums = np.array([values[np.roll(mark, step)].sum() for step in range(size)])
                gaps = sums / count - (values.sum() - sums) / (size - count)
                observed += count * gaps[0]
                null += count * gaps[random.integers(0, size, SHUFFLES)]
                total += count
                marked_values.append(values[mark])
                other_values.append(values[~mark])
            observed, null = observed / total, null / total
            return {"Marked_Residues": int(total), "Other_Residues": int(sum(map(len, other_values))),
                    "Marked_Mean_Percentile": round(float(np.concatenate(marked_values).mean()), 1),
                    "Other_Mean_Percentile": round(float(np.concatenate(other_values).mean()), 1),
                    "Difference_Within_Subunit": round(float(observed), 1), "Null_SD": round(float(null.std()), 1),
                    "P_Value": float(f"{(1 + (np.abs(null - null.mean()) >= abs(observed - null.mean())).sum()) / (SHUFFLES + 1):.2g}")}

        lined = mark_lining(chains, linings)
        lining_rows, contact_rows = [], []
        for state in ("5bk4", "7p5z", "3jc5"):
            keys = [key for key in chains if key[0] == state and key[1] == 1]
            for label, measure, drop in (("surface", "P_Fungi", False), ("exposure held", "P_Fungi_Exposure_Held", False),
                                         ("tier held", "P_Fungi_Tier_Held", False),
                                         ("exposure held, no ATPase or DNA residues", "P_Fungi_Exposure_Held", True)):
                lining_rows.append({"State": state, "Subunit": "all", "Compared": label,
                                    **test_marks(chains, lined, keys, measure, drop)})
            for key in keys:
                lining_rows.append({"State": state, "Subunit": key[2], "Compared": "exposure held",
                                    **test_marks(chains, lined, [key], "P_Fungi_Exposure_Held", False)})
        lined = mark_first_lining(chains, first_linings)
        keys = [key for key in chains if key[:2] == ("5bk4", 1)]
        for label, measure in (("surface", "P_Fungi"), ("exposure held", "P_Fungi_Exposure_Held"), ("tier held", "P_Fungi_Tier_Held")):
            lining_rows.append({"State": "first cast", "Subunit": "all", "Compared": label,
                                **test_marks(chains, lined, keys, measure, False)})
        for column in ("ATPase_Site", "Near_DNA"):
            marks = mark_column(chains, column)
            contact_rows.append({"Partner": column + " (control, 5BK4)", "Compared": "surface",
                                 **test_marks(chains, marks, keys, "P_Fungi", False)})
        for partner in (None, "Cdc45", "PSF1", "PSF2", "PSF3", "Cdc7", "Dbf4"):
            marks = mark_contacts(chains, partner)
            keys = [key for key in chains if marks[key].any()]
            for label, measure in (("surface", "P_Fungi"), ("exposure held", "P_Fungi_Exposure_Held"), ("tier held", "P_Fungi_Tier_Held"),
                                   ("Saccharomycotina", "P_Saccharomycotina"),
                                   ("Saccharomycetaceae", "P_Saccharomycetaceae")):
                contact_rows.append({"Partner": partner or "all", "Compared": label,
                                     **test_marks(chains, marks, keys, measure, False)})
        return lining_rows, contact_rows

    def compare_pockets(chains, tables, carbons):
        """SUB-CONTROLLER: One value per pocket, then occupied pockets against the rest"""

        def gather_linings(chains, tables):
            """MODEL: Surface lining, subunit, volume and occupancy of every pocket of both casts (TERMINAL)"""
            surface = {(*key, row["Residue_Number"]): row for key, rows in chains.items() for row in rows}
            found = {}
            for row in tables["pockets"]:
                found[row["State"], row["Pocket"]] = {"group": (row["State"], row["Subunit"]), "volume": float(row["Volume_A3"]),
                                                      "touched": 0.0, "atoms": 0, "partners": set(), "lining": []}
            for row in tables["first_pockets"]:
                found["first", row["Subunit"] + "-" + row["Pocket_ID"]] = {
                    "group": ("first", row["Subunit"]), "volume": float(row["Volume_A3"]),
                    "touched": 0.0, "atoms": 0, "partners": set(), "lining": []}
            for row in tables["linings"]:
                # state 7p5z-2 numbers its rings from ring 2, so its ring 1 is ring 2 of the entry
                ring = 3 - int(row["Ring"]) if row["State"].endswith("-2") else int(row["Ring"])
                key = (row["State"][:4], ring, row["Residue_Subunit"], row["Residue_Number"])
                if key in surface:
                    found[row["State"], row["Pocket"]]["lining"].append((surface[key], float(row["Voxels_Faced"])))
            for row in tables["first_linings"]:
                key = ("5bk4", 1, row["Residue_Subunit"], row["Residue_Number"])
                if key in surface:
                    found["first", row["Subunit"] + "-" + row["Pocket_ID"]]["lining"].append(
                        (surface[key], float(row["Voxels_Faced"])))
            for row in tables["partners"]:
                pocket = found[row["State"], row["Pocket"]]
                pocket["atoms"] += int(row["Partner_Atoms_Within_2A"])
                pocket["touched"] = max(pocket["touched"], float(row["Lining_Touched_Percent"]))
                pocket["partners"].add(row["Partner"])
            for row in tables["first_partners"]:
                if row["Placement"] == "ring" and row["Hexamer"] == "Hex1" and row["Protein"] in ("Cdc45", "PSF2", "PSF3", "Cdc7", "Dbf4"):
                    pocket = found["first", row["Subunit"] + "-" + row["Pocket_ID"]]
                    pocket["atoms"] += int(row["Overlapping_Atoms"])
                    pocket["partners"].add(row["Protein"])
            return found

        def average_lining(pocket, measure, weighted, drop):
            """MODEL: Mean percentile over a pocket's surface lining; None if nothing is left (TERMINAL)"""
            kept = [(row[measure], faced if weighted else 1.0) for row, faced in pocket["lining"]
                    if not any(row[mark] == "1" for mark in drop)]
            weight = sum(faced for _, faced in kept)
            return sum(value * faced for value, faced in kept) / weight if weight else None

        def share_of_lining(pocket, mark):
            """MODEL: Percent of the surface lining, by voxels faced, that carries a mark (TERMINAL)"""
            weight = sum(faced for _, faced in pocket["lining"])
            return 100 * sum(faced for row, faced in pocket["lining"] if row[mark] == "1") / weight if weight else 0.0

        def remove_size(values, volumes, groups):
            """MODEL: Values less their straight-line trend with log volume within each group (TERMINAL)"""
            values, size = values.copy(), np.log(volumes)
            centered = size - np.array([size[groups == group].mean() for group in groups])
            return values - centered * (centered @ values) / (centered @ centered)

        def test_occupied(values, occupied, groups):
            """MODEL: Occupied minus other within each subunit, and a null that reshuffles within it (TERMINAL)"""
            random = np.random.default_rng(0)
            observed, null, pairs, wins, count = 0.0, np.zeros(SHUFFLES), 0, 0.0, occupied.sum()
            others = 0
            for group in np.unique(groups[occupied]):
                held, mark = values[groups == group], occupied[groups == group]
                n, size = mark.sum(), len(mark)
                if n == size:
                    raise ValueError(f"No other pocket in {group}")
                others += size - n
                order = np.argsort(random.random((SHUFFLES, size)), axis=1)[:, :n]
                drawn = held[order].sum(axis=1)
                observed += n * (held[mark].mean() - held[~mark].mean())
                null += n * (drawn / n - (held.sum() - drawn) / (size - n))
                gaps = held[mark][:, None] - held[~mark][None]
                wins += (gaps > 0).sum() + 0.5 * (gaps == 0).sum()
                pairs += gaps.size
            observed, null = observed / count, null / count
            return {"Occupied_Pockets": int(count), "Other_Pockets_Same_Subunits": int(others),
                    "Occupied_Mean": round(float(values[occupied].mean()), 1),
                    "Difference_Within_Subunit": round(float(observed), 1), "Null_SD": round(float(null.std()), 1),
                    "Occupied_Higher_Share": round(float(wins / pairs), 3),
                    "P_Value": float(f"{(1 + (np.abs(null) >= abs(observed) - 1e-9).sum()) / (SHUFFLES + 1):.3g}")}

        def find_middle(pocket, carbons):
            """MODEL: The middle of a pocket's lining, by voxels faced (TERMINAL)"""
            faced = np.array([weight for _, weight in pocket["lining"]])
            xyz = np.array([carbons[row["State"]][int(row["Ring"]), row["Subunit"], row["Residue_Number"]]
                            for row, _ in pocket["lining"]])
            return faced @ xyz / faced.sum()

        def test_clustered(values, occupied, groups, places):
            """MODEL: The same difference against runs of adjacent pockets of each subunit (TERMINAL)"""
            random = np.random.default_rng(0)
            observed, null = 0.0, np.zeros(SHUFFLES)
            for group in np.unique(groups[occupied]):
                here = groups == group
                held, mark, xyz = values[here], occupied[here], places[here]
                n, size = mark.sum(), len(mark)
                near = np.argsort(((xyz[:, None] - xyz[None]) ** 2).sum(axis=2), axis=1)[:, :n]
                drawn = held[near].sum(axis=1)
                gaps = drawn / n - (held.sum() - drawn) / (size - n)
                observed += n * (held[mark].mean() - held[~mark].mean())
                null += n * gaps[random.integers(0, size, SHUFFLES)]
            observed, null = observed / occupied.sum(), null / occupied.sum()
            return {"Clustered_Null_SD": round(float(null.std()), 1),
                    "Detectable_At_80_Percent_Power": round(2.8 * float(null.std()), 1),
                    "Clustered_P_Value": float(f"{(1 + (np.abs(null - null.mean()) >= abs(observed - null.mean())).sum()) / (SHUFFLES + 1):.2g}")}

        found = gather_linings(chains, tables)
        sites = {key: share_of_lining(pocket, "ATPase_Site") for key, pocket in found.items()}
        halves = {key: share_of_lining(pocket, "ATPase_Half") for key, pocket in found.items()}
        strands = {key: share_of_lining(pocket, "Near_DNA") for key, pocket in found.items()}
        variants = [("main", "P_Fungi", True, (), "states", "all"),
                    ("exposure held", "P_Fungi_Exposure_Held", True, (), "states", "all"),
                    ("volume held", "P_Fungi", True, (), "states", "volume"),
                    ("tier held", "P_Fungi_Tier_Held", True, (), "states", "all"),
                    ("each residue counted once", "P_Fungi", False, (), "states", "all"),
                    ("ATPase residues left out", "P_Fungi", True, ("ATPase_Site",), "states", "all"),
                    ("ATPase and DNA residues left out", "P_Fungi", True, ("ATPase_Site", "Near_DNA"), "states", "all"),
                    ("ATPase pockets left out", "P_Fungi", True, (), "states", "no sites"),
                    ("partner touches 10% of lining", "P_Fungi", True, (), "states", "touched"),
                    ("CMG only (3JC5)", "P_Fungi", True, (), "3jc5", "all"),
                    ("DDK only (7P5Z)", "P_Fungi", True, (), "7p5z", "all"),
                    ("Dikarya", "P_Dikarya", True, (), "states", "all"),
                    ("Saccharomycotina", "P_Saccharomycotina", True, (), "states", "all"),
                    ("Saccharomycetaceae", "P_Saccharomycetaceae", True, (), "states", "all"),
                    ("Shannon entropy", "P_Entropy_Fungi", True, (), "states", "all"),
                    ("first cast, 475 pockets", "P_Fungi", True, (), "first", "all"),
                    ("first cast, volume held", "P_Fungi", True, (), "first", "volume")]
        rows = []
        for label, measure, weighted, drop, cast, choice in variants:
            chosen = []
            for key, pocket in found.items():
                if not (key[0] in WITH_PARTNERS if cast == "states" else key[0].startswith(cast)):
                    continue
                if choice == "no sites" and sites[key] >= SITE_SHARE:
                    continue
                if choice == "touched" and 0 < pocket["touched"] < REAL_TOUCH:
                    continue
                value = average_lining(pocket, measure, weighted, drop)
                if value is not None:
                    chosen.append((value, pocket["atoms"] > 0, "/".join(pocket["group"]), pocket["volume"],
                                   find_middle(pocket, carbons)))
            values, occupied, groups, volumes, places = (np.array(column) for column in zip(*chosen))
            if choice == "volume":
                values = remove_size(values, volumes, groups)
            rows.append({"Compared": label, **test_occupied(values, occupied, groups),
                         **test_clustered(values, occupied, groups, places)})
        listed = []
        for key, pocket in found.items():
            value = average_lining(pocket, "P_Fungi", True, ())
            listed.append({"Cast": key[0], "Pocket": key[1], "Subunit": pocket["group"][1], "Volume_A3": int(pocket["volume"]),
                           "Surface_Lining_Residues": len(pocket["lining"]),
                           "Mean_Percentile": "" if value is None else round(value, 1),
                           "Rank_In_Subunit": "", "Pockets_In_Subunit": "",
                           "ATPase_Half_Percent": round(halves[key], 1),
                           "ATPase_Percent": round(sites[key], 1), "DNA_Percent": round(strands[key], 1),
                           "Partners": " ".join(sorted(pocket["partners"]))})
        for row in listed:
            peers = [other["Mean_Percentile"] for other in listed if other["Mean_Percentile"] != ""
                     and (other["Cast"], other["Subunit"]) == (row["Cast"], row["Subunit"])]
            if row["Mean_Percentile"] != "":
                row["Rank_In_Subunit"] = 1 + sum(value > row["Mean_Percentile"] for value in peers)
                row["Pockets_In_Subunit"] = len(peers)
        return listed, rows

    def write_outputs(folder, tables):
        """SUB-CONTROLLER: Save the four tables and print the comparisons"""

        def save_table(path, rows):
            """VIEW: Write rows to a CSV file (TERMINAL)"""
            with open(path, "w", newline="") as handle:
                writer = csv.DictWriter(handle, fieldnames=list(rows[0]), lineterminator="\n")
                writer.writeheader()
                writer.writerows(rows)

        def print_rows(name, rows):
            """VIEW: A table as text (TERMINAL)"""
            print("\n" + name + "\n" + " | ".join(rows[0]))
            for row in rows:
                print(" | ".join(str(value) for value in row.values()))

        for name, rows in tables.items():
            save_table(folder / f"conservation_{name}.csv", rows)
            if name != "pockets":
                print_rows(name, rows)

    arguments, tables, carbons = load_inputs()
    chains = rank_surface(tables)
    lining_rows, contact_rows = compare_residues(chains, tables["linings"], tables["first_linings"])
    pocket_rows, occupied_rows = compare_pockets(chains, tables, carbons)
    write_outputs(arguments.out, {"linings": lining_rows, "contacts": contact_rows,
                                  "pockets": pocket_rows, "occupied": occupied_rows})


if __name__ == "__main__":
    main()
