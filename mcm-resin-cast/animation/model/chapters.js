/* Animation model: the steps, their captions, and the keyframes.
   Data only. Times are in seconds, lengths in Angstroms. The castle nuts are
   drawn at the protein's scale so both fit the same cylinder. */

const CHAPTERS = [
  { start: 0, end: 8, label: 'MCM', title: 'MCM opens DNA so that it can be copied',
    text: 'Mcm2-7 is the core of the helicase, the machine that separates the two strands of DNA at a replication origin. Before a cell copies its DNA, two rings of Mcm2-7 load onto each origin and join end to end. This double hexamer stays inactive until other proteins bind it.' },
  { start: 8, end: 16, label: 'Surfaces', title: 'MCM has an inner surface and an outer surface',
    text: 'Each ring has one copy of Mcm2 through Mcm7 around a central channel. DNA runs through the channel, so the inner surface faces DNA and the outer surface faces the other proteins in the cell. The two surfaces were mapped separately.' },
  { start: 16, end: 25, label: 'Question', title: 'CST interacts with MCM, but where?',
    text: 'CST is a complex of three proteins that works at telomeres. In a yeast two-hybrid screen, its subunits interacted with Mcm2 and Mcm5, shown in color. The screen names the subunits but not the part of each one that CST touches. Proteins often meet where a bulge on one surface fits a hollow in the other, so a map of the hollows on MCM would narrow the search.' },
  { start: 25, end: 37, label: 'Castle nuts', title: 'How do you measure a hollow?',
    why: 'A protein structure lists the position of every atom. A hollow is a place with no atoms, so its shape is not in the list.',
    text: 'Two castle nuts have the same problem in a simpler form. Like MCM, they are six-sided rings stacked around a hole, with notches in the outside. A ruler can\u2019t follow the thread in the hole or the back of a notch. Resin can: poured into a hollow, it hardens into a solid copy of that hollow, which can be measured.' },
  { start: 37, end: 47, label: 'Inside', title: 'Fill the inside first',
    why: 'Resin poured over everything at once would fill the hole and the outside together and set as one piece. Filling the center first keeps the two surfaces apart.',
    text: 'In the nuts, resin fills the threaded hole. In MCM the filling is a calculation. Lines run outward in every direction from the path of the DNA, and each one stops at the first protein atom it meets. The space those lines cover is the cast of the channel, shown in teal.' },
  { start: 47, end: 57, label: 'Outside', title: 'Then fill the outside',
    why: 'The hollows on the outer surface are open on one side, so resin needs a wall to hold it against the object.',
    text: 'A cylinder around each object is that wall, and resin fills the space between them. For MCM the space is divided into cubes 1 Å wide. Every cube that is outside the protein and outside the channel counts as resin, shown in amber.' },
  { start: 57, end: 65, label: 'Remove', title: 'Take the object out to see the cast',
    why: 'The resin touches every part of the surface, but the object hides the side that carries its shape.',
    text: 'With the object gone and a quarter of the block cut away, the amber resin shows the outer surface in reverse. A notch in the metal is now a ridge of resin, and so is a groove in MCM. The teal cast of the inside stands in the middle.' },
  { start: 65, end: 83, label: 'Pockets', title: 'Trim the cast and separate the pockets',
    why: 'Most of the amber block was never in a hollow, and the part that was is still one connected piece.',
    text: 'Trimming the block close to the object removes the excess. Splitting what is left gives six pieces for the nuts and 475 pockets for one ring of MCM. Each pocket is assigned to the subunit it lies against, which ties the map back to the two-hybrid screen: 108 pockets lie against Mcm2 and 114 against Mcm5, and those are the first places to look for CST.' }
];

/* Each track is a list of [time, value]. Values ease between neighbors.
   SHARED tracks drive both pictures, so the nuts and MCM stay in step. */
const SHARED = {
  split:     [[25.4, 0], [28, 1]],
  glass:     [[48.3, 0], [49.3, 1], [57, 1], [58, 0]],
  stream:    [[49.3, 0], [49.6, 1], [54.8, 1], [55.1, 0]],
  cut:       [[58, 95], [60.5, 0], [65, 0], [67, 95]],
  core:      [[39.6, -116], [44.5, 116]],
  yaw:       [[0, -0.6], [8, 0.9], [16, 1.7], [19, 2.75], [25, 3.15], [37, 3.45], [47, 3.75], [57, 3.8], [60.5, 3.927], [65, 4], [72, 4.7], [79, 3.3], [83, 3.1]],
  pitch:     [[0, 0.16], [8, 0.2], [10.8, 1.42], [15, 1.42], [18.5, 0.12], [25, 0.16], [28, 0.42], [37, 0.42], [40, 0.26], [50, 0.32], [65, 0.3], [70, 0.2], [83, 0.4]]
};

const NUTS = {
  object:    [[25.6, 0], [27.6, 1], [37.3, 1], [39.3, 0.22], [47, 0.22], [48.4, 1], [58, 1], [60.5, 0], [65, 0], [67, 1], [71.5, 1], [73.5, 0]],
  resin:     [[39.4, 0], [39.6, 1]],
  level:     [[49.5, -116], [55.2, 115.8], [66, 115.8], [68.5, 100]],
  floor:     [[66, -115.8], [68.5, -100]],
  radius:    [[65.5, 88.75], [68.5, 61]],
  sectors:   [[68.5, 0], [69.5, 1]],
  spread:    [[73.5, 0], [76, 1]]
};

const MCM = {
  object:    [[0, 1], [37.3, 1], [39.3, 0], [47, 0], [48.4, 1], [58, 1], [60.5, 0], [65, 0], [67, 1], [71.5, 1], [73.5, 0]],
  ghost:     [[37.3, 0], [39.3, 1], [47, 1], [48.4, 0], [71.5, 0], [73.5, 1]],
  color:     [[25, 1], [27, 0.13]],
  focus:     [[17.5, 0], [19, 1], [25, 1], [27, 0]],
  dna:       [[37, 0], [39.4, 1]],
  resin:     [[49.3, 0], [49.5, 1], [69.2, 1], [70.4, 0]],
  level:     [[49.5, -116], [55.2, 115.8], [66, 115.8], [68.5, -0.8]],
  floor:     [[66, -115.8], [68.5, -80.3]],
  radius:    [[65.5, 88.75], [68.5, 53.8]],
  sectors:   [[68.5, 0], [69.4, 1]],
  pockets:   [[69, 0], [69.8, 1]],
  spread:    [[73.5, 0], [76, 1]],
  chosen:    [[78, 0], [79.5, 1]]
};

/* Labels that point at a place on the nuts or on MCM. */
const CALLOUTS = [
  { start: 28.5, end: 37, picture: 'nuts', text: 'Threaded hole', at: [0, 100, 0] },
  { start: 28.5, end: 37, picture: 'mcm', text: 'Channel', at: [0, 97, 0] },
  { start: 28.5, end: 37, picture: 'nuts', text: 'Notch', at: [-43, 14, -25] },
  { start: 28.5, end: 37, picture: 'mcm', text: 'Groove', at: [-54, 2, -8] },
  { start: 44.5, end: 47, picture: 'nuts', text: 'Cast of the hole', at: [0, 100, 0] },
  { start: 44.5, end: 47, picture: 'mcm', text: 'Cast of the channel', at: [0, 100, 0] },
  { start: 79.5, end: 84, picture: 'mcm', text: 'Mcm2 and Mcm5 pockets', at: [-88, -62, -6] }
];

/* Subunit labels on the protein: when they show, and for which subunits. */
const LABELS = [
  { start: 0.5, end: 16.5, subunits: [2, 3, 4, 5, 6, 7] },
  { start: 18.5, end: 25, subunits: [2, 5] }
];

const SUBUNIT_COLORS = { 2: '#c4503c', 3: '#e08e3c', 4: '#d3b53c', 5: '#5a9f63', 6: '#3f74b8', 7: '#8a63b4' };

export { CHAPTERS, SHARED, NUTS, MCM, LABELS, CALLOUTS, SUBUNIT_COLORS };
