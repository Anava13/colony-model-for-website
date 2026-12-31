/* Browser model: the guided steps. Each one shows a pocket, with a partner where it names one. */

const GUIDE = [
  { label: 'A pocket', subunit: 2, pocket: 1, partner: null, title: 'A pocket is the space inside a hollow',
    text: 'The solid shape is Mcm2 pocket 1, the largest of the 475. It is the resin that filled one hollow of the ring, so a dent on its inner side matches a bulge on the protein. Its flat outer side is where the resin was trimmed. The left picture shows where the pocket sits, and the right picture shows it larger, with a scale bar.' },
  { label: 'A partner', subunit: 2, pocket: 1, partner: 'Cdc45', title: 'Cdc45 reaches into this pocket',
    text: 'Cdc45 joins MCM to form the working helicase, and a structure of that complex shows where it binds. Laying that structure\u2019s ring over this one puts 80 Cdc45 atoms inside pocket 1. Every partner count here was made the same way. It records where a partner sits, which leaves open how much the pocket matters to the contact.' },
  { label: 'Many pockets', subunit: 5, pocket: 5, partner: 'PSF3', title: 'One partner can cover many pockets',
    text: 'PSF3 is part of GINS, which also joins the working helicase. It has 142 atoms in pockets on Mcm5, spread over 15 of them, and pocket 5 holds the most with 21. The pockets were divided by shape alone, so one contact surface can fall across several.' },
  { label: 'The cut', subunit: 2, pocket: 3, partner: null, title: 'Most pockets end where the resin was cut',
    text: 'The resin was trimmed 54 Å from the center of the ring and to 80 Å of its height. Mcm2 pocket 3 runs into that cut, so part of its outer face was made by the trimming, and a wider cut would make it larger. The cut touches 461 of the 475 pockets. It also left out about a third of the ring\u2019s atoms, and the hollows around those atoms are missing.' },
  { label: 'Sealed', subunit: 5, pocket: 55, partner: null, title: 'Some pockets are closed to water',
    text: 'Water from outside can\u2019t reach Mcm5 pocket 55 in this structure. The space is there, but every way in is narrower than a water molecule. Nine pockets have less than a tenth of their volume open to water, so a partner could not enter them unless the protein moved.' },
  { label: 'All 475', subunit: 2, pocket: 1, partner: null, title: 'Browse the pockets',
    text: 'Choose a subunit, then a pocket from the list or from the left picture. Pockets that a partner reaches have a button that shows the partner in place.' }
];

export { GUIDE };
