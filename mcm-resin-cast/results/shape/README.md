# Does an occupied pocket have a shape of its own?

Nineteen pockets of the three casts hold a partner atom within 2 A. The question here is whether
those nineteen differ in geometry from the 443 that hold none, and whether an unlabelled pocket
could be sorted from geometry alone.

## What the unlabelled pockets are, and are not

They are unlabelled, not negatives. A pocket with no partner assigned may hold a partner nobody
has solved a structure for, and the six placed partners cover one moment of one pathway. So every
number below answers how unusual an occupied pocket is against the whole population, and none of
them answers whether a given pocket binds. Counting the unlabelled set as negatives also pulls a
measured separation down, because an occupied pocket hiding among them is scored as a mistake, so
an area under the curve reported this way is a floor rather than an estimate.

## The nineteen are three cases, not nineteen

Six partners sit in three patches of touching pockets: eleven in 3JC5 under Cdc45 and GINS, five
on Mcm4 of 7P5Z under DDK, and three on Mcm2 of its second ring under Dbf4. Pockets within a patch
share their walls and their residues, so treating them as nineteen independent examples inflates
the evidence. Each measure is therefore tested twice. The pocket-level p value counts nineteen
cases. The patch-level p value compares the three patches against 20,000 sets of patches of the
same sizes, drawn from the unlabelled pockets of the same casts by growing from a random pocket
through shared faces, which is the null a clustered sample needs. The patch-level number is the
honest one.

## The eleven measures

`shape_measures.py` works from the cast and the Mcm atoms of each structure, on the 1 A grid the
pockets were cut on. Volume is the voxel count. The boundary is split into the wall within 4.5 A
of an Mcm atom, the mouth beyond that distance, and the faces onto a neighbouring pocket, which
are divisions the watershed made and not surface. Enclosure is the wall as a share of wall plus
mouth. Depth is the longest path inside the pocket from a voxel on the mouth, in steps of 1 A
between neighbours. The widest probe is the largest sphere that fits. Elongation and flatness are
the principal axis ratios of the voxels. Mean curvature comes from the divergence of the normal of
the cast smoothed by 2 A, over the protein-facing wall. 5BK4 holds no partner, so its 165 pockets
carry `In_Comparison 0` and sit out of every test; they are measured so that a score can be
applied to the Mcm2 and Mcm5 pockets the two-hybrid data name.

## What came out

No measure separates the occupied pockets once the three patches are counted as three. The
smallest patch-level p value is the mouth, the wall open to solvent, at 0.042, which is 0.46 after
Holm across the eleven measures. The next is enclosure at 0.065, and those two are one fact under
two descriptions: the occupied pockets have more of their wall facing out. Part of that is built
in, because a partner has to reach a pocket from outside, and 41 pockets have no opening at all
and so could never have been reached. Within the pockets that do open, the mouth still separates
at the pocket level (area 0.659 over 19 against 402, p 0.019) and still not at the patch level.

Volume does not separate. Its area is 0.613 with an interval from 0.469 to 0.754 and a pocket-level
p of 0.095, and the patch-level p is 0.32. Flatness is the one measure that
moves against size-matched pockets, at 0.661 and p 0.027, which is 0.30 after Holm, and its
patch-level p is 0.23. The occupied median of 1,620 cubic A against 753 is a
shift in a long-tailed distribution and not a size a binding pocket has: the nineteen run from 149
to 12,010 cubic A, across almost the whole range of the population. Matched against the five
unlabelled pockets nearest each in volume, no other measure separates either. The density of log
volume over all 462 pockets has one peak near 575 cubic A with a shoulder near 7,000, so there is
no second population to find and a mixture model has nothing to fit.

Held-out scoring says the same. Holding out one whole patch at a time and averaging over twenty
ways of splitting the unlabelled pockets alongside them, volume alone reaches 0.44, below chance.
The two measures of openness reach 0.56, p 0.13. All eleven together reach 0.670, against a null
of drawn patches whose median is 0.47 and whose 95th percentile is 0.640, p 0.02. That is the one
result that clears its null, by a small margin, from a combination of eleven measures that cannot
be stated as a rule, and it rests on three cases. Treating the nineteen as independent instead
gives 0.737 and p 0.005, which is the number to distrust.

## What this leaves for CST

A pocket that scores as typical of an occupied pocket is a weak prior and not a site. Setting the
floor at the occupied median keeps 10 of the 19 occupied pockets and 118 of the 443 others, and on
5BK4 it narrows the Mcm2 and Mcm5 pockets from 59 to 17 while missing half the real sites. The
two-hybrid data name subunits, not surfaces, and carry the bridging caveat of the dissertation's
section 6.5. What the map gives CST is still an address: 59 pockets on Mcm2 and Mcm5 with their
lining residues named, which turns the genetics into residues to mutate.

## Files

| File | What it holds |
|---|---|
| `pocket_shape.csv` | the eleven measures for all 627 pockets, with partner atoms and whether the pocket is in the comparison |
| `pocket_neighbours.csv` | every pair of pockets of one cast that share a face |
| `shape_compare.csv` | per measure: medians, area under the curve with a bootstrap interval, pocket-level and patch-level p values with Holm, the rank correlation with volume, the test on the residual after volume, and the test against size-matched pockets |
| `shape_classifier.csv` | three models, scored by five-fold splits over pockets and by holding out one patch at a time |
| `shape_summary.json` | the volume distribution, the three patches, and what a volume floor keeps |
| `figures/` | the four figures and `figure_points.csv`, every point they draw |

Rebuild:

    python shape_measures.py --states ../data/states --structures <folder> --results ../results/states --out ../results/shape
    python shape_signature.py --shape ../results/shape --out ../results/shape
    python shape_figures.py --shape ../results/shape --out ../results/shape/figures
