"""How much of each partner's contact with MCM the resin reaches, by the radius of the rolling sphere.

    python measure_boundary.py --structures <folder> --out ../results/states

The radius that ends the resin is a choice, and this table shows what it changes. Each partner is
measured on the structure it was solved in. A partner atom touches MCM when it lies within 5 A of
an Mcm heavy atom, and the resin reaches it when resin lies within 2 A.
Writes state_boundary.csv. The resin is measured whole, before it is divided into pockets.
"""

import argparse
import csv
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from cast_states import REFERENCE, cast_resin, collect_mcm
from match_states import PARTNERS, REACH_DISTANCE
from shared import find_structure_file, fit_rigid, pair_ring_atoms, read_cif_atoms

RADII = (8.0, 12.0, 15.0, 20.0)   # Angstroms
TOUCH_DISTANCE = 5.0              # Angstroms, partner atom to Mcm atom


def measure_entry(folder, entry):
    """MODEL: Rows of partner, radius, touching atoms and atoms the resin reaches (TERMINAL)"""
    chains = read_cif_atoms(find_structure_file(folder, entry))
    fit = fit_rigid(*pair_ring_atoms(chains, read_cif_atoms(find_structure_file(folder, REFERENCE))))
    atoms, _ = collect_mcm(chains, *fit)
    protein, touching, rows = cKDTree(atoms), {}, []
    for partner, (source, chain) in PARTNERS.items():
        if source == entry:
            placed = chains[chain]["xyz"] @ fit[0].T + fit[1]
            touching[partner] = placed[protein.query(placed)[0] <= TOUCH_DISTANCE]
    for radius in RADII:
        resin, _, origin = cast_resin(atoms, radius)
        tree = cKDTree(np.argwhere(resin) + origin)
        for partner, placed in touching.items():
            reached = int((tree.query(placed)[0] < REACH_DISTANCE).sum()) if len(placed) else 0
            rows.append({"Partner": partner, "Source_PDB": entry.upper(), "Rolling_Radius_A": int(radius),
                         "Atoms_Touching_MCM": len(placed), "Atoms_Reached": reached,
                         "Percent_Reached": round(100 * reached / len(placed)) if len(placed) else ""})
    return rows


def main():
    """CONTROLLER: Cast each partner's structure at every radius, count, save the table"""

    def read_arguments():
        """MODEL: Parse the command line (TERMINAL)"""
        parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
        parser.add_argument("--structures", type=Path, required=True)
        parser.add_argument("--out", type=Path, required=True)
        return parser.parse_args()

    def save(path, rows):
        """VIEW: Write the table and print it (TERMINAL)"""
        with open(path, "w", newline="") as handle:
            writer = csv.DictWriter(handle, rows[0].keys())
            writer.writeheader()
            writer.writerows(rows)
        for row in rows:
            print(*row.values())

    arguments = read_arguments()
    entries = list(dict.fromkeys(source for source, _ in PARTNERS.values()))
    with ProcessPoolExecutor(max_workers=2) as pool:
        found = list(pool.map(measure_entry, [arguments.structures] * len(entries), entries))
    order = list(PARTNERS)
    save(arguments.out / "state_boundary.csv",
         sorted((row for rows in found for row in rows), key=lambda row: (order.index(row["Partner"]), row["Rolling_Radius_A"])))


if __name__ == "__main__":
    main()
