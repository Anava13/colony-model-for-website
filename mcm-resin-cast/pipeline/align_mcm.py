"""Choose one fungal genome per genus and align its Mcm2 to Mcm7 to the yeast proteins.

    python align_mcm.py --sequences <folder> --mafft mafft --out data/conservation --results results/conservation

--sequences holds mcm2.tsv to mcm7.tsv, each downloaded from UniProt with the query

    (xref:interpro-<family>) AND (taxonomy_id:4751) AND (keyword:KW-1185)

    families   IPR008045 Mcm2, IPR008046 Mcm3, IPR008047 Mcm4, IPR008048 Mcm5, IPR008049 Mcm6, IPR008050 Mcm7
    4751       Fungi
    KW-1185    reference proteomes only
    fields     accession,organism_name,organism_id,lineage,fragment,length,reviewed,xref_proteomes,sequence

A sequence is kept if it is not marked a fragment, is 75% to 135% of the median length of its family,
and holds no more than 1% unknown residues. A genome is kept if all six proteins pass, so every subunit
is scored on the same species. Each genus gives one genome, the one whose six lengths sit closest to the
family medians, except Saccharomyces, which is always S. cerevisiae S288C. Genera are crowded with
near-identical genomes (Aspergillus, Fusarium), and one per genus keeps them from setting the score.

Writes mcm<n>.fasta.gz, aligned by MAFFT and cut to the columns of the yeast protein, and
species.csv, the genomes and accessions used.
"""

import argparse
import csv
import gzip
import subprocess
import sys
from pathlib import Path

import numpy as np

SUBUNITS = (2, 3, 4, 5, 6, 7)
YEAST = "559292"
YEAST_ENTRIES = {2: "P29469", 3: "P24279", 4: "P30665", 5: "P29496", 6: "P53091", 7: "P38132"}
SHORTEST, LONGEST, MOST_UNKNOWN = 0.75, 1.35, 0.01


def main():
    """CONTROLLER: Read the downloads, choose genomes, align each subunit, save"""

    def load_inputs():
        """SUB-CONTROLLER: Arguments and the six downloaded tables"""

        def read_arguments():
            """MODEL: Parse the command line (TERMINAL)"""
            parser = argparse.ArgumentParser(description=__doc__,
                                             formatter_class=argparse.RawDescriptionHelpFormatter)
            for name in ("--sequences", "--out", "--results"):
                parser.add_argument(name, type=Path, required=True)
            parser.add_argument("--mafft", default="mafft")
            return parser.parse_args()

        def read_download(path):
            """MODEL: One UniProt table as a list of rows (TERMINAL)"""
            csv.field_size_limit(sys.maxsize)
            with open(path, newline="") as handle:
                return list(csv.DictReader(handle, delimiter="\t"))

        arguments = read_arguments()
        return arguments, {n: read_download(arguments.sequences / f"mcm{n}.tsv") for n in SUBUNITS}

    def choose_genomes(tables):
        """SUB-CONTROLLER: One genome per genus with six usable proteins"""

        def filter_family(rows, yeast_entry):
            """MODEL: The best usable protein of one family per genome, with its distance from the median length (TERMINAL)"""
            whole = [row for row in rows if not row["Fragment"]]
            median = float(np.median([int(row["Length"]) for row in whole]))
            best = {}
            for row in whole:
                ratio = int(row["Length"]) / median
                if not SHORTEST <= ratio <= LONGEST:
                    continue
                if row["Sequence"].count("X") > MOST_UNKNOWN * len(row["Sequence"]):
                    continue
                distance = -1.0 if row["Entry"] == yeast_entry else abs(np.log(ratio))
                taxon = row["Organism (ID)"]
                if taxon not in best or (distance, row["Entry"]) < (best[taxon][0], best[taxon][1]["Entry"]):
                    best[taxon] = (distance, row)
            return best

        def pick_per_genus(families):
            """MODEL: The genome of each genus closest to the median lengths (TERMINAL)"""
            chosen = {}
            for taxon in set.intersection(*(set(best) for best in families.values())):
                rows = {n: families[n][taxon][1] for n in SUBUNITS}
                ranks = {}
                for part in rows[2]["Taxonomic lineage"].split(", "):
                    name, _, rank = part.rpartition(" (")
                    ranks[rank.rstrip(")")] = name
                genus = ranks.get("genus") or rows[2]["Organism"].split()[0]
                distance = -1.0 if taxon == YEAST else sum(families[n][taxon][0] for n in SUBUNITS)
                if genus not in chosen or (distance, taxon) < chosen[genus][:2]:
                    chosen[genus] = (distance, taxon, ranks, rows)
            return chosen

        return pick_per_genus({n: filter_family(tables[n], YEAST_ENTRIES[n]) for n in SUBUNITS})

    def align_all(chosen, mafft):
        """SUB-CONTROLLER: Align each subunit and cut it to the yeast columns"""

        def run_mafft(records, mafft):
            """MODEL: Aligned sequences, keyed by genus (TERMINAL)"""
            text = "".join(f">{index}\n{sequence}\n" for index, (_, sequence) in enumerate(records))
            result = subprocess.run([mafft, "--retree", "2", "--maxiterate", "2", "--thread", "4", "--quiet", "--anysymbol", "-"],
                                    input=text, capture_output=True, text=True, check=True).stdout
            aligned = {}
            for block in result.split(">")[1:]:
                index, _, sequence = block.partition("\n")
                aligned[records[int(index)][0]] = sequence.replace("\n", "").upper()
            return aligned

        def cut_to_yeast(aligned):
            """MODEL: Only the columns where the yeast protein has a residue (TERMINAL)"""
            keep = [place for place, letter in enumerate(aligned["Saccharomyces"]) if letter != "-"]
            return {genus: "".join(sequence[place] for place in keep) for genus, sequence in aligned.items()}

        order = ["Saccharomyces"] + sorted(set(chosen) - {"Saccharomyces"})
        return {n: cut_to_yeast(run_mafft([(genus, chosen[genus][3][n]["Sequence"]) for genus in order], mafft))
                for n in SUBUNITS}

    def write_outputs(arguments, chosen, alignments):
        """SUB-CONTROLLER: Save the alignments and the species table"""

        def list_species(chosen, alignments):
            """MODEL: One row per genome, with identity to yeast over aligned residues (TERMINAL)"""
            rows = []
            for genus in alignments[2]:
                _, taxon, ranks, proteins = chosen[genus]
                row = {"Genus": genus, "Organism": proteins[2]["Organism"], "Taxon_ID": taxon,
                       "Phylum": ranks.get("phylum", ""), "Subphylum": ranks.get("subphylum", ""),
                       "Class": ranks.get("class", ""), "Family": ranks.get("family", "")}
                for n in SUBUNITS:
                    pairs = [(a, b) for a, b in zip(alignments[n]["Saccharomyces"], alignments[n][genus]) if b != "-"]
                    row[f"Mcm{n}_UniProt"] = proteins[n]["Entry"]
                    row[f"Mcm{n}_Identity_Percent"] = round(100 * sum(a == b for a, b in pairs) / len(pairs), 1)
                rows.append(row)
            return rows

        def save_alignment(path, aligned):
            """VIEW: One gzipped FASTA file (TERMINAL)"""
            text = "".join(f">{genus.replace(' ', '_')}\n{sequence}\n" for genus, sequence in aligned.items())
            path.write_bytes(gzip.compress(text.encode(), mtime=0))

        def save_table(path, rows):
            """VIEW: Write rows to a CSV file (TERMINAL)"""
            with open(path, "w", newline="") as handle:
                writer = csv.DictWriter(handle, fieldnames=list(rows[0]), lineterminator="\n")
                writer.writeheader()
                writer.writerows(rows)

        for folder in (arguments.out, arguments.results):
            folder.mkdir(parents=True, exist_ok=True)
        for n in SUBUNITS:
            save_alignment(arguments.out / f"mcm{n}.fasta.gz", alignments[n])
        save_table(arguments.results / "species.csv", list_species(chosen, alignments))

    arguments, tables = load_inputs()
    chosen = choose_genomes(tables)
    write_outputs(arguments, chosen, align_all(chosen, arguments.mafft))


if __name__ == "__main__":
    main()
