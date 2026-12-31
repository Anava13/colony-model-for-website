"""Match the pockets of one Mcm2-7 state with those of another by the residues that line them.

    python match_states.py --states ../data/states --structures <folder> --out ../results/states

A residue keeps its number in every structure while positions and shapes change, so two pockets
count as one when the same residues line both. Each residue is weighted by the pocket voxels it
faces, and only residues modeled in both structures are compared.

    overlap    for a pair of pockets, the share of each one's lining that also lines the other
    link       a pair is linked when either share is at least one half, over three residues or more
    kept       two pockets are each other's best match
    divided    two or more pockets each take half their lining from one pocket, and each holds at
               least a fifth of its lining, unless a piece has a better match of its own; joined is the same thing read the other way
    partly     linked to a pocket that is already matched better elsewhere
    none       no link: the pocket has no counterpart, and the table says why
    pocket ID  M<subunit>-<number>, handed from 5BK4 to 7P5Z to 3JC5 between best mutual matches.
               With --names, a pocket keeps the ID it has in earlier tables if it is still the best
               match of that pocket by the same test, so a recast renames only what it changed

5BK4 and 7P5Z are the same closed double hexamer solved twice, so the change between them is the
error of the method. A change between 5BK4 and 3JC5 counts only where it is larger than that.

carry_linings.py measures how much of each pocket's space the other structure keeps, without using
where pockets end. Writes state_pockets.csv, state_residues.csv, state_matches.csv, state_carried.csv,
state_partners.csv and state_summary.json.
Needs scipy as well as numpy.
"""

import argparse
import csv
from collections import defaultdict
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from carry_linings import carry_linings
from shared import RING_CHAINS, find_second_ring, find_structure_file, fit_rigid, read_cif_atoms
from states_tables import write_tables

# "7p5z-2" is ring 2 of 7P5Z read as if it were ring 1: DDK spans both rings, and it repeats the error estimate.
# 5V8F, the ring as it loads with Cdt1, comes last: the other three were compared before it was added, and keep their pocket IDs.
STATES = ("5bk4", "7p5z", "7p5z-2", "3jc5", "5v8f")
PAIRS = [("5bk4", "7p5z"), ("5bk4", "7p5z-2"), ("5bk4", "3jc5"), ("7p5z", "3jc5"),
         ("5bk4", "5v8f"), ("7p5z", "5v8f"), ("3jc5", "5v8f")]
ROUTES = [("5bk4", "7p5z"), ("5bk4", "7p5z-2"), ("5bk4", "3jc5"), ("7p5z", "5bk4"), ("7p5z", "3jc5"),
          ("3jc5", "5bk4"), ("3jc5", "7p5z"), ("5bk4", "5v8f"), ("7p5z", "5v8f"), ("3jc5", "5v8f"),
          ("5v8f", "5bk4"), ("5v8f", "7p5z"), ("5v8f", "3jc5")]
PARTNERS = {"Cdc45": ("3jc5", "c"), "PSF1": ("3jc5", "A"), "PSF2": ("3jc5", "B"), "PSF3": ("3jc5", "C"),
            "SLD5": ("3jc5", "D"), "Cdc7": ("7p5z", "1"), "Dbf4": ("7p5z", "G"), "Cdt1": ("5v8f", "8")}
LINK_SHARE = 0.5         # share of a lining that must be common to link two pockets
LINK_RESIDUES = 3        # residues in common
PIECE_SHARE = 0.2        # share of a divided pocket's lining that each piece must hold
REACH_DISTANCE = 2.0     # Angstroms, partner atom to pocket voxel
CONTACT_DISTANCE = 4.5   # Angstroms, partner atom to Mcm atom
FILLED_DISTANCE = 3.1    # Angstroms, atom to voxel: closer than this and a water molecule does not fit
FILLED_SHARE = 0.25      # share of a pocket that atoms missing from its own model would take up


def main():
    """CONTROLLER: Read the casts, match every pair of states, place the partners, save the tables"""

    def load_inputs():
        """SUB-CONTROLLER: Read arguments, casts and structures"""

        def read_arguments():
            """MODEL: Parse the command line (TERMINAL)"""
            parser = argparse.ArgumentParser(description=__doc__,
                                             formatter_class=argparse.RawDescriptionHelpFormatter)
            for name in ("--states", "--structures", "--out"):
                parser.add_argument(name, type=Path, required=True)
            parser.add_argument("--names", type=Path, help="folder of earlier tables whose pocket IDs to keep")
            return parser.parse_args()

        def read_cast(folder, entry):
            """MODEL: One structure's pockets and linings; a pocket belongs to the subunit that lines most of it (TERMINAL)"""
            stored = np.load(folder / f"{entry[:4]}.npz")
            swap = {1: 2, 2: 1} if entry.endswith("-2") else {1: 1, 2: 2}
            voxels = stored["voxels"].astype(int)
            linings, share = defaultdict(dict), defaultdict(lambda: defaultdict(int))
            for pocket, ring, subunit, number, faces in stored["linings"].tolist():
                linings[pocket][swap[ring], subunit, number] = faces
                share[pocket][swap[ring], subunit] += faces
            home = {pocket: max(owners, key=owners.get) for pocket, owners in share.items()}
            order = np.argsort(voxels[:, 0], kind="stable")
            starts = np.searchsorted(voxels[order, 0], np.arange(1, voxels[:, 0].max() + 2))
            points = {pocket: voxels[order[starts[pocket - 1]:starts[pocket]], 1:] + stored["origin"]
                      for pocket in linings}
            return {"points": points, "linings": dict(linings), "home": home,
                    "modeled": {(swap[ring], *residue) for ring, *residue in stored["modeled"].tolist()},
                    "fit": (stored["rotation"], stored["translation"])}

        def place_structure(path, fit, second_first):
            """MODEL: Atoms in the common frame; Mcm chains keyed by ring and subunit, others by chain (TERMINAL)"""
            chains = read_cif_atoms(path)
            for chain in chains.values():
                chain["xyz"] = chain["xyz"] @ fit[0].T + fit[1]
                chain["ca"] = {number: (xyz @ fit[0].T + fit[1], name) for number, (xyz, name) in chain["ca"].items()}
            names = {subunit: (2 if second_first else 1, int(subunit)) for subunit in RING_CHAINS}
            names.update({chain: (1 if second_first else 2, int(subunit)) for subunit, chain in find_second_ring(chains).items()})
            return {names.get(name, name): chain for name, chain in chains.items()}

        arguments = read_arguments()
        casts = {entry: read_cast(arguments.states, entry) for entry in STATES}
        structures = {entry: place_structure(find_structure_file(arguments.structures, entry[:4]), casts[entry]["fit"],
                                             entry.endswith("-2"))
                      for entry in STATES}
        return arguments, casts, structures

    def match_pair(first, second):
        """SUB-CONTROLLER: Compare the ring 1 pockets of two states and say what became of each"""

        def compare_linings():
            """MODEL: For each pair that shares residues, the shared part of each lining (TERMINAL)"""
            common = first["modeled"] & second["modeled"]
            by_residue = defaultdict(list)
            for pocket, lining in second["linings"].items():
                for residue in lining:
                    if residue in common:
                        by_residue[residue].append(pocket)
            totals = [{pocket: sum(faces for residue, faces in lining.items() if residue in common)
                       for pocket, lining in cast["linings"].items()} for cast in (first, second)]
            pairs = {}
            for one, lining in first["linings"].items():
                if first["home"][one][0] != 1:
                    continue
                shared = defaultdict(lambda: [0, 0, 0])
                for residue, faces in lining.items():
                    for two in by_residue.get(residue, ()):
                        shared[two][0] += faces
                        shared[two][1] += second["linings"][two][residue]
                        shared[two][2] += 1
                for two, (left, right, residues) in shared.items():
                    if second["home"][two][0] == 1:
                        pairs[one, two] = (left / totals[0][one], right / totals[1][two], residues)
            return pairs

        def pick_mutual(pairs):
            """MODEL: Pairs in which each pocket is the other's best match, with an overlap of one half (TERMINAL)"""
            best = {}
            for (one, two), (left, right, residues) in pairs.items():
                score = 2 * left * right / (left + right)
                for key in ((0, one), (1, two)):
                    if residues >= LINK_RESIDUES and score > best.get(key, (0, None))[0]:
                        best[key] = (score, (one, two))
            return {pair: score for (side, _), (score, pair) in best.items()
                    if side == 0 and best[1, pair[1]][1] == pair and score >= LINK_SHARE}

        def sort_relations(pairs, mutual):
            """MODEL: What became of each pocket, every pocket in one relation only (TERMINAL)"""
            linked = {pair: shares for pair, shares in pairs.items()
                      if max(shares[:2]) >= LINK_SHARE and shares[2] >= LINK_RESIDUES}
            forward, backward = dict(mutual), {two: one for one, two in mutual}
            pieces, sources = defaultdict(list), defaultdict(list)
            for (one, two), (left, right, _) in linked.items():
                if right >= LINK_SHARE and left >= PIECE_SHARE and backward.get(two, one) == one:
                    pieces[one].append(two)
                if left >= LINK_SHARE and right >= PIECE_SHARE and forward.get(one, two) == two:
                    sources[two].append(one)
            groups, done = [], (set(), set())

            def add(ones, twos, relation):
                groups.append((sorted(ones), sorted(twos), relation))
                done[0].update(ones)
                done[1].update(twos)

            for one in sorted(pieces):
                twos = [two for two in pieces[one] if two not in done[1]]
                if len(twos) > 1:
                    add([one], twos, "divided")
            for two in sorted(sources):
                ones = [one for one in sources[two] if one not in done[0]]
                if len(ones) > 1 and two not in done[1]:
                    add(ones, [two], "joined")
            for one, two in sorted(mutual):
                if one not in done[0] and two not in done[1]:
                    add([one], [two], "kept")
            for side, cast in enumerate((first, second)):
                for pocket in sorted(cast["linings"]):
                    if cast["home"][pocket][0] != 1 or pocket in done[side]:
                        continue
                    others = {pair[1 - side]: max(shares[:2]) for pair, shares in linked.items() if pair[side] == pocket}
                    other = [max(others, key=others.get)] if others else []
                    ones, twos = ([pocket], other) if side == 0 else (other, [pocket])
                    groups.append((ones, twos, "partly shared" if others else "no counterpart"))
            return groups

        pairs = compare_linings()
        mutual = pick_mutual(pairs)
        return {"mutual": mutual, "groups": sort_relations(pairs, mutual)}

    def explain_missing(pocket, cast, other, structure, other_structure):
        """MODEL: Why a pocket has no counterpart: parts missing from a model, or a change of shape (TERMINAL)"""
        lining = {residue: faces for residue, faces in cast["linings"][pocket].items() if residue[0] == 1}
        total = sum(cast["linings"][pocket].values())
        shared = [residue for residue in lining if residue in other["modeled"]]
        if sum(lining[residue] for residue in shared) < 0.5 * total:
            return "lining not modeled in the other"
        here = np.array([structure[1, subunit]["ca"][number][0] for _, subunit, number in shared])
        there = np.array([other_structure[1, subunit]["ca"][number][0] for _, subunit, number in shared])
        if len(shared) >= 4:
            rotation, translation = fit_rigid(there, here)
            extra = [chain["xyz"][[(*key, number) not in cast["modeled"] for number in chain["number"].tolist()]]
                     for key, chain in other_structure.items() if isinstance(key, tuple) and key[0] == 1]
            extra = np.vstack(extra) @ rotation.T + translation
            points = cast["points"][pocket]
            if len(extra) and (cKDTree(extra).query(points)[0] < FILLED_DISTANCE).mean() >= FILLED_SHARE:
                return "space of residues not modeled here"
        return "shape changed"

    def keep_names(folder, casts):
        """MODEL: The earlier ID of each pocket that is still the same pocket, and every ID ever used (TERMINAL)"""
        if folder is None:
            return {entry: {} for entry in STATES}, set()
        with open(folder / "state_residues.csv", newline="") as handle:
            rows = list(csv.DictReader(handle))
        kept = {}
        for entry in STATES:
            linings, holders = defaultdict(dict), defaultdict(list)
            for row in rows:
                if row["State"] == entry:
                    residue = int(row["Ring"]), int(row["Residue_Subunit"][3:]), int(row["Residue_Number"])
                    linings[row["Pocket"]][residue] = int(row["Voxels_Faced"])
                    holders[residue].append(row["Pocket"])
            best = {}
            for pocket, lining in casts[entry]["linings"].items():
                if casts[entry]["home"][pocket][0] != 1:
                    continue
                for name in {name for residue in lining for name in holders[residue]}:
                    common = lining.keys() & linings[name].keys()
                    here = sum(lining[residue] for residue in common) / sum(lining.values())
                    there = sum(linings[name][residue] for residue in common) / sum(linings[name].values())
                    score = 2 * here * there / (here + there)
                    for key in ((0, pocket), (1, name)):
                        if len(common) >= min(LINK_RESIDUES, len(lining)) and score > best.get(key, (0, None))[0]:
                            best[key] = (score, (pocket, name))
            kept[entry] = {pocket: name for (side, _), (score, (pocket, name)) in best.items()
                           if side == 0 and best[1, name][1] == (pocket, name) and score >= LINK_SHARE}
        return kept, {row["Pocket"] for row in rows}

    def name_pockets(casts, matches, kept, taken):
        """MODEL: One ID per pocket, kept wherever two pockets are each other's best match (TERMINAL)"""
        names, used = {entry: dict(kept[entry]) for entry in STATES}, defaultdict(int)
        for name in taken:
            used[int(name[1])] = max(used[int(name[1])], int(name[3:]))
        for entry in STATES:
            for pocket in sorted(casts[entry]["linings"]):
                ring, subunit = casts[entry]["home"][pocket]
                if ring != 1:
                    continue
                for earlier, later in PAIRS:
                    for one, two in matches[earlier, later]["mutual"]:
                        for mine, state, other in ((two, earlier, one), (one, later, two)):
                            if (later if state == earlier else earlier) == entry and mine == pocket \
                                    and pocket not in names[entry] and other in names[state] \
                                    and names[state][other] not in names[entry].values():
                                names[entry][pocket] = names[state][other]
                if pocket not in names[entry]:
                    used[subunit] += 1
                    names[entry][pocket] = f"M{subunit}-{used[subunit]:03d}"
        return {entry: dict(sorted(named.items())) for entry, named in names.items()}

    def place_partners(casts, structures):
        """MODEL: Each partner's atoms at each pocket of its own structure, and the residues it touches (TERMINAL)"""
        rows, touched = [], {}
        for partner, (entry, chain) in ((name, (state, chain)) for name, (source, chain) in PARTNERS.items()
                                        for state in STATES if state[:4] == source):
            cast, structure = casts[entry], structures[entry]
            atoms = structure[chain]["xyz"]
            tree = cKDTree(atoms)
            touched[partner, entry] = {(*key, int(number)) for key, other in structure.items() if isinstance(key, tuple)
                                for number in other["number"][tree.query(other["xyz"])[0] <= CONTACT_DISTANCE]}
            for pocket, points in cast["points"].items():
                if cast["home"][pocket][0] != 1:
                    continue
                count = int((cKDTree(points).query(atoms, distance_upper_bound=REACH_DISTANCE)[0]
                             <= REACH_DISTANCE).sum())
                if count:
                    lining = cast["linings"][pocket]
                    faced = sum(faces for residue, faces in lining.items() if residue in touched[partner, entry])
                    rows.append({"partner": partner, "entry": entry, "pocket": pocket, "atoms": count,
                                 "touched_share": faced / sum(lining.values())})
        return rows

    def count_one_sided(pocket, start, end):
        """MODEL: Residues near a pocket that only one of the two structures models, after laying one on the other (TERMINAL)"""
        shared = [residue for residue in casts[start]["linings"][pocket]
                  if residue[0] == 1 and residue in casts[end]["modeled"]]
        here, there = (np.array([structures[entry][1, subunit]["ca"][number][0] for _, subunit, number in shared])
                       for entry in (start, end))
        rotation, translation = fit_rigid(there, here)
        points, found = cKDTree(casts[start]["points"][pocket]), set()
        for entry, other in ((start, end), (end, start)):
            for key, chain in structures[entry].items():
                if not isinstance(key, tuple) or key[0] != 1:
                    continue
                atoms = chain["xyz"] if entry == start else chain["xyz"] @ rotation.T + translation
                near = np.unique(chain["number"][points.query(atoms)[0] <= CONTACT_DISTANCE])
                found |= {(*key, int(number)) for number in near if (*key, int(number)) not in casts[other]["modeled"]}
        return len(found)

    arguments, casts, structures = load_inputs()
    matches = {pair: match_pair(casts[pair[0]], casts[pair[1]]) for pair in PAIRS}
    names = name_pockets(casts, matches, *keep_names(arguments.names, casts))
    partner_rows = place_partners(casts, structures)
    reasons = {}
    for (first, second), match in matches.items():
        for ones, twos, relation in match["groups"]:
            if relation == "no counterpart":
                side, pocket = (0, ones[0]) if ones else (1, twos[0])
                here, there = (first, second) if ones else (second, first)
                reasons[first, second, side, pocket] = explain_missing(pocket, casts[here], casts[there],
                                                                       structures[here], structures[there])
    carried = carry_linings(casts, structures, ROUTES)
    carried["one_sided"] = {(start, pocket): count_one_sided(pocket, start, end)
                            for start, end in (("5bk4", "3jc5"), ("3jc5", "5bk4")) for pocket in carried["changes"][start]}
    write_tables(arguments.out, casts, structures, matches, names, partner_rows, reasons, carried)


if __name__ == "__main__":
    main()
