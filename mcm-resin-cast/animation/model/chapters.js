/* Animation model: the steps, their captions, and the keyframes.
   Data only. Times are in seconds, lengths in Angstroms. The castle nuts are
   drawn at the protein's scale so both fit the same cylinder. */

const CHAPTERS = [
  { start: 0, end: 8, label: 'MCM', title: 'MCM opens DNA so that it can be copied',
    text: 'Before a yeast cell copies its DNA, two rings of a protein complex called Mcm2-7 load onto each starting point, or origin, where they join end to end. The pair, called a double hexamer, is the inactive form. Once other proteins activate it, the rings part, then each one moves along the DNA as the core of the helicase, the machine that separates the two strands.' },
  { start: 8, end: 16, label: 'Surfaces', title: 'MCM has an inner surface and an outer surface',
    text: 'Each ring has six subunits, Mcm2 through Mcm7, arranged around a central channel. DNA runs through the channel, so the inner surface faces DNA, whereas the outer surface faces the other proteins in the cell. The two surfaces were mapped separately.' },
  { start: 16, end: 25, label: 'Question', title: 'CST interacts with MCM, but where?',
    text: 'CST is a complex of three proteins that works at telomeres, the ends of chromosomes. For my dissertation, I tested it with a two-hybrid screen, which looks for pairs of proteins that interact. Its subunits interacted with Mcm2 and Mcm5, shown in color, but the screen could not show where on either subunit. Proteins often meet where a bulge on one surface fits a hollow in the other, so a map of the hollows on MCM would narrow the search.' },
  { start: 25, end: 37, label: 'Castle nuts', title: 'How do you measure a hollow?',
    why: 'A protein structure lists the position of every atom. A hollow is a place with no atoms, so its shape is missing from the list.',
    text: 'Two castle nuts pose the same problem in a simpler form. Like MCM, they are six-sided rings stacked around a hole, with notches in the outside. A ruler can\u2019t follow the thread in the hole or reach the back of a notch. Resin can: poured into a hollow, it hardens into a solid copy that can be measured.' },
  { start: 37, end: 47, label: 'Inside', title: 'Fill the inside first',
    why: 'Resin poured over everything at once would set as a single piece, joining the hole to the outside. Filling the center first keeps the two surfaces apart.',
    text: 'In the nuts, resin fills the threaded hole. In MCM, the filling is a calculation. A ball 10 Å across (an ångström, Å, is a ten-billionth of a meter) moves outward from the center of the ring until the protein stops it. The space it fills along the center is the cast of the channel, shown in teal. The ball also slips out sideways through a gap between the two rings. That gap opens to the outside, so it is cast with the outer surface in the next step.' },
  { start: 47, end: 57, label: 'Outside', title: 'Then fill the outside',
    why: 'The hollows on the outer surface are open on one side, so the resin needs a wall to hold it against the object.',
    text: 'A cylinder around each object provides that wall, with resin filling the space between them. For MCM, the space is divided into cubes 1 Å wide. Every cube that a water molecule could reach from outside, without entering the channel, counts as resin. It is shown in amber.' },
  { start: 57, end: 66, label: 'Remove', title: 'Take the object out to see the space it left',
    why: 'The resin touches the surface everywhere, but the object hides the side that carries its shape.',
    text: 'Taking the object out leaves a cavity in the resin. The wall of that cavity, shown in magenta, is the outer surface in reverse: a notch in the metal becomes a ridge on the wall, as does a groove in MCM.' },
  { start: 66, end: 91, label: 'Pockets', title: 'Keep only the resin that sits in a hollow',
    why: 'Most of the block was never in a hollow. The surface itself can show which part was.',
    text: 'A ball 30 Å across rolls over the object and clears away the resin it can reach. The hollows it is too wide to enter keep theirs. That resin then divides wherever it narrows. The nuts are left with one large piece per notch, whereas one ring of MCM is left with 161 pockets. Each pocket belongs to the subunit that lines most of it, which ties the map back to the two-hybrid screen. The 29 pockets on Mcm2 and the 29 on Mcm5 are the first places to look for CST.' }
];

/* Each track is a list of [time, value]. Values ease between neighbors.
   SHARED tracks drive both pictures, so the nuts and MCM stay in step. */
const SHARED = {
  split:     [[25.4, 0], [28, 1]],
  glass:     [[48.3, 0], [49.3, 1], [57, 1], [58, 0]],
  stream:    [[49.3, 0], [49.6, 1], [54.8, 1], [55.1, 0]],
  cut:       [[58, 95], [60.5, 0], [66, 0], [68, 95]],
  core:      [[39.6, -116], [45.8, 116]],
  wall:      [[58.5, 0], [60.5, 1], [66, 1], [68, 0]],
  trim:      [[69, 45], [75, 0]],
  ball:      [[67.5, 0], [68.5, 1], [76, 1], [77, 0]],
  roll:      [[67.5, 1.2], [77, 9.4]],
  yaw:       [[0, -0.6], [8, 0.9], [16, 1.7], [19, 2.75], [25, 3.15], [37, 3.45], [47, 3.75], [57, 3.8], [60.5, 3.927], [66, 4], [77, 4.4], [81, 4.7], [87, 3.3], [91, 3.1]],
  pitch:     [[0, 0.16], [8, 0.2], [10.8, 1.42], [15, 1.42], [18.5, 0.12], [25, 0.16], [28, 0.42], [37, 0.42], [40, 0.26], [50, 0.32], [66, 0.34], [77, 0.38], [91, 0.4]]
};

const NUTS = {
  object:    [[25.6, 0], [27.6, 1], [37.3, 1], [39.3, 0.22], [47, 0.22], [48.4, 1], [58, 1], [60.5, 0], [66, 0], [68, 1], [79.5, 1], [81.5, 0]],
  resin:     [[39.4, 0], [39.6, 1]],
  level:     [[49.5, -116], [55.2, 115.8]],
  sectors:   [[76, 0], [77.5, 1]],
  spread:    [[81.5, 0], [84, 1]]
};

const MCM = {
  object:    [[0, 1], [37.3, 1], [39.3, 0], [47, 0], [48.4, 1], [58, 1], [60.5, 0], [66, 0], [68, 1], [79.5, 1], [81.5, 0]],
  ghost:     [[37.3, 0], [39.3, 1], [47, 1], [48.4, 0], [79.5, 0], [81.5, 1]],
  color:     [[25, 1], [27, 0.13]],
  focus:     [[17.5, 0], [19, 1], [25, 1], [27, 0]],
  dna:       [[37, 0], [39.4, 1]],
  resin:     [[49.3, 0], [49.5, 1], [76.5, 1], [78, 0]],
  level:     [[49.5, -116], [55.2, 115.8]],
  pockets:   [[76, 0], [77.5, 1]],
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
  { start: 73.5, end: 76, picture: 'nuts', text: 'Resin kept in the notch', at: [-43, 14, -25] },
  { start: 87.5, end: 92, picture: 'mcm', text: 'Mcm2 and Mcm5 pockets', at: [-88, -62, -6] }
];

/* Subunit labels on the protein: when they show, and for which subunits. */
const LABELS = [
  { start: 0.5, end: 16.5, subunits: [2, 3, 4, 5, 6, 7] },
  { start: 18.5, end: 25, subunits: [2, 5] }
];

const SUBUNIT_COLORS = { 2: '#c4503c', 3: '#e08e3c', 4: '#d3b53c', 5: '#5a9f63', 6: '#3f74b8', 7: '#8a63b4' };

export { CHAPTERS, SHARED, NUTS, MCM, LABELS, CALLOUTS, SUBUNIT_COLORS };
