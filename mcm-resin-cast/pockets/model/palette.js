/* Browser model: the color schemes, and what the cast's trim is. Data only. */

/* The four classes, in the order pipeline/build_browser.py writes them. */
const CLASSES = [
  { id: 'hydrophobic', name: 'Hydrophobic', color: '#c08a3e', holds: 'Ala Val Leu Ile Met Phe Trp Pro Gly Cys' },
  { id: 'polar', name: 'Polar', color: '#2f8f6a', holds: 'Ser Thr Asn Gln Tyr' },
  { id: 'acidic', name: 'Acidic', color: '#c0392b', holds: 'Asp Glu' },
  { id: 'basic', name: 'Basic', color: '#2f6fb5', holds: 'Lys Arg His' }
];

/* Partners placed from a structure of that protein bound to Mcm2-7, in the order
   pipeline/build_browser.py marks them. */
const PARTNERS = [
  { name: 'Cdc45', color: '#1f6f8b', source: '3JC5', complex: 'CMG helicase' },
  { name: 'PSF2', color: '#7a4fa3', source: '3JC5', complex: 'GINS, in CMG' },
  { name: 'PSF3', color: '#2f8f8f', source: '3JC5', complex: 'GINS, in CMG' },
  { name: 'Cdc7', color: '#a8502a', source: '7P5Z', complex: 'DDK' },
  { name: 'Dbf4', color: '#6b7a2f', source: '7P5Z', complex: 'DDK' }
];

const COLORINGS = [
  { id: 'subunit', name: 'Subunit' },
  { id: 'class', name: 'Amino acid class' },
  { id: 'charge', name: 'Charge' },
  { id: 'contact', name: 'Partner contact' }
];

/* Where the resin was cut, in Angstroms from the middle of the cast. A surface point
   within CUT_REACH of one of these limits was made by the cut, not by the protein. */
const TRIM = { radius: 53.8, low: -79.8, high: -0.8 };
const CUT_REACH = 1.2;
const NEUTRAL = '#c3c9d2';

export { CLASSES, PARTNERS, COLORINGS, TRIM, CUT_REACH, NEUTRAL };
