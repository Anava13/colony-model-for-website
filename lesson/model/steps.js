/* Lesson model: the content of the nine steps.

   This file holds words and settings only. The lesson controller reads it
   and the lesson views draw it, so a step can be reworded here without
   touching any code.

   The lesson presents the Colony Model as what it is: a proposed bridge
   between QuantaColony's output and the biology underneath. The model
   takes a phi trajectory and produces a histogram of colony sizes, the
   same kind of data QuantaColony measures from a plate photo. Every
   number the model uses is an assumption, so every step lets the reader
   change the assumptions and watch the histogram respond.

   Each step has:
     label        the short name on the step bar
     headline     the step's conclusion, stated as a sentence
     text         paragraphs under the headline (*word* sets italics)
     assumptions  (optional) a bulleted list under the text
     derivation   (optional) numbered lines that derive a formula
     view         what the stage draws: 'colony', 'radius', 'plates', 'match'
     controls     the sliders and choices beside the figure
     try          (optional) things to try, listed under the controls
     plates(v)    (plates view) the plates to draw for control values v;
                  each names a run from lesson-runs.js
     readout(...) paragraphs under the controls that report what the
                  plates on screen show
     range        the radius axis of every histogram on the step, in um
     explore      the explorer preset "Skip to the full model" opens

   A control is { id, label, values, initial, format } for a slider over
   listed values, or { id, label, options: [{ value, label }], initial }
   for a row of buttons. A control with six or fewer settings uses buttons
   (see `buttons` below), so the reader sees every setting at once.
   `when(v)` shows a control only when it returns true. `section` starts a
   named group of controls above it.

   assumptionsLead introduces the assumptions list, which sits in a column
   to the right of the text.

   example (optional) adds a static simulated plate photo under the text:
   { run, seed, measure, plated, title, caption }. plated sets how many
   founders the example dish holds (more than the usual 150, so the
   magnified square has several colonies to mark). */

import { fmtInt, fmtRatio } from './numbers.js';

const BASE = '40 rounds, colonies counted at 50 µm or larger';
const pct = (x) => Math.round(100 * x) + '%';
const humps = (n) => n === 1 ? 'one hump' : n + ' humps';
const range = (lo, hi, step) => { const out = []; for (let x = lo; x <= hi + 1e-9; x += step) out.push(+x.toFixed(2)); return out; };
const buttons = (values, format) => values.map(x => ({ value: x, label: format(x) }));
const cellsText = (x) => x >= 1e6 ? (x / 1e6).toLocaleString('en-US') + ' million' : fmtInt(x);

const STEPS = [
  {
    label: 'Purpose',
    headline: 'Grow a colony from a single cell',
    text: [
      'QuantaColony turns a plate photo into a histogram of colony radii. A radius records only how large a colony ended up, not how its cells divided along the way.',
      'The Colony Model runs in the other direction. It starts from a φ trajectory: the chance that a dividing cell succeeds, round by round, during growth. From that trajectory it grows virtual colonies and draws the histogram QuantaColony would measure.',
      'Real colonies grow under many more influences than the model includes. The model gives a way to reason about a measured histogram from first principles of colony growth. When a plate resembles a model histogram, the model\'s settings suggest what may be happening in that culture, at a ballpark level. Molecular biology experiments are what test the suggestion.'
    ],
    assumptionsLead: 'The model grows each colony from one founder cell by these assumed rules:',
    // An example plate beside the text, so "colony size" has a picture: a
    // simulated photo with a few colonies' radii marked.
    example: {
      run: ['flat', 0.75, 0.1, 50], seed: 7, measure: 3, plated: 400,
      title: 'Colony size means colony radius',
      caption: 'A simulated plate drawn by the model. QuantaColony finds each colony on a photo like this and measures its radius. The magnified square marks a few of them. The histogram of those radii is what the rest of this lesson works with.'
    },
    assumptions: [
      'In each round, every dividing cell tries once to divide. A success gives two dividing cells. A failure stops that cell for good, though it stays in the colony.',
      'The chance of success is the division chance (φ). The φ trajectory lists it for every round.',
      'Growth happens in rounds. Real cells divide at their own moments, out of step with each other. Averaged over many cells, their divisions can be counted in rounds, so a round stands in for one division time.',
      'Colonies grow for 40 rounds, then each colony\'s cell count is converted to a radius (step 2 shows how). The number of rounds stands in for incubation time: 40 rounds roughly matches the 3 days a *S. cerevisiae* plate usually incubates.',
      'A colony is counted only if its radius reaches 50 µm. I chose that threshold from colony measurements on my own plates, as an estimate of the smallest colony a photo can show.'
    ],
    view: 'colony',
    controls: [{ id: 'phi', label: 'Division chance (φ)', values: range(0.5, 1, 0.05), initial: 0.75, format: (x) => x.toFixed(2) }],
    try: ['Grow several colonies at φ 0.75. Some take off; others stop within a few rounds.', 'Set φ to 0.60 and grow several colonies. Most lineages turn gray early, and most colonies stay below the resolvable size.', 'Set φ to 0.90. Most lineages keep widening, and the colonies grow far past the threshold.'],
    explore: 'flat_control'
  },
  {
    label: 'Cells to radius',
    headline: 'In the model, a colony\'s radius grows with the cube root of its cell number',
    text: [
      'QuantaColony measures radius, but the model counts cells. The model connects the two by treating each colony as a half-sphere sitting on the agar, packed with cells at a fixed density.'
    ],
    derivation: [
      'A half-sphere of radius r holds a volume of ⅔πr³.',
      'With ι cells in every cubic micrometre, a colony of radius r holds n = ⅔πιr³ cells.',
      'Solving for the radius gives r = ∛(3n ⁄ 2πι).',
      'The model assumes ι = 0.0113 cells per cubic micrometre.'
    ],
    view: 'radius',
    threshold: 50,
    controls: [
      { id: 'cells', label: 'Cells in the colony', values: [1, 10, 100, 1000, 3000, 1e4, 1e5, 1e6, 1e7, 2.4e7, 1e8, 1e9], initial: 1e6, format: cellsText },
      { id: 'packing', label: 'Packing density ι (cells per µm³, assumed)', options: buttons([0.005, 0.0075, 0.0113, 0.015, 0.02], String), initial: 0.0113 }
    ],
    try: ['Raise the cell count by a factor of 1,000 and watch the radius rise only 10-fold.', 'Change the packing density and watch how many cells a colony needs to reach 50 µm.'],
    readout: (v) => {
      const r = Math.cbrt(3 * v.cells / (2 * Math.PI * v.packing)), atThreshold = 50 * 50 * 50 * 2 * Math.PI * v.packing / 3;
      return [
        `A colony of ${cellsText(v.cells)} cells has a radius of ${r < 10 ? r.toFixed(1) : fmtInt(r)} µm in the model.`,
        `At this packing density, a colony enters the resolvable size range at about ${fmtInt(Math.round(atThreshold / 100) * 100)} cells.`,
        'The cube root compresses differences: doubling the cells raises the radius by only 26%. So a 2-fold difference in radius on a QuantaColony histogram corresponds to about an 8-fold difference in cell number.'
      ];
    },
    explore: 'flat_control'
  },
  {
    label: 'Survival',
    headline: 'In the model, about one founder in three never grows into the resolvable size range',
    text: [
      'A colony enters the resolvable size range once it reaches the detection threshold. This model plate starts with 1,000 founder cells. A founder whose every lineage stops dividing before that size leaves nothing a photo could show.',
      'Each plate shows its φ trajectory on the left and the histogram QuantaColony would measure on the right.'
    ],
    view: 'plates',
    range: [20, 3000],
    controls: [
      { id: 'phi', label: 'Division chance (φ)', values: range(0.55, 0.95, 0.05), initial: 0.75, format: (x) => x.toFixed(2) },
      { id: 'det', label: 'Detection threshold (µm, assumed)', options: buttons([20, 50, 100, 200], (x) => x + ' µm'), initial: 50 }
    ],
    try: ['Raise φ and watch more founders reach the resolvable range.', 'Set φ to 0.65 and the threshold to 200 µm. Orange appears on the bar: colonies still dividing, but too small to count.'],
    plates: (v) => [{ run: ['flat', v.phi, 0, v.det], label: `Division chance ${v.phi.toFixed(2)}`, settings: `Model settings: φ ${v.phi.toFixed(2)}, no variation between colonies, 1,000 founders, 40 rounds, colonies counted at ${v.det} µm or larger.`, founderBar: true }],
    readout: (v, r) => {
      const p = r[0], q = (1 - v.phi) / v.phi;
      return [
        `${fmtInt(p.n)} of 1,000 founders grew into the resolvable size range. ${fmtInt(p.nStopped)} had every lineage stop before reaching it.`,
        p.nSmall
          ? `${fmtInt(p.nSmall)} ${p.nSmall === 1 ? 'colony was' : 'colonies were'} still dividing at round 40 but had not yet reached ${v.det} µm (orange on the bar). More rounds of growth could carry ${p.nSmall === 1 ? 'it' : 'them'} into the histogram.`
          : `No colony was still dividing below ${v.det} µm at round 40: at this φ, every colony that keeps dividing grows past the threshold.`,
        `Why so many stop: call q the chance that a lineage started by one cell eventually stops. It stops if its first division fails, with chance 1 − φ, or if that division succeeds and both daughter lineages stop, with chance φq². So q = (1 − φ) + φq², whose smaller solution is q = (1 − φ) ⁄ φ. At φ = ${v.phi.toFixed(2)}, that predicts ${pct(Math.min(1, q))} of founders stop.`,
        'On a real plate, the number QuantaColony counts depends on this early loss as well as on where its true detection limit sits for that photo.'
      ];
    },
    explore: 'flat_control'
  },
  {
    label: 'Division chance',
    headline: 'In the model, a small drop in φ shrinks colonies a lot',
    text: [
      'The top plate keeps φ at 0.75 as a reference. The slider sets φ for the bottom plate.'
    ],
    view: 'plates',
    range: [20, 5000],
    controls: [{ id: 'phi', label: 'Division chance (φ), bottom plate', values: range(0.6, 0.9, 0.01), initial: 0.70, format: (x) => x.toFixed(2) }],
    try: ['Move φ by 0.01 at a time and watch how far the histogram shifts.', 'Compare a drop of 0.05 with a rise of 0.05.'],
    plates: (v) => [
      { run: ['flat', 0.75, 0, 50], label: 'Reference, φ 0.75', settings: `Model settings: φ 0.75, no variation between colonies, ${BASE}.` },
      { run: ['flat', v.phi, 0, 50], label: `φ ${v.phi.toFixed(2)}`, settings: `Model settings: φ ${v.phi.toFixed(2)}, no variation between colonies, ${BASE}.` }
    ],
    readout: (v, r) => {
      const ratio = r[1].median / r[0].median, calc = Math.pow(v.phi / 0.75, 40 / 3);
      return [
        `The typical colony at φ ${v.phi.toFixed(2)} has ${fmtRatio(ratio)} times the radius of the reference: ${fmtInt(r[1].median)} µm against ${fmtInt(r[0].median)} µm.`,
        `Growth arithmetic predicts this. Each dividing cell leaves about 2φ dividing cells per round, so over 40 rounds the two plates differ in cell number by (φ ⁄ 0.75)⁴⁰. The cube root turns that into a radius ratio of (φ ⁄ 0.75)⁴⁰ᐟ³ = ${fmtRatio(calc)}.`,
        'On a QuantaColony histogram, a shift of the whole distribution to smaller radii can therefore come from a small, steady increase in failed divisions.'
      ];
    },
    explore: 'flat_control'
  },
  {
    label: 'Variation',
    headline: 'In the model, variation between colonies (ε) produces a long tail of large colonies',
    text: [
      'Colonies on a real plate probably don\'t all share one division chance. The model represents that with a second assumption: each colony\'s chance wanders around φ from round to round. The size of that wander is the variation (ε), drawn as a gray band on the trajectory.',
      'The top plate has no variation. The slider sets ε for the bottom plate.'
    ],
    view: 'plates',
    range: [50, 10000],
    controls: [{ id: 'eps', label: 'Variation (ε), bottom plate', values: [0, 0.02, 0.05, 0.08, 0.10, 0.12, 0.15, 0.20], initial: 0.15, format: (x) => x.toFixed(2) }],
    try: ['Raise ε step by step and watch the right side of the histogram stretch.'],
    plates: (v) => [
      { run: ['flat', 0.75, 0, 50], label: 'No variation', settings: `Model settings: φ 0.75, ε 0, ${BASE}.` },
      { run: ['flat', 0.75, v.eps, 50], label: `Variation ${v.eps.toFixed(2)}`, settings: `Model settings: φ 0.75, ε ${v.eps.toFixed(2)}, ${BASE}.` }
    ],
    readout: (v, r) => [
      `The spread of sizes, measured relative to the average size, is ${fmtRatio(r[0].cv)} without variation and ${fmtRatio(r[1].cv)} at ε ${v.eps.toFixed(2)}.`,
      'A colony that draws a high chance in many rounds multiplies those gains together, so a few colonies grow far larger than the rest.',
      'On a QuantaColony histogram, a long tail of large colonies is one pattern the model explains with colony-to-colony differences in division success.'
    ],
    explore: 'quad_2'
  },
  {
    label: 'Timing',
    headline: 'In the model, when divisions fail leaves almost no trace in colony sizes',
    text: [
      'Both plates change φ by the same amount over 40 rounds, with the same average. The top plate changes it steadily. The bottom plate holds the first value for 20 rounds, then switches at once.'
    ],
    view: 'plates',
    range: [100, 5000],
    controls: [
      { id: 'delta', label: 'Size of the change in φ', options: buttons([0, 0.04, 0.08, 0.10, 0.14, 0.20], (x) => x.toFixed(2)), initial: 0.14 },
      { id: 'dir', label: 'Direction', options: [{ value: 'down', label: 'Decline' }, { value: 'up', label: 'Incline' }], initial: 'down' }
    ],
    try: ['Make the change larger and compare the two histograms.', 'Switch to an incline and compare the number of colonies counted.'],
    plates: (v) => {
      const a = v.dir === 'down' ? 0.75 + v.delta / 2 : 0.75 - v.delta / 2, b = v.dir === 'down' ? 0.75 - v.delta / 2 : 0.75 + v.delta / 2;
      const s = `φ ${a.toFixed(2)} to ${b.toFixed(2)}`;
      return [
        { run: ['shift', a, b, 'steady'], label: `Steady change, ${s}`, settings: `Model settings: ${s} over 40 rounds, ${BASE}.` },
        { run: ['shift', a, b, 'sudden'], label: `Sudden change at round 20, ${s}`, settings: `Model settings: ${s} at round 20, ${BASE}.` }
      ];
    },
    readout: (v, r) => [
      `Typical radius: ${fmtInt(r[0].median)} µm for the steady change, ${fmtInt(r[1].median)} µm for the sudden one. Colonies counted: ${fmtInt(r[0].n)} and ${fmtInt(r[1].n)}.`,
      'A colony\'s size records how many cells it holds, not the order of the rounds that built them. So a QuantaColony histogram alone can\'t tell a gradual decline from an abrupt one.',
      v.dir === 'up' ? 'Order does change survival. An incline puts the lowest φ in the first rounds, when lineages hold few cells and stop most easily. Compare this count with a decline\'s.' : 'Switch to an incline to see the one place order does show: how many founders survive.'
    ],
    explore: 'step_decline_L14'
  },
  {
    label: 'Founders',
    headline: 'In the model, two founder classes produce two humps once their φ values differ by about 0.05',
    text: [
      'A plate might start with two kinds of founder cells, for example cells that already differed when they were plated. The model tests that idea with founder classes: one class divides at 0.75, the other at a lower chance that every descendant keeps.',
      'Colors show which class each colony came from. A measured plate has no colors, only the humps.'
    ],
    view: 'plates',
    range: [50, 3000],
    controls: [
      { id: 'lower', label: 'Division chance of the second class', values: range(0.65, 0.75, 0.01), initial: 0.70, format: (x) => x.toFixed(2) },
      { id: 'share', label: 'Share of founders in the second class', options: [{ value: 0.2, label: '20%' }, { value: 0.5, label: '50%' }, { value: 0.8, label: '80%' }], initial: 0.5 }
    ],
    try: ['Find the smallest gap that gives two humps.', 'Change the share and watch which hump grows.'],
    plates: (v) => [{ run: ['founders', 0.75, v.lower, v.share], label: `Classes at 0.75 and ${v.lower.toFixed(2)}`, settings: `Model settings: two founder classes, φ 0.75 and ${v.lower.toFixed(2)}, ${pct(v.share)} of founders in the second, no variation, ${BASE}.` }],
    readout: (v, r) => {
      const f = r[0];
      return [
        `Gap ${(0.75 - v.lower).toFixed(2)}: the second class's typical colony has ${fmtRatio(f.ratio)} times the radius of the first. The plate shows ${humps(f.nPeaks)}.`,
        'In the model, two classes separate into two humps only once the second class\'s colonies reach about half the radius of the first.',
        'On a QuantaColony histogram, a second hump below the main one can point to a founder class with a lower division chance. A gap too small to separate the humps still widens the distribution.'
      ];
    },
    explore: 'flat_control'
  },
  {
    label: 'Branches',
    headline: 'In the model, an early upward branch event can add a hump; a downward one barely changes the plate',
    text: [
      'A branch event moves one cell inside a growing colony to a new division chance, which all its descendants keep. It could stand for a change that arises during growth, such as a mutation in one lineage.',
      'Here the colony starts at φ 0.75. The sliders set the branch lineage\'s φ, the round of the event, and the share of colonies where it happens. Gold shows each colony\'s cells in the branch lineage.'
    ],
    view: 'plates',
    range: [100, 20000],
    controls: [
      { id: 'post', label: 'Branch lineage φ', values: [0.6, 0.65, 0.7, 0.8, 0.85, 0.9, 0.95], initial: 0.85, format: (x) => x.toFixed(2) },
      { id: 'round', label: 'Branch round', values: [2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 35], initial: 5, format: (x) => 'round ' + x },
      { id: 'p', label: 'Colonies with the branch event', options: buttons([0.05, 0.1, 0.2, 0.4, 0.6, 0.8], pct), initial: 0.4 }
    ],
    try: ['Set the branch lineage below 0.75 and watch the second hump disappear.', 'Move the branch round later and watch the upper hump fade.', 'Change the share of colonies and watch the humps trade heights.'],
    plates: (v) => [{ run: ['branch', 0.75, v.post, v.round, v.p], label: `Branch to φ ${v.post.toFixed(2)} at round ${v.round}`, settings: `Model settings: φ 0.75, branch to ${v.post.toFixed(2)} at round ${v.round} in ${pct(v.p)} of colonies, ${BASE}.` }],
    readout: (v, r) => {
      const s = r[0].split, up = v.post > 0.75;
      return [
        `Colonies with branch cells: typical radius ${fmtInt(s.medWith)} µm. Without: ${fmtInt(s.medWithout)} µm. The plate shows ${humps(r[0].nPeaks)}.`,
        up ? `The branch lineage gains a little on its neighbors in each of the ${40 - v.round} remaining rounds, so an early upward branch can take over its colony.`
           : 'The branch cell is one of several dividing cells at that round. Even if its lineage stopped entirely, the colony would keep the rest, so a downward branch removes at most its own share.',
        'On a QuantaColony histogram, a second hump above the main one can point to an upward change that arose early in growth in some colonies.'
      ];
    },
    explore: 'branch_A'
  },
  {
    label: 'Read a plate',
    headline: 'Several model histories can produce nearly the same plate, so a resemblance only suggests what may be happening',
    text: [
      'The gray bars are a target plate, picked with the Target plate buttons. The black outline is the histogram of a candidate history, built with the controls under Your candidate. Change the candidate and compare its outline with the bars.',
      'Here every target is itself a model plate, so its history is known. Colonies on a real plate integrate many more factors than the model includes. A candidate that resembles a real plate gives a ballpark idea of what may be happening in that culture. Molecular biology experiments are what test that idea.',
      'Every plate on this page holds ε at zero. Variation widens each hump. A single wide hump could then come from colonies that wander around one φ. It could also come from two close founder classes whose humps merged. Real cells can differ in every lineage and every round. The model gives each group one ε per round on purpose. Fewer settings keep plates comparable.'
    ],
    view: 'match',
    range: [50, 5000],
    reference: 1000,
        controls: [
      { id: 'target', section: 'Target plate: gray bars', label: 'Pick a plate', options: [{ value: 'A', label: 'Plate A' }, { value: 'B', label: 'Plate B' }, { value: 'C', label: 'Plate C' }], initial: 'A' },
      { id: 'kind', section: 'Your candidate: outline', label: 'Kind of history', options: [{ value: 'shared', label: 'One shared φ' }, { value: 'founders', label: 'Two founder classes' }, { value: 'branch', label: 'Branch event' }], initial: 'shared' },
      { id: 'phi', label: 'Shared φ', values: range(0.6, 0.8, 0.01), initial: 0.75, format: (x) => x.toFixed(2), when: (v) => v.kind === 'shared' },
      { id: 'lower', label: 'Second class φ (half the founders)', values: range(0.65, 0.75, 0.01), initial: 0.72, format: (x) => x.toFixed(2), when: (v) => v.kind === 'founders' },
      { id: 'post', label: 'Branch lineage φ', values: [0.6, 0.65, 0.7, 0.8, 0.85, 0.9, 0.95], initial: 0.8, format: (x) => x.toFixed(2), when: (v) => v.kind === 'branch' },
      { id: 'round', label: 'Branch round (40% of colonies)', values: [2, 3, 4, 5, 6, 8, 10, 15, 20], initial: 10, format: (x) => 'round ' + x, when: (v) => v.kind === 'branch' }
    ],
    targets: {
      A: { run: ['founders', 0.75, 0.70, 0.5], history: 'two founder classes, half at φ 0.75 and half at φ 0.70', key: ['First class, φ 0.75', 'Second class, φ 0.70'] },
      B: { run: ['preset', 'bottleneck_L7'], history: 'one shared φ trajectory: 0.75, dropping to 0.33 for rounds 16 to 20, then back to 0.75' },
      C: { run: ['preset', 'branch_A'], history: 'a branch event to φ 0.85 at round 5 in 40% of colonies, from a baseline of 0.75', key: ['Baseline, φ 0.75', 'Branch lineage, φ 0.85'] }
    },
    candidate: (v) => v.kind === 'shared' ? { run: ['flat', v.phi, 0, 50], label: `one shared φ of ${v.phi.toFixed(2)}` }
      : v.kind === 'founders' ? { run: ['founders', 0.75, v.lower, 0.5], label: `founder classes at 0.75 and ${v.lower.toFixed(2)}` }
      : { run: ['branch', 0.75, v.post, v.round, 0.4], label: `a branch to φ ${v.post.toFixed(2)} at round ${v.round}` },
    try: ['Count the target\'s humps and note where they sit relative to 1,000 µm, then pick a history that could make that shape.', 'For Plate B, try one shared φ near 0.66. It comes close to a plate made by a very different history.'],
    readout: (t, c) => [
      `Target: ${humps(t.nPeaks)}, typical radius ${fmtInt(t.median)} µm. Candidate (${c.label}): ${humps(c.result.nPeaks)}, typical radius ${fmtInt(c.result.median)} µm.`,
      'More than one history can come close to the same target. A founder class with a division chance above 0.75 and an upward branch in the first round give nearly the same plate, as do a temporary drop in φ and a lower steady φ. A candidate that resembles a plate is one possible reading of it, to test with experiments.'
    ],
    explore: 'branch_A'
  }
];

export { STEPS };
