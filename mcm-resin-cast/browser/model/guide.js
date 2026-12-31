/* Browser model: the guided steps. Each one names a pocket by its persistent ID, the
   structure to show it from, and a partner where it has one. */

const GUIDE = [
  { label: 'A pocket', entry: '5BK4', id: 'M3-001', partner: null,
    title: 'A pocket is the space inside a hollow',
    text: 'The colored shape is M3-001, the largest pocket of the closed double hexamer at 23,071 Å³. A water molecule takes about 30 Å³, so that is room for some 770 of them. It is the resin that filled one hollow of the ring, so a dent on its inner side matches a bulge on the protein. Both pictures look from the same angle, the left one at the whole ring and the right one at this pocket alone, with a bar for 10 Å.' },
  { label: 'Where it ends', entry: '5BK4', id: 'M2-010', partner: null,
    title: 'The resin ends where a sphere stops rolling',
    text: 'A surface cast has no natural outer limit, so this one ends where a 15 Å sphere rolling over the protein can no longer pass. A fifth of the surface of M2-010 is that outer face, drawn pale under any coloring, and none of it carries the shape of the protein. One pocket ends and the next begins where the resin narrows, which is a feature of the resin and not a line drawn through it.' },
  { label: 'A partner in a pocket', entry: '3JC5', id: 'M2-005', partner: 'Cdc45',
    title: 'Cdc45 reaches into a pocket of the activated helicase',
    text: 'In 3JC5 one Mcm2-7 ring has separated from the other and taken on Cdc45 and GINS. This cast comes from that structure, so the surface Cdc45 sits on is the surface it was solved against, and 121 of its atoms fall inside M2-005, a pocket Mcm2 named and Mcm5 lines most of in this structure. An amino acid carries about eight atoms other than hydrogen, so that is some fifteen residues of Cdc45 reaching into a pocket of 3,150 Å³, and they come within 4 Å of 53% of the residues lining it. No other placed partner reaches as far into any pocket. Which part of that contact holds Cdc45 on the ring is not measured here, so the pocket is a place it sits in and not a binding site. This structure is one reconstruction at 4.7 Å.' },
  { label: 'All of them', entry: '5BK4', id: 'M2-001', partner: null,
    title: 'Browse the pockets',
    text: 'Choose a structure, then a subunit, then a pocket from the list or from the left picture. The facts under the pictures carry each pocket into the other states, and the partners switch on for the structure they were solved with.' }
];

export { GUIDE };
