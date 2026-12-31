"""Ask whether the pockets a partner occupies differ in shape from the pockets with no partner.

    python shape_signature.py --shape ../results/shape --out ../results/shape

The 19 occupied pockets are compared against the 443 pockets of the same three casts that no
placed partner reaches. Those 443 are unlabelled and not negatives: a pocket with no partner
assigned may hold a partner nobody has solved a structure for. So every number here answers
"how unusual is an occupied pocket against the whole population", and none of them answers
"does this pocket bind". Treating the unlabelled set as negatives pulls a measured separation
down, because any occupied pocket hiding among them is scored as a mistake, so an area under
the curve reported this way is a floor and not an estimate.

Writes:

    shape_compare.csv     per measure: medians, the area under the curve with a bootstrap
                          interval, a rank-sum p value, Holm across the eleven measures, the
                          rank correlation with volume, the same test on the residual after
                          volume is regressed out, and the same test against the five
                          unlabelled pockets nearest each occupied one in volume
    shape_classifier.csv  cross-validated area under the curve for volume alone, for the two
                          measures of how open a pocket is, and for all eleven measures, each
                          by five-fold splits over pockets and by holding out one whole patch
                          of occupied pockets at a time, against a null of patches drawn from
                          the unlabelled pockets
    shape_summary.json    the volume distribution, how many modes its density estimate has,
                          and what a score built on volume would do to the Mcm2 and Mcm5
                          pockets of 5BK4

Needs scipy and scikit-learn as well as numpy.
"""

import argparse
import csv
import json
from pathlib import Path

import numpy as np
from scipy.stats import gaussian_kde, mannwhitneyu, spearmanr
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import RepeatedStratifiedKFold
from sklearn.preprocessing import StandardScaler

MEASURES = ("Volume_A3", "Protein_Area_A2", "Mouth_Area_A2", "Enclosure", "Area_Per_Volume",
            "Sphericity", "Depth_A", "Widest_Probe_A", "Elongation", "Flatness", "Mean_Curvature")
LOGGED = ("Volume_A3", "Protein_Area_A2", "Mouth_Area_A2", "Depth_A", "Widest_Probe_A")
DRAWS = 10000            # bootstrap resamples of each set
REPEATS = 40             # times the five-fold split is repeated
SHUFFLES = 200           # label shuffles for the null
MATCHES = 5              # unlabelled pockets matched on volume to each occupied one
DRAWN_PATCHES = 20000    # random patches of the same sizes drawn for the null
SPLITS = 20              # ways the unlabelled pockets are split when one patch is held out
SEED = 20261231


def main():
    """CONTROLLER: Read the measures, compare the two sets, score a classifier, write three files"""

    def load_inputs():
        """SUB-CONTROLLER: Arguments and the measured pockets"""

        def read_arguments():
            """MODEL: Parse the command line (TERMINAL)"""
            parser = argparse.ArgumentParser(description=__doc__,
                                             formatter_class=argparse.RawDescriptionHelpFormatter)
            for name in ("--shape", "--out"):
                parser.add_argument(name, type=Path, required=True)
            return parser.parse_args()

        def read_pockets(path):
            """MODEL: One row per pocket, numbers parsed (TERMINAL)"""
            with open(path, newline="") as handle:
                rows = list(csv.DictReader(handle))
            for row in rows:
                for name in MEASURES:
                    row[name] = float(row[name])
                for name in ("Partner_Atoms", "Occupied", "In_Comparison"):
                    row[name] = int(row[name])
            return rows

        def read_neighbours(path):
            """MODEL: For every pocket, the pockets of its own cast that share a face with it (TERMINAL)"""
            touching = {}
            with open(path, newline="") as handle:
                for row in csv.DictReader(handle):
                    first, second = (row["State"], row["Pocket"]), (row["State"], row["Neighbour"])
                    touching.setdefault(first, set()).add(second)
                    touching.setdefault(second, set()).add(first)
            return touching

        arguments = read_arguments()
        return (arguments, read_pockets(arguments.shape / "pocket_shape.csv"),
                read_neighbours(arguments.shape / "pocket_neighbours.csv"))

    def build_table(rows):
        """MODEL: The measures as a matrix, skewed ones on a log scale, missing depth filled (TERMINAL)

        A pocket whose wall lies everywhere within 4.5 A of the protein has no mouth and so no
        depth; its depth is filled with the median, which the mouth area already records as zero.
        """
        table = np.array([[row[name] for name in MEASURES] for row in rows], dtype=float)
        for place, name in enumerate(MEASURES):
            if name in LOGGED:
                column = table[:, place]
                table[:, place] = np.log10(np.where(np.isnan(column), np.nan, column) + 1)
        for place in range(table.shape[1]):
            column = table[:, place]
            column[np.isnan(column)] = np.nanmedian(column)
        return table

    def compare_measures(table, occupied, inside):
        """SUB-CONTROLLER: Each measure on its own, before and after volume is held still"""

        def separate(values, against=None):
            """MODEL: Area under the curve, its bootstrap interval, and a rank-sum p value (TERMINAL)"""
            first = values[occupied & inside]
            second = values[~occupied & inside] if against is None else values[against]
            labels = np.concatenate([np.ones(len(first)), np.zeros(len(second))])
            p = mannwhitneyu(first, second, alternative="two-sided").pvalue
            draws = np.empty(DRAWS)
            for draw in range(DRAWS):
                resampled = np.concatenate([random.choice(first, len(first)),
                                            random.choice(second, len(second))])
                draws[draw] = rank_area(resampled, labels)
            low, high = np.percentile(draws, [2.5, 97.5])
            return rank_area(np.concatenate([first, second]), labels), float(low), float(high), float(p)

        def match_on_size(volume):
            """MODEL: The five unlabelled pockets nearest each occupied one in log volume (TERMINAL)"""
            taken = []
            unlabelled = np.flatnonzero(~occupied & inside)
            for place in np.flatnonzero(occupied & inside):
                order = unlabelled[np.argsort(np.abs(volume[unlabelled] - volume[place]))]
                taken += [near for near in order if near not in taken][:MATCHES]
            return np.array(sorted(taken))

        def take_volume_out(values, volume):
            """MODEL: What is left of a measure once a straight line in log volume is removed (TERMINAL)"""
            line = np.polyfit(volume[inside], values[inside], 1)
            return values - np.polyval(line, volume)

        volume = table[:, MEASURES.index("Volume_A3")]
        matched = match_on_size(volume)
        rows = []
        for place, name in enumerate(MEASURES):
            values = table[:, place]
            area, low, high, p = separate(values)
            same_size = (None, None, None, None) if name == "Volume_A3" else separate(values, matched)
            if name == "Volume_A3":
                held = (None, None, None, None)
            else:
                held = separate(take_volume_out(values, volume))
            rows.append({"Measure": name,
                         "Occupied_Median": round(float(np.median(values[occupied & inside])), 4),
                         "Unlabelled_Median": round(float(np.median(values[~occupied & inside])), 4),
                         "Area_Under_Curve": round(area, 3),
                         "Interval_Low": round(low, 3), "Interval_High": round(high, 3),
                         "P_Value": float(f"{p:.3g}"), "Holm_P_Value": None,
                         "Spearman_With_Volume": round(float(spearmanr(values[inside], volume[inside])[0]), 3),
                         "Volume_Held_Area": None if held[0] is None else round(held[0], 3),
                         "Volume_Held_Interval_Low": None if held[1] is None else round(held[1], 3),
                         "Volume_Held_Interval_High": None if held[2] is None else round(held[2], 3),
                         "Volume_Held_P_Value": None if held[3] is None else float(f"{held[3]:.3g}"),
                         "Size_Matched_Pockets": len(matched),
                         "Size_Matched_Median": round(float(np.median(values[matched])), 4),
                         "Size_Matched_Area": None if same_size[0] is None else round(same_size[0], 3),
                         "Size_Matched_Interval_Low": None if same_size[1] is None else round(same_size[1], 3),
                         "Size_Matched_Interval_High": None if same_size[2] is None else round(same_size[2], 3),
                         "Size_Matched_P_Value": None if same_size[3] is None else float(f"{same_size[3]:.3g}")})
        return apply_holm(apply_holm(apply_holm(rows), "Volume_Held_P_Value", "Volume_Held_Holm_P_Value"),
                          "Size_Matched_P_Value", "Size_Matched_Holm_P_Value")

    def score_classifier(table, occupied, inside, patches, draws):
        """SUB-CONTROLLER: Cross-validated separation for volume alone and for every measure together

        Each model is scored twice: by five-fold splits that treat the 19 occupied pockets as 19
        cases, which they are not, and by holding out one whole patch at a time, which is the
        honest count.
        """

        def leave_a_patch_out(features, labels, patched):
            """MODEL: Held-out areas, one per way of splitting the unlabelled pockets alongside the patches (TERMINAL)

            A whole patch of occupied pockets is held out at a time, which leaves only three folds,
            so which unlabelled pockets ride along in a fold moves the area about. The split is made
            many times and every area is kept.
            """
            areas, scores = [], []
            for split in range(SPLITS):
                groups = patched.copy()
                spare = np.flatnonzero(groups == 0)
                parts = np.array_split(np.random.default_rng(SEED + split).permutation(spare), len(patches))
                for number, part in enumerate(parts, start=1):
                    groups[part] = -number
                held_out = np.zeros(len(labels))
                for patch in np.unique(groups[groups > 0]):
                    test = (groups == patch) | (groups == -patch)
                    scaled = StandardScaler().fit(features[~test])
                    model = LogisticRegression(max_iter=2000).fit(scaled.transform(features[~test]),
                                                                  labels[~test])
                    held_out[test] = model.decision_function(scaled.transform(features[test]))
                areas.append(rank_area(held_out, labels))
                scores.append(held_out)
            return np.array(areas), np.mean(scores, axis=0)

        def cross_validate(features, labels, repeats, seed):
            """MODEL: Area under the curve of held-out scores, once per repeat of the split (TERMINAL)"""
            splitter = RepeatedStratifiedKFold(n_splits=5, n_repeats=repeats, random_state=seed)
            held_out, areas = np.zeros(len(labels)), []
            for turn, (train, test) in enumerate(splitter.split(features, labels)):
                scaled = StandardScaler().fit(features[train])
                model = LogisticRegression(max_iter=2000).fit(scaled.transform(features[train]), labels[train])
                held_out[test] = model.decision_function(scaled.transform(features[test]))
                if turn % 5 == 4:
                    areas.append(rank_area(held_out, labels))
            return np.array(areas), held_out

        def resample_pockets(scores, labels):
            """MODEL: Bootstrap interval of the held-out area, resampling the pockets (TERMINAL)"""
            positives, negatives = np.flatnonzero(labels == 1), np.flatnonzero(labels == 0)
            draws = np.empty(DRAWS)
            for draw in range(DRAWS):
                taken = np.concatenate([random.choice(positives, len(positives)),
                                        random.choice(negatives, len(negatives))])
                draws[draw] = rank_area(scores[taken], labels[taken])
            return [round(float(value), 3) for value in np.percentile(draws, [2.5, 97.5])]

        def shuffle_null(features, labels):
            """MODEL: The same measure on labels put in a random order (TERMINAL)"""
            return np.array([cross_validate(features, random.permutation(labels), 1, SEED + turn)[0][0]
                             for turn in range(SHUFFLES)])

        def run(name, columns):
            """MODEL: One model's cross-validated area, its spread, and its p against the null (TERMINAL)"""
            features, labels = table[inside][:, columns], occupied[inside].astype(int)
            areas, held_out = cross_validate(features, labels, REPEATS, SEED)
            low, high = resample_pockets(held_out, labels)
            null = shuffle_null(features, labels)
            by_patch, patch_scores = leave_a_patch_out(features, labels, groups)
            patch_null = np.array([np.median(leave_a_patch_out(features, *label_a_draw(places))[0])
                                   for places in draws[:SHUFFLES]])
            middle = float(np.median(by_patch))
            per_patch = " ".join(
                f"{rank_area(patch_scores[(groups == number) | (labels == 0)], labels[(groups == number) | (labels == 0)]):.2f}"
                for number in range(1, len(patches) + 1))
            return {"Model": name, "Measures": len(columns),
                    "Area_Under_Curve": round(float(np.median(areas)), 3),
                    "Interval_Low": low, "Interval_High": high,
                    "Repeat_Low": round(float(np.percentile(areas, 2.5)), 3),
                    "Repeat_High": round(float(np.percentile(areas, 97.5)), 3),
                    "Shuffled_Median_Area": round(float(np.median(null)), 3),
                    "Shuffled_95th_Area": round(float(np.percentile(null, 95)), 3),
                    "P_Against_Shuffled": round(float((null >= np.median(areas)).mean() + 1 / (SHUFFLES + 1)), 3),
                    "Patch_Held_Out_Area": round(middle, 3),
                    "Patch_Held_Out_Split_Low": round(float(np.percentile(by_patch, 2.5)), 3),
                    "Patch_Held_Out_Split_High": round(float(np.percentile(by_patch, 97.5)), 3),
                    "Patch_Held_Out_P": round(float((patch_null >= middle).mean() + 1 / (SHUFFLES + 1)), 3),
                    "Patch_Held_Out_Area_Per_Patch": per_patch,
                    "Drawn_Patches_Median_Area": round(float(np.median(patch_null)), 3),
                    "Drawn_Patches_95th_Area": round(float(np.percentile(patch_null, 95)), 3)}

        def label_a_draw(places):
            """MODEL: Labels and patch numbers for one drawn set of patches (TERMINAL)"""
            labels = np.zeros(int(inside.sum()), dtype=int)
            drawn_groups = np.zeros(int(inside.sum()), dtype=int)
            order = [within[place] for place in places]
            labels[order] = 1
            start = 0
            for number, size in enumerate([len(patch) for patch in patches], start=1):
                drawn_groups[order[start:start + size]] = number
                start += size
            return labels, drawn_groups

        groups = np.zeros(int(inside.sum()), dtype=int)
        within = {place: order for order, place in enumerate(np.flatnonzero(inside))}
        
        for number, patch in enumerate(patches, start=1):
            for place in patch:
                groups[within[place]] = number
        return [run("volume alone", [MEASURES.index("Volume_A3")]),
                run("mouth area and enclosure", [MEASURES.index("Mouth_Area_A2"),
                                                 MEASURES.index("Enclosure")]),
                run("all eleven measures", list(range(len(MEASURES))))]

    def describe_volume(rows, table, occupied, inside):
        """SUB-CONTROLLER: The shape of the volume distribution and what a volume score reaches"""

        def count_modes(values):
            """MODEL: Peaks in a kernel density estimate of log volume, Silverman bandwidth (TERMINAL)"""
            density = gaussian_kde(values, bw_method="silverman")
            grid = np.linspace(values.min() - 0.3, values.max() + 0.3, 600)
            curve = density(grid)
            peaks = (curve[1:-1] > curve[:-2]) & (curve[1:-1] > curve[2:])
            return (int(peaks.sum()), [round(float(10 ** value), 1) for value in grid[1:-1][peaks]],
                    [round(float(value / curve.max()), 3) for value in curve[1:-1][peaks]])

        def reach_of_a_floor(floor):
            """MODEL: What a volume floor keeps, among occupied, unlabelled, and the CST subunits (TERMINAL)"""
            volume = np.array([row["Volume_A3"] for row in rows])
            state = np.array([row["State"] for row in rows])
            subunit = np.array([row["Subunit"] for row in rows])
            cst = (state == "5bk4") & np.isin(subunit, ("MCM2", "MCM5"))
            return {"floor_A3": float(floor),
                    "occupied_kept": int(((volume >= floor) & occupied)[inside].sum()),
                    "occupied_all": int(occupied[inside].sum()),
                    "unlabelled_kept": int(((volume >= floor) & ~occupied)[inside].sum()),
                    "unlabelled_all": int((~occupied)[inside].sum()),
                    "mcm2_mcm5_5bk4_kept": int((cst & (volume >= floor)).sum()),
                    "mcm2_mcm5_5bk4_all": int(cst.sum())}

        def mouth_among_open():
            """MODEL: The mouth tested only among pockets that open onto solvent at all (TERMINAL)

            A pocket walled in on every side could never have been reached, so part of the mouth
            result is built into how a partner arrives. This leaves those pockets out.
            """
            mouth = np.array([row["Mouth_Area_A2"] for row in rows])
            opens = inside & (mouth > 0)
            first, second = mouth[opens & occupied], mouth[opens & ~occupied]
            labels = np.concatenate([np.ones(len(first)), np.zeros(len(second))])
            return {"sealed_pockets": int((inside & (mouth == 0)).sum()),
                    "sealed_and_occupied": int((inside & (mouth == 0) & occupied).sum()),
                    "occupied": len(first), "unlabelled": len(second),
                    "area_under_curve": round(rank_area(np.concatenate([first, second]), labels), 3),
                    "p_value": float(f"{mannwhitneyu(first, second, alternative='two-sided').pvalue:.3g}")}

        volume = np.array([row["Volume_A3"] for row in rows])
        logged = np.log10(volume[inside])
        modes, peaks, heights = count_modes(logged)
        occupied_volume = volume[inside & occupied]
        return {"population": {"pockets": int(inside.sum()), "occupied": int((inside & occupied).sum()),
                               "median_A3": float(np.median(volume[inside])),
                               "range_A3": [float(volume[inside].min()), float(volume[inside].max())]},
                "occupied": {"median_A3": float(np.median(occupied_volume)),
                             "range_A3": [float(occupied_volume.min()), float(occupied_volume.max())],
                             "quartiles_A3": [float(np.percentile(occupied_volume, 25)),
                                              float(np.percentile(occupied_volume, 75))]},
                "mouth_among_pockets_that_open": mouth_among_open(),
                "density_of_log_volume": {"modes": modes, "peaks_A3": peaks, "peak_heights": heights},
                "volume_floors": [reach_of_a_floor(float(occupied_volume.min())),
                                  reach_of_a_floor(float(np.median(occupied_volume))),
                                  reach_of_a_floor(float(np.percentile(occupied_volume, 25)))]}

    def write_outputs(folder, compared, scored, described):
        """SUB-CONTROLLER: Save the three files and print the comparison"""

        def save_table(name, table):
            """VIEW: Write rows to a CSV file (TERMINAL)"""
            with open(folder / name, "w", newline="") as handle:
                writer = csv.DictWriter(handle, fieldnames=list(table[0]), lineterminator="\n")
                writer.writeheader()
                writer.writerows(table)

        def save_summary(name, summary):
            """VIEW: Write the summary as JSON (TERMINAL)"""
            with open(folder / name, "w") as handle:
                json.dump(summary, handle, indent=1)
                handle.write("\n")

        def print_report():
            """VIEW: One line per measure and per model (TERMINAL)"""
            for row in compared:
                print("{Measure:17} occupied {Occupied_Median:9} unlabelled {Unlabelled_Median:9}  "
                      "AUC {Area_Under_Curve} [{Interval_Low}, {Interval_High}]  p {P_Value}  "
                      "Holm {Holm_P_Value}  volume r {Spearman_With_Volume}  "
                      "volume held AUC {Volume_Held_Area} p {Volume_Held_P_Value} "
                      "Holm {Volume_Held_Holm_P_Value}  size matched AUC {Size_Matched_Area} "
                      "p {Size_Matched_P_Value} Holm {Size_Matched_Holm_P_Value}  "
                      "patch p {Patch_P_Value} Holm {Patch_Holm_P_Value} "
                      "per patch {Area_Per_Patch}".format(**row))
            for row in scored:
                print("{Model:26} AUC {Area_Under_Curve} [{Interval_Low}, {Interval_High}] "
                      "across repeats [{Repeat_Low}, {Repeat_High}]  "
                      "shuffled {Shuffled_Median_Area} (95th {Shuffled_95th_Area})  "
                      "p {P_Against_Shuffled}  one patch out AUC {Patch_Held_Out_Area} "
                      "[{Patch_Held_Out_Split_Low}, {Patch_Held_Out_Split_High}] over splits "
                      "p {Patch_Held_Out_P} against drawn patches {Drawn_Patches_Median_Area} "
                      "(95th {Drawn_Patches_95th_Area}) per patch {Patch_Held_Out_Area_Per_Patch}".format(**row))
            print(json.dumps(described["density_of_log_volume"]), json.dumps(described["volume_floors"][1]))

        folder.mkdir(parents=True, exist_ok=True)
        save_table("shape_compare.csv", compared)
        save_table("shape_classifier.csv", scored)
        save_summary("shape_summary.json", described)
        print_report()

    arguments, rows, touching = load_inputs()
    table = build_table(rows)
    occupied = np.array([bool(row["Occupied"]) for row in rows])
    inside = np.array([bool(row["In_Comparison"]) for row in rows])
    patches = group_patches(rows, touching, occupied, inside)
    draws = draw_many(patches, rows, inside, touching)
    write_outputs(arguments.out,
                  add_patch_tests(compare_measures(table, occupied, inside), table, patches, inside, draws),
                  score_classifier(table, occupied, inside, patches, draws),
                  describe_volume(rows, table, occupied, inside) | {"patches": describe_patches(patches, rows)})


def group_patches(rows, touching, occupied, inside):
    """MODEL: The occupied pockets grouped into patches of neighbours, as lists of row numbers (TERMINAL)

    Six partners sit in a few patches of touching pockets, so the 19 occupied pockets are not 19
    independent cases. Every patch-level test below treats one patch as one case.
    """
    keys = [(row["State"], row["Pocket"]) for row in rows]
    taken, patches = set(), []
    for place in np.flatnonzero(occupied & inside):
        if place in taken:
            continue
        stack, patch = [place], []
        while stack:
            here = stack.pop()
            if here in taken:
                continue
            taken.add(here)
            patch.append(here)
            for neighbour in touching.get(keys[here], ()):
                if neighbour in keys:
                    near = keys.index(neighbour)
                    if occupied[near] and inside[near] and near not in taken:
                        stack.append(near)
        patches.append(sorted(patch))
    return sorted(patches, key=len, reverse=True)


def describe_patches(patches, rows):
    """MODEL: What each patch holds, for the record (TERMINAL)"""
    return [{"pockets": [rows[place]["Pocket"] for place in patch],
             "state": rows[patch[0]]["State"], "size": len(patch)} for patch in patches]


def draw_patches(sizes, states, neighbours, unlabelled_by_state):
    """MODEL: Patches of the same sizes, drawn at random from the unlabelled pockets of the same casts (TERMINAL)"""
    taken, drawn = set(), []
    for size, state in zip(sizes, states):
        for _ in range(200):
            seed = random.choice(unlabelled_by_state[state])
            if seed in taken:
                continue
            patch, frontier = {seed}, [seed]
            while len(patch) < size and frontier:
                here = frontier.pop(0)
                for near in neighbours.get(here, ()):
                    if near not in patch and near not in taken and len(patch) < size:
                        patch.add(near)
                        frontier.append(near)
            if len(patch) == size:
                taken |= patch
                drawn += sorted(patch)
                break
        else:
            return None
    return np.array(drawn)


def apply_holm(rows, column="P_Value", into="Holm_P_Value"):
    """MODEL: Holm-corrected p values across the measures that carry one, in place (TERMINAL)"""
    tested = [row for row in rows if row[column] is not None]
    order = np.argsort([row[column] for row in tested])
    highest = 0.0
    for rank, place in enumerate(order):
        highest = max(highest, min(1.0, tested[place][column] * (len(tested) - rank)))
        tested[place][into] = float(f"{highest:.3g}")
    for row in rows:
        row.setdefault(into, None)
    return rows


def draw_many(patches, rows, inside, touching):
    """MODEL: Many sets of patches of the same sizes, drawn from the unlabelled pockets of the same casts (TERMINAL)

    The null a patch-level test needs: not labels shuffled over pockets, which would scatter the
    19 across the cast, but other patches of neighbouring pockets, the shape the real ones have.
    """
    keys = [(row["State"], row["Pocket"]) for row in rows]
    places = {key: place for place, key in enumerate(keys)}
    neighbours = {places[key]: {places[near] for near in near_set if near in places}
                  for key, near_set in touching.items() if key in places}
    held = set(np.concatenate(patches).tolist())
    by_state = {}
    for place in np.flatnonzero(inside):
        if place not in held:
            by_state.setdefault(rows[place]["State"], []).append(place)
    sizes = [len(patch) for patch in patches]
    states = [rows[patch[0]]["State"] for patch in patches]
    drawn = (draw_patches(sizes, states, neighbours, by_state) for _ in range(DRAWN_PATCHES))
    return [places for places in drawn if places is not None]


def add_patch_tests(compared, table, patches, inside, draws):
    """SUB-CONTROLLER: A p value that counts one patch as one case, and the area within each patch"""

    def rank_of(values, places):
        """MODEL: The mean rank of a set of pockets among all the compared ones, scaled to the area (TERMINAL)"""
        return rank_area(values[inside], np.isin(np.flatnonzero(inside), places).astype(int))

    def test(values, observed):
        """MODEL: How often a random set of patches separates at least as far (TERMINAL)"""
        drawn = np.array([rank_of(values, places) for places in draws])
        far = np.abs(drawn - 0.5) >= abs(observed - 0.5) - 1e-12
        low, high = np.percentile(drawn, [2.5, 97.5])
        return float((far.sum() + 1) / (len(drawn) + 1)), len(drawn), float(low), float(high)

    for row in compared:
        values = table[:, MEASURES.index(row["Measure"])]
        p, count, low, high = test(values, row["Area_Under_Curve"])
        row["Patches"] = len(patches)
        row["Patch_P_Value"] = float(f"{p:.3g}")
        row["Patch_Draws"] = count
        row["Drawn_Patches_Interval_Low"] = round(low, 3)
        row["Drawn_Patches_Interval_High"] = round(high, 3)
        row["Area_Per_Patch"] = " ".join(f"{rank_of(values, patch):.2f}" for patch in patches)
    return apply_holm(compared, "Patch_P_Value", "Patch_Holm_P_Value")


def rank_area(scores, labels):
    """MODEL: Area under the curve of a score against a label, by ranks (TERMINAL)"""
    order = np.argsort(scores, kind="mergesort")
    ranks = np.empty(len(scores))
    ranks[order] = np.arange(1, len(scores) + 1)
    unique, counts = np.unique(scores, return_counts=True)
    for value, count in zip(unique[counts > 1], counts[counts > 1]):
        tied = scores == value
        ranks[tied] = ranks[tied].mean()
    positives, negatives = labels == 1, labels == 0
    return float((ranks[positives].sum() - positives.sum() * (positives.sum() + 1) / 2)
                 / (positives.sum() * negatives.sum()))


random = np.random.default_rng(SEED)

if __name__ == "__main__":
    main()
