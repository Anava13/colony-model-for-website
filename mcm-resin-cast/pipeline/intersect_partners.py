"""Place known partner proteins on the MCM double hexamer and find the pockets they reach.

Each partner is carried over from its own solved structure by superposing the
Mcm2-7 ring, in two ways:

    ring      fit all six Mcm chains (the main result)
    contact   fit only the Mcm residues near the partner (a sensitivity check)

    python intersect_partners.py --pockets <pockets.npz> --structures <folder> --out <folder>

The structures folder needs 5bk4, 3jc5, 7p5z and 5xf8 as .cif files from the PDB.
Writes pocket_intersections.csv and partner_check.csv.
"""

import argparse
import csv
from collections import Counter
from pathlib import Path

import numpy as np

from shared import RING_CHAINS, SECOND_RING_CHAINS, find_atoms_near, fit_rigid, read_cif_atoms

REFERENCE = "5bk4"
PARTNERS = {
    "Cdc45": ("3jc5", "c"),
    "PSF1": ("3jc5", "A"),
    "PSF2": ("3jc5", "B"),
    "PSF3": ("3jc5", "C"),
    "SLD5": ("3jc5", "D"),
    "Cdc7": ("7p5z", "1"),
    "Dbf4": ("7p5z", "G"),
    "Cdt1": ("5xf8", "C"),
}
CONTACT_DISTANCE = 5.0       # Angstroms, atom to atom
CONTACT_FIT_DISTANCE = 15.0  # Angstroms, Mcm C-alpha to partner atom
CLASH_DISTANCE = 2.0         # Angstroms, atom to atom


def main():
    """CONTROLLER: Load, place, look up and save"""

    def load_inputs():
        """SUB-CONTROLLER: Read arguments, pockets and structures"""

        def read_arguments():
            """MODEL: Parse the command line (TERMINAL)"""
            parser = argparse.ArgumentParser(description=__doc__,
                                             formatter_class=argparse.RawDescriptionHelpFormatter)
            parser.add_argument("--pockets", type=Path, required=True)
            parser.add_argument("--structures", type=Path, required=True)
            parser.add_argument("--out", type=Path, required=True)
            return parser.parse_args()

        def build_label_grid(path):
            """MODEL: Turn the voxel table into a grid of subunit and pocket numbers (TERMINAL)"""
            saved = np.load(path)
            voxels = saved["voxels"].astype(int)
            labels = np.zeros(tuple(saved["shape"]) + (2,), dtype=np.uint8)
            labels[voxels[:, 2], voxels[:, 3], voxels[:, 4]] = voxels[:, :2]
            return {"labels": labels, "origin": saved["origin"], "step": saved["step"]}

        def find_structure_files(folder):
            """MODEL: Match PDB IDs to files, ignoring letter case (TERMINAL)"""
            files = {path.stem.lower(): path for path in folder.iterdir()
                     if path.suffix.lower() == ".cif"}
            needed = {REFERENCE} | {entry for entry, _ in PARTNERS.values()}
            if needed - set(files):
                raise FileNotFoundError(f"Missing structures: {sorted(needed - set(files))}")
            return {entry: files[entry] for entry in sorted(needed)}

        arguments = read_arguments()
        grid = build_label_grid(arguments.pockets)
        files = find_structure_files(arguments.structures)
        return arguments, grid, {entry: read_cif_atoms(path) for entry, path in files.items()}

    def place_partners(structures):
        """SUB-CONTROLLER: Superpose each partner onto the reference, both ways"""

        def pair_ring_atoms(source):
            """MODEL: C-alpha pairs shared by the source and reference rings (TERMINAL)"""
            moving, fixed = [], []
            for chain in RING_CHAINS:
                reference = structures[REFERENCE][chain]["ca"]
                for number, (xyz, name) in source[chain]["ca"].items():
                    if number in reference and reference[number][1] == name:
                        moving.append(xyz)
                        fixed.append(reference[number][0])
            return np.array(moving), np.array(fixed)

        def measure_fit(moving, fixed, rotation, translation):
            """MODEL: Root-mean-square distance after a fit (TERMINAL)"""
            return float(np.sqrt((((moving @ rotation.T + translation) - fixed) ** 2).sum(axis=1).mean()))

        placements = []
        for partner, (entry, chain) in PARTNERS.items():
            atoms = structures[entry][chain]["xyz"]
            moving, fixed = pair_ring_atoms(structures[entry])
            near = find_atoms_near(moving, atoms, CONTACT_FIT_DISTANCE)
            for method, use in (("ring", np.ones(len(moving), dtype=bool)), ("contact", near)):
                if use.sum() < 10:
                    continue  # too few residues near the partner to define a fit
                rotation, translation = fit_rigid(moving[use], fixed[use])
                placements.append({
                    "partner": partner, "entry": entry, "chain": chain, "method": method,
                    "atoms": atoms @ rotation.T + translation,
                    "rmsd": measure_fit(moving[use], fixed[use], rotation, translation),
                })
        return placements

    def look_up_pockets(placements, structures, grid):
        """SUB-CONTROLLER: Count partner atoms in each pocket, and compare with known contacts"""

        def fit_second_ring():
            """SUB-CONTROLLER: Rigid move that carries hexamer 2 onto hexamer 1"""

            def pair_rings():
                """MODEL: Matching C-alpha atoms of the two hexamers (TERMINAL)"""
                reference = structures[REFERENCE]
                first, second = [], []
                for chain, partner_chain in SECOND_RING_CHAINS.items():
                    for number, (xyz, _) in reference[chain]["ca"].items():
                        if number in reference[partner_chain]["ca"]:
                            first.append(xyz)
                            second.append(reference[partner_chain]["ca"][number][0])
                return np.array(first), np.array(second)

            first, second = pair_rings()
            return fit_rigid(second, first)

        def count_atoms_by_pocket(atoms):
            """MODEL: Number of atoms in each (subunit, pocket) (TERMINAL)"""
            index = np.round((atoms - grid["origin"]) / grid["step"]).astype(int)
            inside = ((index >= 0) & (index < grid["labels"].shape[:3])).all(axis=1)
            found = grid["labels"][tuple(index[inside].T)]
            return Counter((int(subunit), int(pocket)) for subunit, pocket in found if subunit)

        def list_intersections(placement, hexamer, counts):
            """MODEL: Table rows for one placement on one hexamer (TERMINAL)"""
            total = len(placement["atoms"])
            return [{
                "Placement": placement["method"], "Protein": placement["partner"],
                "Hexamer": hexamer, "Subunit": RING_CHAINS[str(subunit)], "Pocket_ID": pocket,
                "Overlapping_Atoms": count, "Total_Protein_Atoms": total,
                "Overlap_Percent": round(100 * count / total, 2),
            } for (subunit, pocket), count in sorted(counts.items(), key=lambda item: (-item[1], item[0]))]

        def compare_with_source(placement, chain, source_contacts, counts_by_ring):
            """MODEL: Check row for one partner and one subunit (TERMINAL)"""
            return {
                "Placement": placement["method"], "Protein": placement["partner"],
                "Source_PDB": placement["entry"].upper(), "Subunit": RING_CHAINS[chain],
                "Contact_Atoms_In_Source": int(source_contacts),
                "Pocket_Atoms_Hex1": sum(n for (s, _), n in counts_by_ring["Hex1"].items() if s == int(chain)),
                "Pocket_Atoms_Hex2": sum(n for (s, _), n in counts_by_ring["Hex2"].items() if s == int(chain)),
                "Fit_RMSD_A": round(placement["rmsd"], 2),
                "Clash_Percent": placement["clash_percent"],
            }

        rotation, translation = fit_second_ring()
        ring_atoms = np.vstack([structures[REFERENCE][chain]["xyz"]
                                for pair in SECOND_RING_CHAINS.items() for chain in pair])
        intersections, checks = [], []
        for placement in placements:
            atoms = placement["atoms"]
            # Hexamer 2 has no pockets of its own: move the partner instead of the pockets.
            counts_by_ring = {"Hex1": count_atoms_by_pocket(atoms),
                              "Hex2": count_atoms_by_pocket(atoms @ rotation.T + translation)}
            clashes = find_atoms_near(atoms, ring_atoms, CLASH_DISTANCE)
            placement["clash_percent"] = round(100 * float(clashes.mean()), 1)
            source = structures[placement["entry"]]
            for hexamer, counts in counts_by_ring.items():
                intersections.extend(list_intersections(placement, hexamer, counts))
            for chain in RING_CHAINS:
                contacts = find_atoms_near(source[placement["chain"]]["xyz"], source[chain]["xyz"],
                                           CONTACT_DISTANCE).sum()
                checks.append(compare_with_source(placement, chain, contacts, counts_by_ring))
        return intersections, checks

    def write_outputs(folder, intersections, checks):
        """SUB-CONTROLLER: Save both tables and print the check"""

        def save_table(name, rows):
            """VIEW: Write rows to a CSV file (TERMINAL)"""
            with open(folder / name, "w", newline="") as handle:
                writer = csv.DictWriter(handle, fieldnames=list(rows[0]), lineterminator="\n")
                writer.writeheader()
                writer.writerows(rows)

        def print_check():
            """VIEW: Known contacts beside pocket overlaps, for subunits with either (TERMINAL)"""
            for row in checks:
                if row["Contact_Atoms_In_Source"] or row["Pocket_Atoms_Hex1"] or row["Pocket_Atoms_Hex2"]:
                    print("{Placement:8}{Protein:7}{Subunit}  contacts in {Source_PDB}: "
                          "{Contact_Atoms_In_Source:4}  pocket atoms hex1: {Pocket_Atoms_Hex1:4}  "
                          "hex2: {Pocket_Atoms_Hex2:4}  clash: {Clash_Percent}%  "
                          "fit: {Fit_RMSD_A} A".format(**row))

        folder.mkdir(parents=True, exist_ok=True)
        save_table("pocket_intersections.csv", intersections)
        save_table("partner_check.csv", checks)
        print_check()

    arguments, grid, structures = load_inputs()
    placements = place_partners(structures)
    intersections, checks = look_up_pockets(placements, structures, grid)
    write_outputs(arguments.out, intersections, checks)


if __name__ == "__main__":
    main()
