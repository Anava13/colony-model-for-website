"""Build the files the page reads for the gate between Mcm2 and Mcm5.

    python build_gate.py --structures <folder> --results ../results/states --out ../data/states

Run it after measure_gate.py. Every pocket of the gate is on ring 1 and already has its record in details.json
and its surface in pockets.bin.gz, so only two files are needed:

    gate.json       one record per cast structure: its gate pockets with the share of their lining that Mcm2 and Mcm5
                    each hold, the counts at three cutoffs, the lining, and how near and how closed the seam is in each tier; and under "open"
                    the same of 5XF8, which has no cast
    gate.bin.gz     the six subunits of 5XF8, laid on ring 1 of 5BK4 and meshed as the other rings are (no atom coordinates)

Needs scipy, scikit-image and fast-simplification as well as numpy.
"""

import argparse
import csv
import gzip
import json
from collections import Counter
from pathlib import Path

import numpy as np

from build_browser import SCAFFOLD_TRIANGLES
from line_pockets import CLASSES
from measure_gate import CAST, CUTOFF
from meshing import ATOM_RADIUS, mesh_field, pack_scene, surface_chain
from shared import RING_CHAINS, find_structure_file, fit_rigid, pair_ring_atoms, read_cif_atoms

OPEN_ENTRY, REFERENCE = "5xf8", "5bk4"
TOP_RESIDUES = 8


def main():
    """CONTROLLER: Read the tables, describe the gate, mesh the open ring, save two files"""

    def read_arguments():
        """MODEL: Parse the command line (TERMINAL)"""
        parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
        for name in ("--structures", "--results", "--out"):
            parser.add_argument(name, type=Path, required=True)
        return parser.parse_args()

    def read_table(name):
        """MODEL: Rows of one result table (TERMINAL)"""
        with open(arguments.results / name, newline="") as handle:
            return list(csv.DictReader(handle))

    def list_seams(rows):
        """MODEL: Distance and touching residues across the gate, and the least closed of the other five seams, per entry and tier (TERMINAL)"""
        seams = {}
        for row in rows:
            tier = seams.setdefault(row["Entry"], {}).setdefault("tip" if row["Tier"] == "N-terminal" else "motor", {"gate": 0, "others": 0, "touching": 0, "fewest": 999})
            key = "gate" if row["Gate"] == "True" else "others"
            tier[key] = max(tier[key], float(row["Nearest_Backbone_A"]))
            if key == "gate":
                tier["touching"] = int(row["Residues_Touching"])
            else:
                tier["fewest"] = min(tier["fewest"], int(row["Residues_Touching"]))
        return seams

    def describe(entry, pockets, counts, residues, seams):
        """MODEL: The record of one cast structure's gate (TERMINAL)"""
        mine = [row for row in pockets if row["State"] == entry and row["In_Gate"] == "True"]
        lining = [row for row in residues if row["State"] == entry]
        faces, total = Counter(), sum(int(row["Volume_A3"]) for row in mine)
        for row in lining:
            faces[row["Residue"]] += int(row["Voxels_Faced"])
        return {"entry": entry.upper(), "volume": total, "seam": seams[entry], "cutoff": CUTOFF,
                "counts": {row["Cutoff_Percent"]: int(row["Pockets"]) for row in counts if row["State"] == entry},
                "classes": [round(100 * sum(faces[name] for name in members) / sum(faces.values())) for members in CLASSES.values()],
                "lining": [f"{row['Residue']} {row['Residue_Number']} of Mcm{row['Residue_Subunit'][3:]}" for row in lining[:TOP_RESIDUES]],
                "pockets": [{"id": row["Pocket"], "ring": 1, "share": round(100 * int(row["Volume_A3"]) / total),
                             "sides": [round(float(row["Mcm2_Percent"])), round(float(row["Mcm5_Percent"]))]} for row in mine]}

    def mesh_open_ring():
        """SUB-CONTROLLER: One surface per subunit of the open ring, in the frame every cast shares"""
        chains, reference = (read_cif_atoms(find_structure_file(arguments.structures, entry)) for entry in (OPEN_ENTRY, REFERENCE))
        rotation, translation = fit_rigid(*pair_ring_atoms(chains, reference))
        return [({"kind": "scaffold", "entry": OPEN_ENTRY.upper(), "ring": 1, "subunit": int(chain)},
                 mesh_field(*surface_chain(chains[chain]["xyz"] @ rotation.T + translation), -ATOM_RADIUS, SCAFFOLD_TRIANGLES))
                for chain in RING_CHAINS]

    def save(records, parts):
        """VIEW: Write the two files and report their sizes (TERMINAL)"""
        (arguments.out / "gate.json").write_text(json.dumps(records, indent=1) + "\n", newline="\n")
        (arguments.out / "gate.bin.gz").write_bytes(gzip.compress(pack_scene(parts), 9, mtime=0))
        print({name: (arguments.out / name).stat().st_size for name in ("gate.json", "gate.bin.gz")})

    arguments = read_arguments()
    pockets, counts, residues = (read_table(f"state_gate_{name}.csv") for name in ("pockets", "counts", "residues"))
    seams = list_seams(read_table("state_gate_seams.csv"))
    records = {entry.upper(): describe(entry, pockets, counts, residues, seams) for entry in CAST}
    save({**records, "open": {"entry": OPEN_ENTRY.upper(), "seam": seams[OPEN_ENTRY]}}, mesh_open_ring())


if __name__ == "__main__":
    main()
