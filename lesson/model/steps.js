/* Lesson model: the content of the eight steps.

   This file holds words and settings only. The lesson controller reads it
   and the lesson views draw it, so a step can be reworded here without
   touching any code.

   The lesson presents the Colony Model as what it is: a proposed
   explanation for the colony sizes QuantaColony measures on real plates.
   Every number the model uses is an assumption, so questions ask what the
   model predicts, and answers report model results before saying what
   they could mean for a measured plate.

   Each step has:
     label        the short name on the step bar
     headline     the step's conclusion, stated as a sentence
     text         paragraphs shown under the headline (*word* sets italics)
     assumptions  (optional) a list shown under the text
     derivation   (optional) numbered lines that derive a formula, shown under the text
     kind         how the controller runs the step (see lesson-controller.js)
     explore      the explorer preset that "Skip to the full model" opens

   Plates name a run in lesson-runs.js, and carry a settings line that
   lists the assumptions behind that plate. A reveal is a function of the
   runs, so every number it quotes comes from the plate on screen. */

import { fmtInt, fmtRatio } from './numbers.js';

// The settings every plate shares unless it says otherwise.
const BASE = '40 rounds, 1,000 founders, colonies counted at 50 µm or larger';
const settings = (s) => `Model settings: ${s}, ${BASE}.`;

const STEPS = [
  {
    label: 'The rules',
    headline: 'The model grows each colony from one founder cell by a few simple rules',
    text: [
      'QuantaColony measures the radius of every colony in a plate photo. A radius records only how large a colony ended up, not how it grew. The Colony Model is my attempt to explain those measurements: it grows virtual colonies by rules I chose, then shows which colony sizes those rules would produce.',
      'These are the rules the model assumes:'
    ],
    assumptions: [
      'In each round, every dividing cell tries once to divide. A success gives two dividing cells. A failure stops that cell for good, though it stays in the colony.',
      'The chance of success is the division chance (φ). Most plates in this lesson set it to 0.75.',
      'Growth happens in rounds. Real cells divide at their own moments, out of step with each other. Averaged over many cells, their divisions can be counted in rounds, so a round stands in for one division time.',
      'Colonies grow for 40 rounds, then each colony\'s cell count is converted to a radius (step 2 shows how). The number of rounds stands in for incubation time: 40 rounds roughly matches the 3 days a *S. cerevisiae* plate usually incubates.',
      'A colony is counted only if its radius reaches 50 µm. I chose that threshold from colony measurements on my own plates, as an estimate of the smallest colony a photo can show.'
    ],
    kind: 'tree',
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
      'The model assumes ι = 0.0113 cells per cubic micrometre. That value is not calibrated to any strain or medium.'
    ],
    kind: 'radius',
    packing: 0.0113,
    threshold: 50,
    marks: [
      { cells: 1, label: 'One cell, about 3.5 µm' },
      { cells: 2958, label: 'About 3,000 cells: the threshold', below: true },
      { cells: 23.7e6, label: 'About 24 million cells: 1,000 µm', anchor: 'end' }
    ],
    question: {
      ask: 'A colony doubles its number of cells. By how much does the model say its radius grows?',
      choices: [{ text: 'It doubles' }, { text: 'About 26%', correct: true }, { text: 'About 8%' }]
    },
    reveal: () => 'Doubling the cells multiplies the radius by the cube root of 2, about 1.26. The cube root compresses large differences: a colony with 1,000 times the cells has only 10 times the radius. So when QuantaColony measures a 2-fold difference in radius, the model reads it as about an 8-fold difference in cell number. The same relationship sets the resolvable size range. At the assumed packing, a colony reaches the 50 µm threshold once it holds about 3,000 cells.',
    explore: 'flat_control'
  },
  {
    label: 'Survival',
    headline: 'In the model, about one founder in three never grows into the resolvable size range',
    text: [
      'A colony enters the resolvable size range once it reaches the 50 µm threshold, at about 3,000 cells. This model plate starts with 1,000 founder cells. A founder whose every lineage stops dividing before that size leaves nothing a photo could show.',
      'The small graph on the left of each plate shows the division chance the model assumes in every round. The histogram on the right counts the colonies the model would measure, by radius.'
    ],
    kind: 'question',
    founderBar: 'control',
    plates: [{ run: 'control', label: 'Division chance 0.75', settings: settings('φ 0.75, no variation between colonies') }],
    question: {
      ask: 'Under these rules, how many of the 1,000 founders grow into the resolvable size range?',
      choices: [{ text: 'All 1,000' }, { text: 'About 700', correct: true }, { text: 'About 500' }]
    },
    reveal: (r) => `${fmtInt(r.control.n)} founders grew into the resolvable size range. The other ${fmtInt(r.control.nStopped + r.control.nSmall)} had every lineage stop before reaching about 3,000 cells. A lineage is most at risk while it holds one or two cells, since one unlucky round can end it. Call q the chance that a lineage started by one cell eventually stops. It stops if its first division fails, with chance 1 − φ, or if that division succeeds and both daughter lineages stop, with chance φq². So q = (1 − φ) + φq², whose smaller solution is q = (1 − φ) ⁄ φ. At φ = 0.75, that is one in three. On a real plate, the count would also depend on where QuantaColony's true detection limit sits for that photo.`,
    explore: 'flat_control'
  },
  {
    label: 'Division chance',
    headline: 'In the model, a small drop in φ shrinks colonies a lot',
    text: [
      'Two model plates differ in one assumption. One plate uses a division chance of 0.75. The other uses 0.70.'
    ],
    kind: 'question',
    plates: [
      { run: 'control', label: 'Division chance 0.75', settings: settings('φ 0.75, no variation between colonies') },
      { run: 'flat070', label: 'Division chance 0.70', settings: settings('φ 0.70, no variation between colonies') }
    ],
    question: {
      ask: 'What does the model predict for the typical colony on the 0.70 plate, compared with the 0.75 plate?',
      choices: [{ text: 'About 95% of the radius' }, { text: 'About 70% of the radius' }, { text: 'Less than half the radius', correct: true }]
    },
    reveal: (r) => `In the model, the typical colony on the 0.70 plate has ${fmtRatio(r.flat070.median / r.control.median)} times the radius: ${fmtInt(r.flat070.median)} µm against ${fmtInt(r.control.median)} µm. The gap compounds. Each round, a colony at 0.70 adds slightly fewer cells than one at 0.75. After 40 rounds it holds about one-sixteenth as many cells. Radius grows with the cube root of cell number (step 2), which turns one-sixteenth of the cells into about 0.4 of the radius. On measured plates, this means a large difference in typical colony size can come from a small difference in division chance.`,
    explore: 'flat_control'
  },
  {
    label: 'Variation',
    headline: 'In the model, variation between colonies (ε) produces a long tail of large colonies',
    text: [
      'Colonies on a real plate probably don\'t all share one division chance. The model represents that with a second assumption: each colony\'s chance wanders around φ from round to round. The size of that wander is the variation (ε).',
      'The gray band on each trajectory shows where most colonies\' chances stay.'
    ],
    kind: 'question',
    plates: [
      { run: 'quad1', label: 'Variation 0.02', settings: settings('φ 0.75, ε 0.02') },
      { run: 'quad2', label: 'Variation 0.15', settings: settings('φ 0.75, ε 0.15') }
    ],
    question: {
      ask: 'If the model raises the variation from 0.02 to 0.15, what does it predict for colony sizes?',
      choices: [{ text: 'Nothing changes' }, { text: 'They spread evenly in both directions' }, { text: 'They spread out, with a long tail of large colonies', correct: true }]
    },
    reveal: (r) => `In the model, the spread of sizes, measured relative to the average size, doubled from ${fmtRatio(r.quad1.cv)} to ${fmtRatio(r.quad2.cv)}. A colony that draws a high chance in many rounds multiplies those gains together. A few colonies grow far larger than the rest. On a measured plate, a long tail of large colonies is one pattern the model explains with variation between colonies.`,
    explore: 'quad_2'
  },
  {
    label: 'Timing',
    headline: 'In the model, two histories with the same average φ give nearly the same plate',
    text: [
      'On one model plate, the division chance falls steadily from 0.82 to 0.68 over 40 rounds. On the other, it holds at 0.82 for 20 rounds, then drops to 0.68 at once. Both average 0.75.'
    ],
    kind: 'question',
    plates: [
      { run: 'linear', label: 'Steady decline', settings: settings('φ from 0.82 to 0.68, no variation between colonies') },
      { run: 'step', label: 'Sudden drop at round 20', settings: settings('φ 0.82 then 0.68, no variation between colonies') }
    ],
    question: {
      ask: 'Does the model predict different colony sizes for the two histories?',
      choices: [{ text: 'Yes, clearly different' }, { text: 'No, nearly the same', correct: true }]
    },
    reveal: (r) => `The model counted ${fmtInt(r.linear.n)} and ${fmtInt(r.step.n)} colonies, with typical radii of ${fmtInt(r.linear.median)} and ${fmtInt(r.step.median)} µm. In the model, a colony's size records how many cells it holds, not the order of the rounds that built them. So a measured plate alone can't tell these two histories apart.`,
    explore: 'step_decline_L14'
  },
  {
    label: 'Founders',
    headline: 'In the model, two founder classes produce two humps once their φ values differ by 0.05',
    text: [
      'A real plate might start with two kinds of founder cells. The model can test that idea with founder classes: here, half the founders divide at 0.75. The other half divide at a lower chance, which every descendant keeps.'
    ],
    kind: 'founders',
    plateLabel: (lower) => `Half the founders at 0.75, half at ${lower.toFixed(2)}`,
    plateSettings: (lower) => `Model settings: two founder classes, φ 0.75 and ${lower.toFixed(2)}, no variation between colonies, ${BASE}.`,
    revealLower: 0.70,
    sliderLowers: [0.73, 0.72, 0.71, 0.70, 0.69],
    question: {
      ask: 'How far apart must the two classes\' division chances be before the model predicts two separate humps?',
      choices: [{ text: '0.01' }, { text: '0.05', correct: true }, { text: '0.20' }]
    },
    reveal: (f) => `In the model, at a gap of 0.05, colonies of the lower class have ${fmtRatio(f.ratio)} times the radius of the others. The plate shows two humps. At smaller gaps, the classes overlap into one hump. The colors show which class each colony came from. A measured plate has no colors, only the humps. So the model suggests two founder classes would show up on a QuantaColony plate only once their division chances differ by about 0.05.`,
    sliderReveal: (f, lower) => `Gap ${(0.75 - lower).toFixed(2)}: in the model, the lower class has ${fmtRatio(f.ratio)} times the radius. The plate shows ${f.nPeaks === 1 ? 'one hump' : f.nPeaks + ' humps'}.`,
    explore: 'flat_control'
  },
  {
    label: 'Branches',
    headline: 'In the model, only an upward branch event adds a hump',
    text: [
      'The model can also test a change during growth. A branch event moves one cell inside a growing colony to a new division chance, which all its descendants keep.',
      'Here, the branch event happens in 40% of colonies at round 5, when a colony holds about 11 dividing cells.'
    ],
    kind: 'twoPart',
    parts: [
      {
        plate: { run: 'branchUp', label: 'Branch up, 0.75 to 0.85', settings: settings('φ 0.75, branch to 0.85 at round 5 in 40% of colonies') },
        question: {
          ask: 'The cell switches up, from 0.75 to 0.85. Does the model predict that colonies with the switch stand out?',
          choices: [{ text: 'Yes', correct: true }, { text: 'No' }]
        },
        reveal: (r) => `In the model, colonies with the switched cell reached a typical radius of ${fmtInt(r.branchUp.split.medWith)} µm, against ${fmtInt(r.branchUp.split.medWithout)} µm for the rest. The switched lineage gains a little on its neighbors every round. Over the 35 remaining rounds, that one cell ends up with about 80 times the descendants of each original cell. Its lineage takes over the colony.`
      },
      {
        plate: { run: 'branchDown', label: 'Branch down, 0.85 to 0.75', settings: settings('φ 0.85, branch to 0.75 at round 5 in 40% of colonies') },
        question: {
          ask: 'Now the cell switches down, from 0.85 to 0.75. Does the model predict that colonies with the switch stand out?',
          choices: [{ text: 'Yes' }, { text: 'No', correct: true }]
        },
        reveal: (r) => `In the model, colonies with and without the switch ended within a few percent of each other: ${fmtInt(r.branchDown.split.medWith)} and ${fmtInt(r.branchDown.split.medWithout)} µm. The switched cell is one of about 11. Even if its lineage stopped entirely, the colony would keep the other ten. So the model predicts that a downward change in a few cells would leave no visible trace on a measured plate.`
      }
    ],
    explore: 'branch_A'
  },
  {
    label: 'Interpret a plate',
    headline: 'Hump number and position narrow down which model histories fit a measured plate',
    text: [
      'This is how the model is meant to be used: start from a size distribution like those QuantaColony measures, then ask which model histories could produce it. Each plate below started from 1,000 founders. Under the model\'s standard settings, a plate with one founder class and no branch events puts its typical colony near 1,000 µm, marked by the red line.'
    ],
    kind: 'readPlate',
    reference: 1000,
    humps: { ask: 'How many humps does the plate show?', choices: ['One', 'Two'] },
    side: { ask: 'Does the second hump sit above or below 1,000 µm?', choices: ['Above', 'Below'] },
    cases: [
      { run: 'founders070', humps: 2, side: 'Below',
        settings: `Model settings: two founder classes, φ 0.75 and 0.70, ${BASE}.`,
        verdict: 'A history that reproduces this plate in the model: two founder classes. Half the founders divide at 0.70, so their colonies form a second hump below 1,000 µm.' },
      { run: 'bottleneck', humps: 1, side: null,
        settings: `Model settings: φ 0.75, dropping to 0.33 for rounds 16 to 20, ${BASE}.`,
        verdict: 'A history that reproduces this plate in the model: one shared history. Every colony went through five rounds at a division chance of 0.33, so the single hump moved far below 1,000 µm. In the model, a change every colony shares moves the hump without adding a second one.' },
      { run: 'branchUp', humps: 2, side: 'Above',
        settings: `Model settings: φ 0.75, branch to 0.85 at round 5 in 40% of colonies, ${BASE}.`,
        verdict: 'A history that reproduces this plate in the model: an upward branch event. In 40% of colonies, one cell switched from 0.75 to 0.85 at round 5. Its lineage took over those colonies, which formed the hump above 1,000 µm.' }
    ],
    limit: 'Each answer names one history that fits, not the only one. In the model, a founder class with a division chance above 0.75 would also add a hump above 1,000 µm. Its plate looks like an upward branch event in the first round. A measured plate alone can\'t separate those two histories. The full model lets you build alternatives like these and compare them with what QuantaColony measures.',
    explore: 'branch_A'
  }
];

export { STEPS };
