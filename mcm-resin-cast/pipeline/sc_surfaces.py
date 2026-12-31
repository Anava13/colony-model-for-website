"""Molecular surfaces of the Mcm rings and of each placed partner, as points with normals.

    python sc_surfaces.py --structures <folder> --out ../data/sc

Shape complementarity is measured on surfaces, and every later step reuses these, so they are built
once and stored. The surface is the boundary of the molecular solid: what a 1.7 A probe cannot
enter, on a 0.5 A grid, triangulated. Each point carries its outward normal, the area it stands
for, and a local mean curvature, which is negative where the surface bulges out and positive where
it dents in. Curvature is kept because a protein is convex and a pocket is concave, so a match
between the two can come from that alone and has to be controlled for.

Everything is placed in the frame of ring 1 of 5BK4 by the same fit the casts use.
Writes <entry>_mcm.npz and <entry>_<partner>.npz. Needs scipy and scikit-image as well as numpy.
"""

import argparse
from pathlib import Path

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

from cast_states import ATOM_SIZE, REFERENCE, collect_mcm
from match_states import PARTNERS
from shared import find_structure_file, fit_rigid, pair_ring_atoms, read_cif_atoms

PROBE = 1.7              # Angstroms, the probe that rolls over the atoms
SPACING = 0.5            # Angstroms, the grid the surface is triangulated on
MARGIN = 6.0             # Angstroms of empty grid around the atoms
CURVE_REACH = 6.0        # Angstroms, the neighbourhood a point's curvature is measured over


def molecular_field(atoms, origin, shape, spacing=SPACING):
    """MODEL: Signed distance to the molecular surface, positive inside the solid (TERMINAL)

    The solid is what a probe of radius PROBE cannot enter: every voxel further than PROBE from any
    place the probe's centre can sit. Interior cavities keep their surfaces, as Connolly's does.
    """
    free = np.ones(shape, dtype=bool)
    index = np.round((atoms - origin) / spacing).astype(int)
    keep = ((index >= 0) & (index < np.array(shape))).all(axis=1)
    free[tuple(index[keep].T)] = False
    centres = ndimage.distance_transform_edt(free, sampling=spacing) >= ATOM_SIZE + PROBE
    del free
    return (ndimage.distance_transform_edt(~centres, sampling=spacing) - PROBE).astype(np.float32)


def grid_for(points, spacing=SPACING, margin=MARGIN):
    """MODEL: Origin and shape of a grid holding the points with a margin (TERMINAL)"""
    origin = np.floor(points.min(axis=0) - margin)
    shape = np.ceil((points.max(axis=0) + margin - origin) / spacing).astype(int) + 1
    return origin, tuple(int(n) for n in shape)


def surface_points(field, origin, spacing=SPACING):
    """MODEL: Surface points with outward normals and the area each stands for (TERMINAL)"""
    vertices, faces, _, _ = marching_cubes(field, level=0.0, spacing=(spacing,) * 3)
    index = (vertices / spacing).T
    normals = -np.stack([ndimage.map_coordinates(part, index, order=1)
                         for part in np.gradient(field, spacing)], axis=1)
    length = np.linalg.norm(normals, axis=1, keepdims=True)
    normals = np.divide(normals, length, out=np.zeros_like(normals), where=length > 0)
    corners = vertices[faces]
    area = 0.5 * np.linalg.norm(np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0]), axis=1)
    shares = np.bincount(faces.ravel(), weights=np.repeat(area / 3, 3), minlength=len(vertices))
    return (vertices + origin).astype(np.float32), normals.astype(np.float32), shares.astype(np.float32)


def local_curvature(points, normals, reach=CURVE_REACH):
    """MODEL: Mean curvature per point: positive where the surface dents in, negative where it bulges (TERMINAL)

    For neighbours q of a point p with outward normal n, the sign of n . (q - p) says which way the
    surface turns. Dividing by the squared distance and averaging gives a curvature in 1/Angstroms.
    """
    tree = cKDTree(points)
    curvature = np.zeros(len(points), dtype=np.float32)
    for start in range(0, len(points), 20000):
        block = slice(start, min(start + 20000, len(points)))
        found = tree.query_ball_point(points[block], reach, workers=4)
        for offset, neighbours in enumerate(found):
            index = np.asarray(neighbours, dtype=int)
            here = start + offset
            index = index[index != here]
            if len(index) < 4:
                continue
            spread = points[index] - points[here]
            squared = (spread ** 2).sum(axis=1)
            curvature[here] = 2 * np.mean((spread @ normals[here]) / squared)
    return curvature


def build_surface(atoms):
    """SUB-CONTROLLER: One molecule's surface, in blocks small enough to hold in memory"""
    origin, shape = grid_for(atoms)
    field = molecular_field(atoms, origin, shape)
    points, normals, areas = surface_points(field, origin)
    del field
    return {"points": points, "normals": normals, "areas": areas,
            "curvature": local_curvature(points, normals)}


def main():
    """CONTROLLER: Read every structure, build each surface, save one file per molecule"""

    def read_arguments():
        """MODEL: Parse the command line (TERMINAL)"""
        parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
        parser.add_argument("--structures", type=Path, required=True)
        parser.add_argument("--out", type=Path, required=True)
        return parser.parse_args()

    def place_entry(folder, entry, reference):
        """MODEL: Mcm atoms and every chain of one structure, in the frame of 5BK4 (TERMINAL)"""
        chains = read_cif_atoms(find_structure_file(folder, entry))
        rotation, translation = fit_rigid(*pair_ring_atoms(chains, reference))
        atoms, _ = collect_mcm(chains, rotation, translation)
        return atoms, {name: chain["xyz"] @ rotation.T + translation for name, chain in chains.items()}

    def save(folder, name, surface, atoms):
        """VIEW: Write one surface and report its size (TERMINAL)"""
        folder.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(folder / f"{name}.npz", atoms=atoms.astype(np.float32), **surface)
        print(f"{name}: {len(atoms)} atoms, {len(surface['points'])} surface points, "
              f"{surface['areas'].sum():.0f} A2, {len(surface['points']) / surface['areas'].sum():.1f} per A2")

    arguments = read_arguments()
    reference = read_cif_atoms(find_structure_file(arguments.structures, REFERENCE))
    for entry in sorted({source for source, _ in PARTNERS.values()}):
        atoms, chains = place_entry(arguments.structures, entry, reference)
        save(arguments.out, f"{entry}_mcm", build_surface(atoms), atoms)
        for partner, (source, chain) in PARTNERS.items():
            if source == entry:
                save(arguments.out, f"{entry}_{partner}", build_surface(chains[chain]), chains[chain])


if __name__ == "__main__":
    main()
