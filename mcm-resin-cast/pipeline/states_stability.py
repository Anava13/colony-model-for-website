"""Ask whether the pockets a partner occupies are the ones that keep their shape across states.

    python states_stability.py --results results/states --out results/states

Each pocket of a structure that holds a partner is followed into the other two casts by its
lining residues, which gives a factor by which its space changes. This compares that factor
for the pockets a partner reaches against the rest of the same cast, first as it stands and
then with every occupied pocket set against the unoccupied pockets closest to it in size,
because large pockets change by a smaller factor in every cast, including 5BK4, where no
partner is bound.

Reads state_carried.csv, state_pockets.csv, state_partners.csv and state_summary.json, writes
state_stability.csv, state_stability_compare.csv and state_changed_partners.csv.

Needs scipy as well as numpy.
"""

import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path

import numpy as np
from scipy.stats import hypergeom, mannwhitneyu, spearmanr

WITH_PARTNERS = ("7p5z", "3jc5")    # the casts that hold a partner and can be followed out of
CLOSED_ROUTES = (("5bk4", "7p5z"), ("5bk4", "7p5z-2"))   # the closed ring against itself
MATCHES = 5                         # unoccupied pockets matched to each occupied one, by size
DRAWS = 20000                       # bootstrap and permutation draws
SEED = 20261231
LATER = "5v8f"            # cast after these comparisons were made, and left out of them


def main():
    """CONTROLLER: Read the state tables, measure stability against occupancy, save the comparison"""

    def load_inputs():
        """SUB-CONTROLLER: Read arguments and the committed state tables"""

        def read_arguments():
            """MODEL: Parse the command line (TERMINAL)"""
            parser = argparse.ArgumentParser(description=__doc__,
                                             formatter_class=argparse.RawDescriptionHelpFormatter)
            for name in ("--results", "--out"):
                parser.add_argument(name, type=Path, required=True)
            return parser.parse_args()

        def read_table(path):
            """MODEL: One CSV file as a list of rows (TERMINAL)"""
            with open(path, newline="") as handle:
                return [row for row in csv.DictReader(handle) if LATER not in (row.get("State"), row.get("Carried_To"))]

        def read_summary(path):
            """MODEL: The committed summary numbers (TERMINAL)"""
            with open(path) as handle:
                return json.load(handle)

        arguments = read_arguments()
        return (arguments,
                read_table(arguments.results / "state_carried.csv"),
                read_table(arguments.results / "state_pockets.csv"),
                read_table(arguments.results / "state_partners.csv"),
                read_summary(arguments.results / "state_summary.json"))

    def describe_pockets(carried, pockets, partners):
        """SUB-CONTROLLER: One record per pocket: its size, who reaches it, how far its space moves"""

        def collect_changes(carried):
            """MODEL: Log2 change of space per pocket and route (TERMINAL)"""
            changes = defaultdict(dict)
            for row in carried:
                if row["Ratio"]:
                    value = abs(np.log2(max(float(row["Ratio"]), 0.01)))
                    changes[row["State"], row["Pocket"]][row["Carried_To"]] = value
            return changes

        def collect_partners(partners):
            """MODEL: The partners reaching each pocket, with their atom counts (TERMINAL)"""
            reached = defaultdict(list)
            for row in partners:
                reached[row["State"], row["Pocket"]].append(
                    (row["Partner"], int(row["Partner_Atoms_Within_2A"])))
            return reached

        def collect_volumes(pockets):
            """MODEL: The space of each pocket in its own cast (TERMINAL)"""
            return {(row["State"], row["Pocket"]): float(row["Volume_A3"]) for row in pockets}

        changes, reached, volumes = (collect_changes(carried), collect_partners(partners),
                                     collect_volumes(pockets))
        records = []
        for (state, pocket), routes in changes.items():
            records.append({"state": state, "pocket": pocket, "volume": volumes[state, pocket],
                            "routes": routes, "change": float(np.mean(list(routes.values()))),
                            "partners": reached.get((state, pocket), [])})
        return records, reached

    def compare_sets(records, generator):
        """SUB-CONTROLLER: Occupied against the rest, as it stands and matched for size"""

        def split(records, state):
            """MODEL: The occupied and unoccupied records of one cast (TERMINAL)"""
            here = [record for record in records if record["state"] == state]
            return ([record for record in here if record["partners"]],
                    [record for record in here if not record["partners"]])

        def rank_difference(occupied, rest):
            """MODEL: Rank biserial correlation, negative where occupied pockets move less (TERMINAL)"""
            statistic = mannwhitneyu(occupied, rest, alternative="two-sided")[0]
            return 2 * statistic / (len(occupied) * len(rest)) - 1

        def test_as_it_stands(occupied, rest):
            """MODEL: The comparison with no control, with a bootstrap interval (TERMINAL)"""
            here = np.array([record["change"] for record in occupied])
            there = np.array([record["change"] for record in rest])
            draws = [rank_difference(generator.choice(here, len(here)),
                                     generator.choice(there, len(there))) for _ in range(DRAWS)]
            return {"effect": rank_difference(here, there),
                    "low": float(np.percentile(draws, 2.5)), "high": float(np.percentile(draws, 97.5)),
                    "p": float(mannwhitneyu(here, there, alternative="two-sided")[1]),
                    "occupied_median": float(np.median(here)), "rest_median": float(np.median(there))}

        def match_by_size(occupied, rest):
            """MODEL: The unoccupied pockets nearest each occupied one in log space (TERMINAL)"""
            return [(record, sorted(rest, key=lambda other:
                                    abs(np.log(other["volume"]) - np.log(record["volume"])))[:MATCHES])
                    for record in occupied]

        def test_matched(pairs):
            """MODEL: Occupied against its matched controls, by permutation within each group (TERMINAL)"""
            def spread(group):
                return [record["change"] for record in group]

            differences = [record["change"] - float(np.median(spread(controls)))
                           for record, controls in pairs]
            statistic = float(np.mean(differences))
            null = []
            for _ in range(DRAWS):
                drawn = []
                for record, controls in pairs:
                    pool = [record["change"]] + spread(controls)
                    taken = int(generator.integers(len(pool)))
                    drawn.append(pool[taken] - float(np.median([pool[index] for index in range(len(pool))
                                                                if index != taken])))
                null.append(float(np.mean(drawn)))
            draws = [float(np.mean(generator.choice(differences, len(differences)))) for _ in range(DRAWS)]
            return {"difference": statistic,
                    "low": float(np.percentile(draws, 2.5)), "high": float(np.percentile(draws, 97.5)),
                    "p": float((np.sum(np.abs(null) >= abs(statistic)) + 1) / (DRAWS + 1))}

        def test_size(records, state):
            """MODEL: Whether space and change go together in one cast, labels aside (TERMINAL)"""
            here = [record for record in records if record["state"] == state]
            result = spearmanr([record["volume"] for record in here],
                               [record["change"] for record in here])
            return {"rho": float(result.statistic), "p": float(result.pvalue), "pockets": len(here)}

        comparisons = {}
        for state in WITH_PARTNERS:
            occupied, rest = split(records, state)
            comparisons[state] = {"occupied": occupied, "rest": rest,
                                  "plain": test_as_it_stands(occupied, rest),
                                  "matched": test_matched(match_by_size(occupied, rest)),
                                  "size": test_size(records, state),
                                  "occupied_volume": float(np.median([r["volume"] for r in occupied])),
                                  "rest_volume": float(np.median([r["volume"] for r in rest]))}
        comparisons["5bk4"] = {"size": test_size(records, "5bk4")}
        return comparisons

    def weigh_the_changed(carried, summary, reached, comparisons, generator):
        """SUB-CONTROLLER: Whether the pockets that change beyond the error are partner sites"""

        def reference_changes(carried):
            """MODEL: The change of every pocket between the two closed structures (TERMINAL)"""
            return np.array([abs(np.log2(max(float(row["Ratio"]), 0.01))) for row in carried
                             if row["Ratio"] and (row["State"], row["Carried_To"]) in CLOSED_ROUTES])

        def shake_the_error(reference):
            """MODEL: The error factor and how far resampling moves it (TERMINAL)"""
            draws = [np.percentile(generator.choice(reference, len(reference)), 95) for _ in range(DRAWS)]
            return {"factor": float(2 ** np.percentile(reference, 95)),
                    "low": float(2 ** np.percentile(draws, 2.5)),
                    "high": float(2 ** np.percentile(draws, 97.5)),
                    "pockets": len(reference)}

        def count_beyond(carried, factors):
            """MODEL: Pockets past each error factor, on the routes between closed ring and CMG (TERMINAL)"""
            counts = {}
            for route in (("5bk4", "3jc5"), ("3jc5", "5bk4")):
                values = [abs(np.log2(max(float(row["Ratio"]), 0.01))) for row in carried
                          if row["Ratio"] and (row["State"], row["Carried_To"]) == route]
                counts[route] = {"measured": len(values),
                                 **{name: int(np.sum(np.array(values) > np.log2(factor)))
                                    for name, factor in factors.items()}}
            return counts

        def list_changed(summary, reached):
            """MODEL: The flagged pockets, whether fully modeled, and any partner on them (TERMINAL)"""
            rows = []
            for state, found in summary["space"]["changed_in_cmg"].items():
                for pocket, detail in found.items():
                    rows.append({"state": state, "pocket": pocket, "factor": detail["factor"],
                                 "one_sided": detail["residues_in_one_model_only"],
                                 "partners": reached.get((state, pocket), []),
                                 "elsewhere": sorted({where for (where, name) in reached
                                                      if name == pocket and where != state})})
            return rows

        def weigh_overlap(rows, comparisons):
            """MODEL: How much overlap with partner sites chance alone would give (TERMINAL)"""
            weighed = {}
            for state in WITH_PARTNERS:
                flagged = [row for row in rows if row["state"] == state and not row["one_sided"]]
                occupied = len(comparisons[state]["occupied"])
                measured = comparisons[state]["size"]["pockets"]
                if flagged:
                    distribution = hypergeom(measured, occupied, len(flagged))
                    weighed[state] = {"flagged": len(flagged), "occupied": occupied, "measured": measured,
                                      "expected": float(distribution.mean()),
                                      "p_any": float(1 - distribution.pmf(0)),
                                      "found": sum(1 for row in flagged if row["partners"])}
            return weighed

        error = shake_the_error(reference_changes(carried))
        rows = list_changed(summary, reached)
        changed = {"error": error, "rows": rows,
                   "counts": count_beyond(carried, {"point": error["factor"], "low": error["low"],
                                                    "high": error["high"],
                                                    "committed": summary["space"]["error_factor_95th_percentile"]})}
        return changed, rows, weigh_overlap(rows, comparisons)

    def save_results(folder, records, comparisons, changed, rows, overlap, summary):
        """SUB-CONTROLLER: Write the per-pocket table, the comparison and the changed pockets"""

        def pocket_rows(records):
            """MODEL: One row per followed pocket (TERMINAL)"""
            ends = ("5bk4", "7p5z", "7p5z-2", "3jc5")
            return [{"State": record["state"], "Pocket": record["pocket"],
                     "Volume_A3": int(record["volume"]),
                     "Occupied": "yes" if record["partners"] else "",
                     "Partners": "; ".join(f"{name} {atoms}" for name, atoms in record["partners"]),
                     **{f"Change_Factor_In_{end}": (round(2 ** record["routes"][end], 3)
                                                    if end in record["routes"] else "")
                        for end in ends},
                     "Mean_Change_Factor": round(2 ** record["change"], 3)}
                    for record in sorted(records, key=lambda record: (record["state"], record["pocket"]))]

        def comparison_rows(comparisons):
            """MODEL: One row per measure, with its effect, interval and p value (TERMINAL)"""
            rows = []
            for state in WITH_PARTNERS:
                found = comparisons[state]
                plain, matched, size = found["plain"], found["matched"], found["size"]
                rows.append({"State": state, "Measure": "occupied against the rest, as it stands",
                             "Occupied": len(found["occupied"]), "Compared_With": len(found["rest"]),
                             "Occupied_Value": round(2 ** plain["occupied_median"], 3),
                             "Other_Value": round(2 ** plain["rest_median"], 3),
                             "Effect": round(plain["effect"], 3),
                             "Low": round(plain["low"], 3), "High": round(plain["high"], 3),
                             "P": float(f"{plain['p']:.3g}"),
                             "Note": "rank biserial of the mean change factor; negative where occupied pockets move less"})
                rows.append({"State": state, "Measure": f"occupied against the {MATCHES} unoccupied pockets nearest in size",
                             "Occupied": len(found["occupied"]), "Compared_With": MATCHES * len(found["occupied"]),
                             "Occupied_Value": round(2 ** plain["occupied_median"], 3), "Other_Value": "",
                             "Effect": round(matched["difference"], 3),
                             "Low": round(matched["low"], 3), "High": round(matched["high"], 3),
                             "P": float(f"{matched['p']:.3g}"),
                             "Note": "mean log2 difference from the matched pockets, by permutation within each group"})
                rows.append({"State": state, "Measure": "median space of occupied and of the rest",
                             "Occupied": len(found["occupied"]), "Compared_With": len(found["rest"]),
                             "Occupied_Value": int(found["occupied_volume"]),
                             "Other_Value": int(found["rest_volume"]), "Effect": "", "Low": "", "High": "",
                             "P": "", "Note": "cubic angstroms; the confound the matching controls"})
            for state in ("5bk4",) + WITH_PARTNERS:
                size = comparisons[state]["size"]
                rows.append({"State": state, "Measure": "space against change, every pocket, labels aside",
                             "Occupied": "", "Compared_With": size["pockets"], "Occupied_Value": "",
                             "Other_Value": "", "Effect": round(size["rho"], 3), "Low": "", "High": "",
                             "P": float(f"{size['p']:.3g}"),
                             "Note": "Spearman rho of space against mean change factor"})
            return rows

        def changed_rows(changed, rows, overlap, summary):
            """MODEL: One row per flagged pocket, plus the error and the counts behind it (TERMINAL)"""
            error, counts = changed["error"], changed["counts"]
            listed = [{"Item": f"{row['state']} {row['pocket']}",
                       "Value": row["factor"],
                       "Note": ("lining partly outside the other model, so it is not one of the nine"
                                if row["one_sided"] else "fully modeled") +
                               (f"; reached by {'; '.join(name for name, _ in row['partners'])}"
                                if row["partners"] else
                                "; 5BK4 holds no partner, so this pocket carries no occupancy label, and the "
                                "pocket of its name is unoccupied in 7P5Z and 3JC5" if row["state"] == "5bk4"
                                else "; no partner reaches it") +
                               (f"; the pocket of that name is occupied in {', '.join(row['elsewhere'])}"
                                if row["elsewhere"] else "")}
                      for row in sorted(rows, key=lambda row: (row["state"], -row["factor"]))]
            measured = [{"Item": f"pockets past the error on {start} to {end}",
                         "Value": values["committed"],
                         "Note": f"of {values['measured']} measured; {values['point']} past the factor recomputed "
                                 f"from this table, and between {values['high']} and {values['low']} across its "
                                 f"interval; about {round(0.05 * values['measured'], 1)} fall past a 95th "
                                 "percentile by chance"}
                        for (start, end), values in counts.items()]
            return [{"Item": "error factor, committed", "Value": summary["space"]["error_factor_95th_percentile"], "Note":
                     "95th percentile of the change between the two closed structures, from state_summary.json"},
                    {"Item": "flagged pockets that a partner reaches", "Value":
                     "; ".join(f"{state} {found['found']} of {found['flagged']}" for state, found in overlap.items()),
                     "Note": "; ".join(f"in {state} chance alone gives {found['expected']:.2f} of "
                                       f"{found['flagged']}, and at least one in {found['p_any']:.0%} of draws, "
                                       f"with {found['occupied']} occupied of {found['measured']}"
                                       for state, found in overlap.items()) +
                             "; the flagged pockets of 5BK4 carry no occupancy label at all"},
                    {"Item": "error factor, recomputed here", "Value": round(error["factor"], 2),
                     "Note": f"from {error['pockets']} followed pockets in state_carried.csv, whose ratios are "
                             "rounded to two places"},
                    {"Item": "error factor, resampling interval", "Value":
                     f"{error['low']:.2f} to {error['high']:.2f}", "Note":
                     "2.5th to 97.5th percentile over resampled pockets of the same two routes"},
                    *measured, *listed]

        def save_table(name, rows):
            """VIEW: Write rows to a CSV file (TERMINAL)"""
            with open(folder / name, "w", newline="") as handle:
                writer = csv.DictWriter(handle, fieldnames=list(rows[0]), lineterminator="\n")
                writer.writeheader()
                writer.writerows(rows)


        save_table("state_stability.csv", pocket_rows(records))
        save_table("state_stability_compare.csv", comparison_rows(comparisons))
        save_table("state_changed_partners.csv", changed_rows(changed, rows, overlap, summary))

    def report(comparisons, changed, overlap):
        """SUB-CONTROLLER: Say on the terminal what the tables hold"""

        def say_comparison(state, found):
            """VIEW: One cast's two comparisons (TERMINAL)"""
            plain, matched = found["plain"], found["matched"]
            print(f"{state}: {len(found['occupied'])} occupied of "
                  f"{len(found['occupied']) + len(found['rest'])} followed")
            print(f"  as it stands: occupied change x{2 ** plain['occupied_median']:.2f}, "
                  f"rest x{2 ** plain['rest_median']:.2f}, rank biserial {plain['effect']:+.2f} "
                  f"[{plain['low']:+.2f}, {plain['high']:+.2f}], p {plain['p']:.3f}")
            print(f"  median space: occupied {found['occupied_volume']:.0f} A3, "
                  f"rest {found['rest_volume']:.0f} A3")
            print(f"  matched for size: mean log2 difference {matched['difference']:+.3f} "
                  f"[{matched['low']:+.3f}, {matched['high']:+.3f}], p {matched['p']:.3f}")

        def say_size(state, size):
            """VIEW: Space against change in one cast (TERMINAL)"""
            print(f"  {state}: rho {size['rho']:+.2f}, p {size['p']:.2g}, {size['pockets']} pockets")

        def say_changed(changed, overlap):
            """VIEW: The flagged pockets and what chance would give (TERMINAL)"""
            error = changed["error"]
            print(f"error factor {error['factor']:.2f} recomputed, resampling interval "
                  f"{error['low']:.2f} to {error['high']:.2f}")
            for route, values in changed["counts"].items():
                print(f"  {route[0]} to {route[1]}: {values['committed']} past the committed factor, "
                      f"{values['high']} to {values['low']} across the interval, of {values['measured']}")
            for state, found in overlap.items():
                print(f"  {state}: {found['found']} of {found['flagged']} flagged pockets are partner sites; "
                      f"chance alone gives {found['expected']:.2f}, and at least one in "
                      f"{found['p_any']:.0%} of draws")

        for state in WITH_PARTNERS:
            say_comparison(state, comparisons[state])
        print("space against change, labels aside:")
        for state in ("5bk4",) + WITH_PARTNERS:
            say_size(state, comparisons[state]["size"])
        say_changed(changed, overlap)

    generator = np.random.default_rng(SEED)
    arguments, carried, pockets, partners, summary = load_inputs()
    records, reached = describe_pockets(carried, pockets, partners)
    comparisons = compare_sets(records, generator)
    changed, rows, overlap = weigh_the_changed(carried, summary, reached, comparisons, generator)
    save_results(arguments.out, records, comparisons, changed, rows, overlap, summary)
    report(comparisons, changed, overlap)


if __name__ == "__main__":
    main()
