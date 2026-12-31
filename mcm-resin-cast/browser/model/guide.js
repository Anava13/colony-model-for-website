/* Browser model: the guided steps. Each one names a pocket by its persistent ID, the
   structure to show it from, and a partner where it has one. */

const GUIDE = [
  { label: 'A pocket', entry: '5BK4', id: 'M3-001', partner: null,
    title: 'A pocket is the space inside a hollow',
    text: 'The colored shape is M3-001, the largest pocket of the closed double hexamer at 23,071 Å³. A water molecule takes about 30 Å³, so that is room for some 770 of them. It is the resin that filled one hollow of the ring, so a dent on its inner side matches a bulge on the protein. The left picture shows where it sits on the ring, drawn as glass, with the other 25 pockets of Mcm3 pale around it. The right picture shows the chosen cast alone at a larger scale, with a bar for 10 Å.' },
  { label: 'Where it ends', entry: '5BK4', id: 'M2-010', partner: null,
    title: 'The resin ends where a sphere stops rolling',
    text: 'A surface cast has no natural outer limit, so this one ends where a 15 Å sphere rolling over the protein can no longer pass. A fifth of the surface of M2-010 is that outer face, drawn pale under any coloring, and none of it carries the shape of the protein. One pocket ends and the next begins where the resin narrows, which is a feature of the resin and not a line drawn through it.' },
  { label: 'In another state', entry: '5BK4', id: 'M5-018', partner: null,
    title: 'The same pocket, cast from a different structure',
    text: 'Mcm2-7 takes different shapes as replication proceeds, so each structure is cast by the same rule and the pockets are matched by the residues lining them, which are the same residues in every structure. M5-018 lies between Mcm5 and Mcm3. In the helicase the resin facing its lining grows 1.66-fold, further than the error of the method, and eight other pockets move that far. Most move far less, and at that cutoff about one unchanged pocket in twenty is marked anyway, which is about seven of the 150 compared. The row of structures under the pictures carries any pocket into the others.' },
  { label: 'A partner', entry: '7P5Z', id: 'M4-001', partner: 'Cdc7',
    title: 'Cdc7 sits in a pocket of the ring it was solved with',
    text: 'Cdc7 and Dbf4 make up DDK, the kinase that marks Mcm2-7 for firing, and 7P5Z holds them bound to the closed double hexamer. Because this cast comes from that same structure, the surface Cdc7 sits on is the surface it was solved against, and 17 of its atoms fall inside M4-001 on Mcm4. An amino acid carries about eight atoms other than hydrogen, so 17 atoms is roughly two residues of Cdc7 reaching in. Cdc7 is the blue surface.' },
  { label: 'Both rings', entry: '7P5Z', id: 'M2-010', ring: 2, partner: 'Dbf4',
    title: 'Dbf4 reaches the second ring',
    text: 'The double hexamer holds two Mcm2-7 rings back to back, so the same subunit appears twice and a pocket is addressed by its ring as well as its number. The one copy of DDK in this structure touches both rings at once, with 19 Dbf4 atoms in M2-010 of the second ring while Cdc7 sits on Mcm4 of the first. The two rings are symmetric about their interface, so the same contact is available on the opposite pair of subunits, and the structure models one copy of it.' },
  { label: 'After activation', entry: '3JC5', id: 'M2-005', partner: 'Cdc45',
    title: 'Cdc45 sits on the activated helicase',
    text: 'In 3JC5 one ring has separated from the other and taken on Cdc45 and GINS, and 121 Cdc45 atoms fall inside M2-005, about fifteen residues of it. Carrying the partners onto the closed double hexamer instead moves the backbone 5 to 7 Å where they sit, and 12 of the 41 partner and pocket pairs measured that way do not survive the move to the partner\u2019s own structure. This structure is one reconstruction at 4.7 Å.' },
  { label: 'All of them', entry: '5BK4', id: 'M2-001', partner: null,
    title: 'Browse the pockets',
    text: 'Choose a structure, then a subunit, then a pocket from the list or from the left picture. The facts under the pictures carry each pocket into the other states, and the partners switch on for the structure they were solved with.' }
];

export { GUIDE };
