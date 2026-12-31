"""How much of an Mcm ring's surface lies in a pocket, and how much lies on an open face.

    python measure_coverage.py --states ../data/states --surfaces ../data/sc --structures <folder>
        --out ../results/states

Every partner with a structure touches at least one pocket, which only narrows where a partner can
sit if pockets cover a small part of the surface. This measures that share. The molecular surface
of the Mcm atoms is built in sc_surfaces.py; each of its points is given the piece of space that
lies just outside it, one Angstrom along its outward normal, and counted by the area it stands for:

    pocket       space kept as one of the cast's pockets
    small piece  resin under the cast's 100 cubic Angstrom floor, dropped from the pockets
    channel      the central channel, left out of the cast on purpose
    open face    beyond where a 15 A sphere stops, so no resin was cast against it
    enclosed     none of these: interior cavities and gaps a water molecule cannot enter

Writes state_surface_coverage.csv. Needs scipy as well as numpy.
"""

import argparse
import csv
from pathlib import Path

import numpy as np
from scipy import ndimage

from cast_states import (ATOM_SIZE, CHANNEL_RADIUS, MIN_VOLUME, REFERENCE, ROLLING_RADIUS, WATER_RADIUS,
                         cast_resin, collect_mcm)
from shared import CENTER, find_structure_file, fit_rigid, pair_ring_atoms, read_cif_atoms

OFFSET = 1.0             # Angstroms along the outward normal, where the surface point is sampled
CLASSES = ("pocket", "small piece", "channel", "open face", "enclosed")


def reach_from_corner(free):
    """MODEL: The part of a free space that connects to the corner of the grid (TERMINAL)"""
    labels, _ = ndimage.label(free)
    return labels == labels[0, 0, 0]


def sweep(centers, radius):
    """MODEL: The space a sphere covers when its centre may stand at each marked voxel (TERMINAL)"""
    return ndimage.distance_transform_edt(~centers) <= radius


def label_surface(points, normals, masks, origin):
    """MODEL: One class per surface point, read from the space just outside it (TERMINAL)"""
    index = np.round(points + OFFSET * normals - origin).astype(int)
    shape = np.array(next(iter(masks.values())).shape)
    inside = ((index >= 0) & (index < shape)).all(axis=1)
    found = np.full(len(points), len(CLASSES) - 1, dtype=np.int8)
    place = tuple(index[inside].T)
    for number, name in reversed(list(enumerate(CLASSES[:-1]))):
        hit = masks[name][place]
        found[np.flatnonzero(inside)[hit]] = number
    return found


def main():
    """CONTROLLER: Recast the ring, mark each piece of space, label the surface, save the shares"""

    def read_arguments():
        """MODEL: Parse the command line (TERMINAL)"""
        parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
        for name in ("--states", "--surfaces", "--structures", "--out"):
            parser.add_argument(name, type=Path, required=True)
        parser.add_argument("--entries", default="3jc5,7p5z,5bk4")
        return parser.parse_args()

    def place_entry(folder, entry, reference):
        """MODEL: Mcm atoms of one structure in the frame of 5BK4 (TERMINAL)"""
        chains = read_cif_atoms(find_structure_file(folder, entry))
        atoms, _ = collect_mcm(chains, *fit_rigid(*pair_ring_atoms(chains, reference)))
        return atoms

    def mark_space(atoms, pockets, origin, shape):
        """SUB-CONTROLLER: One mask per class of space, on the surface's own grid"""

        def put(voxels, cast_origin):
            """MODEL: A set of cast voxels placed on the surface grid (TERMINAL)"""
            mask = np.zeros(shape, dtype=bool)
            index = np.round(voxels + cast_origin - origin).astype(int)
            keep = ((index >= 0) & (index < np.array(shape))).all(axis=1)
            mask[tuple(index[keep].T)] = True
            return mask

        def recast():
            """MODEL: The whole resin, the open space beyond it and the channel (TERMINAL)"""
            resin, distance, cast_origin = cast_resin(atoms)
            outside = sweep(reach_from_corner(distance >= ATOM_SIZE + ROLLING_RADIUS), ROLLING_RADIUS)
            labels, _ = ndimage.label((distance >= ATOM_SIZE + CHANNEL_RADIUS) & ~outside)
            x, z = (np.arange(labels.shape[i]) + cast_origin[i] - CENTER[i] for i in (0, 2))
            core = (x[:, None] ** 2 + z[None, :] ** 2 < 25)[:, None, :] & (labels > 0)
            channel = sweep(np.isin(labels, np.unique(labels[core])) & (labels > 0), CHANNEL_RADIUS)
            watered = sweep(reach_from_corner(distance >= ATOM_SIZE + WATER_RADIUS), WATER_RADIUS)
            return resin, outside & watered, channel & watered, cast_origin

        resin, outside, channel, cast_origin = recast()
        kept = put(pockets, 0)
        return {"pocket": kept, "small piece": put(np.argwhere(resin), cast_origin) & ~kept,
                "channel": put(np.argwhere(channel), cast_origin),
                "open face": put(np.argwhere(outside), cast_origin)}

    def save(path, rows):
        """VIEW: Write the table and print it (TERMINAL)"""
        with open(path, "w", newline="") as handle:
            writer = csv.DictWriter(handle, list(rows[0]), lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)
        for row in rows:
            print(" ".join(f"{key} {value}" for key, value in row.items()))

    arguments = read_arguments()
    reference = read_cif_atoms(find_structure_file(arguments.structures, REFERENCE))
    rows = []
    for entry in arguments.entries.split(","):
        surface = np.load(arguments.surfaces / f"{entry}_mcm.npz")
        points, normals, areas = surface["points"], surface["normals"], surface["areas"]
        origin = np.floor(points.min(axis=0)) - 4
        shape = tuple(int(n) for n in np.ceil(points.max(axis=0) + 4 - origin) + 1)
        cast = np.load(arguments.states / f"{entry}.npz")
        pockets = cast["voxels"][:, 1:].astype(float) + cast["origin"]
        found = label_surface(points, normals, mark_space(place_entry(arguments.structures, entry, reference),
                                                          pockets, origin, shape), origin)
        total = areas.sum()
        total = float(total)
        row = {"Entry": entry.upper(), "Surface_A2": round(total),
               "Pockets": int(cast["voxels"][:, 0].max()), "Pocket_Floor_A3": MIN_VOLUME}
        for number, name in enumerate(CLASSES):
            row[name.replace(" ", "_").title() + "_Percent"] = round(100 * float(areas[found == number].sum()) / total, 1)
        rows.append(row)
    save(arguments.out / "state_surface_coverage.csv", rows)


if __name__ == "__main__":
    main()
