/* Animation model: the steps, their captions, and the keyframes.
   Data only. Times are in seconds, lengths in Angstroms. The castle nuts are
   drawn at the protein's scale so both fit the same cylinder. */

const CHAPTERS = [
  { start: 0, end: 8, label: 'MCM', title: 'MCM opens DNA so that it can be copied',
    text: 'Mcm2-7 is the core of the helicase, the machine that separates the two strands of DNA at a replication origin. Before a cell copies its DNA, two rings of Mcm2-7 load onto each origin and join end to end. This double hexamer stays inactive until other proteins bind it.' },
  { start: 8, end: 16, label: 'Channel', title: 'Six subunits surround a channel that holds the DNA',
    text: 'Each ring has one copy of Mcm2 through Mcm7. Seen from the end, the double hexamer is a hollow cylinder. DNA runs through the channel in the middle, which leaves the outer surface facing the other proteins in the cell.' },
  { start: 16, end: 25, label: 'Question', title: 'Where on MCM could another protein bind?',
    text: 'CST is a complex of three proteins that works at telomeres. In a yeast two-hybrid screen, CST subunits interacted with Mcm2 and Mcm5, shown in color. The assay identifies the subunit but not the spot on its surface. The goal of this project was to map the dents in that surface, since a dent is one place a protein could fit.' },
  { start: 25, end: 35, label: 'Fill', title: 'Fill the space around a hollow object with resin',
    text: 'Dents are empty space, which leaves nothing to put a ruler on. Resin poured around two castle nuts flows into their notches and threaded hole, then hardens into something solid. For MCM the resin is a calculation: the cylinder is divided into cubes 1 Å wide, and every cube outside the protein counts as resin.' },
  { start: 35, end: 43, label: 'Remove', title: 'Remove the object, and the resin keeps its outline',
    text: 'With a quarter of each block cut away, the nuts show as a hollow with smooth walls. MCM leaves an irregular hollow that follows the grooves between its subunits. Most of each block is still resin that was never in a dent.' },
  { start: 43, end: 57, label: 'Trim', title: 'Trim the block, and the pieces left are the dents',
    text: 'Cutting the first block to about the width of the nuts leaves pieces from the notches and flat sides, and a core from the threaded hole. The same cut around one ring of MCM leaves 475 pockets in the colors of the subunits they lie against, and a gray core from the channel. Each pocket has a shape, a volume, and a position that can be compared with proteins known to bind MCM.' }
];

/* Each track is a list of [time, value]. Values ease between neighbors.
   SHARED tracks drive both pictures, so the nuts and MCM stay in step. */
const SHARED = {
  split:     [[25.4, 0], [27.4, 1]],
  glass:     [[27, 0], [28, 1], [35, 1], [36, 0]],
  stream:    [[28, 0], [28.3, 1], [33.6, 1], [33.9, 0]],
  cut:       [[36, 95], [38.5, 0], [43, 0], [45, 95]],
  yaw:       [[0, -0.6], [8, 0.9], [16, 1.7], [19, 2.75], [25, 3.15], [35, 3.5], [38.5, 3.927], [43, 4], [48, 4.4], [57, 5.6]],
  pitch:     [[0, 0.16], [8, 0.2], [10.8, 1.42], [15, 1.42], [18.5, 0.12], [25, 0.16], [30, 0.32], [43, 0.3], [48, 0.2], [57, 0.42]]
};

const NUTS = {
  object:    [[26, 0], [27.4, 1], [36, 1], [38.5, 0], [43, 0], [45, 1], [49.5, 1], [51.5, 0]],
  resin:     [[27.9, 0], [28.1, 1]],
  level:     [[28.2, -115.8], [34, 115.8], [44, 115.8], [46.5, 100]],
  floor:     [[44, -115.8], [46.5, -100]],
  radius:    [[43.5, 88.75], [46.5, 61]],
  sectors:   [[46.5, 0], [47.5, 1]],
  spread:    [[51.5, 0], [54, 1]]
};

const MCM = {
  object:    [[0, 1], [36, 1], [38.5, 0], [43, 0], [45, 1], [49.5, 1], [51.5, 0]],
  ghost:     [[49.5, 0], [51.5, 1]],
  color:     [[25, 1], [27, 0.13]],
  focus:     [[17.5, 0], [19, 1], [25, 1], [27, 0]],
  dna:       [[25, 0], [27, 1]],
  resin:     [[27.9, 0], [28.1, 1], [47.2, 1], [48.4, 0]],
  level:     [[28.2, -115.8], [34, 115.8], [44, 115.8], [46.5, -0.8]],
  floor:     [[44, -115.8], [46.5, -80.3]],
  radius:    [[43.5, 88.75], [46.5, 53.8]],
  sectors:   [[46.5, 0], [47.4, 1]],
  pockets:   [[47, 0], [47.8, 1]],
  spread:    [[51.5, 0], [54, 1]]
};

/* Subunit labels on the protein: when they show, and for which subunits. */
const LABELS = [
  { start: 0.5, end: 16.5, subunits: [2, 3, 4, 5, 6, 7] },
  { start: 18.5, end: 25, subunits: [2, 5] }
];

const SUBUNIT_COLORS = { 2: '#c4503c', 3: '#e08e3c', 4: '#d3b53c', 5: '#5a9f63', 6: '#3f74b8', 7: '#8a63b4' };

export { CHAPTERS, SHARED, NUTS, MCM, LABELS, SUBUNIT_COLORS };
