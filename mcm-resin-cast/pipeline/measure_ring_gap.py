"""Measure the gap between the two rings of the MCM double hexamer as one feature.

    python measure_ring_gap.py --states ../data/states --results ../results/states
        --structures <folder> --out ../results/states

The cast divides space where it narrows, so it returns the gap as several pockets. This script puts
the gap back together. It is the largest connected piece of the 5BK4 pocket space that the 5 A channel
sphere reaches from the ring's axis; the few smaller pieces lie at the far ends of the bore. For each structure of the pair it also finds the
widest sphere that travels from outside to the axis between the rings, with DNA and partners left out.

Writes two tables. state_ring_gap.csv holds the measurements of the gap. state_ring_gap_pockets.csv
holds the pockets it was divided into, with the share of the gap in each and the subunits that line it.
Needs scipy as well as numpy.
"""

import argparse
import csv
from pathlib import Path

import numpy as np
from scipy import ndimage

from cast_states import (ATOM_SIZE, AXIS_REACH, CHANNEL_RADIUS, REFERENCE, collect_mcm, sweep_spaces)
from shared import CENTER, find_structure_file, fit_rigid, pair_ring_atoms, read_cif_atoms

PAIRS = ("5bk4", "7p5z")  # the structures with two rings
SLAB = 35.0               # Angstroms either side of the junction; shuts the two open ends of the bore
WIDEST = 15.0             # Angstroms, upper limit of the search for the passage
STEPS = 10                # halvings of that search, to 0.015 A
MIN_SHARE = 0.01          # share of the gap a pocket must hold to be listed


def main():
    """CONTROLLER: Find the gap, measure it, split it by pocket, save both tables"""

    def read_arguments():
        """MODEL: Parse the command line (TERMINAL)"""
        parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
        for name in ("--states", "--results", "--structures", "--out"):
            parser.add_argument(name, type=Path, required=True)
        return parser.parse_args()

    def sweep_entry(entry, reference):
        """MODEL: The spaces of one structure, in the frame of 5BK4 (TERMINAL)"""
        chains = read_cif_atoms(find_structure_file(arguments.structures, entry))
        atoms, _ = collect_mcm(chains, *fit_rigid(*pair_ring_atoms(chains, reference)))
        _, outside, channel, distance, origin = sweep_spaces(atoms)
        return {"outside": outside, "channel": channel, "distance": distance, "origin": origin}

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

    def keep_largest_piece(found):
        """MODEL: The largest connected piece of a space (TERMINAL)"""
        labels, _ = ndimage.label(found, structure=np.ones((3, 3, 3)))
        volume = np.bincount(labels.ravel())
        volume[0] = 0
        return labels == volume.argmax()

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

    def split_by_pocket(gap, numbers):
        """MODEL: One row per pocket that holds part of the gap (TERMINAL)"""
        with open(arguments.results / "state_pockets.csv", newline="") as handle:
            names = {int(row["Cast_Number"]): row["Pocket"] for row in csv.DictReader(handle) if row["State"] == REFERENCE}
        linings = np.load(arguments.states / f"{REFERENCE}.npz")["linings"]
        volumes = np.bincount(numbers.ravel())
        inside = np.bincount(numbers[gap], minlength=len(volumes))
        rows = []
        for number in np.argsort(-volumes[1:], kind="stable") + 1:
            if inside[number] < MIN_SHARE * gap.sum():
                continue
            faced = linings[linings[:, 0] == number]
            share = {(ring, subunit): faced[(faced[:, 1] == ring) & (faced[:, 2] == subunit), -1].sum() / faced[:, -1].sum()
                     for ring in (1, 2) for subunit in range(2, 8)}
            listed = [(f"MCM{subunit} ring {ring}", value) for (ring, subunit), value in
                      sorted(share.items(), key=lambda item: -item[1]) if value >= 0.005]
            rows.append({"State": REFERENCE, "Cast_Number": number, "Pocket": names.get(number, ""),
                         "Home_Ring": 1 if number in names else 2, "Volume_A3": volumes[number],
                         "Gap_Volume_A3": inside[number], "Percent_Of_Gap": round(100 * inside[number] / gap.sum(), 1),
                         "Rank_On_Ring_1": sorted((volumes[n] for n in names), reverse=True).index(volumes[number]) + 1
                         if number in names else "", "Lining_Residues": len(faced),
                         "Lined_By": "; ".join(f"{name} {100 * value:.0f}%" for name, value in listed)})
        return rows

    def list_measurements(gap, reached, spaces, widest, elsewhere, rows):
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
        items += [(f"5bk4 gap that is {name} in 7p5z", value, "percent") for name, value in elsewhere.items()]
        return [dict(zip(("Item", "Value", "Unit"), item)) for item in items]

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
    gap = keep_largest_piece(reached & (numbers[REFERENCE] > 0))
    rows = split_by_pocket(gap, numbers[REFERENCE])
    widest = {entry: find_widest_sphere(spaces[entry]) for entry in PAIRS}
    elsewhere = compare_space(gap, spaces[REFERENCE]["origin"], spaces["7p5z"], numbers["7p5z"])
    save(arguments.out / "state_ring_gap.csv", list_measurements(gap, reached, spaces, widest, elsewhere, rows))
    save(arguments.out / "state_ring_gap_pockets.csv", rows)


if __name__ == "__main__":
    main()
