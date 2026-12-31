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
   pipeline marks them. Each one sits on the ring it was solved with. */
const PARTNERS = [
  { name: 'Cdc45', color: '#1f6f8b', source: '3JC5', complex: 'CMG helicase' },
  { name: 'PSF2', color: '#7a4fa3', source: '3JC5', complex: 'GINS, in CMG' },
  { name: 'PSF3', color: '#2f8f8f', source: '3JC5', complex: 'GINS, in CMG' },
  { name: 'Cdc7', color: '#a8502a', source: '7P5Z', complex: 'DDK' },
  { name: 'Dbf4', color: '#6b7a2f', source: '7P5Z', complex: 'DDK' },
  { name: 'PSF1', color: '#8a6b2f', source: '3JC5', complex: 'GINS, in CMG' }
];

/* One entry per structure the pockets were cast from, in replication order. `rings` is how
   many Mcm2-7 hexamers the model holds, and `cast` marks the first cast, whose outer face
   is a cut at a fixed radius rather than a surface the sphere found. */
const STATES = [
  { entry: '5BK4', name: 'Closed double hexamer', rings: 2,
    note: 'Two Mcm2-7 rings on double-stranded DNA, the licensed state before any kinase acts.' },
  { entry: '7P5Z', name: 'Closed double hexamer with DDK', rings: 2,
    note: 'The same two rings, with the kinase subunits Cdc7 and Dbf4 bound across the interface between them.' },
  { entry: '3JC5', name: 'CMG helicase', rings: 1,
    note: 'One Mcm2-7 ring with Cdc45 and GINS, after the rings have separated and the helicase has been activated.' }
];

const COLORINGS = [
  { id: 'subunit', name: 'Subunit' },
  { id: 'class', name: 'Amino acid class' },
  { id: 'charge', name: 'Charge' },
  { id: 'contact', name: 'Partner contact' }
];

const NEUTRAL = '#c3c9d2';

export { CLASSES, OPEN_FACE, PARTNERS, STATES, COLORINGS, NEUTRAL };
