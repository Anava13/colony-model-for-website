"""Undo the X/Z axis swap in the exported pocket volumes.

SessionMaker.py transposed each volume before saving it, so every pocket MRC
is a mirror image of the real pocket: the first array axis holds x, not z.
This script reads the MRCs without changing them, puts the axes back, and
checks both versions against the protein. A real pocket lies outside the
protein, so voxels that sit on atoms show a misplaced volume.

    python correct_pockets.py --pockets <pocket_exports> --structure <5bk4.cif> --out <folder>

Writes pockets.npz (every pocket voxel) and pocket_summary.csv.
"""

import argparse
import csv
import re
import struct
from pathlib import Path

import numpy as np

from shared import RING_CHAINS, find_atoms_near, read_cif_atoms

CLASH_DISTANCE = 1.2  # Angstroms, voxel center to atom center


def main():
    """CONTROLLER: Load, correct, check and save the pockets"""

    def load_inputs():
        """SUB-CONTROLLER: Read arguments, pocket volumes and protein atoms"""

        def read_arguments():
            """MODEL: Parse the command line (TERMINAL)"""
            parser = argparse.ArgumentParser(description=__doc__,
                                             formatter_class=argparse.RawDescriptionHelpFormatter)
            parser.add_argument("--pockets", type=Path, required=True)
            parser.add_argument("--structure", type=Path, required=True)
            parser.add_argument("--out", type=Path, required=True)
            return parser.parse_args()

        def read_pocket_volumes(folder):
            """MODEL: Read the filled voxels of every pocket MRC, in file axis order (TERMINAL)"""
            pockets, grids = [], set()
            for path in folder.glob("MCM*_pocket_*.mrc"):
                subunit, number = re.fullmatch(r"MCM(\d)_pocket_(\d+)", path.stem).groups()
                with open(path, "rb") as handle:
                    header = handle.read(1024)
                nx, ny, nz, mode = struct.unpack("<4i", header[:16])
                cell = struct.unpack("<3f", header[40:52])
                offset = 1024 + struct.unpack("<i", header[92:96])[0]
                if mode != 2:
                    raise ValueError(f"{path.name}: expected 32-bit float data, found mode {mode}")
                data = np.fromfile(path, dtype="<f4", offset=offset).reshape(nz, ny, nx)
                grids.add((nx, ny, nz) + struct.unpack("<3f", header[196:208])
                          + (cell[0] / nx, cell[1] / ny, cell[2] / nz))
                pockets.append((int(subunit), int(number), np.argwhere(data > 0.5)))
            if len(grids) != 1:
                raise ValueError(f"Expected one shared grid, found {len(grids)}")
            grid = grids.pop()
            pockets.sort(key=lambda pocket: pocket[:2])
            return pockets, {"shape": grid[:3], "origin": np.round(grid[3:6], 4),
                             "step": np.round(grid[6:9], 4)}

        arguments = read_arguments()
        pockets, grid = read_pocket_volumes(arguments.pockets)
        chains = read_cif_atoms(arguments.structure)
        return arguments, pockets, grid, np.vstack([chain["xyz"] for chain in chains.values()])

    def correct_and_check(pockets, grid, atoms):
        """SUB-CONTROLLER: Convert voxels to coordinates both ways and count clashes"""

        def locate_voxels(voxels, axis_order):
            """MODEL: Voxel centers in Angstroms; axis_order gives the file axes of x, y, z (TERMINAL)"""
            return voxels[:, axis_order] * grid["step"] + grid["origin"]

        def summarize_pocket(subunit, number, corrected, clash_before, clash_after):
            """MODEL: One row of the summary table (TERMINAL)"""
            center = corrected.mean(axis=0)
            return {
                "Subunit": RING_CHAINS[str(subunit)],
                "Pocket_ID": number,
                "Volume_A3": round(len(corrected) * float(np.prod(grid["step"])), 1),
                "Center_X": round(center[0], 2),
                "Center_Y": round(center[1], 2),
                "Center_Z": round(center[2], 2),
                "Voxels_On_Atoms_As_Exported": int(clash_before.sum()),
                "Voxels_On_Atoms_Corrected": int(clash_after.sum()),
            }

        rows = []
        for subunit, number, voxels in pockets:
            as_exported = locate_voxels(voxels, [2, 1, 0])
            corrected = locate_voxels(voxels, [0, 1, 2])
            clash_before = find_atoms_near(as_exported, atoms, CLASH_DISTANCE)
            clash_after = find_atoms_near(corrected, atoms, CLASH_DISTANCE)
            rows.append(summarize_pocket(subunit, number, corrected, clash_before, clash_after))
        return rows

    def write_outputs(folder, pockets, grid, rows):
        """SUB-CONTROLLER: Save the corrected pockets and report the check"""

        def save_voxels():
            """VIEW: Write all voxels as subunit, pocket, x, y, z indices (TERMINAL)"""
            table = np.vstack([np.column_stack([np.full(len(voxels), subunit),
                                                np.full(len(voxels), number), voxels])
                               for subunit, number, voxels in pockets])
            # The grid shape is given in file order, so it is reversed along with the axes.
            np.savez_compressed(folder / "pockets.npz", voxels=table.astype(np.uint8),
                                shape=np.array(grid["shape"][::-1]), origin=grid["origin"],
                                step=grid["step"])

        def save_summary():
            """VIEW: Write one row per pocket (TERMINAL)"""
            with open(folder / "pocket_summary.csv", "w", newline="") as handle:
                writer = csv.DictWriter(handle, fieldnames=list(rows[0]), lineterminator="\n")
                writer.writeheader()
                writer.writerows(rows)

        def print_check():
            """VIEW: Report voxels on atoms before and after (TERMINAL)"""
            total = sum(len(voxels) for _, _, voxels in pockets)
            before = sum(row["Voxels_On_Atoms_As_Exported"] for row in rows)
            after = sum(row["Voxels_On_Atoms_Corrected"] for row in rows)
            print(f"{len(rows)} pockets, {total} voxels")
            print(f"Voxels on atoms as exported: {before} ({100 * before / total:.2f}%)")
            print(f"Voxels on atoms corrected:   {after} ({100 * after / total:.4f}%)")

        folder.mkdir(parents=True, exist_ok=True)
        save_voxels()
        save_summary()
        print_check()

    arguments, pockets, grid, atoms = load_inputs()
    rows = correct_and_check(pockets, grid, atoms)
    write_outputs(arguments.out, pockets, grid, rows)


if __name__ == "__main__":
    main()
