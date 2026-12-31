"""Score how conserved each Mcm2 to Mcm7 residue is across fungi, and mark where it sits.

    python score_conservation.py --alignments data/conservation --structures <folder> --out results/conservation

Score      Jensen-Shannon divergence between the column's amino acids and the BLOSUM62 background,
           with Henikoff position-based sequence weights, a pseudocount of 0.000001 and the gap penalty,
           as in Capra and Singh, Bioinformatics 23:1875 (2007). No window is used, so a residue is not
           scored by its neighbours. 0 is background, 1 is the most conserved.
Second     Shannon entropy of the same weighted column, 1 - H / log2(20), times the same gap penalty.
Spans      all fungi (the main one), Dikarya, Saccharomycotina and the family Saccharomycetaceae.
Exposure   relative accessible area in the assembled Mcm complex, all Mcm chains present, DNA, nucleotide
           and partners removed (Shrake and Rupley, 1.4 A probe; maximum areas from Tien et al. 2013).
           A residue is on the surface at 5% or more in that structure.
Percentile the residue's score ranked among the surface residues of its own subunit and structure, so the
           six subunits are on one scale and a difference between subunits cannot pass for one between pockets.
ATPase     within 5 A of ADP or ATP in 5BK4 or 7P5Z in any of the six subunits, carried to all six through
           an alignment of the yeast proteins, because the sites of some subunits are empty.
DNA        within 5 A of DNA in 5BK4 or 7P5Z.
Partner    within 5 A of a partner protein in that partner's own structure, SLD5 included.

Writes residue_conservation.csv (one row per residue) and residue_places.csv (one row per residue
modeled in each state). Needs scipy, and MAFFT for the alignment of the six yeast proteins.
"""

import argparse
import csv
import gzip
import subprocess
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from build_browser import PARTNERS
from shared import RING_CHAINS, SECOND_RING_CHAINS, find_structure_file, read_cif_atoms

SUBUNITS = (2, 3, 4, 5, 6, 7)
LETTERS = "ARNDCQEGHILKMFPSTWYV"
NAMES = ("ALA ARG ASN ASP CYS GLN GLU GLY HIS ILE LEU LYS MET PHE PRO SER THR TRP TYR VAL").split()
NAME_LETTERS = dict(zip(NAMES, "ARNDCQEGHILKMFPSTWYV"))
BACKGROUND = np.array([.078, .051, .041, .052, .024, .034, .059, .083, .025, .062, .092, .056, .024, .043,
                       .043, .059, .055, .014, .034, .072])          # BLOSUM62, as in Capra and Singh's program
MAX_AREA = dict(zip(NAMES, (129, 274, 195, 193, 167, 225, 223, 104, 224, 197, 201, 236, 224, 240, 159, 155,
                            172, 285, 263, 174)))                     # square A, Tien et al. 2013, theoretical
RADII = {"C": 1.7, "N": 1.55, "O": 1.52, "S": 1.8}
PSEUDOCOUNT, PROBE, SPHERE_POINTS = 1e-6, 1.4, 96
CONTACT, SURFACE = 5.0, 5.0                                          # Angstroms; percent
STATES = {"5bk4": "5bk4", "7p5z": "7p5z", "3jc5": "3jc5"}
ALL_PARTNERS = {**PARTNERS, "SLD5": ("3jc5", "D")}


def main():
    """CONTROLLER: Read, score the columns, place the residues, save"""

    def load_inputs():
        """SUB-CONTROLLER: Arguments, alignments, species spans and structures"""

        def read_arguments():
            """MODEL: Parse the command line (TERMINAL)"""
            parser = argparse.ArgumentParser(description=__doc__,
                                             formatter_class=argparse.RawDescriptionHelpFormatter)
            for name in ("--alignments", "--structures", "--out"):
                parser.add_argument(name, type=Path, required=True)
            parser.add_argument("--mafft", default="mafft")
            return parser.parse_args()

        def read_alignment(path):
            """MODEL: Genus names and a letter array, yeast first (TERMINAL)"""
            blocks = gzip.decompress(path.read_bytes()).decode().split(">")[1:]
            pairs = [block.split("\n")[:2] for block in blocks]
            return [name for name, _ in pairs], np.array([list(sequence) for _, sequence in pairs])

        def read_spans(path):
            """MODEL: The genera of each span of relatedness (TERMINAL)"""
            with open(path, newline="") as handle:
                rows = list(csv.DictReader(handle))
            tests = {"Fungi": lambda row: True,
                     "Dikarya": lambda row: row["Phylum"] in ("Ascomycota", "Basidiomycota"),
                     "Saccharomycotina": lambda row: row["Subphylum"] == "Saccharomycotina",
                     "Saccharomycetaceae": lambda row: row["Family"] == "Saccharomycetaceae"}
            return {span: {row["Genus"].replace(" ", "_") for row in rows if test(row)} for span, test in tests.items()}

        def read_other_atoms(path):
            """MODEL: Coordinates of nucleotides and of DNA (TERMINAL)"""
            columns, found = [], {"nucleotide": [], "dna": []}
            with open(path) as handle:
                for line in handle:
                    if line.startswith("_atom_site."):
                        columns.append(line.strip().split(".")[1])
                    elif line.startswith(("ATOM", "HETATM")) and columns:
                        atom = dict(zip(columns, line.split()))
                        kind = ("nucleotide" if atom["label_comp_id"] in ("ADP", "ATP") else
                                "dna" if atom["label_comp_id"] in ("DA", "DC", "DG", "DT") else None)
                        if kind and atom["type_symbol"] != "H":
                            found[kind].append([float(atom[name]) for name in ("Cartn_x", "Cartn_y", "Cartn_z")])
            return {kind: np.array(xyz) for kind, xyz in found.items()}

        arguments = read_arguments()
        paths = {state: find_structure_file(arguments.structures, state) for state in STATES}
        return (arguments,
                {n: read_alignment(arguments.alignments / f"mcm{n}.fasta.gz") for n in SUBUNITS},
                read_spans(arguments.out / "species.csv"),
                {state: read_cif_atoms(path) for state, path in paths.items()},
                {state: read_other_atoms(path) for state, path in paths.items()})

    def score_all(alignments, spans):
        """SUB-CONTROLLER: Both scores for every yeast residue, in every span"""

        def weigh_sequences(letters):
            """MODEL: Henikoff position-based weights, summing to 1 (TERMINAL)"""
            weights = np.zeros(len(letters))
            for column in letters.T:
                names, place, counts = np.unique(column, return_inverse=True, return_counts=True)
                share = 1.0 / (len(names) * counts[place])
                weights += np.where(column == "-", 0.0, share)
            return weights / weights.sum()

        def score_columns(letters, weights):
            """MODEL: Divergence from background and scaled entropy, each times the ungapped share (TERMINAL)"""
            shares = np.stack([((letters == letter) * weights[:, None]).sum(axis=0) for letter in LETTERS])
            ungapped = ((letters != "-") * weights[:, None]).sum(axis=0)
            p = (shares + PSEUDOCOUNT) / (shares.sum(axis=0) + PSEUDOCOUNT * len(LETTERS))
            q = (BACKGROUND / BACKGROUND.sum())[:, None]
            middle = (p + q) / 2
            divergence = 0.5 * (p * np.log2(p / middle)).sum(axis=0) + 0.5 * (q * np.log2(q / middle)).sum(axis=0)
            entropy = 1 + (p * np.log2(p)).sum(axis=0) / np.log2(len(LETTERS))
            return divergence * ungapped, entropy * ungapped

        scores = {}
        for n, (genera, letters) in alignments.items():
            scores[n] = {"residue": letters[0]}
            for span, members in spans.items():
                rows = letters[[genus in members for genus in genera]]
                weights = weigh_sequences(rows)
                scores[n][span], scores[n]["Entropy_" + span] = score_columns(rows, weights)
        return scores

    def place_residues(structures, others, alignments, mafft):
        """SUB-CONTROLLER: Exposure and neighbours of every modeled residue"""

        def lay_out_chains(chains):
            """MODEL: Mcm chains as (chain, ring, subunit) (TERMINAL)"""
            layout = [(chain, 1, int(chain)) for chain in RING_CHAINS]
            if all(chain in chains for chain in SECOND_RING_CHAINS.values()):
                layout += [(chain, 2, int(subunit)) for subunit, chain in SECOND_RING_CHAINS.items()]
            return layout

        def measure_area(chains, layout):
            """MODEL: Accessible area of every residue in the assembled complex (TERMINAL)"""
            xyz = np.vstack([chains[chain]["xyz"] for chain, _, _ in layout])
            radius = np.concatenate([[RADII.get(name[0], 1.7) for name in chains[chain]["atom"]]
                                     for chain, _, _ in layout]) + PROBE
            keys = [(ring, subunit, number) for chain, ring, subunit in layout
                    for number in chains[chain]["number"].tolist()]
            step = np.arange(SPHERE_POINTS) + 0.5
            height, turn = 1 - 2 * step / SPHERE_POINTS, np.pi * (1 + 5 ** 0.5) * step
            flat = np.sqrt(1 - height ** 2)
            sphere = np.column_stack([flat * np.cos(turn), flat * np.sin(turn), height])
            neighbours = cKDTree(xyz).query_ball_point(xyz, radius + radius.max())
            area = {}
            for index, near in enumerate(neighbours):
                near = np.array([other for other in near if other != index])
                points = xyz[index] + radius[index] * sphere
                free = (((points[:, None] - xyz[near]) ** 2).sum(axis=2) >= radius[near] ** 2).all(axis=1)
                area[keys[index]] = area.get(keys[index], 0.0) + 4 * np.pi * radius[index] ** 2 * free.mean()
            return area

        def find_touched(chains, layout, atoms):
            """MODEL: Residues with an atom within the contact distance of the given atoms (TERMINAL)"""
            if len(atoms) == 0:
                return set()
            tree = cKDTree(atoms)
            return {(ring, subunit, number) for chain, ring, subunit in layout
                    for number in chains[chain]["number"][tree.query(chains[chain]["xyz"])[0] <= CONTACT].tolist()}

        def carry_between_subunits(touched, alignments, mafft):
            """MODEL: The aligned residues of all six subunits at every position near a nucleotide (TERMINAL)"""
            text = "".join(f">{n}\n{''.join(alignments[n][1][0])}\n" for n in SUBUNITS)
            result = subprocess.run([mafft, "--maxiterate", "1000", "--localpair", "--quiet", "-"], input=text,
                                    capture_output=True, text=True, check=True).stdout
            columns = {}
            for block in result.split(">")[1:]:
                name, _, sequence = block.partition("\n")
                number = 0
                for column, letter in enumerate(sequence.replace("\n", "")):
                    if letter != "-":
                        number += 1
                        columns[int(name), number] = column
            wanted = {columns[key] for key in touched}
            return {key for key, column in columns.items() if column in wanted}

        layouts = {state: lay_out_chains(chains) for state, chains in structures.items()}
        near = {kind: {(subunit, number) for state, chains in structures.items()
                       for _, subunit, number in find_touched(chains, layouts[state], others[state][kind])}
                for kind in ("nucleotide", "dna")}
        partners = {name: (state, find_touched(structures[state], layouts[state], structures[state][chain]["xyz"]))
                    for name, (state, chain) in ALL_PARTNERS.items()}
        return (layouts, {state: measure_area(chains, layouts[state]) for state, chains in structures.items()},
                near["nucleotide"], carry_between_subunits(near["nucleotide"], alignments, mafft), near["dna"], partners)

    def write_outputs(folder, scores, structures, places):
        """SUB-CONTROLLER: Save the residue scores and the residue places"""

        def list_scores(scores, seen, atpase, dna):
            """MODEL: One row per yeast residue (TERMINAL)"""
            return [{"Subunit": f"MCM{n}", "Residue_Number": place + 1, "Residue": letter,
                     **{key: round(float(values[place]), 4) for key, values in scores[n].items() if key != "residue"},
                     "Near_Nucleotide": int((n, place + 1) in seen), "ATPase_Site": int((n, place + 1) in atpase),
                     "Near_DNA": int((n, place + 1) in dna)}
                    for n in SUBUNITS for place, letter in enumerate(scores[n]["residue"])]

        def list_places(scores, structures, layouts, areas, partners):
            """MODEL: One row per modeled residue, with its score ranked within its subunit's surface (TERMINAL)"""
            rows = []
            for state, chains in structures.items():
                for chain, ring, subunit in layouts[state]:
                    names = {number: name for number, (_, name) in chains[chain]["ca"].items()}
                    for number, name in names.items():
                        if scores[subunit]["residue"][number - 1] != NAME_LETTERS[name]:
                            raise ValueError(f"{state} chain {chain} residue {number} does not match the sequence")
                    exposed = {number: 100 * areas[state][ring, subunit, number] / MAX_AREA[name]
                               for number, name in names.items()}
                    surface = np.array([number for number, share in exposed.items() if share >= SURFACE])
                    ranked = np.sort(scores[subunit]["Fungi"][surface - 1])
                    for number in sorted(names):
                        score = scores[subunit]["Fungi"][number - 1]
                        rank = (np.searchsorted(ranked, score, "left") + np.searchsorted(ranked, score, "right")) / 2
                        rows.append({"State": state, "Ring": ring, "Subunit": f"MCM{subunit}", "Residue_Number": number,
                                     "Exposed_Percent": round(exposed[number], 1),
                                     "Surface": int(exposed[number] >= SURFACE),
                                     "Surface_Percentile": round(100 * rank / len(ranked), 1),
                                     "Partners": " ".join(name for name, (home, touched) in partners.items()
                                                          if home == state and (ring, subunit, number) in touched)})
            return rows

        def save_table(path, rows):
            """VIEW: Write rows to a CSV file (TERMINAL)"""
            with open(path, "w", newline="") as handle:
                writer = csv.DictWriter(handle, fieldnames=list(rows[0]), lineterminator="\n")
                writer.writeheader()
                writer.writerows(rows)

        layouts, areas, seen, atpase, dna, partners = places
        save_table(folder / "residue_conservation.csv", list_scores(scores, seen, atpase, dna))
        save_table(folder / "residue_places.csv", list_places(scores, structures, layouts, areas, partners))

    arguments, alignments, spans, structures, others = load_inputs()
    write_outputs(arguments.out, score_all(alignments, spans), structures,
                  place_residues(structures, others, alignments, arguments.mafft))


if __name__ == "__main__":
    main()
