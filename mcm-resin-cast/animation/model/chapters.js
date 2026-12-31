/* Animation model: the chapters, their captions, and the keyframes.
   Data only. Times are in seconds, lengths in Angstroms. The castle nuts are
   drawn at the protein's scale so both fit the same cylinder. */

const CHAPTERS = [
  { start: 0, end: 4.5, label: 'Object', title: 'Start with something you can hold',
    text: 'Two castle nuts, set crown to crown. Each one is a six-sided ring with a hole through the middle and notches cut into one end. Suppose you need a map of every dent, inside and out.' },
  { start: 4.5, end: 10.5, label: 'Pour', title: 'Pour resin around it',
    text: 'Put the nuts in a cylinder and fill it with resin. The resin runs into every space the metal leaves open: around the outside, into the notches, and through the hole.' },
  { start: 10.5, end: 16.5, label: 'Remove', title: 'Take the object away',
    text: 'The hardened block keeps the shape of the nuts as a hollow. The front is cut open here so you can see in. Every dent in the metal is now a solid piece of resin.' },
  { start: 16.5, end: 23, label: 'Trim', title: 'Trim off the excess',
    text: 'Cut the block back to the outline of the nuts. What remains is the resin that sat in a dent, split here into six sectors, and a core from the hole. Those pieces are the map.' },
  { start: 23, end: 28.5, label: 'Protein', title: 'Now use a protein',
    text: 'This is the Mcm2-7 double hexamer, two rings of six proteins joined end to end around a channel (PDB 5BK4). Like the nuts, it is close to a hollow cylinder.' },
  { start: 28.5, end: 34.5, label: 'Cast', title: 'The resin becomes a calculation',
    text: 'The cylinder is divided into cubes one ångström wide. A cube outside the protein counts as resin and a cube inside it does not. The filling you see is the computed cast.' },
  { start: 34.5, end: 40.5, label: 'Hollow', title: 'Take the protein away',
    text: 'The cast keeps the protein\u2019s shape as a hollow, down to the grooves between neighboring subunits. The channel through the middle was mapped in its own step.' },
  { start: 40.5, end: 53, label: 'Pockets', title: 'Trim it, and pockets are left',
    text: 'The outer cast is trimmed to a narrower cylinder around one ring and separated into 475 pockets, colored by the subunit they sit against. The gray core is the channel. A pocket is a shape; this does not show that anything binds there.' }
];

/* Each track is a list of [time, value]. Values ease between neighbors. */
const TRACKS = {
  nut:       [[10.5, 1], [13, 0], [16.5, 0], [18.5, 1], [21.3, 1], [22.5, 0]],
  protein:   [[23.8, 0], [25.2, 1], [34.5, 1], [37, 0], [40.5, 0], [42.5, 1], [46.5, 1], [48.5, 0]],
  ghost:     [[46.5, 0], [48.5, 1]],
  resin:     [[4.5, 0], [4.7, 1], [23.2, 1], [24.2, 0], [28.5, 0], [28.7, 1], [44.6, 1], [45.8, 0]],
  glass:     [[4, 0], [4.8, 1], [10.5, 1], [11.5, 0], [28, 0], [28.8, 1], [34.5, 1], [35.5, 0]],
  level:     [[4.8, -115.8], [9.8, 115.8], [18, 115.8], [20.5, 100], [24.3, 100], [24.4, -115.8],
              [28.8, -115.8], [33.8, 115.8], [42, 115.8], [44.3, -0.8]],
  floor:     [[18, -115.8], [20.5, -100], [24.3, -100], [24.4, -115.8], [42, -115.8], [44.3, -80.3]],
  radius:    [[17.5, 88.75], [20.5, 61], [24.3, 61], [24.4, 88.75], [41.5, 88.75], [44.3, 53.8]],
  stream:    [[4.6, 0], [4.9, 1], [9.4, 1], [9.7, 0], [28.6, 0], [28.9, 1], [33.4, 1], [33.7, 0]],
  cut:       [[11.5, 95], [14, 0], [16.5, 0], [18.3, 95], [35.5, 95], [38, 0], [40.5, 0], [42.3, 95]],
  sectors:   [[20.3, 0], [21.5, 1], [24.3, 1], [24.4, 0], [44, 0], [44.8, 1]],
  pockets:   [[44.4, 0], [45.2, 1]],
  spread:    [[48.5, 0], [51, 1]],
  yaw:       [[0, -0.5], [4.5, 0.15], [10.5, 0.4], [14, 0.785], [16.5, 0.85], [23, 1.7], [28.5, 2.3], [34.5, 2.7], [38, 3.93], [40.5, 4], [46, 4.6], [53, 5.9]],
  pitch:     [[0, 0.42], [4.5, 0.34], [23, 0.34], [28.5, 0.22], [34.5, 0.26], [38, 0.3], [46, 0.12], [53, 0.3]]
};

/* The cut faces the viewer when the castle nuts are removed (0) and again
   when the protein is removed (pi). */
const CUT_TURNS = [[0, 0], [30, Math.PI]];

const PROTEIN_START = 24.3;

const SUBUNIT_COLORS = { 2: '#c4503c', 3: '#e08e3c', 4: '#d3b53c', 5: '#5a9f63', 6: '#3f74b8', 7: '#8a63b4' };

export { CHAPTERS, TRACKS, CUT_TURNS, PROTEIN_START, SUBUNIT_COLORS };
