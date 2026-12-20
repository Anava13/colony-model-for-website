/* Lesson model: the content of the eight steps.

   This file holds words and settings only. The lesson controller reads it
   and the lesson views draw it, so a step can be reworded here without
   touching any code.

   Each step has:
     label     the short name on the step bar
     headline  the step's conclusion, stated as a sentence
     text      paragraphs shown under the headline
     kind      how the controller runs the step (see lesson-controller.js)
     explore   the explorer preset that "Skip to the full model" opens

   Plates name a run in lesson-runs.js. A reveal is a function of those
   runs, so every number it quotes comes from the plate on screen. */

import { fmtInt, fmtRatio } from './numbers.js';

const STEPS = [
  {
    label: 'One cell',
    headline: 'Every colony starts as one cell that tries to divide',
    text: [
      'A yeast colony begins as one cell on a plate. In each round, every dividing cell tries once to divide. A success gives two cells that keep dividing. A failure stops that cell for good, though it stays in the colony.',
      'The model calls the chance of success the division chance (φ). Here it is 0.75, so three tries in four succeed.'
    ],
    kind: 'tree',
    explore: 'flat_control'
  },
  {
    label: 'Survival',
    headline: 'About one founder cell in three never forms a colony',
    text: [
      'This plate starts with 1,000 founder cells. Each has a division chance of 0.75 in every round, for 40 rounds. The camera sees a colony only once its radius reaches 50 µm.',
      'The small graph on the left of each plate shows its division chance in every round. The histogram on the right counts colonies by radius.'
    ],
    kind: 'question',
    plates: [{ run: 'control', label: 'Division chance 0.75' }],
    question: {
      ask: 'How many of the 1,000 founders form a colony you can see?',
      choices: [{ text: 'All 1,000' }, { text: 'About 700', correct: true }, { text: 'About 500' }]
    },
    reveal: (r) => `${fmtInt(r.control.n)} founders formed a visible colony. A lineage of one or two cells can lose every cell in one unlucky round. At a division chance of 0.75, that happens to about one lineage in three. Once a lineage holds a few dividing cells, it almost never dies out. The typical visible colony reached a radius of ${fmtInt(r.control.median)} µm.`,
    explore: 'flat_control'
  },
  {
    label: 'Division chance',
    headline: 'A small drop in division chance shrinks colonies a lot',
    text: [
      'Two plates differ in one thing. One plate has a division chance of 0.75. The other has 0.70.'
    ],
    kind: 'question',
    plates: [{ run: 'control', label: 'Division chance 0.75' }, { run: 'flat070', label: 'Division chance 0.70' }],
    question: {
      ask: 'How large is the typical colony on the 0.70 plate, compared with the 0.75 plate?',
      choices: [{ text: 'About 95% of the radius' }, { text: 'About 70% of the radius' }, { text: 'Less than half the radius', correct: true }]
    },
    reveal: (r) => `The typical colony on the 0.70 plate has ${fmtRatio(r.flat070.median / r.control.median)} times the radius: ${fmtInt(r.flat070.median)} µm against ${fmtInt(r.control.median)} µm. The gap compounds. Each round, a colony at 0.70 adds slightly fewer cells than one at 0.75. After 40 rounds it holds about one-sixteenth as many cells. Radius grows with the cube root of cell number, which turns one-sixteenth of the cells into about 0.4 of the radius.`,
    explore: 'flat_control'
  },
  {
    label: 'Variation',
    headline: 'Variation between colonies stretches the large end of the size range',
    text: [
      'Colonies on a real plate don\'t all share one division chance. The model lets each colony\'s chance wander around φ from round to round. The size of that wander is the variation (ε).',
      'The gray band on each trajectory shows where most colonies\' chances stay.'
    ],
    kind: 'question',
    plates: [{ run: 'quad1', label: 'Variation 0.02' }, { run: 'quad2', label: 'Variation 0.15' }],
    question: {
      ask: 'Raise the variation from 0.02 to 0.15. What happens to colony sizes?',
      choices: [{ text: 'Nothing changes' }, { text: 'They spread evenly in both directions' }, { text: 'They spread out, with a long tail of large colonies', correct: true }]
    },
    reveal: (r) => `The spread of sizes, measured relative to the average size, doubled from ${fmtRatio(r.quad1.cv)} to ${fmtRatio(r.quad2.cv)}. A colony that draws a high chance in many rounds multiplies those gains together. A few colonies grow far larger than the rest.`,
    explore: 'quad_2'
  },
  {
    label: 'Timing',
    headline: 'Final colony sizes don\'t record when divisions failed',
    text: [
      'On one plate, the division chance falls steadily from 0.82 to 0.68 over 40 rounds. On the other, it holds at 0.82 for 20 rounds, then drops to 0.68 at once. Both plates average 0.75.'
    ],
    kind: 'question',
    plates: [{ run: 'linear', label: 'Steady decline' }, { run: 'step', label: 'Sudden drop at round 20' }],
    question: {
      ask: 'Will the two plates give different colony sizes?',
      choices: [{ text: 'Yes, clearly different' }, { text: 'No, nearly the same', correct: true }]
    },
    reveal: (r) => `The plates gave ${fmtInt(r.linear.n)} and ${fmtInt(r.step.n)} colonies, with typical radii of ${fmtInt(r.linear.median)} and ${fmtInt(r.step.median)} µm. A colony's size records how many cells it holds. It doesn't record the order of the rounds that built them. A photograph of the plate can't recover that order.`,
    explore: 'step_decline_L14'
  },
  {
    label: 'Founders',
    headline: 'Two kinds of founder cells form two humps once their division chances differ by 0.05',
    text: [
      'Some plates start with two kinds of founder cells. Here, half the founders divide at 0.75. The other half divide at a lower chance. Every descendant keeps its founder\'s chance. The model calls each kind a founder class.'
    ],
    kind: 'founders',
    plateLabel: (lower) => `Half the founders at 0.75, half at ${lower.toFixed(2)}`,
    revealLower: 0.70,
    sliderLowers: [0.73, 0.72, 0.71, 0.70, 0.69],
    question: {
      ask: 'How far apart must the two division chances be before the plate shows two separate humps?',
      choices: [{ text: '0.01' }, { text: '0.05', correct: true }, { text: '0.20' }]
    },
    reveal: (f) => `At a gap of 0.05, colonies of the lower class have ${fmtRatio(f.ratio)} times the radius of the others. The plate shows two humps. At smaller gaps, the classes overlap into one hump. The colors show which class each colony came from. A real plate has no colors. It shows only the humps.`,
    sliderReveal: (f, lower) => `Gap ${(0.75 - lower).toFixed(2)}: the lower class has ${fmtRatio(f.ratio)} times the radius. The plate shows ${f.nPeaks === 1 ? 'one hump' : f.nPeaks + ' humps'}.`,
    explore: 'flat_control'
  },
  {
    label: 'Branches',
    headline: 'Only a switch to a higher division chance adds a hump',
    text: [
      'Sometimes one cell inside a growing colony switches to a new division chance. All its descendants keep the new chance. The model calls this a branch event.',
      'Here, the switch happens in 40% of colonies at round 5, when a colony holds about 11 dividing cells.'
    ],
    kind: 'twoPart',
    parts: [
      {
        plate: { run: 'branchUp', label: 'Switch up, 0.75 to 0.85' },
        question: {
          ask: 'The cell switches up, from 0.75 to 0.85. Will colonies with the switch stand out?',
          choices: [{ text: 'Yes', correct: true }, { text: 'No' }]
        },
        reveal: (r) => `Colonies with the switched cell reached a typical radius of ${fmtInt(r.branchUp.split.medWith)} µm, against ${fmtInt(r.branchUp.split.medWithout)} µm for the rest. The switched lineage gains a little on its neighbors every round. Over the 35 remaining rounds, that one cell ends up with about 80 times the descendants of each original cell. Its lineage takes over the colony.`
      },
      {
        plate: { run: 'branchDown', label: 'Switch down, 0.85 to 0.75' },
        question: {
          ask: 'Now the cell switches down, from 0.85 to 0.75. Will colonies with the switch stand out?',
          choices: [{ text: 'Yes' }, { text: 'No', correct: true }]
        },
        reveal: (r) => `Colonies with and without the switch ended within a few percent of each other: ${fmtInt(r.branchDown.split.medWith)} and ${fmtInt(r.branchDown.split.medWithout)} µm. The switched cell is one of about 11. Even if its lineage stopped entirely, the colony would keep the other ten. A lineage that falls behind removes at most its own share.`
      }
    ],
    explore: 'branch_A'
  },
  {
    label: 'Read a plate',
    headline: 'The number of humps and their position point to the cause',
    text: [
      'Here are three plates you haven\'t seen. Each started from 1,000 founders. A plate with one founder class and no switches puts its typical colony near 1,000 µm, marked by the red line. Answer each question in order.'
    ],
    kind: 'readPlate',
    reference: 1000,
    humps: { ask: 'How many humps does the plate show?', choices: ['One', 'Two'] },
    side: { ask: 'Does the second hump sit above or below 1,000 µm?', choices: ['Above', 'Below'] },
    cases: [
      { run: 'founders070', humps: 2, side: 'Below',
        verdict: 'Two founder classes. Half the founders divide at 0.70, so their colonies form a second hump below 1,000 µm.' },
      { run: 'bottleneck', humps: 1, side: null,
        verdict: 'One shared history. Every colony went through five rounds at a division chance of 0.33, so the single hump moved far below 1,000 µm. Moving the hump is not the same as adding one.' },
      { run: 'branchUp', humps: 2, side: 'Above',
        verdict: 'A switch up during growth. In 40% of colonies, one cell switched from 0.75 to 0.85 at round 5. Its lineage took over those colonies, which formed the hump above 1,000 µm.' }
    ],
    limit: 'One limit remains. A founder class with a division chance above 0.75 would also add a hump above 1,000 µm. Its plate looks like a switch up in the first round. Colony sizes alone can\'t separate those two causes. The full model lets you build both and compare them.',
    explore: 'branch_A'
  }
];

export { STEPS };
