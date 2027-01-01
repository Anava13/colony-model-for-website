"""Find the ATP sites of the MCM ring and the pockets that hold them.

    python measure_atp_sites.py --states ../data/states --results ../results/states --structures <folder>

Each of the ring's six seams has one ATP site. One subunit holds the nucleotide with the lysine of its Walker A
motif (GDPxxxKS), and its neighbor supplies an arginine finger (the arginine of SRFD). Both are found by sequence.

The cast is made from Mcm atoms alone, so a nucleotide in the model takes no part in it. That makes the sites a
check on the cast: the space a nucleotide fills should come out as a pocket wherever water can reach it. An atom
counts as inside a pocket when it lies within 2 A of that pocket's resin, the rule used for partner proteins.

Covers ring 1 of each structure. Writes state_atp_sites.csv. Needs scipy and scikit-image as well as numpy.
"""

import argparse
import csv
import re
from collections import Counter
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from cast_states import collect_mcm, sweep_spaces
from shared import RING_CHAINS, find_structure_file, fit_rigid, pair_ring_atoms, read_cif_atoms

ENTRIES = ("5v8f", "5bk4", "7p5z", "3jc5")
REFERENCE = "5bk4"
SITES = (("2", "6"), ("6", "4"), ("4", "7"), ("7", "3"), ("3", "5"), ("5", "2"))   # Walker A subunit, finger subunit
NUCLEOTIDES = ("ADP", "ATP", "AGS")
INSIDE = 2.0             # Angstroms, nucleotide atom to pocket voxel
CONTACT = 4.5            # Angstroms, nucleotide atom to Mcm atom
LETTERS = dict(zip("ALA ARG ASN ASP CYS GLN GLU GLY HIS ILE LEU LYS MET PHE PRO SER THR TRP TYR VAL".split(), "ARNDCQEGHILKMFPSTWYV"))


def main():
    """CONTROLLER: Find the sites, look up the pockets around each nucleotide, save the table"""

    def read_arguments():
        """MODEL: Parse the command line (TERMINAL)"""
        parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
        for name in ("--states", "--results", "--structures"):
            parser.add_argument(name, type=Path, required=True)
        return parser.parse_args()

    def find_motifs(chains):
        """MODEL: The Walker A lysine and the finger arginine of each subunit, by sequence (TERMINAL)"""
        found = {}
        for subunit in RING_CHAINS:
            alphas = chains[subunit]["ca"]
            sequence = "".join(LETTERS.get(alphas[i][1], "X") if i in alphas else "-" for i in range(1, max(alphas) + 1))
            found[subunit] = (re.search("GDP...KS", sequence).end() - 1, re.search("SRFD", sequence).start() + 2)
        return found

    def read_nucleotides(path):
        """MODEL: Heavy atoms of every bound nucleotide, one entry per molecule (TERMINAL)"""
        columns, found = [], {}
        with open(path) as handle:
            for line in handle:
                if line.startswith("_atom_site."):
                    columns.append(line.strip().split(".")[1])
                elif line.startswith("HETATM"):
                    atom = dict(zip(columns, line.split()))
                    if atom["label_comp_id"] in NUCLEOTIDES and atom["type_symbol"] != "H":
                        found.setdefault((atom["label_comp_id"], atom["label_asym_id"]), []).append(
                            [float(atom[f"Cartn_{axis}"]) for axis in "xyz"])
        return [(name, np.array(xyz)) for (name, _), xyz in found.items()]

    def read_names():
        """MODEL: The persistent name of each pocket, by structure and cast number (TERMINAL)"""
        with open(arguments.results / "state_pockets.csv", newline="") as handle:
            return {(row["State"], int(row["Cast_Number"])): row["Pocket"] for row in csv.DictReader(handle)}

    def place_entry(entry):
        """MODEL: Atoms, cast and nucleotides of one structure, in the frame of 5BK4 (TERMINAL)"""
        path = find_structure_file(arguments.structures, entry)
        chains = read_cif_atoms(path)
        rotation, translation = fit_rigid(*pair_ring_atoms(chains, reference))
        atoms, owners = collect_mcm(chains, rotation, translation)
        watered, _, _, _, origin = sweep_spaces(atoms)
        cast = np.load(arguments.states / f"{entry}.npz")
        nucleotides = [(name, xyz @ rotation.T + translation) for name, xyz in read_nucleotides(path)]
        return {"atoms": atoms, "owners": owners, "watered": watered, "origin": origin, "chains": chains, "cast": cast,
                "nucleotides": nucleotides}

    def assign_sites(space):
        """MODEL: The nucleotide of each site, by the subunit of ring 1 that touches it most (TERMINAL)"""
        tree, held = cKDTree(space["atoms"]), {}
        for name, xyz in space["nucleotides"]:
            near = Counter(tuple(space["owners"][i][:2]) for group in tree.query_ball_point(xyz, CONTACT) for i in group)
            if near and near.most_common(1)[0][0][0] == 1:
                held[str(near.most_common(1)[0][0][1])] = (name, xyz)
        return held

    def describe_site(entry, space, held, holder, finger):
        """MODEL: One row: the nucleotide of a site, the pocket it lies in, and whether water reaches it (TERMINAL)"""
        row = {"State": entry, "Site": f"MCM{holder}-MCM{finger}", "Walker_A_Lysine": motifs[holder][0],
               "Finger_Arginine": motifs[finger][1], "Nucleotide": "", "Atoms": 0, "Atoms_In_Pockets": 0, "Pocket": "",
               "Atoms_In_That_Pocket": 0, "Atoms_Water_Reaches": 0}
        if holder not in held:
            return row
        name, xyz = held[holder]
        voxels = space["cast"]["voxels"]
        distance, nearest = cKDTree(voxels[:, 1:] + space["cast"]["origin"]).query(xyz)
        pockets = Counter(voxels[nearest[distance <= INSIDE], 0].tolist()).most_common(1)
        cells = tuple(np.round(xyz - space["origin"]).astype(int).T)
        row.update({"Nucleotide": name, "Atoms": len(xyz), "Atoms_In_Pockets": int((distance <= INSIDE).sum()),
                    "Atoms_Water_Reaches": int(space["watered"][cells].sum())})
        if pockets:
            row.update({"Pocket": names[entry, pockets[0][0]], "Atoms_In_That_Pocket": pockets[0][1]})
        return row

    def save_table(rows):
        """VIEW: Write the table and report it (TERMINAL)"""
        with open(arguments.results / "state_atp_sites.csv", "w", newline="") as handle:
            writer = csv.DictWriter(handle, rows[0], lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)
        for row in rows:
            print(*row.values())

    arguments = read_arguments()
    reference = read_cif_atoms(find_structure_file(arguments.structures, REFERENCE))
    motifs, names, rows = find_motifs(reference), read_names(), []
    for entry in ENTRIES:
        space = place_entry(entry)
        held = assign_sites(space)
        rows += [describe_site(entry, space, held, holder, finger) for holder, finger in SITES]
    save_table(rows)


if __name__ == "__main__":
    main()
