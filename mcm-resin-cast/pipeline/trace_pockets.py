"""Say what became of each pocket in the other structures, and whether a change is more than the method's own noise.

    python trace_pockets.py --states ../data/states --structures <folder> --results ../results/states

match_states.py says whether a pocket was kept, divided, joined, partly shared or left without a counterpart.
This script asks two further questions of the same casts.

    place      where the space of a pocket went. Its voxels are laid on the other structure by the residues
               that line it, and each voxel is read there as a pocket, a piece of resin under the size cutoff,
               the channel, open water past the rolling sphere, or protein. Space now taken by protein is
               put down to the nearest residue: one of the pocket's own walls, another residue of the ring,
               one that the first model leaves out, or the second ring. Protein here includes gaps between
               atoms too narrow for a water molecule.
    odd one    two pockets here and one there is a joining, or a division read the other way. Of three rings,
               two that agree and one that does not make that ring the odd one. The three closed rings (5BK4
               and both rings of 7P5Z) are one state, so the count when one of them is the odd one is what
               the method gives with no change of state, and 3JC5 is held against it.

Writes state_fates.csv, state_events.csv, state_odd_one_out.csv and state_fate_summary.json into --results.
Needs scipy as well as numpy.
"""

import argparse
import csv
import json
from collections import Counter, defaultdict
from itertools import combinations
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from cast_states import ATOM_SIZE, MIN_VOLUME, collect_mcm, sweep_spaces
from shared import RING_CHAINS, SECOND_RING_CHAINS, find_structure_file, fit_rigid, read_cif_atoms

STATES = ("5bk4", "7p5z", "7p5z-2", "3jc5")
CLOSED = ("5bk4", "7p5z", "7p5z-2")
ACTIVE = "3jc5"
LINK_SHARE = 0.5         # as in match_states.py
PIECE_SHARE = 0.2
LINK_RESIDUES = 3
MIN_FIT = 4              # shared lining residues needed to lay one pocket on another structure
FILLERS = ("Own_Walls", "Other_Residues", "Unmodeled_Here", "Second_Ring")
KEPT_LITTLE = 10         # percent of a pocket's space still in a pocket, below which it is counted as filled in
PLACES = ("Pocket", "Below_Cutoff", "Channel", "Open_Water", "Protein")


def main():
    """CONTROLLER: Read the casts, trace every pocket, test the divisions and joinings, save"""

    def load_inputs():
        """SUB-CONTROLLER: Read arguments, tables, casts and the spaces of each structure"""

        def read_arguments():
            """MODEL: Parse the command line (TERMINAL)"""
            parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
            for name in ("--states", "--structures", "--results"):
                parser.add_argument(name, type=Path, required=True)
            return parser.parse_args()

        def read_table(path):
            """MODEL: Rows of one result table (TERMINAL)"""
            with open(path, newline="") as handle:
                return list(csv.DictReader(handle))

        def read_cast(folder, state, rows):
            """MODEL: Linings, voxels and names of one ring's pockets, that ring counted as ring 1 (TERMINAL)"""
            stored = np.load(folder / f"{state[:4]}.npz")
            swap = {1: 2, 2: 1} if state.endswith("-2") else {1: 1, 2: 2}
            linings = defaultdict(dict)
            for pocket, ring, subunit, number, faces in stored["linings"].tolist():
                linings[pocket][swap[ring], subunit, number] = faces
            names = {int(row["Cast_Number"]): row["Pocket"] for row in rows if row["State"] == state}
            return {"names": names, "linings": {names[pocket]: linings[pocket] for pocket in names},
                    "voxels": stored["voxels"].astype(int), "origin": stored["origin"], "swap": swap,
                    "modeled": {(swap[ring], subunit, number) for ring, subunit, number in stored["modeled"].tolist()},
                    "fit": (stored["rotation"], stored["translation"])}

        def place_alphas(chains, cast):
            """MODEL: C-alpha of every Mcm residue in the common frame, by ring, subunit and number (TERMINAL)"""
            keys = {name: (cast["swap"][1], int(name)) for name in RING_CHAINS}
            if all(name in chains for name in SECOND_RING_CHAINS.values()):
                keys.update({name: (cast["swap"][2], int(subunit)) for subunit, name in SECOND_RING_CHAINS.items()})
            rotation, translation = cast["fit"]
            return {(*key, number): xyz @ rotation.T + translation
                    for name, key in keys.items() for number, (xyz, _) in chains[name]["ca"].items()}

        def map_places(spaces, cast):
            """MODEL: For each grid point of one structure, its index in PLACES (TERMINAL)"""
            watered, outside, channel, distance, origin = spaces
            place = np.full(watered.shape, 4, np.uint8)
            place[watered & (distance > ATOM_SIZE)] = 1
            place[channel & (distance > ATOM_SIZE)] = 2
            place[outside] = 3
            place[tuple((cast["voxels"][:, 1:] + cast["origin"] - origin).astype(int).T)] = 0
            return {"place": place, "origin": origin}

        arguments = read_arguments()
        tables = {name: read_table(arguments.results / f"state_{name}.csv") for name in ("pockets", "matches")}
        casts = {state: read_cast(arguments.states, state, tables["pockets"]) for state in STATES}
        for entry in sorted({state[:4] for state in STATES}):
            chains = read_cif_atoms(find_structure_file(arguments.structures, entry))
            atoms, owners = collect_mcm(chains, *casts[entry]["fit"])
            spaces, tree = map_places(sweep_spaces(atoms), casts[entry]), cKDTree(atoms)
            for state in STATES:
                if state[:4] == entry:
                    owned = [(casts[state]["swap"][ring], subunit, number) for ring, subunit, number in owners.tolist()]
                    casts[state].update(alphas=place_alphas(chains, casts[state]), spaces=spaces, tree=tree, owners=owned)
        return arguments, tables, casts

    def share_linings(first, second):
        """MODEL: For each pocket of one cast, the share of its lining each pocket of the other has, and the reverse (TERMINAL)"""
        common = first["modeled"] & second["modeled"]
        facing = defaultdict(list)
        for name, lining in second["linings"].items():
            for residue in lining:
                if residue in common:
                    facing[residue].append(name)
        totals = [{name: sum(faces for residue, faces in lining.items() if residue in common)
                   for name, lining in cast["linings"].items()} for cast in (first, second)]
        shares = {}
        for one, lining in first["linings"].items():
            found = defaultdict(lambda: [0, 0, 0])
            for residue, faces in lining.items():
                for two in facing.get(residue, ()):
                    found[two][0] += faces
                    found[two][1] += second["linings"][two][residue]
                    found[two][2] += 1
            shares[one] = {two: (left / totals[0][one], right / totals[1][two], residues)
                           for two, (left, right, residues) in found.items()}
        return shares

    def trace_space(first, second):
        """MODEL: Where the space of each pocket of one structure falls in the other, and what fills it, in percent (TERMINAL)"""
        numbers = {name: number for number, name in first["names"].items()}
        order = np.argsort(first["voxels"][:, 0], kind="stable")
        ends = np.searchsorted(first["voxels"][order, 0], np.arange(first["voxels"][:, 0].max() + 2))
        traced = {}
        for name, lining in first["linings"].items():
            shared = [residue for residue in lining if residue in first["alphas"] and residue in second["alphas"]]
            whole = sum(lining.values())
            if len(shared) < MIN_FIT or sum(lining[residue] for residue in shared) < 0.5 * whole:
                traced[name] = None
                continue
            here, there = (np.array([cast["alphas"][residue] for residue in shared]) for cast in (first, second))
            rotation, translation = fit_rigid(here, there)
            rows = order[ends[numbers[name]]:ends[numbers[name] + 1]]
            points = (first["voxels"][rows, 1:] + first["origin"]) @ rotation.T + translation
            place, origin = second["spaces"]["place"], second["spaces"]["origin"]
            index = np.round(points - origin).astype(int)
            inside = ((index >= 0) & (index < place.shape)).all(axis=1)
            found = np.full(len(index), 3)                       # past the grid is open water
            found[inside] = place[tuple(index[inside].T)]
            fillers = Counter()
            for atom in second["tree"].query(points[found == 4])[1].tolist():
                owner = second["owners"][atom]
                fillers[3 if owner[0] == 2 and not any(residue[0] == 2 for residue in first["modeled"])
                        else 0 if owner in lining else 2 if owner not in first["modeled"] else 1] += 1
            traced[name] = {"places": 100 * np.bincount(found, minlength=len(PLACES)) / len(index),
                            "fillers": [100 * fillers[i] / len(index) for i in range(len(FILLERS))]}
        return traced

    def list_joined(shares):
        """MODEL: Pockets of one cast that are one pocket in the other, by the rule of match_states.py (TERMINAL)"""
        groups = defaultdict(list)
        for one, found in shares.items():
            for two, (left, right, residues) in found.items():
                if left >= LINK_SHARE and right >= PIECE_SHARE and residues >= LINK_RESIDUES:
                    groups[two].append(one)
        return {two: sorted(ones) for two, ones in groups.items() if len(ones) > 1}

    def read_pair(shares, one, other):
        """MODEL: Whether two pockets of one cast are together or apart in another (TERMINAL)"""
        best = [max(shares[name].items(), key=lambda item: item[1][0], default=(None, (0, 0, 0))) for name in (one, other)]
        if min(best[0][1][0], best[1][1][0]) < LINK_SHARE:
            return "unclear"
        return "together" if best[0][0] == best[1][0] else "apart"

    def test_events(shares):
        """SUB-CONTROLLER: Each division and joining on the way to 3JC5, then the odd-one-out count for every ring"""

        def read_groups():
            """MODEL: The groups of the 5BK4 to 3JC5 comparison, each read in both rings of 7P5Z (TERMINAL)"""
            rows = []
            for row in tables["matches"]:
                if (row["First"], row["Second"]) != ("5bk4", ACTIVE) or row["Relation"] not in ("divided", "joined"):
                    continue
                joined = row["Relation"] == "joined"
                pieces = (row["First_Pockets"] if joined else row["Second_Pockets"]).split()
                source = "5bk4" if joined else ACTIVE
                readings = []
                for ring in ("7p5z", "7p5z-2"):
                    found = Counter(read_pair(shares[source, ring], *pair) for pair in combinations(pieces, 2))
                    readings.append(found.most_common(1)[0][0] if len(found) == 1 else "mixed")
                same = "apart" if joined else "together"         # what a ring like 5BK4 would show
                rows.append({"Relation": row["Relation"], "5bk4_Pockets": row["First_Pockets"],
                             "3jc5_Pockets": row["Second_Pockets"], "Pieces_In_7p5z": readings[0],
                             "Pieces_In_7p5z-2": readings[1], "Only_In_3jc5": readings == [same, same]})
            return rows

        def count_odd():
            """MODEL: Divisions and joinings that one ring has and the two others do not (TERMINAL)"""
            rows = []
            for pair in combinations(CLOSED, 2):
                for odd in STATES:
                    if odd in pair:
                        continue
                    first, second = pair
                    joined = list_joined(shares[first, odd])
                    divided = list_joined(shares[odd, first])
                    alone = [sum(any(read_pair(shares[first, second], *two) == "apart" for two in combinations(ones, 2))
                                 for ones in joined.values()),
                             sum(any(read_pair(shares[odd, second], *two) == "together" for two in combinations(ones, 2))
                                 for ones in divided.values())]
                    rows.append({"Agreeing": f"{first} {second}", "Odd_One": odd,
                                 "Joined": len(joined), "Joined_Only_There": alone[0],
                                 "Divided": len(divided), "Divided_Only_There": alone[1],
                                 "Only_There": sum(alone)})
            return rows

        return read_groups(), count_odd()

    def list_fates(shares, traced):
        """MODEL: One row per pocket and structure (TERMINAL)"""
        relations = {}
        for row in tables["matches"]:
            swap = {"divided": "joined", "joined": "divided"}
            for here, mine, there, theirs, relation in (
                    (row["First"], row["First_Pockets"], row["Second"], row["Second_Pockets"], row["Relation"]),
                    (row["Second"], row["Second_Pockets"], row["First"], row["First_Pockets"],
                     swap.get(row["Relation"], row["Relation"]))):
                for name in mine.split():
                    key = here, name, there
                    # The best partner of several pockets is listed more than once; its own row comes first.
                    if key not in relations:
                        relations[key] = relation, theirs, row["Reason"]
        volumes = {(row["State"], row["Pocket"]): int(row["Volume_A3"]) for row in tables["pockets"]}
        rows = []
        for (here, there), found in traced.items():
            for name in sorted(casts[here]["names"].values()):
                relation, theirs, reason = relations[here, name, there]
                common = casts[here]["modeled"] & casts[there]["modeled"]
                lining = {residue for residue in casts[here]["linings"][name] if residue in common}
                same = relation == "kept" and lining == {residue for residue in casts[there]["linings"][theirs]
                                                         if residue in common}
                near = sorted(shares[here, there][name].items(), key=lambda item: -item[1][0])[:4]
                rows.append({"State": here, "Pocket": name, "Volume_A3": volumes[here, name], "Other_State": there,
                             "Relation": relation, "Counterparts": theirs, "Same_Residues": same, "Reason": reason,
                             **{f"In_{place}_Percent": None if found[name] is None else round(float(found[name]["places"][i]), 1)
                                for i, place in enumerate(PLACES)},
                             **{f"Filled_By_{filler}_Percent": None if found[name] is None else round(found[name]["fillers"][i], 1)
                                for i, filler in enumerate(FILLERS)},
                             "Lining_Now_Faces": " ".join(f"{two}:{100 * left:.0f}" for two, (left, _, _) in near)})
        return rows

    def summarize(fates, events, odd):
        """MODEL: The figures the page and the README quote (TERMINAL)"""
        summary = {"cutoff_A3": MIN_VOLUME, "pairs": {}}
        for here, there in traced:
            rows = [row for row in fates if (row["State"], row["Other_State"]) == (here, there)]
            placed = [row for row in rows if row["In_Pocket_Percent"] is not None]
            alone = [row for row in placed if row["Relation"] == "no counterpart"]
            summary["pairs"][f"{here} to {there}"] = {
                "pockets": len(rows), "relations": dict(Counter(row["Relation"] for row in rows)),
                "same_residues": sum(row["Same_Residues"] for row in rows),
                "no_counterpart_not_modeled": sum(row["Reason"].startswith("lining") for row in rows),
                "median_in_pocket_percent": round(float(np.median([row["In_Pocket_Percent"] for row in placed])), 1),
                "filled_in": [row["Pocket"] for row in placed if row["In_Pocket_Percent"] < KEPT_LITTLE],
                "median_below_cutoff_percent": round(float(np.median([row["In_Below_Cutoff_Percent"] for row in placed])), 1),
                "highest_below_cutoff_percent": max(row["In_Below_Cutoff_Percent"] for row in placed),
                "no_counterpart_highest_below_cutoff_percent":
                    max((row["In_Below_Cutoff_Percent"] for row in alone), default=None)}
        summary["events"] = {"groups": len(events), "only_in_3jc5": sum(row["Only_In_3jc5"] for row in events)}
        summary["odd_one_out"] = {f"{row['Odd_One']} against {row['Agreeing']}": row["Only_There"] for row in odd}
        return summary

    def save(folder, tables_out, summary):
        """VIEW: Write the tables and the summary (TERMINAL)"""
        for name, rows in tables_out.items():
            with open(folder / name, "w", newline="") as handle:
                writer = csv.DictWriter(handle, fieldnames=list(rows[0]), lineterminator="\n")
                writer.writeheader()
                writer.writerows(rows)
        (folder / "state_fate_summary.json").write_text(json.dumps(summary, indent=1) + "\n")
        print(json.dumps(summary, indent=1))

    arguments, tables, casts = load_inputs()
    shares = {(one, two): share_linings(casts[one], casts[two]) for one in STATES for two in STATES if one != two}
    compared = {(row["First"], row["Second"]) for row in tables["matches"]}
    traced = {(one, two): trace_space(casts[one], casts[two]) for one in STATES for two in STATES
              if (one, two) in compared or (two, one) in compared}
    fates = list_fates(shares, traced)
    events, odd = test_events(shares)
    save(arguments.results, {"state_fates.csv": fates, "state_events.csv": events, "state_odd_one_out.csv": odd},
         summarize(fates, events, odd))


if __name__ == "__main__":
    main()
