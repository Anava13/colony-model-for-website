"""Tables and summary numbers for match_states.py."""

import csv
import json
from collections import Counter

import numpy as np
from scipy.stats import mannwhitneyu

from line_pockets import CLASSES

ERROR_PERCENTILE = 90    # of the change between 5BK4 and 7P5Z, taken as the error of the method


def write_tables(folder, casts, structures, matches, names, partner_rows, reasons, carried):
    """CONTROLLER: Describe the pockets, compare them, summarize, save"""

    def describe_pocket(entry, pocket):
        """MODEL: Volume, lining classes and share of the second ring for one pocket (TERMINAL)"""
        cast, structure = casts[entry], structures[entry]
        faces, second = Counter(), 0
        for (ring, subunit, number), count in cast["linings"][pocket].items():
            faces[structure[ring, subunit]["ca"][number][1]] += count
            second += count if ring == 2 else 0
        total = sum(faces.values())
        return {"volume": len(cast["points"][pocket]), "residues": len(cast["linings"][pocket]),
                "second": 100 * second / total,
                "classes": [100 * sum(faces[name] for name in members) / total for members in CLASSES.values()]}

    def compare_pairs(details):
        """SUB-CONTROLLER: One row per group of linked pockets, for every pair of states"""

        def list_lining(entry, pockets, common):
            """MODEL: Lining residues of a group of pockets that both structures model (TERMINAL)"""
            return {residue for pocket in pockets for residue in casts[entry]["linings"][pocket] if residue in common}

        rows = []
        for (first, second), match in matches.items():
            common = casts[first]["modeled"] & casts[second]["modeled"]
            for ones, twos, relation in match["groups"]:
                left, right = list_lining(first, ones, common), list_lining(second, twos, common)
                volumes = [sum(details[entry, pocket]["volume"] for pocket in pockets)
                           for entry, pockets in ((first, ones), (second, twos))]
                shift = None
                if relation == "kept":
                    shift = max(abs(a - b) for a, b in zip(details[first, ones[0]]["classes"],
                                                           details[second, twos[0]]["classes"]))
                rows.append({
                    "First": first, "Second": second, "Relation": relation,
                    "First_Pockets": " ".join(names[first][pocket] for pocket in ones),
                    "Second_Pockets": " ".join(names[second][pocket] for pocket in twos),
                    "First_Volume_A3": volumes[0], "Second_Volume_A3": volumes[1],
                    "Log2_Volume_Ratio": round(float(np.log2(volumes[1] / volumes[0])), 2) if all(volumes) else None,
                    "Residues_In_Both": len(left & right), "Residues_Lost": len(left - right),
                    "Residues_Gained": len(right - left),
                    "Largest_Class_Shift_Percent": None if shift is None else round(shift, 1),
                    "Reason": reasons.get((first, second, 0, ones[0])) if ones and not twos
                    else reasons.get((first, second, 1, twos[0])) if twos and not ones else None})
        return rows

    def summarize(rows, details):
        """MODEL: Counts per pair, the error of the method, and each measure tested against it (TERMINAL)"""
        def pick(first, second, key):
            return np.array([abs(row[key]) if key.startswith("Log2") else row[key] for row in rows
                             if row["First"] == first and row["Second"] == second and row["Relation"] == "kept"])
        def turnover(first, second):
            return np.array([1 - row["Residues_In_Both"]
                             / (row["Residues_In_Both"] + row["Residues_Lost"] + row["Residues_Gained"])
                             for row in rows if row["First"] == first and row["Second"] == second
                             and row["Relation"] == "kept"])
        error = {"volume_log2": float(np.percentile(pick("5bk4", "7p5z", "Log2_Volume_Ratio"), ERROR_PERCENTILE)),
                 "class_shift": float(np.percentile(pick("5bk4", "7p5z", "Largest_Class_Shift_Percent"),
                                                    ERROR_PERCENTILE)),
                 "lining_turnover": float(np.percentile(turnover("5bk4", "7p5z"), ERROR_PERCENTILE))}
        summary = {"error_90th_percentile": {key: round(value, 3) for key, value in error.items()}, "pairs": {}}
        for (first, second), match in matches.items():
            volume, shift, turned = (pick(first, second, "Log2_Volume_Ratio"),
                                     pick(first, second, "Largest_Class_Shift_Percent"), turnover(first, second))
            totals = [sum(casts[entry]["home"][pocket][0] == 1 for pocket in casts[entry]["linings"])
                      for entry in (first, second)]
            pair = {"pockets": totals, "mutual_best": len(match["mutual"]),
                    "mutual_share": round(2 * len(match["mutual"]) / sum(totals), 3),
                    "relations": dict(Counter(row["Relation"] for row in rows
                                              if row["First"] == first and row["Second"] == second)),
                    "reasons": {f"only in {entry}": dict(Counter(reason for (a, b, at, _), reason in reasons.items()
                                                                 if (a, b, at) == (first, second, side)))
                                for side, entry in enumerate((first, second))},
                    "median_volume_factor": round(float(2 ** np.median(volume)), 2),
                    "median_class_shift": round(float(np.median(shift)), 1),
                    "median_lining_turnover": round(float(np.median(turned)), 3),
                    "kept_beyond_error": {"volume": int((volume > error["volume_log2"]).sum()),
                                          "class": int((shift > error["class_shift"]).sum()),
                                          "lining": int((turned > error["lining_turnover"]).sum()),
                                          "of": len(volume)}}
            if (first, second) != ("5bk4", "7p5z"):
                pair["p_against_error"] = {
                    name: float(f"{mannwhitneyu(here, there, alternative='greater')[1]:.2g}")
                    for name, here, there in (
                        ("volume", volume, pick("5bk4", "7p5z", "Log2_Volume_Ratio")),
                        ("class", shift, pick("5bk4", "7p5z", "Largest_Class_Shift_Percent")),
                        ("lining", turned, turnover("5bk4", "7p5z")))}
            summary["pairs"][f"{first} to {second}"] = pair
        return summary

    def list_pockets(details):
        """MODEL: One row per named pocket (TERMINAL)"""
        reached = {}
        for row in partner_rows:
            reached.setdefault((row["entry"], row["pocket"]), []).append(f"{row['partner']} {row['atoms']}")
        return [{"State": entry, "Pocket": names[entry][pocket], "Cast_Number": pocket,
                 "Subunit": f"MCM{casts[entry]['home'][pocket][1]}", "Volume_A3": detail["volume"],
                 "Lining_Residues": detail["residues"], "Second_Ring_Percent": round(detail["second"], 1),
                 **{f"{name.capitalize()}_Percent": round(value, 1) for name, value in zip(CLASSES, detail["classes"])},
                 "Partner_Atoms": "; ".join(reached.get((entry, pocket), []))}
                for (entry, pocket), detail in sorted(details.items(), key=lambda item: (item[0][0], names[item[0][0]][item[0][1]]))]

    def list_residues(details):
        """MODEL: One row per pocket and lining residue (TERMINAL)"""
        return [{"State": entry, "Pocket": names[entry][pocket], "Ring": ring, "Residue_Subunit": f"MCM{subunit}",
                 "Residue_Number": number, "Residue": structures[entry][ring, subunit]["ca"][number][1],
                 "Voxels_Faced": faces}
                for entry, pocket in details for (ring, subunit, number), faces in
                sorted(casts[entry]["linings"][pocket].items(), key=lambda item: -item[1])]

    def list_carried():
        """MODEL: One row per pocket and structure its lining was carried into (TERMINAL)"""
        return [{"State": start, "Pocket": names[start][pocket], "Carried_To": end,
                 "Lining_Modeled_Percent": round(100 * row["modeled"], 1), "Space_Here_A3": row["here"],
                 "Space_There_A3": row["there"], "Ratio": None if row["ratio"] is None else round(row["ratio"], 2),
                 "Beyond_Error": pocket in carried["changes"].get(start, {}) if "3jc5" in (start, end) and "5v8f" not in (start, end) else None}
                for (start, end), rows in carried["routes"].items() for pocket, row in rows.items()]

    def summarize_carried():
        """MODEL: How much of each pocket's space is kept, and which pockets change by more than the error (TERMINAL)"""
        def changes(route):
            return np.array([abs(np.log2(max(row["ratio"], 0.01))) for row in carried["routes"][route].values()
                             if row["ratio"] is not None])
        summary = {"error_factor_95th_percentile": round(2 ** carried["error"], 2), "routes": {}}
        for (start, end), rows in carried["routes"].items():
            ratios = np.array([row["ratio"] for row in rows.values() if row["ratio"] is not None])
            summary["routes"][f"{start} to {end}"] = {
                "pockets": len(rows), "lining_not_modeled": sum(row["here"] is None for row in rows.values()),
                "measured": len(ratios), "median_ratio": round(float(np.median(ratios)), 2),
                "median_change_factor": round(float(2 ** np.median(changes((start, end)))), 2),
                "lowest_ratio": round(float(ratios.min()), 2), "highest_ratio": round(float(ratios.max()), 2),
                "beyond_error": int((changes((start, end)) > carried["error"]).sum())}
        summary["p_cmg_change_exceeds_closed"] = float(
            f"{mannwhitneyu(changes(('5bk4', '3jc5')), changes(('5bk4', '7p5z')), alternative='greater')[1]:.2g}")
        summary["changed_in_cmg"] = {entry: {names[entry][pocket]: {"factor": round(2 ** value, 2),
                                                                     "residues_in_one_model_only": carried["one_sided"][entry, pocket]}
                                             for pocket, value in
                                             sorted(found.items(), key=lambda item: -abs(item[1]))}
                                     for entry, found in carried["changes"].items()}
        return summary

    def list_partners():
        """MODEL: One row per partner and pocket it reaches in its own structure (TERMINAL)"""
        return [{"Partner": row["partner"], "State": row["entry"], "Pocket": names[row["entry"]][row["pocket"]],
                 "Subunit": f"MCM{casts[row['entry']]['home'][row['pocket']][1]}",
                 "Partner_Atoms_Within_2A": row["atoms"],
                 "Lining_Touched_Percent": round(100 * row["touched_share"], 1)}
                for row in sorted(partner_rows, key=lambda row: (row["partner"], -row["atoms"]))]

    def save_table(name, rows):
        """VIEW: Write rows to a CSV file (TERMINAL)"""
        with open(folder / name, "w", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=list(rows[0]), lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)

    folder.mkdir(parents=True, exist_ok=True)
    details = {(entry, pocket): describe_pocket(entry, pocket) for entry in names for pocket in names[entry]}
    comparisons = compare_pairs(details)
    summary = {"space": summarize_carried(), **summarize(comparisons, details)}
    save_table("state_pockets.csv", list_pockets(details))
    save_table("state_residues.csv", list_residues(details))
    save_table("state_matches.csv", comparisons)
    save_table("state_carried.csv", list_carried())
    save_table("state_partners.csv", list_partners())
    (folder / "state_summary.json").write_text(json.dumps(summary, indent=1) + "\n")
    print(json.dumps(summary, indent=1))
