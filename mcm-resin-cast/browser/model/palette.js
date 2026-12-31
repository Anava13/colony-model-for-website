/* Browser model: the color schemes, the states the pockets were cast from, and the
   partners placed in each. Data only. */

/* The four classes, in the order the pipeline writes them, then the open face. A surface
   point takes class 4 where no protein is near it, which is where the rolling sphere
   stopped the resin rather than where the protein did. */
const CLASSES = [
  { id: 'hydrophobic', name: 'Hydrophobic', color: '#c08a3e', holds: 'Ala Val Leu Ile Met Phe Trp Pro Gly Cys' },
  { id: 'polar', name: 'Polar', color: '#2f8f6a', holds: 'Ser Thr Asn Gln Tyr' },
  { id: 'acidic', name: 'Acidic', color: '#c0392b', holds: 'Asp Glu' },
  { id: 'basic', name: 'Basic', color: '#2f6fb5', holds: 'Lys Arg His' },
  { id: 'open', name: 'Open face', color: '#e0e3e8', holds: 'no protein within reach' }
];
const OPEN_FACE = 4;

/* Partners placed from a structure of that protein bound to Mcm2-7, in the order the
   pipeline marks them, which is the order of the bits in the contact mask. Each one sits
   on the ring it was solved with. SHOWN_PARTNERS is the order the page lists them in: the
   order they act in, with the three GINS subunits together. */
const PARTNERS = [
  { name: 'Cdc45', color: '#1f6f8b', source: '3JC5', complex: 'the active single hexamer' },
  { name: 'PSF2', color: '#7a4fa3', source: '3JC5', complex: 'GINS, on the active single hexamer' },
  { name: 'PSF3', color: '#2f8f8f', source: '3JC5', complex: 'GINS, on the active single hexamer' },
  { name: 'Cdc7', color: '#a8502a', source: '7P5Z', complex: 'the DDK kinase' },
  { name: 'Dbf4', color: '#6b7a2f', source: '7P5Z', complex: 'the DDK kinase' },
  { name: 'PSF1', color: '#8a6b2f', source: '3JC5', complex: 'GINS, on the active single hexamer' },
  { name: 'Cdt1', color: '#b0487c', source: '5V8F', complex: 'the loading complex' }
];
const SHOWN_PARTNERS = ['Cdt1', 'Cdc7', 'Dbf4', 'Cdc45', 'PSF1', 'PSF2', 'PSF3']
  .map(name => PARTNERS.find(one => one.name === name));

/* One entry per structure the pockets were cast from, in replication order. `rings` is how
   many Mcm2-7 hexamers the model holds. FIRST is the structure the page opens on, whose ring
   the lesson's own file holds. OPEN_RING has no cast, so it is no state: it is drawn beside
   the others to show the gate open. */
const FIRST = '5BK4';
const OPEN_RING = { entry: '5XF8', name: 'open ring' };
const STATES = [
  { entry: '5V8F', name: 'loading single hexamer', rings: 1, compared: false, gate: 'partly open',   // part 4 sets the other three side by side, and their gates are shut
    note: 'One Mcm2-7 ring around DNA as it loads, with Cdt1 attached. The loading factors ORC and Cdc6 are in the same structure but are not drawn.' },
  { entry: '5BK4', name: 'inactive double hexamer', rings: 2,
    note: 'Two Mcm2-7 rings on double-stranded DNA, the licensed state before DDK acts.' },
  { entry: '7P5Z', name: 'DDK-bound double hexamer', rings: 2,
    note: 'The same two rings, with the kinase subunits Cdc7 and Dbf4 bound across the interface between them.' },
  { entry: '3JC5', name: 'active single hexamer', rings: 1,
    note: 'One of the same Mcm2-7 rings after the pair separates. With Cdc45 and GINS attached, it is the active form, called the CMG helicase.' }
];

const COLORINGS = [
  { id: 'subunit', name: 'Subunit' },
  { id: 'class', name: 'Amino acid class' },
  { id: 'charge', name: 'Charge' },
  { id: 'contact', name: 'Partner contact' }
];

const NEUTRAL = '#c3c9d2';

/* The features that span several subunits. One with `shape` is drawn as one shape. The gate is a
   seam with no space of its own once it is shut, so its two subunits are colored. `rings` is how many
   rings a structure needs to have it. SHADES is how far each
   further pocket of one subunit is moved toward white or black, so that neighbors named for the
   same subunit still read apart. */
const FEATURES = [
  { id: 'gap', name: 'gap', title: 'The gap between the two rings', tab: 'Gap between the rings', color: '#4b5a72', rings: 2, shape: true },
  { id: 'channel', name: 'side channel', title: 'The side channel', tab: 'Side channel', color: '#8a2f6b', rings: 1, shape: true },
  { id: 'gate', name: 'gate', title: 'The gate between Mcm2 and Mcm5', tab: 'Mcm2-Mcm5 gate', color: '#8d7850', rings: 1, sides: [2, 5] }
];
const SHADES = [0, -0.4, 0.35, -0.2, 0.6, -0.6, 0.18, 0.48, -0.3, 0.72, -0.1];

function nameOf(entry) {
  // MODEL: A structure by what it is, for use after its first mention (TERMINAL)
  return STATES.find(state => state.entry === entry).name;
}

function titleOf(entry) {
  // MODEL: The same name with its Protein Data Bank entry, for a label or a first mention (TERMINAL)
  return `${STATES.find(state => state.entry === entry).name} (${entry})`;
}

function headOf(entry) {
  // MODEL: That title with a capital, for a button or a heading (TERMINAL)
  const { name } = STATES.find(state => state.entry === entry);
  return `${name[0].toUpperCase()}${name.slice(1)} (${entry})`;
}

export { nameOf, titleOf, headOf, FEATURES, SHADES, CLASSES, OPEN_FACE, PARTNERS, SHOWN_PARTNERS, FIRST, OPEN_RING, STATES, COLORINGS, NEUTRAL };
