# MCM resin cast

The Mcm2-7 double hexamer is a cylinder with a channel through it. This
project maps its surface by filling the space around the protein, the way
resin fills the space around an object in a mold, and splitting that filling
into pockets. The resin is a metaphor: it is the set of empty voxels around
the protein.

This folder holds the corrected pocket data, the scripts that produce it, and
`index.html`, a page that shows the idea as an animation: resin poured around
two castle nuts, then the same steps on the protein. The work is an unpublished
structural analysis. Tools that cast or extract protein cavities existed
before it, including [HOLLOW](https://doi.org/10.1186/1472-6807-8-49) and
[3V](https://doi.org/10.1093/nar/gkq395).

## The axis error

The first version of the results put GINS on Mcm6, although the structure it
came from (3JC5) places it against Mcm5 and Mcm3. The cause was in the step
that saved the volumes: it swapped the X and Z axes, so every pocket was a
mirror image of the real one. The mirror exchanges Mcm3 with Mcm4 and Mcm5
with Mcm6.

The test is simple: a pocket is empty space, so it can't overlap the protein.

| | Voxels sitting on atoms, of 310,343 |
|---|---|
| As exported | 46,543 (15%) |
| Axes put back | 2 |

The pocket shapes did not change, so the segmentation was not rerun.

## Files

```
pipeline/correct_pockets.py       puts the axes back and runs the test above
pipeline/intersect_partners.py    places known partners and finds the pockets they reach
pipeline/build_scene.py           turns the pockets, protein and cast into the page's 3D file
pipeline/shared.py                functions both scripts use
data/pockets.npz                  all 475 pockets: subunit, pocket, x, y, z per voxel, 1 A grid
data/scene.bin.gz                 the page's 3D file (surfaces only, no atom coordinates)
results/pocket_summary.csv        volume, center and clash counts per pocket
results/pocket_intersections.csv  partner atoms in each pocket
results/partner_check.csv         overlaps beside the contacts in each partner's own structure
tests/test_pipeline.py            checks on the math and on the committed results
index.html, cast.css              the page
animation/                        its code, split into model, view and controller
vendor/                           three.js 0.170.0 (MIT license)
```

## Running it

Python 3 with numpy (`pip install -r requirements.txt`). Download 5BK4, 3JC5,
7P5Z and 5XF8 from the Protein Data Bank as mmCIF files into one folder. They
are not included here.

```
python pipeline/correct_pockets.py --pockets <pocket_exports> --structure <folder>/5bk4.cif --out <output>
python pipeline/intersect_partners.py --pockets data/pockets.npz --structures <folder> --out results
python -m unittest discover -s tests
```

The first script needs the original pocket volumes (18.8 GB, not included).
The second runs from `data/pockets.npz`.

To see the page, start a web server in the repository root
(`python -m http.server`) and open `/mcm-resin-cast/`. It uses the site's
styles from `../styles` and needs a browser with WebGL 2.

To rebuild its 3D file, also install scipy, scikit-image and
fast-simplification. The external cast (`mcm_external_mold_spheres.mrc`,
40 MB) is not included.

```
python pipeline/build_scene.py --structure <folder>/5bk4.cif --mold <cast.mrc> --pockets data/pockets.npz --out data/scene.bin.gz
```

Captions, timing and colors are in `animation/model/chapters.js`. In the
animation, the pockets are at 1 A and the cast is at 2 A. The channel was
recomputed for the page as the space inside the cylinder that is neither
protein nor external cast. The castle nuts are an illustration.

## Results

Atoms of each partner that fall inside hexamer 1 pockets, by subunit. "Ring"
fits the partner's whole Mcm ring onto 5BK4. "Contact" fits only the Mcm
residues near the partner, to show how much the placement matters.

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

"Touches" means atoms within 5 A of hexamer 1 chains.

## Limits

- The work stops at a map of the surface. Matching a partner's surface to a
  pocket by shape would not show that they bind, because proteins change shape
  when they meet. Going further would take docking that lets both proteins
  move, then an experiment that tests the predicted contacts.
- The trimmed cast covers one ring, out to 54 A from the axis and over 80 A of
  its height. 36% of that ring's atoms lie outside this cylinder, so pockets on
  its outermost and end surfaces are missing.
- A pocket is a shape. Nothing here shows that it binds anything, and some
  pockets may be closed to solvent.
- The partners were placed using their solved structures. Landing on the right
  subunit checks the geometry; it does not predict binding.
- PSF2 and Dbf4 overlaps are a few atoms and carry little weight.
- Cdt1 is approximate. It comes from an open ring that does not superpose well
  on the closed one (18.7 A over the whole ring), and 10% of its atoms clash.
- Hexamer 2 pockets were never segmented separately. Its overlaps come from
  the symmetry between the two rings.
- The structures are snapshots, and pockets can open or close.
