/* Animation model: the steps, their captions, and the keyframes.
   Data only. Times are in seconds, lengths in Angstroms. The castle nuts are
   drawn at the protein's scale so both fit the same cylinder. */

const CHAPTERS = [
  { start: 0, end: 8, label: 'MCM', title: 'MCM opens DNA so that it can be copied',
    text: 'Before a yeast cell copies its DNA, two rings of a protein complex called Mcm2-7 load onto each starting point, or origin, where they join end to end. The pair, called a double hexamer, stays inactive until other proteins bind it. Mcm2-7 then forms the core of the helicase, the machine that separates the two strands of DNA.' },
  { start: 8, end: 16, label: 'Surfaces', title: 'MCM has an inner surface and an outer surface',
    text: 'Each ring has six subunits, Mcm2 through Mcm7, arranged around a central channel. DNA runs through the channel, so the inner surface faces DNA, whereas the outer surface faces the other proteins in the cell. The two surfaces were mapped separately.' },
  { start: 16, end: 25, label: 'Question', title: 'CST interacts with MCM, but where?',
    text: 'CST is a complex of three proteins that works at telomeres, the ends of chromosomes. For my dissertation, I tested it with a two-hybrid screen, which looks for pairs of proteins that interact. Its subunits interacted with Mcm2 and Mcm5, shown in color, but the screen could not show where on either subunit. Proteins often meet where a bulge on one surface fits a hollow in the other, so a map of the hollows on MCM would narrow the search.' },
  { start: 25, end: 37, label: 'Castle nuts', title: 'How do you measure a hollow?',
    why: 'A protein structure lists the position of every atom. A hollow is a place with no atoms, so its shape is missing from the list.',
    text: 'Two castle nuts pose the same problem in a simpler form. Like MCM, they are six-sided rings stacked around a hole, with notches in the outside. A ruler can\u2019t follow the thread in the hole or reach the back of a notch. Resin can: poured into a hollow, it hardens into a solid copy that can be measured.' },
  { start: 37, end: 47, label: 'Inside', title: 'Fill the inside first',
    why: 'Resin poured over everything at once would set as a single piece, joining the hole to the outside. Filling the center first keeps the two surfaces apart.',
    text: 'In the nuts, resin fills the threaded hole. In MCM, the filling is a calculation. Lines run outward in every direction from the path of the DNA until they meet a protein atom. The space those lines cover is the cast of the channel, shown in teal.' },
  { start: 47, end: 57, label: 'Outside', title: 'Then fill the outside',
    why: 'The hollows on the outer surface are open on one side, so the resin needs a wall to hold it against the object.',
    text: 'A cylinder around each object provides that wall, with resin filling the space between them. For MCM, the space is divided into cubes 1 Å (a ten-billionth of a meter) wide. Every cube that lies outside both the protein and the channel counts as resin, shown in amber.' },
  { start: 57, end: 73, label: 'Remove', title: 'Take the object out to see the space it left',
    why: 'The resin touches every part of the surface, but the object hides the side that carries its shape.',
    text: 'Taking the object out leaves a cavity in the resin. The wall of that cavity, shown in magenta, is the outer surface in reverse: a notch in the metal becomes a ridge on the wall, as does a groove in MCM. The wall is still one continuous surface, but six subunits made it. Seen from above one ring, each subunit takes up its own part of the circle. Six cuts between neighbors divide the resin into one wedge per subunit.' },
  { start: 73, end: 91, label: 'Pockets', title: 'Trim the cast and separate the pockets',
    why: 'Most of each wedge was never in a hollow, whereas the parts that were still run together.',
    text: 'Trimming the resin close to the object removes the excess. The nuts are left with one piece per wedge, whereas each MCM wedge separates further into pockets, 475 in total for one ring. Every pocket keeps the subunit of its wedge, which ties the map back to the two-hybrid screen. The 108 pockets on Mcm2 and the 114 on Mcm5 are the first places to look for CST.' }
];

/* Each track is a list of [time, value]. Values ease between neighbors.
   SHARED tracks drive both pictures, so the nuts and MCM stay in step. */
const SHARED = {
  split:     [[25.4, 0], [28, 1]],
  glass:     [[48.3, 0], [49.3, 1], [57, 1], [58, 0]],
  stream:    [[49.3, 0], [49.6, 1], [54.8, 1], [55.1, 0]],
  cut:       [[58, 95], [60.5, 0], [65.5, 0], [68, 95]],
  core:      [[39.6, -116], [45.8, 116], [65.5, 116], [68.5, -20], [77, -20], [79, 116]],
  wall:      [[58.5, 0], [60.5, 1], [76, 1], [77, 0]],
  aim:       [[65.5, 0], [68.5, -62], [73, -62], [77, 0]],
  zoom:      [[65.5, 1], [68.5, 0.9], [73, 0.9], [77, 1]],
  divide:    [[69, 0], [71.5, 1]],
  yaw:       [[0, -0.6], [8, 0.9], [16, 1.7], [19, 2.75], [25, 3.15], [37, 3.45], [47, 3.75], [57, 3.8], [60.5, 3.927], [65.5, 4], [73, 4], [80, 4.7], [87, 3.3], [91, 3.1]],
  pitch:     [[0, 0.16], [8, 0.2], [10.8, 1.42], [15, 1.42], [18.5, 0.12], [25, 0.16], [28, 0.42], [37, 0.42], [40, 0.26], [50, 0.32], [65.5, 0.34], [68.5, 1], [73, 1], [77, 0.35], [91, 0.4]]
};

const NUTS = {
  object:    [[25.6, 0], [27.6, 1], [37.3, 1], [39.3, 0.22], [47, 0.22], [48.4, 1], [58, 1], [60.5, 0], [73, 0], [75, 1], [79.5, 1], [81.5, 0]],
  resin:     [[39.4, 0], [39.6, 1]],
  level:     [[49.5, -116], [55.2, 115.8], [65.5, 115.8], [68.5, -20]],
  floor:     [[74, -115.8], [76.5, -100]],
  radius:    [[73.5, 88.75], [76.5, 61]],
  sectors:   [[76.5, 0], [77.5, 1]],
  spread:    [[81.5, 0], [84, 1]]
};

const MCM = {
  object:    [[0, 1], [37.3, 1], [39.3, 0], [47, 0], [48.4, 1], [58, 1], [60.5, 0], [73, 0], [75, 1], [79.5, 1], [81.5, 0]],
  ghost:     [[37.3, 0], [39.3, 1], [47, 1], [48.4, 0], [79.5, 0], [81.5, 1]],
  color:     [[25, 1], [27, 0.13]],
  focus:     [[17.5, 0], [19, 1], [25, 1], [27, 0]],
  dna:       [[37, 0], [39.4, 1]],
  resin:     [[49.3, 0], [49.5, 1], [77.2, 1], [78.4, 0]],
  level:     [[49.5, -116], [55.2, 115.8], [65.5, 115.8], [68.5, -20]],
  floor:     [[74, -115.8], [76.5, -80.3]],
  radius:    [[73.5, 88.75], [76.5, 53.8]],
  sectors:   [[76.5, 0], [77.4, 1]],
  pockets:   [[77, 0], [77.8, 1]],
  spread:    [[81.5, 0], [84, 1]],
  chosen:    [[86, 0], [87.5, 1]]
};

/* Labels that point at a place on the nuts or on MCM. */
const CALLOUTS = [
  { start: 28.5, end: 37, picture: 'nuts', text: 'Threaded hole', at: [0, 100, 0] },
  { start: 28.5, end: 37, picture: 'mcm', text: 'Channel', at: [0, 97, 0] },
  { start: 28.5, end: 37, picture: 'nuts', text: 'Notch', at: [-43, 14, -25] },
  { start: 28.5, end: 37, picture: 'mcm', text: 'Groove', at: [-54, 2, -8] },
  { start: 45.9, end: 47, picture: 'nuts', text: 'Cast of the hole', at: [0, 100, 0] },
  { start: 45.9, end: 47, picture: 'mcm', text: 'Cast of the channel', at: [0, 100, 0] },
  { start: 61, end: 65.5, picture: 'nuts', text: 'Cavity', at: [31, 52, -31] },
  { start: 61, end: 65.5, picture: 'mcm', text: 'Cavity', at: [31, 52, -31] },
  { start: 87.5, end: 92, picture: 'mcm', text: 'Mcm2 and Mcm5 pockets', at: [-88, -62, -6] }
];

/* Subunit labels on the protein: when they show, and for which subunits. */
const LABELS = [
  { start: 0.5, end: 16.5, subunits: [2, 3, 4, 5, 6, 7] },
  { start: 18.5, end: 25, subunits: [2, 5] },
  { start: 71.5, end: 73.5, subunits: [2, 3, 4, 5, 6, 7], onWedges: true }
];

/* Where the resin around ring 1 was cut: each wedge runs from its angle to the
   next, in degrees around the axis. Read from the subunit of every pocket voxel. */
const WEDGES = [
  { subunit: 2, from: -166.5 }, { subunit: 6, from: -85 }, { subunit: 4, from: -35 },
  { subunit: 7, from: 6.5 }, { subunit: 3, from: 59 }, { subunit: 5, from: 124 }
];

const SUBUNIT_COLORS = { 2: '#c4503c', 3: '#e08e3c', 4: '#d3b53c', 5: '#5a9f63', 6: '#3f74b8', 7: '#8a63b4' };

export { CHAPTERS, SHARED, NUTS, MCM, LABELS, CALLOUTS, WEDGES, SUBUNIT_COLORS };
