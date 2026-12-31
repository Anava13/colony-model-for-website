"""Measure the side channel of the MCM ring, the space between its two tiers, as one feature.

    python measure_side_channel.py --states ../data/states --results ../results/states
        --structures <folder> --out ../results/states

Each ring has two tiers: the N-terminal domains, which join the two hexamers, and the C-terminal motor
domains. The cast divides the space between the tiers where it narrows, so it returns that space as many
pockets. This script puts it back together, by one rule in every structure:

    tiers      each subunit is cut once along its chain, where the cut best separates its C-alpha atoms
               into a low group and a high group along the ring's axis. The cuts come from 5BK4
    channel    the pocket space that a 5 A sphere covers, the sphere that measured the gap between the
               rings, and that lies within 10 A, one sphere's width, of protein atoms of both tiers

The 10 A is a choice and the volume follows it, so state_side_channel_radius.csv repeats the measurement
with other spheres and other reaches. For each structure the script also finds the widest sphere that
travels from outside to the central channel between the tiers, over the whole ring and between each pair of
neighboring subunits, with DNA and partners left out.

Writes state_side_channel.csv (measurements), state_side_channel_tiers.csv (the cuts),
state_side_channel_pockets.csv (the pockets on ring 1 that hold at least 1% of the channel),
state_side_channel_residues.csv (its lining on ring 1), state_side_channel_openings.csv,
state_side_channel_missing.csv (residues the models lack where a chain crosses between the tiers) and
state_side_channel_radius.csv, and saves <entry>_channel.npz beside the casts for build_channel.py.
Needs scipy and scikit-image as well as numpy.
"""

import argparse
import csv
from pathlib import Path

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from skimage.graph import route_through_array

from cast_states import ATOM_SIZE, CHANNEL_RADIUS, LINING_DISTANCE, MIN_VOXELS, REFERENCE, collect_mcm, sweep_spaces
from line_pockets import CLASSES
from shared import CENTER, RING_CHAINS, find_structure_file, fit_rigid, pair_ring_atoms, read_cif_atoms

RINGS = {"5bk4": (1, 2), "7p5z": (1, 2), "3jc5": (1,)}
REACH = 10.0                          # Angstroms from atoms of both tiers
RADII = (4.0, 4.5, 4.8, 5.0, 5.2, 5.5, 6.0)
REACHES = (8.0, 10.0, 12.0)
SLAB = 25.0                           # Angstroms either side of the middle of the tiers, searched for ways to the central channel
BORE = 12.0                           # Angstroms from the axis, inside the central channel that holds the DNA
OUTER = 80.0                          # Angstroms from the axis, outside every ring
WIDEST = 12.0                         # Angstroms, upper limit of that search
STEPS = 10                            # halvings of it, to 0.012 A
ARC = 5                               # degrees, the step in which the way round the ring is counted
MIN_SHARE = 0.01                      # share of the channel a pocket must hold to be listed
CROSSING = 15                         # residues either side of a cut in which a missing stretch counts as beside it
SHORTEST = 60                         # residues a tier must keep on either side of a cut


def main():
    """CONTROLLER: Find the channel in each structure, measure it, split it by pocket, save the tables"""

    def read_arguments():
        """MODEL: Parse the command line (TERMINAL)"""
        parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
        for name in ("--states", "--results", "--structures", "--out"):
            parser.add_argument(name, type=Path, required=True)
        return parser.parse_args()

    def cut_tiers(chains):
        """MODEL: The first residue of each subunit's motor tier, from the heights of its C-alpha atoms (TERMINAL)"""
        cuts = {}
        for subunit in RING_CHAINS:
            numbers = sorted(chains[subunit]["ca"])
            height = np.array([chains[subunit]["ca"][number][0][1] for number in numbers])
            spread = [height[:i].var() * i + height[i:].var() * (len(height) - i)
                      for i in range(SHORTEST, len(height) - SHORTEST)]
            cuts[int(subunit)] = numbers[SHORTEST + int(np.argmin(spread))]
        return cuts

    def sweep_entry(entry):
        """MODEL: Atoms, spaces and pocket numbers of one structure, in the frame of 5BK4 (TERMINAL)"""
        chains = read_cif_atoms(find_structure_file(arguments.structures, entry))
        atoms, owners = collect_mcm(chains, *fit_rigid(*pair_ring_atoms(chains, reference)))
        _, outside, _, distance, origin = sweep_spaces(atoms)
        cast, numbers = np.load(arguments.states / f"{entry}.npz"), np.zeros(distance.shape, dtype=np.int16)
        numbers[tuple(np.round(cast["voxels"][:, 1:] + cast["origin"] - origin).astype(int).T)] = cast["voxels"][:, 0]
        upper = owners[:, 2] >= np.array([cuts[subunit] for subunit in range(2, 8)])[owners[:, 1] - 2]
        names = {(int(chain), number): alpha[1] for chain in RING_CHAINS for number, alpha in chains[chain]["ca"].items()}
        return {"atoms": atoms, "owners": owners, "motor": upper, "outside": outside, "distance": distance,
                "origin": origin, "numbers": numbers, "names": names}

    def reach_tiers(space, ring):
        """MODEL: The pocket voxels of a structure and how far each is from the farther of one ring's tiers (TERMINAL)"""
        voxels, mine = np.argwhere(space["numbers"] > 0), space["owners"][:, 0] == ring
        far = [cKDTree(space["atoms"][mine & (space["motor"] == side)]).query(
            voxels + space["origin"], distance_upper_bound=max(REACHES) + 1, workers=4)[0] for side in (False, True)]
        return voxels, np.maximum(*far)

    def cover(space, radius):
        """MODEL: The space one sphere covers inside the outer limit of the resin (TERMINAL)"""
        return ndimage.distance_transform_edt(~((space["distance"] >= ATOM_SIZE + radius) & ~space["outside"])) <= radius

    def measure_shape(space, voxels):
        """MODEL: Volume, extent and the way round the ring, for the channel and its largest unbroken piece (TERMINAL)"""
        grid = np.zeros(space["numbers"].shape, dtype=bool)
        grid[tuple(voxels.T)] = True
        pieces, _ = ndimage.label(grid, structure=np.ones((3, 3, 3)))
        piece = pieces[tuple(voxels.T)]
        largest = piece == np.bincount(piece).argmax()
        place = voxels + space["origin"] - CENTER
        turn = (np.degrees(np.arctan2(place[:, 2], place[:, 0])) % 360 // ARC).astype(int)
        return {"volume": len(voxels), "arc": ARC * len(np.unique(turn)), "largest": int(largest.sum()),
                "largest_arc": ARC * len(np.unique(turn[largest])), "low": round(float(np.abs(place[:, 1]).min())),
                "high": round(float(np.abs(place[:, 1]).max()))}

    def find_openings(entry, space, ring):
        """MODEL: The widest sphere from outside to the central channel between the tiers, whole ring and per pair (TERMINAL)"""
        x, y, z = (np.arange(space["distance"].shape[i]) + space["origin"][i] - CENTER[i] for i in range(3))
        mine = space["owners"][:, 0] == ring
        place = space["atoms"] - CENTER
        middle = np.mean([place[mine & (space["motor"] == side), 1].mean() for side in (False, True)])
        kept = np.abs(y - middle) < SLAB
        slab, height = space["distance"][:, kept], y[kept]
        radius = np.hypot(x[:, None], z[None, :])[:, None, :]
        turn = (np.degrees(np.arctan2(z[None, :], x[:, None])) % 360)[:, None, :]
        core, far = (np.broadcast_to(where, slab.shape) for where in (radius < BORE, radius > OUTER))
        trees = [cKDTree(place[mine & (space["motor"] == side)]) for side in (False, True)]
        angle = {}
        for subunit in range(2, 8):
            center = place[mine & (space["owners"][:, 1] == subunit)].mean(axis=0)
            angle[subunit] = float(np.degrees(np.arctan2(center[2], center[0])) % 360)
        order = sorted(angle, key=angle.get)
        sectors = [("whole ring", np.ones(slab.shape, dtype=bool))]
        for one, other in zip(order, order[1:] + order[:1]):
            span = (angle[other] - angle[one]) % 360
            sectors.append((f"MCM{min(one, other)} and MCM{max(one, other)}",
                            np.broadcast_to(((turn - angle[one]) % 360 <= span) | (radius < BORE), slab.shape)))
        rows = []
        for name, sector in sectors:
            low, high = 0.0, WIDEST
            for _ in range(STEPS):
                size = (low + high) / 2
                labels, _ = ndimage.label((slab >= ATOM_SIZE + size) & sector)
                inside, edge = (np.unique(labels[where & (labels > 0)]) for where in (core, far))
                low, high = (size, high) if np.isin(inside, edge).any() else (low, size)
            open_space = (slab >= ATOM_SIZE + low) & sector
            labels, _ = ndimage.label(open_space)
            joined = np.intersect1d(labels[core & open_space], labels[far & open_space])[0]
            start, end = (np.argwhere(where & (labels == joined))[0] for where in (core, far))
            path = np.array(route_through_array(np.where(labels == joined, 1 / np.maximum(slab - ATOM_SIZE - low + 0.05, 0.05), -1.0), start, end, fully_connected=False)[0])
            throat = path[slab[tuple(path.T)].argmin()]
            point = np.array([x[throat[0]], height[throat[1]], z[throat[2]]])
            near = [float(tree.query(point)[0]) for tree in trees]
            rows.append({"State": entry, "Ring": ring, "Between": name, "Widest_Sphere_Radius_A": round(low, 1),
                         "Narrowest_Point_From_Axis_A": round(float(np.hypot(point[0], point[2]))),
                         "Narrowest_Point_Height_A": round(float(point[1])),
                         "To_N_Tier_A": round(near[0], 1), "To_Motor_Tier_A": round(near[1], 1)})
        return rows

    def split_by_pocket(entry, space, voxels, called):
        """MODEL: One row per pocket that holds part of the channel on ring 1, largest share first (TERMINAL)"""
        whole = np.bincount(space["numbers"].ravel())
        inside = np.bincount(space["numbers"][tuple(voxels.T)], minlength=len(whole))
        return [{"State": entry, "Pocket": called[entry, number][0], "Home_Ring": called[entry, number][1],
                 "Cast_Number": int(number), "Volume_A3": int(whole[number]), "Channel_Volume_A3": int(inside[number]),
                 "Percent_Of_Channel": round(100 * inside[number] / len(voxels), 1),
                 "Percent_Of_Pocket": round(100 * inside[number] / whole[number], 1)}
                for number in np.argsort(-inside, kind="stable") if inside[number] >= MIN_SHARE * len(voxels)]

    def line_channel(entry, space, voxels):
        """MODEL: Residues of ring 1 lining the channel, the one facing most of it first (TERMINAL)"""
        residues, index = np.unique(space["owners"], axis=0, return_inverse=True)
        faces = np.zeros(len(residues), dtype=int)
        for found in cKDTree(space["atoms"]).query_ball_point(voxels + space["origin"], LINING_DISTANCE, workers=4):
            faces[np.unique(index.ravel()[found])] += 1
        return [{"State": entry, "Residue_Subunit": f"MCM{subunit}", "Residue_Number": int(number),
                 "Residue": space["names"][int(subunit), int(number)],
                 "Tier": "motor" if number >= cuts[int(subunit)] else "N-terminal", "Voxels_Faced": int(count)}
                for (ring, subunit, number), count in sorted(zip(residues.tolist(), faces), key=lambda row: -row[1])
                if ring == 1 and count >= MIN_VOXELS]

    def describe(entry, shapes, openings, pockets, lining):
        """MODEL: The measurements of one structure as item, value and unit (TERMINAL)"""
        total, items = sum(row["Voxels_Faced"] for row in lining), []
        for ring, shape in shapes.items():
            whole = next(row for row in openings if row["Ring"] == ring and row["Between"] == "whole ring")
            pair = max((row for row in openings if row["Ring"] == ring and row["Between"] != "whole ring"),
                       key=lambda row: row["Widest_Sphere_Radius_A"])
            items += [(f"{entry} ring {ring} side channel", shape["volume"], "cubic A"),
                      (f"{entry} ring {ring} way round the ring it covers", shape["arc"], "degrees"),
                      (f"{entry} ring {ring} largest unbroken piece", shape["largest"], "cubic A"),
                      (f"{entry} ring {ring} way round the ring that piece covers", shape["largest_arc"], "degrees"),
                      (f"{entry} ring {ring} nearest it comes to the junction", shape["low"], "A along the axis"),
                      (f"{entry} ring {ring} farthest it lies from the junction", shape["high"], "A along the axis"),
                      (f"{entry} ring {ring} widest sphere from outside to the central channel, radius", whole["Widest_Sphere_Radius_A"], "A"),
                      (f"{entry} ring {ring} that sphere passes between", pair["Between"], "")]
        items += [(f"{entry} pockets the channel was divided into", len(pockets), "pockets"),
                  (f"{entry} whole volume of those pockets", sum(row["Volume_A3"] for row in pockets), "cubic A"),
                  (f"{entry} residues lining the channel", len(lining), "residues"),
                  (f"{entry} lining on the motor tier", round(100 * sum(row["Voxels_Faced"] for row in lining if row["Tier"] == "motor") / total, 1), "percent")]
        items += [(f"{entry} channel lined by MCM{subunit}", round(100 * sum(row["Voxels_Faced"] for row in lining if row["Residue_Subunit"] == f"MCM{subunit}") / total, 1), "percent") for subunit in range(2, 8)]
        items += [(f"{entry} channel lining that is {name}", round(100 * sum(row["Voxels_Faced"] for row in lining if row["Residue"] in members) / total, 1), "percent") for name, members in CLASSES.items()]
        return [dict(zip(("Item", "Value", "Unit"), item)) for item in items]

    def test_choices(entry, space, tested):
        """SUB-CONTROLLER: The channel of ring 1 as measured by each sphere and each reach"""
        voxels, far = tested
        rows = []
        for radius in RADII:
            covered = cover(space, radius)[tuple(voxels.T)]
            for reach in REACHES if radius == CHANNEL_RADIUS else (REACH,):
                rows.append(describe_choice(entry, radius, reach, space, voxels[covered & (far <= reach)],
                                            measure_shape(space, voxels[covered & (far <= reach)])))
        return rows

    def describe_choice(entry, radius, reach, space, chosen, shape):
        """MODEL: One row of the sensitivity table (TERMINAL)"""
        held = np.bincount(space["numbers"][tuple(chosen.T)])
        return {"State": entry, "Sphere_Radius_A": radius, "Reach_A": reach, "Channel_A3": shape["volume"], "Way_Round_Degrees": shape["arc"],
                "Largest_Piece_Degrees": shape["largest_arc"], "Pockets": int((held >= MIN_SHARE * len(chosen)).sum())}

    def list_missing(entry, space):
        """MODEL: Stretches of ring 1 that a model lacks beside the cut between its tiers (TERMINAL)"""
        rows = []
        for subunit, cut in cuts.items():
            numbers = sorted(number for owner, number in space["names"] if owner == subunit)
            rows += [{"State": entry, "Subunit": f"MCM{subunit}", "First_Missing": before + 1, "Last_Missing": after - 1,
                      "Residues": after - before - 1} for before, after in zip(numbers, numbers[1:])
                     if after - before > 1 and before < cut + CROSSING and after > cut - CROSSING]
        return rows

    def read_names():
        """MODEL: The persistent name and home ring of each pocket, by structure and number in the cast (TERMINAL)"""
        with open(arguments.results / "state_pockets.csv", newline="") as handle:
            return {(row["State"][:4], int(row["Cast_Number"])): (row["Pocket"], 2 if row["State"].endswith("-2") else 1)
                    for row in csv.DictReader(handle)}

    def save(name, rows):
        """VIEW: Write one table and print it (TERMINAL)"""
        with open(arguments.out / name, "w", newline="") as handle:
            writer = csv.DictWriter(handle, list(rows[0]), lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)
        print(name)
        for row in rows[:90]:
            print("  " + " | ".join(str(value) for value in row.values()))

    arguments = read_arguments()
    reference = read_cif_atoms(find_structure_file(arguments.structures, REFERENCE))
    cuts, called = cut_tiers(reference), read_names()
    tables = {name: [] for name in ("", "_pockets", "_residues", "_openings", "_missing", "_radius")}
    for entry, rings in RINGS.items():
        space = sweep_entry(entry)
        covered, shapes, held, openings = cover(space, CHANNEL_RADIUS), {}, {}, []
        for ring in rings:
            voxels, far = tested = reach_tiers(space, ring)
            held[ring] = voxels[covered[tuple(voxels.T)] & (far <= REACH)]
            shapes[ring] = measure_shape(space, held[ring])
            openings += find_openings(entry, space, ring)
            if ring == 1:
                tables["_radius"] += test_choices(entry, space, tested)
        pockets, lining = split_by_pocket(entry, space, held[1], called), line_channel(entry, space, held[1])
        tables[""] += describe(entry, shapes, openings, pockets, lining)
        tables["_missing"] += list_missing(entry, space)
        for name, rows in (("_pockets", pockets), ("_residues", lining), ("_openings", openings)):
            tables[name] += rows
        np.savez_compressed(arguments.states / f"{entry}_channel.npz", origin=space["origin"],
                            **{f"ring{ring}": found.astype(np.int16) for ring, found in held.items()})
    save("state_side_channel_tiers.csv", [{"Subunit": f"MCM{subunit}", "First_Residue_Of_Motor_Tier": cut} for subunit, cut in cuts.items()])
    for name, rows in tables.items():
        save(f"state_side_channel{name}.csv", rows)


if __name__ == "__main__":
    main()
