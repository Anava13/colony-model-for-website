"""Cast one Mcm2-7 structure in resin and divide the resin into pockets.

    python cast_states.py --entry 3jc5 --structures <folder> --out ../data/states

Every structure is cast by one rule, so its pockets can be compared with those of another:

    boundary   the resin ends where a 15 A sphere rolled over the protein stops it, so the limit
               follows the surface of each structure, ends included, and is not a fixed cylinder
    protein    all Mcm heavy atoms, one radius of 1.7 A; DNA and partners are left out
    resin      space a 1.4 A water molecule can cover after coming in from outside
    channel    whatever a 5 A sphere can sweep from the ring's axis is divided at its narrowings, as
               the resin is; the pieces the axis runs through are the channel and are left out, and
               a piece beside them, such as the gap between two rings, stays in the resin
    pockets    the resin is divided at its narrowings (a watershed on the distance to the protein),
               not at subunit boundaries, so one ring or two makes no difference to the method

The structure is first laid on ring 1 of 5BK4 by its own ring, only to give all casts one frame.
Writes <entry>.npz: pocket voxels, the residues lining each pocket, and the fit used.
--backbone keeps only the backbone and C-beta atoms, which is all that 5XF8 contains.

Needs scipy and scikit-image as well as numpy.
"""

import argparse
from pathlib import Path

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from skimage.morphology import reconstruction
from skimage.segmentation import watershed

from shared import (CENTER, RING_CHAINS, SECOND_RING_CHAINS, find_structure_file, fit_rigid, pair_ring_atoms,
                    read_cif_atoms)

REFERENCE = "5bk4"
ATOM_SIZE = 1.7          # Angstroms, one radius for every atom
WATER_RADIUS = 1.4       # Angstroms
ROLLING_RADIUS = 15.0    # Angstroms, the sphere that sets the outer limit of the resin
CHANNEL_RADIUS = 5.0     # Angstroms, the sphere that finds the central channel
AXIS_REACH = 5.0         # Angstroms from the axis where the channel search starts
NECK = 0.5               # Angstroms a space must widen past a neck to count as its own pocket
SMOOTHING = 1.0          # voxels, applied to the width before dividing
MIN_VOLUME = 100         # cubic Angstroms
LINING_DISTANCE = 4.5    # Angstroms, residue heavy atom to pocket voxel
MIN_VOXELS = 3           # voxels a residue must face to count as lining
BACKBONE = ("N", "CA", "C", "O", "CB")


def collect_mcm(chains, rotation, translation, backbone=False):
    """MODEL: Mcm atoms in the common frame, each with its ring, subunit and residue number (TERMINAL)"""
    rings = {chain: (1, int(subunit)) for subunit, chain in zip(RING_CHAINS, RING_CHAINS)}
    if all(chain in chains for chain in SECOND_RING_CHAINS.values()):
        rings.update({chain: (2, int(subunit)) for subunit, chain in SECOND_RING_CHAINS.items()})
    atoms, owners = [], []
    for name, (ring, subunit) in rings.items():
        chain = chains[name]
        keep = np.isin(chain["atom"], BACKBONE) if backbone else np.ones(len(chain["xyz"]), dtype=bool)
        atoms.append(chain["xyz"][keep] @ rotation.T + translation)
        number = chain["number"][keep]
        owners.append(np.column_stack([np.full(len(number), ring), np.full(len(number), subunit), number]))
    return np.vstack(atoms), np.vstack(owners)


def divide_space(space, distance):
    """MODEL: A piece number per voxel, dividing a space where it narrows (TERMINAL)"""
    weight = ndimage.gaussian_filter(space.astype(np.float32), SMOOTHING)
    width = ndimage.gaussian_filter(np.where(space, distance, 0), SMOOTHING) / np.maximum(weight, 1e-3)
    width = np.where(space, width, 0).astype(np.float32)
    lowered = reconstruction(np.clip(width - NECK, 0, None), width, method="dilation")
    seeds, _ = ndimage.label(width - lowered >= 0.999 * NECK, structure=np.ones((3, 3, 3)))
    return watershed(-width, seeds, mask=space)


def keep_axis_pieces(channel, pieces, origin):
    """MODEL: The channel without the pieces the ring's axis does not run through (TERMINAL)

    The few channel voxels that were not divided, where the rolling sphere also reaches, go with the nearest piece.
    """
    x, z = (np.arange(channel.shape[i]) + origin[i] - CENTER[i] for i in (0, 2))
    core = (x[:, None] ** 2 + z[None, :] ** 2 < AXIS_REACH ** 2)[:, None, :] & (pieces > 0)
    nearest = ndimage.distance_transform_edt(pieces == 0, return_distances=False, return_indices=True)
    return channel & np.isin(pieces[tuple(nearest)], np.unique(pieces[core]))


def sweep_spaces(atoms, rolling_radius=ROLLING_RADIUS):
    """SUB-CONTROLLER: What the water, the rolling sphere and the channel sphere can each cover"""

    def measure_distance():
        """MODEL: Distance from each voxel to the nearest atom, exact near the protein (TERMINAL)"""
        margin = rolling_radius + ATOM_SIZE + 4
        origin = np.floor(atoms.min(axis=0) - margin)
        shape = np.ceil(np.ptp(atoms, axis=0) + 2 * margin).astype(int)
        empty = np.ones(shape, dtype=bool)
        empty[tuple(np.round(atoms - origin).astype(int).T)] = False
        distance = ndimage.distance_transform_edt(empty).astype(np.float32)
        near = np.argwhere(distance < ATOM_SIZE + WATER_RADIUS + 2.5)
        distance[tuple(near.T)] = cKDTree(atoms).query(near + origin, workers=4)[0]
        return distance, origin

    def sweep_sphere(centers, radius):
        """MODEL: The space covered by a sphere whose center may stand at each marked voxel (TERMINAL)"""
        return ndimage.distance_transform_edt(~centers) <= radius

    def find_from_outside(free):
        """MODEL: The part of a free space that connects to the corner of the grid (TERMINAL)"""
        labels, _ = ndimage.label(free)
        return labels == labels[0, 0, 0]

    def find_from_axis(free, origin):
        """MODEL: The parts of a free space that come near the ring's axis (TERMINAL)"""
        labels, _ = ndimage.label(free)
        x, z = (np.arange(free.shape[i]) + origin[i] - CENTER[i] for i in (0, 2))
        core = (x[:, None] ** 2 + z[None, :] ** 2 < AXIS_REACH ** 2)[:, None, :] & (labels > 0)
        return np.isin(labels, np.unique(labels[core])) & (labels > 0)

    distance, origin = measure_distance()
    outside = sweep_sphere(find_from_outside(distance >= ATOM_SIZE + rolling_radius), rolling_radius)
    watered = sweep_sphere(find_from_outside(distance >= ATOM_SIZE + WATER_RADIUS), WATER_RADIUS)
    channel = sweep_sphere(find_from_axis((distance >= ATOM_SIZE + CHANNEL_RADIUS) & ~outside, origin),
                           CHANNEL_RADIUS)
    pieces = divide_space(channel & ~outside & (distance > ATOM_SIZE), distance)
    channel = keep_axis_pieces(channel, pieces, origin)
    return watered, outside, channel, distance, origin


def cast_resin(atoms, rolling_radius=ROLLING_RADIUS):
    """CONTROLLER: The resin, and its distance to the protein"""
    watered, outside, channel, distance, origin = sweep_spaces(atoms, rolling_radius)
    return watered & ~outside & ~channel & (distance > ATOM_SIZE), distance, origin


def main():
    """CONTROLLER: Read one structure, cast it, divide the cast, list the linings, save"""

    def load_inputs():
        """SUB-CONTROLLER: Read arguments, and place the Mcm atoms in the frame of 5BK4"""

        def read_arguments():
            """MODEL: Parse the command line (TERMINAL)"""
            parser = argparse.ArgumentParser(description=__doc__,
                                             formatter_class=argparse.RawDescriptionHelpFormatter)
            parser.add_argument("--entry", required=True)
            parser.add_argument("--structures", type=Path, required=True)
            parser.add_argument("--out", type=Path, required=True)
            parser.add_argument("--backbone", action="store_true")
            return parser.parse_args()

        arguments = read_arguments()
        chains = read_cif_atoms(find_structure_file(arguments.structures, arguments.entry))
        reference = read_cif_atoms(find_structure_file(arguments.structures, REFERENCE))
        fit = fit_rigid(*pair_ring_atoms(chains, reference))
        return arguments, fit, *collect_mcm(chains, *fit, arguments.backbone)

    def number_pockets(pieces):
        """MODEL: Pocket numbers per voxel, largest pocket first, 0 where there is none (TERMINAL)"""
        volume = np.bincount(pieces.ravel())
        volume[0] = 0
        kept = [piece for piece in np.argsort(-volume, kind="stable") if volume[piece] >= MIN_VOLUME]
        numbers = np.zeros(len(volume), dtype=np.int16)
        numbers[kept] = np.arange(1, len(kept) + 1)
        return numbers[pieces]

    def list_linings(voxels, origin, atoms, owners):
        """MODEL: Rows of pocket, ring, subunit, residue number and voxels faced (TERMINAL)"""
        residues, index = np.unique(owners, axis=0, return_inverse=True)
        index = index.ravel()
        found = cKDTree(atoms).query_ball_point(voxels[:, 1:] + origin, LINING_DISTANCE, workers=4)
        counts = np.fromiter((len(atom_list) for atom_list in found), int, len(found))
        near = index[np.concatenate([np.asarray(atom_list, int) for atom_list in found if atom_list])]
        faced = np.unique(np.repeat(np.arange(len(voxels)), counts) * len(residues) + near)
        pairs, faces = np.unique(voxels[faced // len(residues), 0].astype(int) * len(residues)
                                 + faced % len(residues), return_counts=True)
        rows = np.column_stack([pairs // len(residues), residues[pairs % len(residues)], faces])
        return rows[faces >= MIN_VOXELS]

    def save(folder, name, voxels, origin, linings, owners, fit):
        """VIEW: Write one file per structure and report what it holds (TERMINAL)"""
        folder.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(folder / f"{name}.npz", voxels=voxels.astype(np.int16), origin=origin,
                            linings=linings.astype(np.int32), modeled=np.unique(owners, axis=0).astype(np.int32),
                            rotation=fit[0], translation=fit[1])
        volume = np.bincount(voxels[:, 0])[1:]
        print(f"{name}: {len(volume)} pockets, {volume.sum()} cubic A, median {np.median(volume):.0f}, "
              f"largest {volume.max()}")

    arguments, fit, atoms, owners = load_inputs()
    resin, distance, origin = cast_resin(atoms)
    labels = number_pockets(divide_space(resin, distance))
    place = np.argwhere(labels > 0)
    voxels = np.column_stack([labels[tuple(place.T)], place])
    save(arguments.out, arguments.entry.lower() + ("_backbone" if arguments.backbone else ""), voxels, origin,
         list_linings(voxels, origin, atoms, owners), owners, fit)


if __name__ == "__main__":
    main()
