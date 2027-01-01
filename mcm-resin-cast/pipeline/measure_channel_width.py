"""Measure the widest ball that can travel the length of one ring's central channel.

    python measure_channel_width.py --structures <folder> --out ../results/states

In 3JC5 the winged-helix domain at the end of Mcm5 lies inside the channel, so that structure is measured twice,
with the domain and without it. 5BK4 and 7P5Z have no model of the domain, and 5V8F has none for Mcm5 either.

The ball starts at one end of ring 1 and has to reach the other without leaving a cylinder around the ring's axis,
which keeps it from slipping out at the side. The radius of that cylinder is a choice, so the measurement is
repeated at three. Atoms have one radius of 1.7 A, as in the cast. DNA and partners are left out.

Writes state_channel_width.csv. Needs scipy and scikit-image as well as numpy.
"""

import argparse
import csv
from pathlib import Path

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

from cast_states import ATOM_SIZE, collect_mcm
from shared import CENTER, find_structure_file, fit_rigid, pair_ring_atoms, read_cif_atoms

REFERENCE = "5bk4"
WINGED_HELIX = 694                    # first residue of Mcm5 after its motor domain
CASES = (("5v8f", False), ("5bk4", False), ("7p5z", False), ("3jc5", False), ("3jc5", True))   # entry, domain removed
CYLINDERS = (18, 22, 26)              # Angstroms from the axis the ball may reach
ENDS = (1, 99)                        # percentiles of atom height taken as the two ends of the ring
WIDEST = 20.0                         # Angstroms, upper limit of the search
STEPS = 11                            # halvings of it, to 0.01 A


def main():
    """CONTROLLER: Measure each structure at each cylinder, save the table"""

    def read_arguments():
        """MODEL: Parse the command line (TERMINAL)"""
        parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
        for name in ("--structures", "--out"):
            parser.add_argument(name, type=Path, required=True)
        return parser.parse_args()

    def place_ring(entry, remove):
        """MODEL: Ring 1 about its axis, with the residues of the Mcm5 winged helix it has, or without them (TERMINAL)"""
        chains = read_cif_atoms(find_structure_file(arguments.structures, entry))
        atoms, owners = collect_mcm(chains, *fit_rigid(*pair_ring_atoms(chains, reference)))
        domain = (owners[:, 0] == 1) & (owners[:, 1] == 5) & (owners[:, 2] >= WINGED_HELIX)
        kept = (owners[:, 0] == 1) & ~(domain & remove)
        return atoms[kept] - CENTER, len(np.unique(owners[domain & kept, 2]))

    def measure_width(atoms, cylinder):
        """MODEL: Radius of the widest ball that passes from one end to the other (TERMINAL)"""
        low, high = np.percentile(atoms[:, 1], ENDS)
        across = np.arange(-cylinder, cylinder + 1)
        grid = np.stack(np.meshgrid(across, np.arange(low, high), across, indexing="ij"), axis=-1)
        room = cKDTree(atoms).query(grid.reshape(-1, 3), workers=4)[0].reshape(grid.shape[:3]) - ATOM_SIZE
        within = np.hypot(grid[..., 0], grid[..., 2]) < cylinder
        small, large = 0.0, WIDEST
        for _ in range(STEPS):
            size = (small + large) / 2
            labels, _ = ndimage.label((room >= size) & within)
            passes = (np.intersect1d(labels[:, 0], labels[:, -1]) > 0).any()
            small, large = (size, large) if passes else (small, size)
        return round(small, 1)

    def save_table(rows):
        """VIEW: Write the table and report it (TERMINAL)"""
        with open(arguments.out / "state_channel_width.csv", "w", newline="") as handle:
            writer = csv.DictWriter(handle, rows[0], lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)
        for row in rows:
            print(*row.values())

    arguments = read_arguments()
    reference = read_cif_atoms(find_structure_file(arguments.structures, REFERENCE))
    rows = []
    for entry, remove in CASES:
        atoms, residues = place_ring(entry, remove)
        rows += [{"State": entry, "Winged_Helix_Removed": remove, "Winged_Helix_Residues": residues,
                  "Cylinder_A": cylinder, "Widest_Ball_Radius_A": measure_width(atoms, cylinder)} for cylinder in CYLINDERS]
    save_table(rows)


if __name__ == "__main__":
    main()
