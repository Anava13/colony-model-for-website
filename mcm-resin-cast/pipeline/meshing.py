"""Shared functions for the page's 3D files. Every function is terminal.

Needs scipy, scikit-image and fast-simplification as well as numpy.
"""

import json

import fast_simplification
import numpy as np
from scipy import ndimage
from skimage.measure import marching_cubes

CENTER = np.array([139.3, 139.2, 132.3])  # axis and middle of the casting cylinder
ATOM_RADIUS = 2.5        # Angstroms, atom center to protein surface
UNIT = 0.01              # Angstroms per stored coordinate step


def surface_chain(atoms):
    """MODEL: Distance field of one chain on a 1 Angstrom grid, negated so inside is high (TERMINAL)"""
    corner = np.floor(atoms.min(axis=0)) - 6
    size = np.ceil(np.ptp(atoms, axis=0)).astype(int) + 13
    empty = np.ones(size, dtype=bool)
    empty[tuple(np.round(atoms - corner).astype(int).T)] = False
    return ndimage.gaussian_filter(-ndimage.distance_transform_edt(empty), 1.0), corner


def smooth_voxels(indices, origin):
    """MODEL: Smoothed voxels, and the level that keeps their volume (TERMINAL)"""
    corner = indices.min(axis=0) - 3
    field = np.zeros(np.ptp(indices, axis=0) + 7, dtype=np.float32)
    field[tuple((indices - corner).T)] = 1
    field = ndimage.gaussian_filter(field, 0.8)
    ranked = np.sort(field.ravel())[::-1]
    return field, corner + origin, float(ranked[len(indices) - 1:len(indices) + 1].mean())


def mesh_field(field, corner, level, triangles):
    """MODEL: Surface at one level, simplified and centered (TERMINAL)"""
    points, faces, _, _ = marching_cubes(field, level)
    faces = faces[:, ::-1]
    if len(faces) > triangles:
        points, faces = fast_simplification.simplify(
            points.astype(np.float32), faces.astype(np.int32),
            target_count=triangles)
    edges = points[faces]
    signed = np.einsum("ij,ij->i", edges[:, 0], np.cross(edges[:, 1], edges[:, 2])).sum()
    return points + corner - CENTER, faces if signed > 0 else faces[:, ::-1]


def pack_scene(parts, closed=None, origin=None):
    """MODEL: JSON header, then positions, indices and, if given, the closed-space map (TERMINAL)"""
    header, points, faces = {"unit": UNIT, "parts": []}, [], []
    for info, (xyz, triangles) in parts:
        header["parts"].append({**info, "points": len(xyz), "triangles": len(triangles)})
        points.append(np.round(xyz / UNIT).astype("<i2"))
        faces.append(triangles.astype("<u2"))
    cells = b""
    if closed is not None:
        header["closed"] = {"shape": list(closed.shape), "step": 2,
                            "origin": [round(float(v), 3) for v in origin + 0.5 - CENTER]}
        cells = closed.transpose(2, 1, 0).tobytes()
    text = json.dumps(header, separators=(",", ":")).encode()
    text += b" " * (-(4 + len(text)) % 4)
    return b"".join([np.array([len(text)], "<u4").tobytes(), text,
                     np.vstack(points).tobytes(), np.vstack(faces).tobytes(), cells])
