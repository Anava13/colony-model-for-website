"""Draw the four figures of the pocket shape comparison, one point each.

    python shape_figures.py --shape ../results/shape --out ../results/shape/figures

    size.png        where the 19 occupied pockets sit in the size distribution of all 462
    measures.png    each measure's separation beside what patches drawn at random give
    patches.png     the same separation within each of the three patches on its own
    cutoff.png      what a size floor keeps, among occupied pockets and among the rest

Every number comes from pocket_shape.csv, shape_compare.csv and shape_summary.json, and the
points drawn are written back out to figure_points.csv.

Needs matplotlib and scipy as well as numpy.
"""

import argparse
import csv
import json
from pathlib import Path

import matplotlib
import numpy as np
from scipy.stats import gaussian_kde

matplotlib.use("Agg")
import matplotlib.pyplot as plt   # noqa: E402

OCCUPIED = "#257de0"     # categorical slot 1
DRAWN = "#f47230"        # categorical slot 2
UNLABELLED = "#9c9c9c"
INK = "#191919"
SECOND_INK = "#666666"
GRID = "#e6e6e6"
SURFACE = "#ffffff"
DRAWS = 10000
SEED = 20261231
NAMES = {"Volume_A3": "volume", "Protein_Area_A2": "wall against protein", "Mouth_Area_A2": "wall open to solvent",
         "Enclosure": "share of wall against protein", "Area_Per_Volume": "wall area per volume",
         "Sphericity": "sphericity", "Depth_A": "depth from the opening", "Widest_Probe_A": "widest sphere that fits",
         "Elongation": "long axis over short", "Flatness": "middle axis over short",
         "Mean_Curvature": "mean curvature of the wall"}


def main():
    """CONTROLLER: Read the tables, draw the four figures, save the points drawn"""

    def load_inputs():
        """SUB-CONTROLLER: Arguments and the three committed files"""

        def read_arguments():
            """MODEL: Parse the command line (TERMINAL)"""
            parser = argparse.ArgumentParser(description=__doc__,
                                             formatter_class=argparse.RawDescriptionHelpFormatter)
            for name in ("--shape", "--out"):
                parser.add_argument(name, type=Path, required=True)
            return parser.parse_args()

        def read_table(path):
            """MODEL: One CSV file as a list of rows (TERMINAL)"""
            with open(path, newline="") as handle:
                return list(csv.DictReader(handle))

        arguments = read_arguments()
        return (arguments, read_table(arguments.shape / "pocket_shape.csv"),
                read_table(arguments.shape / "shape_compare.csv"),
                json.load(open(arguments.shape / "shape_summary.json")),
                read_table(arguments.shape.parent / "states" / "state_partners.csv"))

    def draw_size(folder, volume, occupied):
        """SUB-CONTROLLER: Where the occupied pockets sit in the size distribution"""

        def estimate_density(values):
            """MODEL: A kernel density estimate of log volume on a grid (TERMINAL)"""
            grid = np.linspace(1.8, 4.5, 500)
            return grid, gaussian_kde(np.log10(values), bw_method="silverman")(grid)

        def interval_of_median(values):
            """MODEL: A bootstrap interval for the median (TERMINAL)"""
            random = np.random.default_rng(SEED)
            draws = [np.median(random.choice(values, len(values))) for _ in range(DRAWS)]
            return np.median(values), *np.percentile(draws, [2.5, 97.5])

        grid, curve = estimate_density(volume[~occupied])
        figure, axes = start_figure("Occupied pockets run from the smallest to nearly the largest",
                                    "Pocket volume, cubic Angstroms", "How common that size is,\namong the 443 with no partner")
        axes.fill_between(grid, curve, color=UNLABELLED, alpha=0.35, linewidth=0)
        axes.plot(grid, curve, color=UNLABELLED, linewidth=2)
        spread = np.random.default_rng(SEED).uniform(-0.055, 0.055, int(occupied.sum()))
        axes.scatter(np.log10(volume[occupied]), -0.22 + spread, s=46, color=OCCUPIED,
                     edgecolor=SURFACE, linewidth=2, zorder=3, clip_on=False)
        axes.axhline(0, color=GRID, linewidth=1)
        axes.text(np.log10(volume[occupied]).max() + 0.08, -0.22, "a partner reaches it",
                  color=OCCUPIED, fontsize=11, va="center")
        points = []
        for place, (values, colour, label) in enumerate(((volume[occupied], OCCUPIED, "occupied"),
                                                         (volume[~occupied], UNLABELLED, "unlabelled"))):
            middle, low, high = interval_of_median(values)
            height = -0.42 - 0.12 * place
            axes.plot([np.log10(low), np.log10(high)], [height, height], color=colour, linewidth=3,
                      solid_capstyle="round", clip_on=False)
            axes.plot(np.log10(middle), height, "o", color=colour, markersize=8, clip_on=False)
            axes.text(np.log10(high) + 0.08, height, f"median {middle:,.0f}", color=colour,
                      fontsize=11, va="center")
            points.append({"Figure": "size", "Series": label, "Measure": "Volume_A3",
                           "Value": middle, "Low": low, "High": high})
        label_decades(axes)
        axes.set_ylim(-0.62, curve.max() * 1.1)
        axes.set_yticks([])
        axes.spines["left"].set_visible(False)
        save(figure, folder / "size.png")
        return points

    def draw_measures(folder, compared):
        """SUB-CONTROLLER: Each measure's separation beside the null of drawn patches"""
        order = sorted(compared, key=lambda row: float(row["Area_Under_Curve"]))
        figure, axes = start_figure("Every measure sits inside the range random patches of pockets give",
                                    "Separation of occupied pockets from the rest, area under the curve", "")
        points = []
        for place, row in enumerate(order):
            low, high = float(row["Drawn_Patches_Interval_Low"]), float(row["Drawn_Patches_Interval_High"])
            axes.plot([low, high], [place, place], color=DRAWN, linewidth=9, alpha=0.3,
                      solid_capstyle="butt", zorder=1)
            axes.plot([float(row["Interval_Low"]), float(row["Interval_High"])], [place, place],
                      color=OCCUPIED, linewidth=2.5, solid_capstyle="round", zorder=2)
            axes.plot(float(row["Area_Under_Curve"]), place, "o", color=OCCUPIED, markersize=8,
                      markeredgecolor=SURFACE, markeredgewidth=1.5, zorder=3)
            points.append({"Figure": "measures", "Series": "measured", "Measure": row["Measure"],
                           "Value": float(row["Area_Under_Curve"]),
                           "Low": float(row["Interval_Low"]), "High": float(row["Interval_High"])})
            points.append({"Figure": "measures", "Series": "drawn patches", "Measure": row["Measure"],
                           "Value": "", "Low": low, "High": high})
        axes.axvline(0.5, color=SECOND_INK, linewidth=1, linestyle=(0, (4, 3)))
        axes.text(0.5, -0.95, "no separation", color=SECOND_INK, fontsize=11, ha="center")
        axes.set_yticks(range(len(order)), [NAMES[row["Measure"]] for row in order], fontsize=11)
        axes.set_xlim(0.15, 0.9)
        axes.text(0.16, len(order) + 0.45, "each measure, with the 19 occupied pockets counted one by one",
                  color=OCCUPIED, fontsize=11)
        axes.text(0.16, len(order) - 0.05, "patches of neighbouring pockets drawn at random, middle 95%",
                  color=DRAWN, fontsize=11)
        axes.set_ylim(-1.2, len(order) + 0.9)
        save(figure, folder / "measures.png")
        return points

    def name_patches(patches, partners):
        """MODEL: A label for each patch: its cast, how many pockets, and which partners sit there (TERMINAL)"""
        labels = []
        for patch in patches:
            held = sorted({row["Partner"] for row in partners
                           if row["State"] == patch["state"] and row["Pocket"] in patch["pockets"]})
            ring = " ring 2" if patch["state"].endswith("-2") else ""
            labels.append(f"{patch['state'].split('-')[0].upper()}{ring}, {patch['size']} pockets, "
                          f"{', '.join(held)}")
        return labels

    def draw_patches(folder, compared, patches, labels):
        """SUB-CONTROLLER: The same separation inside each patch on its own"""
        chosen = sorted(compared, key=lambda row: float(row["Patch_P_Value"]))[:5]
        colours = (OCCUPIED, DRAWN, "#00b894")
        figure, axes = start_figure("One patch carries the separation and the other two sit at chance",
                                    "Separation of one patch from the pockets with no partner", "")
        points = []
        for place, row in enumerate(reversed(chosen)):
            areas = [float(value) for value in row["Area_Per_Patch"].split()]
            axes.plot([min(areas), max(areas)], [place, place], color=GRID, linewidth=2, zorder=1)
            for patch, area, colour in zip(patches, areas, colours):
                axes.plot(area, place, "o", color=colour, markersize=10,
                          markeredgecolor=SURFACE, markeredgewidth=1.5, zorder=3)
                points.append({"Figure": "patches", "Series": patch["state"] + " " + patch["pockets"][0],
                               "Measure": row["Measure"], "Value": area, "Low": "", "High": ""})
            axes.plot(float(row["Area_Under_Curve"]), place, "|", color=INK, markersize=14,
                      markeredgewidth=2, zorder=4)
        axes.axvline(0.5, color=SECOND_INK, linewidth=1, linestyle=(0, (4, 3)))
        axes.text(0.5, -0.75, "no separation", color=SECOND_INK, fontsize=11, ha="center")
        axes.set_yticks(range(len(chosen)), [NAMES[row["Measure"]] for row in reversed(chosen)], fontsize=11)
        axes.set_xlim(0.1, 1.0)
        axes.set_ylim(-0.95, len(chosen) + 0.75)
        for number, (label, colour) in enumerate(zip(labels, colours)):
            axes.text(0.11, len(chosen) + 0.45 - 0.35 * number, label, color=colour, fontsize=11)
        axes.text(0.62, len(chosen) - 0.25, "a bar marks the three together", color=INK, fontsize=11)
        save(figure, folder / "patches.png")
        return points

    def draw_cutoff(folder, volume, occupied):
        """SUB-CONTROLLER: What a size floor keeps on each side"""

        def share_kept(values, floors):
            """MODEL: The share of a set a floor keeps, at every floor (TERMINAL)"""
            return np.array([(values >= floor).mean() for floor in floors])

        def band_of_share(values, floors):
            """MODEL: A bootstrap interval for that share, at every floor (TERMINAL)"""
            random = np.random.default_rng(SEED)
            draws = np.array([share_kept(random.choice(values, len(values)), floors) for _ in range(1000)])
            return np.percentile(draws, [2.5, 97.5], axis=0)

        floors = np.logspace(2, 4.1, 120)
        kept, rest = share_kept(volume[occupied], floors), share_kept(volume[~occupied], floors)
        low, high = band_of_share(volume[occupied], floors)
        figure, axes = start_figure("No size floor keeps the occupied pockets and drops the rest",
                                    "Pockets smaller than this are set aside, cubic Angstroms",
                                    "Share of pockets kept")
        axes.fill_between(np.log10(floors), low, high, color=OCCUPIED, alpha=0.18, linewidth=0)
        axes.plot(np.log10(floors), kept, color=OCCUPIED, linewidth=2.5)
        axes.plot(np.log10(floors), rest, color=UNLABELLED, linewidth=2.5)
        axes.text(np.log10(floors[70]), kept[70] + 0.06, "the 19 a partner reaches", color=OCCUPIED, fontsize=11)
        axes.text(np.log10(floors[70]), rest[70] - 0.09, "the 443 with no partner", color=UNLABELLED, fontsize=11)
        label_decades(axes)
        axes.set_ylim(0, 1.05)
        axes.set_yticks([0, 0.25, 0.5, 0.75, 1.0], ["0", "25%", "50%", "75%", "100%"], fontsize=11)
        save(figure, folder / "cutoff.png")
        return [{"Figure": "cutoff", "Series": "occupied", "Measure": f"floor {floor:.0f}",
                 "Value": round(float(one), 3), "Low": round(float(two), 3), "High": round(float(three), 3)}
                for floor, one, two, three in zip(floors, kept, low, high)] + \
               [{"Figure": "cutoff", "Series": "unlabelled", "Measure": f"floor {floor:.0f}",
                 "Value": round(float(one), 3), "Low": "", "High": ""} for floor, one in zip(floors, rest)]

    def write_points(folder, points):
        """VIEW: Save every point the figures draw (TERMINAL)"""
        with open(folder / "figure_points.csv", "w", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=["Figure", "Series", "Measure", "Value", "Low", "High"],
                                    lineterminator="\n")
            writer.writeheader()
            writer.writerows(points)
        print(f"four figures and {len(points)} points written to {folder}")

    arguments, pockets, compared, summary, partners = load_inputs()
    compared = [row for row in compared if row["Measure"] in NAMES]
    inside = [row for row in pockets if row["In_Comparison"] == "1"]
    volume = np.array([float(row["Volume_A3"]) for row in inside])
    occupied = np.array([row["Occupied"] == "1" for row in inside])
    arguments.out.mkdir(parents=True, exist_ok=True)
    write_points(arguments.out,
                 draw_size(arguments.out, volume, occupied)
                 + draw_measures(arguments.out, compared)
                 + draw_patches(arguments.out, compared, summary["patches"],
                                name_patches(summary["patches"], partners))
                 + draw_cutoff(arguments.out, volume, occupied))


def start_figure(title, across, up):
    """VIEW: One figure with the shared styling (TERMINAL)"""
    figure, axes = plt.subplots(figsize=(9.5, 5.6), dpi=170)
    figure.patch.set_facecolor(SURFACE)
    axes.set_facecolor(SURFACE)
    axes.set_title(title, color=INK, fontsize=15, loc="left", pad=18)
    axes.set_xlabel(across, color=SECOND_INK, fontsize=11, labelpad=10)
    axes.set_ylabel(up, color=SECOND_INK, fontsize=11, labelpad=10)
    for side in ("top", "right"):
        axes.spines[side].set_visible(False)
    for side in ("left", "bottom"):
        axes.spines[side].set_color(GRID)
    axes.tick_params(colors=SECOND_INK, labelsize=11, length=0)
    axes.grid(axis="x", color=GRID, linewidth=1)
    axes.set_axisbelow(True)
    return figure, axes


def label_decades(axes):
    """VIEW: Tick a log-volume axis at round values (TERMINAL)"""
    ticks = [100, 300, 1000, 3000, 10000]
    axes.set_xticks(np.log10(ticks), [f"{tick:,}" for tick in ticks], fontsize=11)
    axes.set_xlim(1.85, 4.4)


def save(figure, path):
    """VIEW: Write one figure and close it (TERMINAL)"""
    figure.tight_layout()
    figure.savefig(path, facecolor=SURFACE)
    plt.close(figure)


if __name__ == "__main__":
    main()
