/* Compare model: what became of each pocket between two or three structures, and the sentences that say so.
   The records come from data/states/fates.json, written by pipeline/build_fates.py. */

import { headOf, nameOf, titleOf } from '../../model/palette.js';

const PAIRS = [
  { id: 'all three', entries: ['5BK4', '7P5Z', '3JC5'], label: 'All three together' },
  { id: '5BK4 to 3JC5', entries: ['5BK4', '3JC5'], label: 'Inactive and active' },
  { id: '5BK4 to 7P5Z', entries: ['5BK4', '7P5Z'], label: 'The two double hexamers' },
  { id: '7P5Z to 3JC5', entries: ['7P5Z', '3JC5'], label: 'DDK-bound and active' }
];
const PIECES = ['#c4503c', '#2f7fa8', '#d39a2c', '#5a9f63', '#8a63b4', '#3d9b8f'];
const RING_WORDS = [{ label: 'MCM ring, as glass', color: '#4a74a8' }, { label: 'second ring', color: '#9c6f28' }];
const UNCLAIMED = '#c3c9d2';     // wall that none of the colored pockets has
const NOTABLE = 20;              // percent of a pocket's space, below which a second cause goes unmentioned

const OUTCOMES = [
  { id: 'kept', name: () => 'One to one', holds: group => group.relation === 'kept' },
  { id: 'joined', name: () => 'Merged', holds: group => group.relation === 'joined' },
  { id: 'divided', name: () => 'Split', holds: group => group.relation === 'divided' },
  { id: 'shared', name: () => 'Partly shared', holds: group => group.relation === 'partly shared' },
  { id: 'lost', name: pair => `Only in the ${titleOf(pair.entries[0])}`, holds: group => group.relation === 'no counterpart' && group.subject === 0 },
  { id: 'gained', name: pair => `Only in the ${titleOf(pair.entries[1])}`, holds: group => group.relation === 'no counterpart' && group.subject === 1 }
];

const THREE_OUTCOMES = [
  { id: 'same', name: () => 'One in all three', holds: group => group.outcome === 'same' },
  ...[0, 1, 2].map(side => ({ id: `odd ${side}`, name: pair => `Only the ${titleOf(pair.entries[side])} differs`, holds: group => group.odd === side })),
  { id: 'absent', name: () => 'Missing from one or two', holds: group => group.outcome === 'absent' },
  { id: 'unclear', name: () => 'No clear answer', holds: group => group.outcome === 'unclear' }
];
const listOutcomes = pair => pair.entries.length === 3 ? THREE_OUTCOMES : OUTCOMES;

async function loadFates(url) {
  // MODEL: The groups of linked pockets for every pair of structures (TERMINAL)
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`The comparison did not load (${response.status}).`);
  return response.json();
}

async function loadResidues(url) {
  // MODEL: The nearest amino acid to each surface point, as one code per point (TERMINAL)
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`The amino acid marks did not load (${response.status}).`);
  const packed = await response.arrayBuffer();
  const start = new Uint8Array(packed, 0, 2);
  const zipped = start[0] === 0x1f && start[1] === 0x8b;   // a server may have unzipped it already
  return new Uint16Array(zipped
    ? await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    : packed);
}

function listGroups(fates, pair, outcome) {
  // MODEL: The groups of one pair with one outcome, largest first (TERMINAL)
  return fates[pair.id].filter(listOutcomes(pair).find(one => one.id === outcome).holds);
}

function findOutcome(fates, pair, entry, id) {
  // MODEL: The outcome whose list holds one pocket of one structure (TERMINAL)
  const side = pair.entries.indexOf(entry), holds = group => group.pockets[side].includes(id);
  const group = fates[pair.id].find(one => holds(one) && (one.subject === undefined || one.subject === side)) || fates[pair.id].find(holds);
  return group && listOutcomes(pair).find(outcome => outcome.holds(group)).id;
}

function findGroup(groups, pair, entry, id) {
  // MODEL: Where one pocket stands in a list, its own record before one that only mentions it (TERMINAL)
  const side = pair.entries.indexOf(entry), holds = group => group.pockets[side].includes(id);
  const own = groups.findIndex(group => holds(group) && (group.subject === undefined || group.subject === side));
  return own >= 0 ? own : groups.findIndex(holds);
}

function chooseFirst(groups) {
  // MODEL: The group to open first: the largest seen in the active single hexamer alone, else the largest (TERMINAL)
  return Math.max(0, groups.findIndex(group => group.only));
}

function countOutcomes(fates, pair) {
  // MODEL: Groups under each outcome, with its name for this pair (TERMINAL)
  return listOutcomes(pair).map(outcome => ({ id: outcome.id, name: outcome.name(pair), count: fates[pair.id].filter(outcome.holds).length }));
}

function colorPieces(group) {
  // MODEL: The color of each pocket on the sides that carry the colors; null for a side colored by those pockets' amino acids (TERMINAL)
  const sizes = group.pockets.map(ids => ids.length);
  const whole = side => {
    if (group.outcome === 'same' || group.relation === 'kept') return true;
    if (group.subject !== undefined) return side === group.subject;
    if (group.odd !== undefined) return (side === group.odd) === (group.form === 'several');
    return side === (sizes[1] > sizes[0] ? 1 : 0);
  };
  return group.pockets.map((ids, side) => whole(side)
    ? Object.fromEntries(ids.map((id, i) => [id, PIECES[i % PIECES.length]])) : null);
}

function captionPanels(pair, group, paint, onRing) {
  // MODEL: What each panel draws, each element with the color it is drawn in (TERMINAL)
  const subject = group.subject || 0;
  return pair.entries.map((entry, side) => {
    const missing = group.pockets[side].length === 0;
    const rings = onRing || missing ? RING_WORDS.slice(0, entry === '3JC5' ? 1 : 2) : [];
    return { entry, title: headOf(entry), items: [
      ...(missing ? group.pockets[subject] : group.pockets[side]).map(id => ({ id: `${side}:${id}`,
        label: missing ? `where ${id} would be` : id, color: paint[missing ? subject : side]?.[id] || null })),
      ...rings.map((word, i) => ({ ...word, id: `${side}:ring ${i + 1}` }))] };
  });
}

function describeGroup(fates, pair, group) {
  // MODEL: What happened to this group, why, and what the third structure shows (TERMINAL)
  const [from, to] = pair.entries.map(entry => `the ${nameOf(entry)}`);
  const [first, second] = group.pockets;
  const [both, lost, gained] = group.residues;
  const percent = name => Math.round(group.places[`${name}_Percent`]);
  const join = names => names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  const lone = group.subject !== undefined ? group.pockets[group.subject][0] : null;
  const other = lone && group.pockets[1 - group.subject][0];
  const [here, there] = [group.subject || 0, 1 - (group.subject || 0)].map(side => `the ${nameOf(pair.entries[side])}`);
  const lines = {
    kept: () => group.same
      ? [`${first[0]} is one pocket in both structures, lined by exactly the same ${both} amino acids.`]
      : [`${first[0] === second[0] ? `${first[0]} is one pocket in both structures` : `${first[0]} of ${from} is the same pocket as ${second[0]} of ${to}`}. Of the ${both + lost + gained} amino acids that line it in either one, ${both} line it in both.`],
    joined: () => [`${join(first)} are separate pockets in ${from}. In ${to} the passage between them no longer narrows enough to divide, so the cast counts one pocket, ${second[0]}.`,
      'Each part of the merged pocket has the color of the pocket whose amino acids line it. Gray parts are lined by none of them.'],
    divided: () => [`${first[0]} is one pocket in ${from}. In ${to} a passage inside it narrows, which pinches it into ${join(second)}.`,
      'Each part of the undivided pocket has the color of the piece whose amino acids line it. Gray parts are lined by none of them.'],
    'partly shared': () => [`${lone} of ${here} shares part of its lining with ${other} of ${there}, but that pocket is already counted in another match.`,
      `The colored part of the pocket in ${there} is lined by the same amino acids as the pocket in ${here}. The gray part is not.`],
    'no counterpart': () => explainLone()
  }[group.relation]();
  return { lines, check: checkElsewhere() };

  function explainLone() {
    // MODEL: Where the space of an unmatched pocket went (TERMINAL)
    if (!group.places) return [`Most of the amino acids lining ${lone} are missing from the model of ${there}, so the pocket cannot be looked for there. It may still exist.`];
    const causes = [
      { share: percent('In_Pocket'), says: n => `${n}% of its space is still in pockets of ${there}, divided among its neighbors, so none of them matches it.` },
      { share: percent('Filled_By_Own_Walls') + percent('Filled_By_Other_Residues'), says: n => `Its walls sit closer together in ${there}: protein that both models include, with the gaps between its atoms, takes up ${n}% of its space.` },
      { share: percent('Filled_By_Second_Ring'), says: n => `The second ring takes up ${n}% of its space in ${there}${n >= 50 ? ', so the pocket opens where the rings are apart' : ''}.` },
      { share: percent('Filled_By_Unmodeled_Here'), says: n => `Amino acids that the model of ${here} leaves out take up ${n}% of its space in ${there}, so part of this pocket may be a gap in the model.` },
      { share: percent('In_Channel'), says: n => `${n}% of its space belongs to the central channel in ${there}, which is not counted as a pocket.` },
      { share: percent('In_Open_Water'), says: n => `${n}% of its space lies in open water in ${there}, past the point where the rolling ball stops.` }
    ].sort((a, b) => b.share - a.share);
    return [`${lone} has no counterpart in ${there}.`, ...causes.filter((cause, i) => i === 0 || cause.share >= NOTABLE).map(cause => cause.says(cause.share))];
  }

  function checkElsewhere() {
    // MODEL: Whether the double hexamer left out of this pair shows the same thing (TERMINAL)
    if (group.elsewhere) {
      const wanted = group.relation === 'joined' ? 'apart' : 'together';
      if (group.only) return `In both rings of the DDK-bound double hexamer (7P5Z), ${wanted === 'apart' ? 'these pockets are separate too' : 'this is one pocket too'}. Only the active single hexamer differs.`;
      if (group.elsewhere.every(reading => reading === (wanted === 'apart' ? 'together' : 'apart'))) {
        return `The DDK-bound double hexamer (7P5Z) also has ${wanted === 'apart' ? 'these pockets merged' : 'this pocket divided'}, on both of its rings.`;
      }
      return 'The two rings of the DDK-bound double hexamer (7P5Z) give no clear answer about this group.';
    }
    if (!group.witness || group.relation !== 'no counterpart' || !group.places) return '';
    return `In the ${titleOf(group.witness.entry)}, ${Math.round(group.witness.open)}% of its space is in a pocket.`;
  }
}

function describeThree(fates, pair, group) {
  // SUB-CONTROLLER: What this place shows in the three structures read together
  const join = names => names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  if (group.outcome === 'same') return describeSame();
  if (group.outcome === 'apart') return describeApart();
  return describeLeft();

  function describeSame() {
    // MODEL: A pocket matched one to one in every pair (TERMINAL)
    const [all, any] = group.residues;
    return { lines: [`${group.pockets[0][0]} is one pocket in all three structures. Of the ${any} amino acids that line it in any of them, ${all} line it in all three.`], check: '' };
  }

  function describeApart() {
    // MODEL: Two structures agree and the third does not (TERMINAL)
    const odd = `the ${nameOf(pair.entries[group.odd])}`, sides = [0, 1, 2].filter(side => side !== group.odd);
    const [one, two] = sides.map(side => `the ${nameOf(pair.entries[side])}`);
    const [ours, theirs] = sides.map(side => join(group.pockets[side]));
    const mine = join(group.pockets[group.odd]);
    const several = group.form === 'one', kind = several ? 'separate pockets' : 'one pocket';
    const agree = ours === theirs ? `T${one.slice(1)} and ${two} both have ${kind} here, ${ours}.`
      : `T${one.slice(1)} and ${two} both have ${kind} here: ${ours} in ${one}, ${theirs} in ${two}.`;
    return {
      lines: [`${agree} In ${odd} ${several ? `the passage between them no longer narrows enough to divide, so the cast counts one pocket, ${mine}` : `a passage narrows, which pinches the space into ${mine}`}.`,
      'Each color follows one set of lining amino acids across the three pictures. Gray parts are lined by none of them.'],
      check: `Only ${odd} differs. This is a change in geometry. It says nothing about what the ${several ? 'pockets do' : 'pocket does'}.`
    };
  }

  function describeLeft() {
    // SUB-CONTROLLER: One pocket and what each other structure has in its place
    const home = pair.entries[group.subject], id = group.pockets[group.subject][0];
    const others = [0, 1, 2].filter(side => side !== group.subject);
    const lines = [`${id} is a pocket of the ${nameOf(home)}.`, ...others.flatMap(readSide)];
    return { lines, check: group.outcome === 'unclear'
      ? 'These matches do not single out one structure, so the comparison cannot say which one changed.' : '' };

    function readSide(side) {
      // SUB-CONTROLLER: The pocket in one other structure; where it is missing, the pair's own account
      if (group.relations[side] !== 'no counterpart') return [nameCounterpart(side)];
      const both = PAIRS.find(one => one.entries.length === 2 && one.entries.includes(home) && one.entries.includes(pair.entries[side]));
      const own = both.entries.indexOf(home);
      return describeGroup(fates, both, fates[both.id].find(one => one.relation === 'no counterpart' && one.subject === own
        && one.pockets[own][0] === id)).lines;
    }

    function nameCounterpart(side) {
      // MODEL: What one other structure has in the pocket's place (TERMINAL)
      const entry = `the ${nameOf(pair.entries[side])}`, names = join(group.pockets[side]);
      return {
        kept: `In ${entry} it is matched one to one by ${names}.`,
        joined: `In ${entry} it is merged with a neighbor into ${names}.`,
        divided: `In ${entry} it is divided into ${names}.`,
        'partly shared': `In ${entry} it shares part of its lining with ${names}, which is already counted in another match.`
      }[group.relations[side]];
    }
  }
}

function compareNoise(fates) {
  // MODEL: Merges and splits in each pair, and how often each of the three structures stands apart (TERMINAL)
  const count = id => fates[id].filter(group => group.relation === 'joined' || group.relation === 'divided').length;
  return { same: count('5BK4 to 7P5Z'), activated: count('5BK4 to 3JC5'),
    apart: [0, 1, 2].map(side => fates['all three'].filter(group => group.odd === side).length) };
}

export { PAIRS, UNCLAIMED, loadFates, loadResidues, listGroups, findOutcome, findGroup, chooseFirst, countOutcomes, colorPieces, captionPanels, describeGroup, describeThree, compareNoise };
