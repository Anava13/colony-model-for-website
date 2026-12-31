"""Carry each pocket's lining into another structure and measure the resin facing the same residues there.

Where one pocket ends and the next begins moves easily, even between 5BK4 and 7P5Z, which are one
state solved twice. This measure avoids that edge: it asks how much resin the same residues face in
the other structure, wherever that resin was divided. Used by match_states.py. Needs scipy.
"""

import numpy as np
from scipy.spatial import cKDTree

LINING_DISTANCE = 4.5    # Angstroms, residue heavy atom to resin voxel
FACING_SHARE = 0.6       # share of the residues a voxel faces that must belong to the lining
MIN_SPACE = 200          # cubic Angstroms facing the lining at home, below which a ratio means little
MIN_MODELED = 0.5        # share of the lining that the other structure must model
ERROR_PERCENTILE = 95    # of the change between 5BK4 and 7P5Z
CLOSED = ("7p5z", "7p5z-2")
CODES = 1_000_000


def carry_linings(casts, structures, routes):
    """CONTROLLER: Ratios for every route (from, to), and the pockets that change by more than the error"""

    def code_residues(ring, subunit, number):
        """MODEL: One integer per residue (TERMINAL)"""
        return (ring * 10 + subunit) * 10_000 + number

    def list_faced(entry):
        """MODEL: The residues each resin voxel faces, as flat arrays (TERMINAL)"""
        owned = {key: chain for key, chain in structures[entry].items() if isinstance(key, tuple)}
        atoms = np.vstack([chain["xyz"] for chain in owned.values()])
        owner = np.concatenate([code_residues(*key, chain["number"]) for key, chain in owned.items()])
        points = np.vstack(list(casts[entry]["points"].values()))
        found = cKDTree(atoms).query_ball_point(points, LINING_DISTANCE, workers=4)
        counts = np.fromiter(map(len, found), int, len(found))
        near = owner[np.concatenate([np.asarray(atom_list, int) for atom_list in found if atom_list])]
        faced = np.unique(np.repeat(np.arange(len(points)), counts) * CODES + near)
        return {"voxel": faced // CODES, "residue": faced % CODES, "voxels": len(points)}

    def measure_space(faced, lining, common):
        """MODEL: Resin voxels that face mostly this lining, counting residues both structures model (TERMINAL)"""
        shared = common[faced["residue"]]
        everything = np.bincount(faced["voxel"][shared], minlength=faced["voxels"])
        chosen = np.bincount(faced["voxel"][shared & lining[faced["residue"]]], minlength=faced["voxels"])
        return int(((chosen >= 2) & (chosen >= FACING_SHARE * everything)).sum())

    def carry_route(start, end, faced):
        """SUB-CONTROLLER: Every ring 1 pocket of one structure, measured at home and in the other"""
        both = casts[start]["modeled"] & casts[end]["modeled"]
        common = np.zeros(CODES, dtype=bool)
        common[[code_residues(*residue) for residue in both]] = True
        rows = {}
        for pocket, lining in casts[start]["linings"].items():
            if casts[start]["home"][pocket][0] != 1:
                continue
            modeled = sum(faces for residue, faces in lining.items() if residue in both) / sum(lining.values())
            marked = np.zeros(CODES, dtype=bool)
            marked[[code_residues(*residue) for residue in lining if residue in both]] = True
            here = there = None
            if modeled >= MIN_MODELED:
                here, there = (measure_space(faced[entry], marked, common) for entry in (start, end))
            usable = here is not None and here >= MIN_SPACE
            rows[pocket] = {"modeled": modeled, "here": here, "there": there,
                            "ratio": there / here if usable else None}
        return rows

    def find_error(carried):
        """MODEL: The change between two solutions of the closed ring that 95% of pockets stay within (TERMINAL)"""
        changes = [abs(np.log2(max(row["ratio"], 0.01))) for end in CLOSED for row in carried["5bk4", end].values()
                   if row["ratio"] is not None]
        return float(np.percentile(changes, ERROR_PERCENTILE))

    def find_changes(carried, error):
        """MODEL: Pockets of 5BK4 and of 3JC5 whose space differs between closed ring and CMG (TERMINAL)

        A 5BK4 pocket must change by more than the error in 3JC5, and by more than it does in either
        ring of 7P5Z. A 3JC5 pocket must change by more than the error, the same way, in both closed structures.
        """
        def change(route, pocket):
            ratio = carried[route][pocket]["ratio"]
            return None if ratio is None else float(np.log2(max(ratio, 0.01)))

        found = {"5bk4": {}, "3jc5": {}}
        for pocket in carried["5bk4", "3jc5"]:
            moved = change(("5bk4", "3jc5"), pocket)
            closed = [change(("5bk4", end), pocket) for end in CLOSED]
            if moved is not None and None not in closed and abs(moved) > error:
                if all(abs(moved - value) > error / 2 and abs(value) < abs(moved) for value in closed):
                    found["5bk4"][pocket] = moved
        for pocket in carried["3jc5", "5bk4"]:
            values = [change(("3jc5", end), pocket) for end in ("5bk4", "7p5z")]
            if None not in values and min(map(abs, values)) > error and values[0] * values[1] > 0:
                found["3jc5"][pocket] = float(np.mean(values))
        return found

    faced = {entry: list_faced(entry) for entry in casts}
    carried = {route: carry_route(*route, faced) for route in routes}
    error = find_error(carried)
    return {"routes": carried, "error": error, "changes": find_changes(carried, error)}
