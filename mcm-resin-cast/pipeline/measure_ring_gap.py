"""Measure the gap between the two rings of the MCM double hexamer as one feature.

    python measure_ring_gap.py --states ../data/states --results ../results/states
        --structures <folder> --out ../results/states

The cast divides space where it narrows, so it returns the gap as several pockets. This script puts
the gap back together, by one rule in both structures. A 5 A sphere, the size that marks the channel, fills
space in separate pieces, each one what the sphere can cover without lifting out. The gap is the piece of
pocket space that crosses the junction and reaches furthest into both rings, judged by the smaller of its
two sides. In 5BK4 that piece connects to the ring's axis and in 7P5Z it does not, so the axis is no part of the rule.
For each structure the script also finds the widest sphere that travels from outside to the axis between the
rings, with DNA and partners left out.

Writes five tables and two arrays. state_ring_gap.csv holds the measurements of the gap.
state_ring_gap_pockets.csv holds the pockets it was divided into, with the share of the gap in each and
the subunits that line it. Pockets on ring 2 have no persistent name, so they are called R2 and their
number in the cast. Ring_1_Match names the ring 1 pocket lined by the same amino acids of the other ring,
where each holds over half of the other's lining and is its best match. state_ring_gap_residues.csv lists the residues lining the gap as a whole and each of
its ring 2 pockets. state_ring_gap_elsewhere.csv lists the 7P5Z pockets that fill the same space; 3JC5
holds one ring, so it has no gap. state_ring_gap_radius.csv repeats the measurement with slightly smaller and
larger spheres. 5bk4_gap.npz and 7p5z_gap.npz, saved beside the casts, hold the voxels for build_gap.py.
Needs scipy as well as numpy.
"""

import argparse
import csv
from pathlib import Path

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

from cast_states import (ATOM_SIZE, AXIS_REACH, CHANNEL_RADIUS, LINING_DISTANCE, MIN_VOXELS, REFERENCE, collect_mcm,
                         sweep_spaces)
from line_pockets import CLASSES
from shared import (CENTER, RING_CHAINS, SECOND_RING_CHAINS, find_structure_file, fit_rigid, pair_ring_atoms,
                    read_cif_atoms)

PAIRS = ("5bk4", "7p5z")  # the structures with two rings
SLAB = 35.0               # Angstroms either side of the junction; shuts the two open ends of the bore
WIDEST = 15.0             # Angstroms, upper limit of the search for the passage
STEPS = 10                # halvings of that search, to 0.015 A
RADII = (4.6, 4.8, 5.0, 5.2, 5.4)  # Angstroms, the spheres of the sensitivity table
MIN_SHARE = 0.01          # share of the gap a pocket must hold to be listed


def main():
    """CONTROLLER: Find the gap, measure it, split it by pocket, save the tables"""

    def read_arguments():
        """MODEL: Parse the command line (TERMINAL)"""
        parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
        for name in ("--states", "--results", "--structures", "--out"):
            parser.add_argument(name, type=Path, required=True)
        return parser.parse_args()

    def sweep_entry(entry, reference):
        """MODEL: The spaces of one structure, in the frame of 5BK4 (TERMINAL)"""
        chains = read_cif_atoms(find_structure_file(arguments.structures, entry))
        atoms, owners = collect_mcm(chains, *fit_rigid(*pair_ring_atoms(chains, reference)))
        _, outside, channel, distance, origin = sweep_spaces(atoms)
        return {"chains": chains, "outside": outside, "channel": channel, "distance": distance, "origin": origin,
                "atoms": atoms, "owners": owners}

    def place_pockets(entry, space):
        """MODEL: The cast's pocket numbers on the grid of the sweep (TERMINAL)"""
        cast = np.load(arguments.states / f"{entry}.npz")
        place = np.round(cast["voxels"][:, 1:] + cast["origin"] - space["origin"]).astype(int)
        numbers = np.zeros(space["distance"].shape, dtype=np.int16)
        numbers[tuple(place.T)] = cast["voxels"][:, 0]
        return numbers

    def reach_from_axis(space):
        """MODEL: Everything the channel sphere covers from the axis, before any division (TERMINAL)"""
        labels, _ = ndimage.label((space["distance"] >= ATOM_SIZE + CHANNEL_RADIUS) & ~space["outside"])
        x, z = (np.arange(labels.shape[i]) + space["origin"][i] - CENTER[i] for i in (0, 2))
        core = (x[:, None] ** 2 + z[None, :] ** 2 < AXIS_REACH ** 2)[:, None, :] & (labels > 0)
        centers = np.isin(labels, np.unique(labels[core])) & (labels > 0)
        return ndimage.distance_transform_edt(~centers) <= CHANNEL_RADIUS

    def trace_gap(space, numbers, radius):
        """MODEL: The pocket space one sphere fills that reaches furthest into both rings (TERMINAL)"""
        labels, _ = ndimage.label((space["distance"] >= ATOM_SIZE + radius) & ~space["outside"])
        height = np.arange(labels.shape[1]) + space["origin"][1] - CENTER[1]
        margin, best, gap = int(np.ceil(radius)) + 1, 0, np.zeros(labels.shape, dtype=bool)
        for label, box in enumerate(ndimage.find_objects(labels), 1):
            box = tuple(slice(max(0, side.start - margin), side.stop + margin) for side in box)
            if height[box[1]].min() >= 0 or height[box[1]].max() <= 0:
                continue
            covered = ndimage.distance_transform_edt(labels[box] != label) <= radius
            pieces, _ = ndimage.label(covered & (numbers[box] > 0), structure=np.ones((3, 3, 3)))
            volume = np.bincount(pieces.ravel())
            volume[0] = 0
            piece = pieces == volume.argmax() if volume.any() else np.zeros(pieces.shape, dtype=bool)
            sides = min(int(piece[:, height[box[1]] < 0].sum()), int(piece[:, height[box[1]] > 0].sum()))
            if sides > best:
                best, gap = sides, np.zeros(labels.shape, dtype=bool)
                gap[box] = piece
        return gap

    def find_widest_sphere(space):
        """MODEL: Radius of the widest sphere that goes from outside to the axis between the rings (TERMINAL)"""
        x, y, z = (np.arange(space["distance"].shape[i]) + space["origin"][i] - CENTER[i] for i in range(3))
        slab = space["distance"][:, np.abs(y) < SLAB]
        core = (x[:, None] ** 2 + z[None, :] ** 2 < AXIS_REACH ** 2)[:, None, :]
        low, high = 0.0, WIDEST
        for _ in range(STEPS):
            middle = (low + high) / 2
            labels, _ = ndimage.label(slab >= ATOM_SIZE + middle)
            inside = np.unique(labels[core & (labels > 0)])
            edge = np.unique(np.concatenate([labels[0].ravel(), labels[-1].ravel()]))
            low, high = (middle, high) if np.isin(inside, edge).any() else (low, middle)
        return low

    def compare_space(gap, origin, other, numbers):
        """MODEL: Percent of the gap that is pocket, protein or channel in the other structure (TERMINAL)"""
        place = tuple(np.round(np.argwhere(gap) + origin - other["origin"]).astype(int).T)
        shares = {"pocket": numbers[place] > 0, "protein": other["distance"][place] <= ATOM_SIZE,
                  "channel": other["channel"][place] & (numbers[place] == 0) & (other["distance"][place] > ATOM_SIZE)}
        return {name: round(100 * float(share.mean()), 1) for name, share in shares.items()}

    def name_residues(structure):
        """MODEL: Three-letter name of each modeled residue, by ring, subunit and number (TERMINAL)"""
        chains = {**{(1, int(subunit)): subunit for subunit in RING_CHAINS},
                  **{(2, int(subunit)): chain for subunit, chain in SECOND_RING_CHAINS.items()}}
        return {(*place, number): alpha[1] for place, chain in chains.items() for number, alpha in structure[chain]["ca"].items()}

    def line_gap(gap, space):
        """MODEL: Rows of ring, subunit, residue number and gap voxels faced (TERMINAL)"""
        residues, index = np.unique(space["owners"], axis=0, return_inverse=True)
        near = cKDTree(space["atoms"]).query_ball_point(np.argwhere(gap) + space["origin"], LINING_DISTANCE, workers=4)
        faces = np.zeros(len(residues), dtype=int)
        for found in near:
            faces[np.unique(index.ravel()[found])] += 1
        return np.column_stack([residues, faces])[faces >= MIN_VOXELS]

    def list_elsewhere(gap, origin, other, numbers, own):
        """MODEL: The pockets of the other double hexamer that hold at least 1% of either structure's gap (TERMINAL)"""
        with open(arguments.results / "state_pockets.csv", newline="") as handle:
            named = {int(row["Cast_Number"]): row for row in csv.DictReader(handle) if row["State"][:4] == "7p5z"}
        volumes = np.bincount(numbers.ravel())
        inside = np.bincount(numbers[tuple(np.round(np.argwhere(gap) + origin - other["origin"]).astype(int).T)],
                             minlength=len(volumes))
        held = np.bincount(numbers[own], minlength=len(volumes))
        inside[0] = 0
        return [{"State": "7p5z", "Cast_Number": int(number), "Pocket": named[number]["Pocket"],
                 "Home_Ring": 2 if named[number]["State"].endswith("-2") else 1, "Volume_A3": int(volumes[number]),
                 "Of_The_5BK4_Gap_A3": int(inside[number]), "Percent_Of_Gap": round(100 * inside[number] / gap.sum(), 1),
                 "Of_The_7P5Z_Gap_A3": int(held[number]), "Percent_Of_7P5Z_Gap": round(100 * held[number] / own.sum(), 1)}
                for number in np.argsort(-inside, kind="stable")
                if inside[number] >= MIN_SHARE * gap.sum() or held[number] >= MIN_SHARE * own.sum()]

    def test_radii():
        """SUB-CONTROLLER: The gap of each structure as measured by each sphere"""
        return [describe_radius(entry, radius, trace_gap(spaces[entry], numbers[entry], radius), numbers[entry])
                for entry in PAIRS for radius in RADII]

    def describe_radius(entry, radius, found, held):
        """MODEL: One row of the sensitivity table (TERMINAL)"""
        return {"State": entry, "Sphere_Radius_A": radius, "Gap_A3": int(found.sum()),
                "Pockets": int((np.bincount(held[found]) >= MIN_SHARE * found.sum()).sum())}

    def read_names():
        """MODEL: The persistent names of the ring 1 pockets, by number in the cast (TERMINAL)"""
        with open(arguments.results / "state_pockets.csv", newline="") as handle:
            return {int(row["Cast_Number"]): row["Pocket"] for row in csv.DictReader(handle) if row["State"] == REFERENCE}

    def split_by_pocket(gap, numbers, names, linings):
        """MODEL: One row per pocket that holds part of the gap, largest first (TERMINAL)"""
        volumes = np.bincount(numbers.ravel())
        inside = np.bincount(numbers[gap], minlength=len(volumes))
        return [{"State": REFERENCE, "Cast_Number": int(number), "Pocket": names.get(number, f"R2-{number:03d}"),
                 "Home_Ring": 1 if number in names else 2, "Volume_A3": int(volumes[number]),
                 "Gap_Volume_A3": int(inside[number]), "Percent_Of_Gap": round(100 * inside[number] / gap.sum(), 1),
                 "Lining_Residues": int((linings[:, 0] == number).sum())}
                for number in np.argsort(-volumes[1:], kind="stable") + 1 if inside[number] >= MIN_SHARE * gap.sum()]

    def rank_pockets(numbers, names, linings):
        """MODEL: Home subunit, rank by volume and number of pockets there, for every pocket of the cast (TERMINAL)"""
        volumes, homes = np.bincount(numbers.ravel()), {}
        for number in range(1, len(volumes)):
            faced = linings[linings[:, 0] == number]
            totals = {(ring, subunit): faced[(faced[:, 1] == ring) & (faced[:, 2] == subunit), -1].sum()
                      for ring in (1, 2) for subunit in range(2, 8)}
            homes[number] = (1, int(names[number][1])) if number in names else max(totals, key=totals.get)
        ranks = {}
        for number, home in homes.items():
            peers = [other for other, place in homes.items() if place == home]
            ranks[number] = (home[1], 1 + sum(volumes[other] > volumes[number] for other in peers), len(peers))
        return ranks

    def match_rings(names, linings):
        """MODEL: The ring 1 pocket in the same place as each ring 2 pocket, for mutual best matches over half (TERMINAL)"""
        both = {tuple(place) for place in linings[:, 1:4].tolist()}
        faced = {}
        for number, ring, subunit, residue, faces in linings.tolist():
            if (3 - ring, subunit, residue) in both:
                key = (ring if number in names else 3 - ring, subunit, residue)       # ring 2 read as if it were ring 1
                faced.setdefault(number, {})[key] = faces
        first, second = ([number for number in faced if (number in names) == side] for side in (True, False))
        shares = np.zeros((len(second), len(first)))
        for i, one in enumerate(second):
            for j, other in enumerate(first):
                common = faced[one].keys() & faced[other].keys()
                shares[i, j] = min(sum(faced[n][key] for key in common) / sum(faced[n].values()) for n in (one, other))
        best = shares.argmax(axis=1)
        return {one: names[first[best[i]]] for i, one in enumerate(second)
                if shares[i, best[i]] > 0.5 and shares[:, best[i]].argmax() == i}

    def describe_lining(faced, residues):
        """MODEL: Share of a lining held by each class of amino acid and by each subunit (TERMINAL)"""
        total = faced[:, -1].sum()
        share = {f"{name.capitalize()}_Percent": round(100 * sum(int(row[-1]) for row in faced
                 if residues[tuple(int(n) for n in row[:3])] in members) / total, 1) for name, members in CLASSES.items()}
        held = {(ring, subunit): faced[(faced[:, 0] == ring) & (faced[:, 1] == subunit), -1].sum() / total
                for ring in (1, 2) for subunit in range(2, 8)}
        share["Lined_By"] = "; ".join(f"MCM{subunit} ring {ring} {100 * value:.0f}%" for (ring, subunit), value in
                                      sorted(held.items(), key=lambda item: -item[1]) if value >= 0.005)
        return share

    def list_residues(entry, name, faced, residues):
        """MODEL: One row per lining residue, the one facing most of the space first (TERMINAL)"""
        return [{"State": entry, "Pocket": name, "Ring": int(ring), "Residue_Subunit": f"MCM{subunit}",
                 "Residue_Number": int(number), "Residue": residues[int(ring), int(subunit), int(number)], "Voxels_Faced": int(faces)}
                for ring, subunit, number, faces in sorted(faced.tolist(), key=lambda row: -row[-1])]

    def list_measurements(gap, reached, spaces, widest, elsewhere, rows, lining, share, others):
        """MODEL: The measurements of the gap as item, value and unit (TERMINAL)"""
        space = spaces[REFERENCE]
        free = reached & (space["distance"] > ATOM_SIZE)
        height = np.argwhere(gap)[:, 1] + space["origin"][1] - CENTER[1]
        items = [("5bk4 space the 5 A sphere reaches from the axis", int(free.sum()), "cubic A"),
                 ("5bk4 gap between the rings", int(gap.sum()), "cubic A"),
                 ("5bk4 gap as a share of that reach", round(100 * gap.sum() / free.sum(), 1), "percent"),
                 ("5bk4 farthest the gap extends from the junction", round(float(np.abs(height).max())), "A along the axis"),
                 ("5bk4 whole volume of the pockets that hold it", int(sum(row["Volume_A3"] for row in rows)), "cubic A"),
                 ("5bk4 pockets the gap was divided into", len(rows), "pockets"),
                 ("5bk4 of these on ring 1", sum(row["Home_Ring"] == 1 for row in rows), "pockets")]
        items += [(f"{entry} widest sphere from outside to the axis, radius", round(widest[entry], 1), "A") for entry in PAIRS]
        items += [("5bk4 residues lining the gap", len(lining), "residues"), ("5bk4 gap lined by", share["Lined_By"], "")]
        items += [(f"5bk4 gap lining that is {name}", share[f"{name.capitalize()}_Percent"], "percent") for name in CLASSES]
        items += [(f"5bk4 gap that is {name} in 7p5z", value, "percent") for name, value in elsewhere.items()]
        return [dict(zip(("Item", "Value", "Unit"), item)) for item in items + others]

    def measure_other(gap, own, origin, rows, lining, share):
        """MODEL: The same measurements of the 7P5Z gap, and how much of it lies in the 5BK4 gap (TERMINAL)"""
        place = {tuple(point) for point in np.round(np.argwhere(gap) + spaces[REFERENCE]["origin"]).astype(int).tolist()}
        shared = sum(tuple(point) in place for point in np.round(np.argwhere(own) + origin).astype(int).tolist())
        height = np.argwhere(own)[:, 1] + origin[1] - CENTER[1]
        held = [row for row in rows if row["Percent_Of_7P5Z_Gap"] >= 100 * MIN_SHARE]
        items = [("7p5z gap between the rings", int(own.sum()), "cubic A"),
                 ("7p5z gap that lies in the 5bk4 gap", round(100 * shared / own.sum(), 1), "percent"),
                 ("7p5z farthest the gap extends from the junction", round(float(np.abs(height).max())), "A along the axis"),
                 ("7p5z whole volume of the pockets that hold it", sum(row["Volume_A3"] for row in held), "cubic A"),
                 ("7p5z pockets the gap was divided into", len(held), "pockets"),
                 ("7p5z residues lining the gap", len(lining), "residues"), ("7p5z gap lined by", share["Lined_By"], "")]
        return items + [(f"7p5z gap lining that is {name}", share[f"{name.capitalize()}_Percent"], "percent") for name in CLASSES]

    def save(path, rows):
        """VIEW: Write one table and print it (TERMINAL)"""
        with open(path, "w", newline="") as handle:
            writer = csv.DictWriter(handle, list(rows[0]), lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)
        for row in rows:
            print(" | ".join(str(value) for value in row.values()))

    arguments = read_arguments()
    reference = read_cif_atoms(find_structure_file(arguments.structures, REFERENCE))
    spaces = {entry: sweep_entry(entry, reference) for entry in PAIRS}
    numbers = {entry: place_pockets(entry, spaces[entry]) for entry in PAIRS}
    reached = reach_from_axis(spaces[REFERENCE])
    gap, own = (trace_gap(spaces[entry], numbers[entry], CHANNEL_RADIUS) for entry in PAIRS)
    names, residues = read_names(), name_residues(reference)
    linings = np.load(arguments.states / f"{REFERENCE}.npz")["linings"]
    rows = split_by_pocket(gap, numbers[REFERENCE], names, linings)
    ranks = rank_pockets(numbers[REFERENCE], names, linings)
    twins, listed = match_rings(names, linings), []
    for row in rows:
        faced = linings[linings[:, 0] == row["Cast_Number"], 1:]
        subunit, rank, peers = ranks[row["Cast_Number"]]
        row.update({"Subunit": f"MCM{subunit}", "Rank_On_Subunit": rank, "Pockets_On_Subunit": peers,
                    "Ring_1_Match": twins.get(row["Cast_Number"], ""),
                    **describe_lining(faced, residues)})
        if row["Home_Ring"] == 2:
            listed += list_residues(REFERENCE, row["Pocket"], faced, residues)
    lining, facing = line_gap(gap, spaces[REFERENCE]), line_gap(own, spaces["7p5z"])
    called = name_residues(spaces["7p5z"]["chains"])
    widest = {entry: find_widest_sphere(spaces[entry]) for entry in PAIRS}
    elsewhere = compare_space(gap, spaces[REFERENCE]["origin"], spaces["7p5z"], numbers["7p5z"])
    beside = list_elsewhere(gap, spaces[REFERENCE]["origin"], spaces["7p5z"], numbers["7p5z"], own)
    save(arguments.out / "state_ring_gap_elsewhere.csv", beside)
    save(arguments.out / "state_ring_gap_radius.csv", test_radii())
    for entry, found in zip(PAIRS, (gap, own)):
        np.savez_compressed(arguments.states / f"{entry}_gap.npz", voxels=np.argwhere(found).astype(np.int16),
                            origin=spaces[entry]["origin"])
    save(arguments.out / "state_ring_gap_residues.csv", list_residues(REFERENCE, "gap", lining, residues) + listed
         + list_residues("7p5z", "gap", facing, called))
    save(arguments.out / "state_ring_gap.csv", list_measurements(gap, reached, spaces, widest, elsewhere, rows, lining,
                                                                 describe_lining(lining, residues),
         measure_other(gap, own, spaces["7p5z"]["origin"], beside, facing, describe_lining(facing, called))))
    save(arguments.out / "state_ring_gap_pockets.csv", rows)


if __name__ == "__main__":
    main()
