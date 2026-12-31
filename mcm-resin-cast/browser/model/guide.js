/* Browser model: the guided steps. Each one names a pocket by its persistent ID, the
   structure to show it from, and a partner where it has one. */

const GUIDE = [
  { label: 'A pocket', entry: '5BK4', id: 'M3-001', partner: null,
    title: 'A pocket is the space inside a hollow',
    text: 'The colored shape is the resin that filled one hollow of the ring, so a dent on its inner side matches a bulge on the protein. This pocket, M3-001, is the largest of the closed double hexamer. Its volume is 23,071 Å³, enough space for some 770 water molecules. The left picture shows the pocket on the whole ring. The right picture shows it alone, from the same angle.' },
  { label: 'Where it ends', entry: '5BK4', id: 'M2-010', partner: null,
    title: 'The resin ends where a sphere stops rolling',
    text: 'A hollow is open on one side, so the cast needs a rule for where to stop. This one ends where a 15 Å sphere rolling over the protein can no longer pass. The stopping point forms the outer face of the pocket, drawn pale because it does not carry the shape of the protein. It makes up a fifth of the surface of this pocket, M2-010. Neighboring pockets are divided where the resin between them narrows.' },
  { label: 'A partner in a pocket', entry: '3JC5', id: 'M2-005', partner: 'Cdc45',
    title: 'Cdc45 reaches into a pocket of the activated helicase',
    text: 'Once the two rings separate, each one takes on the partner proteins Cdc45 and GINS. This cast comes from a structure of that helicase, 3JC5, so Cdc45 is shown on the surface it was solved with. Of its atoms, 121 fall inside pocket M2-005, equal to about fifteen amino acids. They come within 4 Å of 53% of the amino acids lining the pocket, most of which belong to Mcm5. No other partner shown here places as many atoms in a single pocket. The map shows that Cdc45 sits in this pocket, but it does not measure which contacts hold Cdc45 on the ring.' },
  { label: 'All of them', entry: '5BK4', id: 'M2-001', partner: null,
    title: 'Browse the pockets',
    text: 'Choose a structure, then a subunit, then a pocket from the list or the left picture. The facts under the pictures show how that pocket compares in the other structures. Partner proteins can be switched on for the structure they were solved with.' }
];

export { GUIDE };
