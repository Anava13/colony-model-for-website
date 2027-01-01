# MCM resin cast

The Mcm2-7 double hexamer is a hollow cylinder, and the places where another
protein could fit are dents in its surface. A dent is empty space, so it has no
atoms to measure. The question behind the map is where CST, a telomere complex
whose subunits interact with Mcm2 and Mcm5 in yeast two-hybrid assays, could
sit on MCM. All of the proteins are from *Saccharomyces cerevisiae*, and the
two-hybrid data are from Chapter 6 of
[Alejandro Navarro's dissertation](https://anava13.github.io/Resume/Alejandro-Navarro-Dissertation.pdf)
(University of California, Riverside, 2026). This project fills that space with a computed "resin": a cylinder
around the protein is divided into 1 A voxels, and every voxel outside the
protein counts as resin. The central channel was mapped first and left out of
the resin, which keeps the inner and outer surfaces apart. Trimming the resin
to what a 15 A ball rolled over the protein cannot reach, and dividing it where it
narrows, gives 161 pockets on one ring of 5BK4. An earlier cast of the same structure used
a fixed outer radius and six wedges, which gave 475 pockets. It is kept here
(`data/pockets.npz`) for the comparison described under "The same pockets in other states".

[HOLLOW](https://doi.org/10.1186/1472-6807-8-49) and
[3V](https://doi.org/10.1093/nar/gkq395) also map the empty space in and around
proteins. The analysis here is unpublished.

`index.html` introduces MCM and the question, and then shows each step and the
reason for it as an animation, with two castle nuts in resin beside the
protein. The rest of the folder holds the pocket data and the scripts that
produced it.

## A mirrored export, and its correction

In the first set of results, GINS fell in pockets on Mcm6. In the structure
GINS came from (3JC5), it sits against Mcm5 and Mcm3. The mismatch came from
the script that saved the pocket volumes, which swapped the X and Z axes and
left every pocket as a mirror image of itself. Mirroring exchanges Mcm3 with
Mcm4 and Mcm5 with Mcm6.

Pockets are empty space, so a correctly placed pocket should not overlap any
atoms. Before the correction 15% of the pocket voxels did:

| | Voxels on atoms, of 310,343 |
|---|---|
| As exported | 46,543 (15%) |
| Axes corrected | 2 |

The correction moves the pockets without changing which voxels belong to each
one, so the segmentation was not rerun.

## Files

```
pipeline/correct_pockets.py       corrects the axes and counts voxels on atoms
pipeline/intersect_partners.py    places known partners and finds the pockets they reach
pipeline/build_scene.py           turns the pockets, protein and cast into the page's 3D file
pipeline/build_browser.py         measures each pocket and places the partners for the pocket browser
pipeline/line_pockets.py          the residues lining each pocket, and the chemistry comparison
pipeline/meshing.py               surface and file functions shared by the two build scripts
pipeline/shared.py                functions the scripts share
pipeline/cast_states.py           casts one structure by a rule that works for one ring or two
pipeline/match_states.py          matches pockets between states by the residues that line them
pipeline/carry_linings.py         measures the resin facing the same residues in another state
pipeline/states_tables.py         tables and summary for match_states.py
pipeline/check_assignments.py     tests the partner pockets found on 5BK4 against each partner's own structure
pipeline/measure_boundary.py      how much partner contact the resin reaches at four rolling-sphere radii
pipeline/measure_ring_gap.py      the gap between the two rings as one feature, and the pockets it was divided into
pipeline/build_gap.py             the browser's files for the gap and its ring 2 pockets
pipeline/measure_side_channel.py  the side channel between the two tiers of each ring, and the pockets that hold it
pipeline/build_channel.py         the browser's files for the side channel
pipeline/measure_gate.py          the gate between Mcm2 and Mcm5: how closed it is, and the pockets in it
pipeline/build_gate.py            the browser's files for the gate and the open ring
pipeline/measure_atp_sites.py     the ATP site at each seam, and the pockets that hold its nucleotide
pipeline/measure_channel_width.py the widest ball that travels the central channel of each ring
pipeline/align_mcm.py             one fungal genome per genus, aligned to each yeast Mcm protein
pipeline/score_conservation.py    conservation, exposure and contacts of every Mcm residue
pipeline/compare_conservation.py  pocket linings against the surface, occupied pockets against the rest
pipeline/build_states.py          the browser's files for the pockets of each state
data/states/                      pockets of 5BK4, 7P5Z, 3JC5 and 5V8F, their surfaces, and details.json
results/states/                   pockets, linings, matches, carried space and partners for each state
data/conservation/                the six alignments, 508 fungal genera, cut to the yeast residues
results/conservation/             species, residue scores and the conservation comparisons
data/pockets.npz                  the earlier cast, 475 pockets: subunit, pocket, x, y, z per voxel, 1 A grid
data/scene.bin.gz                 the page's 3D file (surfaces only, no atom coordinates; gaps
                                  too narrow for a water molecule are drawn closed in the cast)
data/pocket_details.json          volume, water access, edge contact and partner atoms per pocket
data/partners.bin.gz              surfaces of the placed partners (no atom coordinates)
data/pocket_surface.bin.gz        earlier cast, per surface point; the page does not read it
results/pocket_summary.csv        volume, center and clash counts per pocket
results/pocket_intersections.csv  partner atoms in each pocket
results/partner_check.csv         pocket overlaps next to the contacts in each partner's own structure
results/pocket_residues.csv       the residues lining each pocket, with the voxels each one faces
results/pocket_chemistry.csv      each pocket's lining as shares of four amino acid classes
results/chemistry_compare.csv     occupied pockets against the rest
pipeline/packing.py               exact recoding of the 3D files, which makes the downloads smaller
tests/test_pipeline.py            tests of the fitting code and the result tables
tests/test_states.py              tests of the pockets of each state and their matching
index.html, cast.css              the page, in six collapsible parts with one open at a time
page/                             opens and closes the parts, and loads the browser's geometry when part 2 or 3 first opens
preview.jpg                       picture of the lesson for pages that link to it
preview-phone.jpg                 the same four objects two by two, for phone widths
animation/                        its code, split into model, view and controller
browser/                          the pocket act of the lesson: one pocket at a time, same code layout
vendor/                           three.js 0.170.0 (MIT license)
```

## Running it

The scripts need Python 3 and numpy (`pip install -r requirements.txt`), and
the structures 5BK4, 3JC5, 7P5Z, 5V8F and 5XF8 as mmCIF files in one folder
(`measure_gate.py` also reads 6WGF and 6WGG). The
structures are not included and can be downloaded from the Protein Data Bank.

```
python pipeline/correct_pockets.py --pockets <pocket_exports> --structure <folder>/5bk4.cif --out <output>
python pipeline/intersect_partners.py --pockets data/pockets.npz --structures <folder> --out results
python -m unittest discover -s tests
```

`correct_pockets.py` reads the original pocket volumes, which are 18.8 GB and
not included. `intersect_partners.py` runs from `data/pockets.npz`.

To see the page, run `python -m http.server` in the repository root and open
`/mcm-resin-cast/`. The page uses the site's styles from `../styles` and needs
a browser with WebGL 2.

Rebuilding the page's 3D file also takes scipy, scikit-image and
fast-simplification.

```
python pipeline/build_scene.py --structures <folder> --states data/states --out data/scene.bin.gz
```

The pocket act, further down the same page, adds two small files, built with:

```
python pipeline/build_browser.py --pockets data/pockets.npz --structures <folder> --intersections results/pocket_intersections.csv --out data
```

Its guide names pockets by number in `browser/model/guide.js`, so a new segmentation
needs new guide text. The residue tables and the comparison come from:

```
python pipeline/line_pockets.py --pockets data/pockets.npz --structures <folder> --intersections results/pocket_intersections.csv --out results
```

## Chemistry of the occupied pockets

Cdc45, PSF2, PSF3, Cdc7 and Dbf4 reach 39 of the 475 pockets. Those 39 are the pockets
that a protein is known to sit in, so their lining is a sample of real interface, and the
other 436 are a background. Each residue is weighted by the number of pocket voxels it
faces, and the four classes are exclusive, so a pocket's shares add to 100.

| | Occupied, median | Other, median | p | After Holm | Against pockets of a similar size |
|---|---|---|---|---|---|
| Hydrophobic | 36.0% | 44.3% | 0.037 | 0.18 | 0.094 |
| Polar | 29.4% | 23.9% | 0.63 | 0.63 | 0.81 |
| Acidic | 8.0% | 10.4% | 0.11 | 0.32 | 0.079 |
| Basic | 19.8% | 14.8% | 0.054 | 0.22 | 0.078 |
| Aromatic | 11.7% | 8.7% | 0.30 | 0.60 | 0.21 |

No measure separates the two sets once the five tests are counted together. The occupied
pockets are the larger ones (median 876 against 383 cubic Angstroms), and the two measures
that come closest, hydrophobic and basic, weaken further against pockets of a similar size.
Both also run against what protein interfaces usually show, which is more hydrophobic and
aromatic residues, so the lining chemistry of these 39 pockets does not mark them out.

Three things limit what the comparison can find: 39 pockets against 436, pockets missing
from the outer and end surfaces of the ring, and partner positions carried over by fitting
one ring onto another rather than solved with Mcm2-7 from 5BK4.

## Conservation of the pocket linings

Are the residues lining a pocket more conserved across fungi than other surface residues, and
are the linings of occupied pockets more conserved than the rest? Neither is supported.

**Sequences.** UniProt release 2026_04, reference proteomes of Fungi, one InterPro family per
subunit (IPR008045 to IPR008050 for Mcm2 to Mcm7). A genome counts if all six proteins are
whole, and each genus gives one genome, which leaves 508. *S. cerevisiae* stands for its genus.
Accessions are in `results/conservation/species.csv`. The main span is all fungi. The tests are
repeated on Dikarya (474), Saccharomycotina (57) and Saccharomycetaceae (16), because the span
decides how much variation there is to see.

**Score.** Jensen-Shannon divergence against the BLOSUM62 background with sequence weights and a
gap penalty (Capra and Singh, Bioinformatics 23:1875, 2007), no window. Each residue is then
ranked among the surface residues of its own subunit, so 50 is an ordinary surface residue and
differences between subunits drop out. The ATPase sites average 78.8 on this scale (171
residues, 5BK4), so the score finds a site known to be conserved.

**Linings against the surface.** The casts of 5BK4, 7P5Z and 3JC5 line 94%, 93% and 98% of the
surface residues, so little surface is left to compare with. In 5BK4, linings and the rest differ
by 0.5 points once exposure is held (p 0.84). The first cast shows an excess of 11.0 points
(p 0.0016), but it stops 54 A from the axis, so the residues it leaves out are the outermost ones and those at the ends.

**Occupied against the rest,** 19 pockets against 117 others of the same subunits:

| | Difference, percentile points | p, pockets shuffled | p, adjacent pockets moved together |
|---|---|---|---|
| Main test | -15.0 | 0.00015 | 0.056 |
| ATPase and DNA residues left out | -14.2 | 0.0006 | 0.059 |
| N-terminal and ATPase halves ranked apart | -6.8 | 0.086 | 0.22 |
| Saccharomycetaceae only | -8.9 | 0.003 | 0.027 |

Occupied linings are less conserved, the reverse of what was asked. The first p value treats the
19 pockets as independent, and they are not: they come from six partners in five patches of
neighbouring pockets. The second allows for that. Seventeen of the 19 also lie mostly in the
N-terminal half, which is the less conserved half of every subunit, and ranking the halves apart
removes more than half of the difference. The halves and the adjacent-pocket null were added
after the first result was seen, to find out where it came from.

The ATPase sites do not carry the difference. No occupied pocket has more than 3.7% of its lining
on ATPase residues, and leaving out the pockets that hold them changes little (-14.2). They do
hold many of the most conserved pockets, among them M7-023, M3-009, M5-011 and M2-008.

An unoccupied pocket has no assigned partner, which does not mean it has none. Conservation also
reflects folding and catalysis, so a conserved lining is not evidence of an interface. With the
clustering allowed for, a difference under about 22 points would often be missed (about 16 with the
halves apart), so a small difference in either direction stays possible.

```
python pipeline/align_mcm.py --sequences <UniProt tables> --mafft mafft --out data/conservation --results results/conservation
python pipeline/score_conservation.py --alignments data/conservation --structures <folder> --out results/conservation
python pipeline/compare_conservation.py --results results --structures <folder> --out results/conservation
```

The first two need MAFFT (7.525 was used). The UniProt query is written out in `align_mcm.py`.

The captions, timing and colors are in `animation/model/chapters.js`. The page
draws the pockets on a 1 A grid and the cast on a 2 A grid. Resin, channel and pockets
all come from `cast_states.py`, the one rule used for every structure. The castle nuts are
trimmed by the same rolling ball.

### How the page loads

- The file check, the script downloads and `scene.bin.gz` run side by side.
- The resin is drawn by one of four small programs (`defines` in `stage-view.js`). As a single
  program, Direct3D took 12 to 23 seconds to compile it, with the page frozen meanwhile. The first
  step waits for the shortest one, and `prepareRest` compiles the others while it plays. A step
  opened before its program is in shows a message until it is.
- The files of parts 2 and 3 are fetched into the browser's cache once part 1 is running, unless
  the reader has asked to save data. A new data file for those parts goes in `LATER` in
  `page-controller.js`.

## Embedding in the Showit site

Live page: `https://anava13.github.io/colony-model-for-website/mcm-resin-cast/`

Add an Embed Code element with:

```html
<style>.shwt-element-content:has(>.mrc){width:100%!important}.mrc{background:#fff;width:100%}.mrc iframe{display:block;width:100%;height:5500px;border:0}@media(max-width:767px){.mrc{width:100vw;margin-left:calc(50% - 50vw)}.mrc iframe{height:4600px}}</style>
<div class="mrc"><iframe title="MCM Resin Cast" src="https://anava13.github.io/colony-model-for-website/mcm-resin-cast/"></iframe></div>
<script>(function(){
var a=document.querySelector('.mrc'),f=a&&a.querySelector('iframe');if(!f)return;
var c=a.closest('.shwt-canvas,.sib');
function fit(){if(!c)return;var h=a.offsetHeight;if(!h)return;for(var x=a.parentElement;x;x=x.parentElement){x.style.setProperty('height',h+'px','important');if(x===c)break}}
window.addEventListener('message',function(e){if(e.source!==f.contentWindow)return;var d=e.data;
 if(d&&d.type==='mcm-resin-cast:height'&&d.height>0){f.style.height=d.height+'px';fit()}
 if(d&&d.type==='mcm-resin-cast:scroll'&&d.top>=0){var b=document.querySelector('.shwt-canvas.header'),p=b&&/sticky|fixed/.test(getComputedStyle(b).position)?b.offsetHeight:0;window.scrollTo({top:f.getBoundingClientRect().top+window.scrollY+d.top-p,behavior:'smooth'})}});
window.addEventListener('load',fit);window.addEventListener('resize',fit);setTimeout(fit,1500);
})();</script>
```

The heights in the style are only what the frame shows before the first message
arrives. With part 1 open, which is how the page loads, that is about 1,550 px at 1240 wide and
2,100 px at 390 wide. Part 2 is the tallest, at about 3,550 and 5,200 with its points folded.

The page posts `mcm-resin-cast:height` whenever its content height changes, and
the script sizes the frame and the Showit containers around it to match. It also
posts `mcm-resin-cast:scroll` when the reader opens a part, and when one has
played out and the next one opens: the frame stands at its full height and never scrolls, so the
host scrolls the page. Where the site's menu stays pinned over the page, the
script measures it and takes its height off, so the heading lands below it. The
frame's fallback heights, for a reader whose browser runs no script, are the
heights the page reports once the pocket part has loaded. Without the script, the frame keeps its fixed height and
scrolls inside.

## Results

Three structures (3JC5, 7P5Z and 5XF8) show MCM with partner proteins bound.
Placing those partners on 5BK4 and counting the atoms that fall inside pockets
checks the corrected map against contacts that are already known. The counts
below are for hexamer 1.
"Ring" places the partner by fitting its whole Mcm ring onto 5BK4, and
"Contact" fits only the Mcm residues near the partner.

| Partner | Touches in its own structure | Ring | Contact |
|---|---|---|---|
| Cdc45 (3JC5) | Mcm2, Mcm5 | Mcm2 184, Mcm5 2 | Mcm2 178, Mcm5 12 |
| PSF1 (3JC5) | Mcm5 | none | none |
| PSF2 (3JC5) | Mcm5 | Mcm5 2 | Mcm5 1 |
| PSF3 (3JC5) | Mcm3, Mcm5 | Mcm5 142, Mcm3 7 | Mcm5 144, Mcm3 6 |
| SLD5 (3JC5) | none | none | not fitted |
| Cdc7 (7P5Z) | Mcm4 | Mcm4 111, Mcm6 11 | Mcm4 90, Mcm6 13 |
| Dbf4 (7P5Z) | Mcm4 | Mcm4 4 | none |
| Cdt1 (5XF8) | Mcm2, Mcm4, Mcm6 | Mcm6 66, Mcm2 23, Mcm4 1 | Mcm6 107, Mcm2 53, Mcm4 2 |

"Touches" means within 5 A of the hexamer 1 chains. Cdc45, PSF3, Cdc7 and Cdt1
each have their largest overlap on a subunit they touch. PSF2 and Dbf4 do too,
but by no more than four atoms. Cdt1 is approximate because its structure is an
open ring that fits the closed ring poorly (18.7 A over the whole ring), which
leaves 10% of its atoms clashing with the protein.

## The same pockets in other states

The 475 pockets come from 5BK4, the closed double hexamer, while Cdc45 and GINS were solved on the
active helicase (CMG, 3JC5). Laying one ring over the other leaves the protein 5 to 7 A out of place
where those partners sit, so a partner can land in a pocket it never touches. Of the 41 partner and
pocket pairs given to Cdc45, PSF2, PSF3, Cdc7 and Dbf4, which fall in 39 pockets, 29 are lined by at
least one residue that the partner touches in its own structure
(`results/states/state_assignment_check.csv`).

Each structure therefore has its own cast here, and pockets are matched by the residues that line
them, because a residue keeps its number while positions and shapes change.

**The boundary.** The resin ends where a 15 A sphere rolled over the protein stops it. The limit
follows each structure's own surface, ends included. The radius is still a choice. At 15 A the resin
comes within 2 A of 81% of the Cdc45 atoms that touch MCM and 69% of those of PSF3, against 61% and
37% at 8 A (`results/states/state_boundary.csv` has every partner at 8, 12, 15 and 20 A).

**The channel.** The channel is what a ball of 5 A radius reaches from the axis, divided at its
narrowings by the same rule as the pockets. Only the pieces the axis runs through are left out. In
5BK4 the ball also passes sideways between the two rings, where the gap admits a ball of 5.6 A. That
space (36,400 cubic A, 23% of what the ball reached) holds no part of the axis and opens to the
outside, so it is resin. In 7P5Z the same passage admits 4.7 A, the ball never left the bore there, and
77% of the same space was already in pockets. Counting it gives 5BK4 three larger pockets on ring 1:
M6-006 (8,775 cubic A), M2-031 (5,552) and M5-016 (5,162). Four more belong to ring 2. The gap is
one feature divided at its narrowings, measured as a whole in `results/states/state_ring_gap.csv` and by
pocket in `state_ring_gap_pockets.csv`. Both 7P5Z and 3JC5 cast the same as before.

**The gap in both double hexamers.** A 5 A ball fills space in separate pieces. The gap is the piece of
pocket space that crosses the junction and reaches furthest into both rings, by the smaller of its two
sides. The axis is no part of the rule, because in 7P5Z the ball cannot pass from the gap to the bore. The
gap measures 36,425 cubic A in 5BK4 and 21,961 in 7P5Z, and 65% of the 7P5Z gap lies in the space of the
5BK4 gap. Both volumes depend on narrow places. In 7P5Z the ball fills parts of three pockets (M6-006 on each ring, M2-037
on ring 2), and the other three pockets in the same space lie behind openings it cannot pass. The two
structures were solved separately, so the difference cannot be credited to DDK. The volumes move by under
3% for balls of 4.8 to 5.2 A. At 4.6 A the 7P5Z piece floods into 24 pockets, and at 5.4 A the 5BK4 gap
splits in two and the rule picks a different pocket (`results/states/state_ring_gap_radius.csv`).

**The side channel.** Each ring has two tiers, the N-terminal domains and the motor domains. The side channel is
the pocket space that a 5 A ball fills within 10 A of atoms of both. Each chain is cut once, at the first residue of
its motor domain in 5BK4 (`state_side_channel_tiers.csv`). On ring 1 it measures 31,539 cubic A in 5BK4, 31,962 in
7P5Z and 30,995 in 3JC5, spread over 15, 16 and 17 pockets that each hold at least 1% of it. The volume follows the
10 A limit (8 A halves it, 12 A raises it by half) and barely follows the ball: 4.8 to 5.2 A changes it by less than
4% (`state_side_channel_radius.csv`). Papers use "side channel" for the openings that lead from the central channel out
between the tiers. The cast measures the whole space around the ring that those openings lie in. The widest ball that
gets through has a radius of 2.1 to 3.3 A (`state_side_channel_openings.csv`), and could be narrower in life,
because all three models lack residues of Mcm2 and Mcm6 there (`state_side_channel_missing.csv`).

**The division.** Pockets divide where the resin narrows, and each belongs to the subunit that lines
most of it. No wedges are cut, so one ring and two are treated alike. The original division could not
be matched this way: rerun on both closed structures, 96% of its pockets share half their lining with
a neighbor, against under 1% here.

**The error.** 5BK4 and 7P5Z are the same closed double hexamer solved twice, so any difference
between their pockets is the error of the method. Between them 72% of pockets are each other's best
match, and 66% are between 5BK4 and 3JC5. Pockets divide and join about as often in one comparison
as in the other (50 and 52 groups), so a single division or joining is not evidence of a change of state.

**What changes.** The steadier measure carries a pocket's lining into the other structure and asks how
much resin faces the same residues there, wherever that resin was divided.

| 5BK4 pockets carried into | Measured | Median change | 95% stay within | Lowest ratio |
|---|---|---|---|---|
| 7P5Z, same state | 159 | 1.13-fold | 1.55-fold (both rings) | 0.32 |
| 3JC5, CMG | 146 | 1.12-fold | | 0.35 |

The change into CMG is no larger than the change between two solutions of the closed ring (p = 0.67),
and none of the 146 pockets disappears. The parts of the ring move by several Angstroms and mostly carry
their pockets with them. The measure does respond to a real change: removing the side chains from 5BK4
raises the median change to 1.23-fold (p = 3e-7). Thirteen more pockets could not be measured in 3JC5
because most of their lining is missing from that model.

Six pockets of 5BK4 and five of 3JC5 change by more than the error with no missing residues beside
them. M5-018, between Mcm5 and Mcm3, is on both lists and is larger in CMG, and three of the other
four from 3JC5 also lie between Mcm5 and a neighbor. With one structure of CMG at 4.7 A, a change of
state cannot be told apart from an error in that model. The cutoff itself lets through 5% of unchanged pockets,
about seven in 150, so some of these pockets would be marked by chance.

**What becomes of one pocket.** `trace_pockets.py` lays each pocket on another structure by its lining and
reads what is there (`results/states/state_fates.csv`). Of the 161 pockets of 5BK4, three have no
counterpart in 3JC5. Two of them, M7-020 and M4-025, have most of their lining missing from the 3JC5 model.
The third, M7-024 (196 cubic angstroms), closes: 99% of its space is taken up by its own walls and the gaps
between their atoms. Twelve pockets of 3JC5 have no counterpart in 5BK4, six of them on residues that 5BK4
does not model. M7-045 is one of the others, and the second ring fills 75% of its space in 5BK4. The
100 cubic angstrom cutoff is not a cause: recast without it, at most 2.3% of the space of any pocket without
a counterpart lies in a piece under the cutoff. This count and the ratio above measure different things.
The ratio asks how much resin faces the same residues, wherever it was divided, and never falls below 0.30.
A pocket can keep that resin and still have no counterpart, because its neighbors divide it. Between 5BK4 and
7P5Z, which are one state, six pockets of 5BK4 have none.

**Merges and splits against the noise.** Of the 52 groups that join or divide between 5BK4 and 3JC5, 26 do so
in 3JC5 and in neither ring of 7P5Z (`state_events.csv`). The same reading can be made with a closed ring as
the odd one out of three. That gives 31, 35 and 40 joinings and divisions with no change of state, against 44,
48 and 47 when 3JC5 is the odd one (`state_odd_one_out.csv`), so most of them are the method's own and none
can be put down to activation on its own. The view under `browser/compare` shows every group side by side.

**All three structures at once.** `state_three_way.csv` reads the three pairs together. A pocket is the same in
all three when it matches one to one in every pair (17 pockets). One structure stands apart where it merges or
splits against both others while those two match each other piece for piece. That happens in 37 places: 16 for
3JC5, 12 for 5BK4 and 9 for 7P5Z. If no structure were special, 3JC5 would reach 16 or more with a probability
of 0.135, treating the places as independent. A looser rule, which skips the one-relation-per-pocket step of
`match_states.py`, gives 23, 18 and 20. Another 28 entries are missing from one or two structures. The remaining
185 single out no structure. A place where the same
two pockets would single out two structures is counted there too. The guided steps are in
`browser/compare/model/lesson.js`.

**One copy, two symmetric sites.** 7P5Z models one DDK, with Cdc7 on Mcm4 of one ring and Dbf4 on
Mcm4 of that ring and Mcm2 of the other. The double hexamer is symmetric about its interface, so an
equivalent site sits on the opposite pair of subunits; the cast carries the pockets of the modeled
copy alone, and nothing here says that only one copy binds. The same holds for any partner on a
double hexamer.

**Partners in their own state.** Cdc45 has most of its atoms at M2-005, on Mcm5 and Mcm2, and PSF3 at
three pockets on Mcm5 and Mcm3. The resin facing the lining of those pockets is within 1.14-fold of what
faces it in 5BK4. DDK spans the two rings of 7P5Z: Cdc7 reaches Mcm4 on one ring, and Dbf4
reaches Mcm4 on that ring and Mcm2 on the other.

**Chemistry, measured again.** Counting each partner in the structure it was solved in leaves 19
pockets with partner atoms against 443 without, and their lining does not differ in any of the five
measures (every p above 0.1 before correction, `results/states/state_chemistry_compare.csv`). Nineteen
pockets is a small set, so a modest difference would go undetected. On the first cast the same
comparison came closest on hydrophobic lining at p 0.037 and basic lining at p 0.054, neither of which
survived correction for five tests, and neither appears in these casts. The boundary, the division and
the partner placement all changed at once, so which of them the two near signals followed from cannot
be told apart here.

**Size, and not occupancy, sets how far a pocket moves.** Following every pocket of 3JC5 into the two
closed structures gives a change of 1.07-fold for the eleven pockets a CMG component reaches and
1.17-fold for the other 150 (rank biserial -0.48, resampling interval -0.80 to -0.11, p 0.008). Those
eleven are also the large ones, with a median of 3,150 cubic angstroms against 769, and space and change
go together in each cast on its own: in 5BK4, which holds no partner, a pocket's change falls as its
space rises (rho -0.41, p 9e-08). Set against the five unoccupied pockets nearest it in size, an
occupied pocket changes by 0.99 of what they change by (interval 0.94 to 1.06, p 0.74), so the size of
the occupied pockets accounts for the difference. In 7P5Z the four DDK pockets that can be followed
differ from the rest on neither comparison. Four of the 19 occupied pockets are missing from this
comparison: M4-028 has too little of its lining modeled elsewhere to be followed, and the three ring-2
pockets Dbf4 reaches were not cast as a starting point. The tables are
`results/states/state_stability.csv` and `state_stability_compare.csv`.

**None of the ten pockets that change beyond the error is a partner site.** Of the five flagged on
3JC5, Cdc45 and GINS reach none; with eleven occupied pockets among the 161 followed, chance alone
places 0.34 of five on a partner site and at least one of them in 30% of draws, so the absence carries
no weight either way. The six flagged on 5BK4 carry no occupancy label at all, since that structure
holds no partner, and the pockets of their names are unoccupied in 7P5Z and 3JC5. The count is soft in
its own right: the 1.55-fold error comes from one state solved twice, and resampling those pockets moves
it between 1.49 and 1.75, which carries the count on the 5BK4 to 3JC5 route from 12 down to 3. A 95th
percentile also lets about seven of 149 through by chance. `results/states/state_changed_partners.csv`
holds the flagged pockets, the error and both counts.

**What the stability comparison cannot settle.** Occupancy and state are tied together here. 3JC5 is the
activated helicase, so a pocket counted as occupied holds a CMG component in the one structure whose
ring has already changed shape, and its stability is measured against the two closed structures, where
that partner is absent. A dent that persists because the partner holds it open and a dent that persists
on its own give the same reading. The unoccupied pockets are unlabeled and not negative, so a partner
with no structure, CST included, leaves no trace in this comparison.

**5V8F, the ring as it loads.** 5V8F holds one Mcm2-7 ring on DNA with ORC, Cdc6 and Cdt1, at 3.9 A with side
chains. It is cast by the same rule (156 pockets) and matched in the same way, after the other three, so their
pocket IDs and rows are unchanged. Cdt1 reaches 16 of its pockets, all named for Mcm2, Mcm4 or Mcm6. The three-way
comparison and the four tests on occupied pockets were made before it was added and leave it out. Its chains A to F
are ORC, so `find_second_ring` in `shared.py` compares sequences before it reads them as a second ring.

**The gate between Mcm2 and Mcm5.** `measure_gate.py` counts a pocket in the gate when Mcm2 and Mcm5 of ring 1 each
make up at least 20% of its lining: 7 pockets in 5V8F, 12 in 5BK4, 10 in 7P5Z and 17 in 3JC5. The cutoff is a choice,
and `state_gate_counts.csv` holds the counts at 10% and 30% as well. How closed each seam is comes from backbone and
C-beta atoms, which every model has: residues within 6 A of the other subunit, in each tier. Across the gate that
gives 0 and 2 in 5XF8, 7 and 13 in 5V8F, and 26 and 62 in 5BK4. The nearest distance alone would mislead for 5V8F,
where one loop reaches across an N-terminal tier that its authors describe as open.

**The ATP sites.** `measure_atp_sites.py` finds the Walker A lysine (GDPxxxKS) and the arginine finger (SRFD) at each
seam, then counts the nucleotide atoms within 2 A of a pocket's resin (`state_atp_sites.csv`). Twelve of thirteen
nucleotides have at least 74% of their atoms in pockets. The ADP between Mcm3 and Mcm5 in 5BK4 has none, because water
cannot reach its space. Pockets cover about three quarters of the surface, so this checks the cast and is no evidence
that pockets mark binding sites. 3JC5 has no nucleotide in its model.

**The width of the central channel.** `measure_channel_width.py` finds the widest ball that travels each ring end to
end within 22 A of the axis, without DNA or partners (`state_channel_width.csv`; 18 and 26 A give the same). In 3JC5
the Mcm5 winged-helix domain lowers the radius from 6.8 to 3.5 A. The models of 5BK4 and 7P5Z lack nearly all of that domain.

**5XF8 is drawn but not cast.** The gap in its ring is not the obstacle, since nothing in the method needs a closed
ring. Its model has about five atoms per residue and no side chains. 5BK4 cast from its backbone alone matches
its full cast in 64.5% of pockets, against 65.5% between 5BK4 and 3JC5 (`state_gate_backbone.csv`), so pockets from
5XF8 would mostly measure what its model lacks. 6WGF and 6WGG also have open gates, but their rings are rigid
fits of an earlier model at 7.7 and 8.1 A. They are measured in `state_gate_seams.csv` and not drawn.

```
python pipeline/cast_states.py --entry 5bk4 --structures <folder> --out data/states    # then 7p5z, 3jc5 and 5v8f
python pipeline/match_states.py --states data/states --structures <folder> --names results/states --out results/states
python pipeline/check_assignments.py --structures <folder> --results results
python pipeline/measure_boundary.py --structures <folder> --out results/states
python pipeline/measure_ring_gap.py --states data/states --results results/states --structures <folder> --out results/states
python pipeline/build_gap.py --states data/states --structures <folder> --results results/states --out data/states
python pipeline/measure_side_channel.py --states data/states --results results/states --structures <folder> --out results/states
python pipeline/build_channel.py --states data/states --structures <folder> --results results/states --out data/states
python pipeline/measure_gate.py --states data/states --structures <folder> --results results/states
python pipeline/build_gate.py --structures <folder> --results results/states --out data/states
python pipeline/measure_atp_sites.py --states data/states --results results/states --structures <folder>
python pipeline/measure_channel_width.py --structures <folder> --out results/states
python pipeline/build_states.py --states data/states --structures <folder> --results results/states --out data/states
python pipeline/trace_pockets.py --states data/states --structures <folder> --results results/states
python pipeline/build_fates.py --states data/states --structures <folder> --results results/states --out data/states
python pipeline/states_chemistry.py --results results/states --out results/states
python pipeline/states_stability.py --results results/states --out results/states
```

These also need scipy, scikit-image and fast-simplification.

## What the map leaves open

The earlier cast covers one ring, out to 54 A from the axis and over 80 A of
its height. That cylinder leaves out 36% of the ring's atoms, so the pockets on
the outermost and end surfaces are missing. The second ring was not segmented,
and its overlaps in the result tables come from the symmetry between the rings.

A pocket records shape in one static structure. It may open, close, or be sealed
off from solvent, and the map does not say whether a protein binds there.
Fitting a rigid partner surface into a pocket would not settle that, because
proteins change shape when they bind. Testing a pocket would take docking that
lets both proteins move, followed by binding measurements on versions of MCM
with the pocket's residues changed.

## Phones and tablets

`phone.css` is loaded last and holds the small-screen layout. Up to 860 px wide, everything sits in one
column and the longer readouts fold (`.fold`). Up to 560 px, the pictures run from edge to edge, the
comparison stacks one structure per row, and a switch gives either picture of parts 2 and 3 the full width.
The file avoids `vh` and `position: sticky`, because the Showit frame is as tall as the page.

`../shared/view/touch.js` adds the touch behavior. One finger turns a picture sideways while the page still
scrolls up and down; two fingers zoom and tilt. A tap on a button below the picture scrolls the picture back
into view, by the same `mcm-resin-cast:scroll` message the embed already handles.

## Lesson and Explorer

The switch at the top of the page shows either the lesson or the Explorer, which holds the whole tool in three
views: single pockets, larger features and the comparison. Both use the same three sets of pictures. Each set
(`#browser`, `#feature-browser`, `#compare`) moves between its `.lesson-slot` and its `.tool-slot`, and
`data-mode` says which controls it shows. The last entry of each guide is where the Explorer starts; the lesson
never shows it. A button in every guided step opens the Explorer at what that step has on show.

An address ending in `#explorer`, `#explorer/features` or `#explorer/compare` opens the Explorer directly. For
that to work on the Showit page, its embed has to hand the ending to the frame:

```js
if (/^#explorer/.test(location.hash)) f.src = f.src.split('#')[0] + location.hash;
```
