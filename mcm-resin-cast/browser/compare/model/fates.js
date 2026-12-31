/* Compare model: what became of each pocket between two structures, and the sentences that say so.
   The records come from data/states/fates.json, written by pipeline/build_fates.py. */

const PAIRS = [
  { id: '5BK4 to 3JC5', entries: ['5BK4', '3JC5'], label: 'Inactive to active' },
  { id: '5BK4 to 7P5Z', entries: ['5BK4', '7P5Z'], label: 'Inactive, solved twice' },
  { id: '7P5Z to 3JC5', entries: ['7P5Z', '3JC5'], label: 'Inactive with DDK to active' }
];
const FORMS = { '5BK4': 'inactive pair', '7P5Z': 'inactive pair with DDK', '3JC5': 'active ring' };
const PIECES = ['#c4503c', '#2f7fa8', '#d39a2c', '#5a9f63', '#8a63b4', '#3d9b8f'];
const RING_WORDS = [{ label: 'MCM ring, as glass', color: '#4a74a8' }, { label: 'second ring', color: '#9c6f28' }];
const UNCLAIMED = '#c3c9d2';     // wall that none of the colored pockets has
const NOTABLE = 20;              // percent of a pocket's space, below which a second cause goes unmentioned

const OUTCOMES = [
  { id: 'kept', name: () => 'One to one', holds: group => group.relation === 'kept' },
  { id: 'joined', name: () => 'Merged', holds: group => group.relation === 'joined' },
  { id: 'divided', name: () => 'Split', holds: group => group.relation === 'divided' },
  { id: 'shared', name: () => 'Partly shared', holds: group => group.relation === 'partly shared' },
  { id: 'lost', name: pair => `Only in ${pair.entries[0]}`, holds: group => group.relation === 'no counterpart' && group.subject === 0 },
  { id: 'gained', name: pair => `Only in ${pair.entries[1]}`, holds: group => group.relation === 'no counterpart' && group.subject === 1 }
];

async function loadFates(url) {
  // MODEL: The groups of linked pockets for every pair of structures (TERMINAL)
  const response = await fetch(url);
  if (!response.ok) throw new Error(`The comparison did not load (${response.status}).`);
  return response.json();
}

async function loadResidues(url) {
  // MODEL: The nearest amino acid to each surface point, as one code per point (TERMINAL)
  const response = await fetch(url);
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
  return fates[pair.id].filter(OUTCOMES.find(one => one.id === outcome).holds);
}

function chooseFirst(groups) {
  // MODEL: The group to open first: the largest seen in the active ring alone, else the largest (TERMINAL)
  return Math.max(0, groups.findIndex(group => group.only));
}

function countOutcomes(fates, pair) {
  // MODEL: Groups under each outcome, with its name for this pair (TERMINAL)
  return OUTCOMES.map(outcome => ({ id: outcome.id, name: outcome.name(pair), count: fates[pair.id].filter(outcome.holds).length }));
}

function colorPieces(group) {
  // MODEL: Which side holds the pockets that carry the colors, and the color of each (TERMINAL)
  const [first, second] = group.pockets;
  const side = group.subject !== undefined ? group.subject : second.length > first.length ? 1 : 0;
  return { side, colors: Object.fromEntries(group.pockets[side].map((id, i) => [id, PIECES[i % PIECES.length]])) };
}

function captionPanels(pair, group, pieces, onRing) {
  // MODEL: What each panel draws, each element with the color it is drawn in (TERMINAL)
  const only = Object.values(pieces.colors)[0];
  return pair.entries.map((entry, side) => {
    const missing = group.pockets[side].length === 0;
    const colored = side === pieces.side || missing || group.relation === 'kept';
    const rings = onRing || missing ? RING_WORDS.slice(0, entry === '3JC5' ? 1 : 2) : [];
    return { lead: `${entry}, ${FORMS[entry]}:`, items: [
      ...(missing ? group.pockets[1 - side] : group.pockets[side]).map(id => ({ id: `${side}:${id}`,
        label: missing ? `where ${id} would be` : id, color: colored ? pieces.colors[id] || only : null })),
      ...rings.map((word, i) => ({ ...word, id: `${side}:ring ${i + 1}` }))] };
  });
}

function describeGroup(fates, pair, group) {
  // MODEL: What happened to this group, why, and what the third structure shows (TERMINAL)
  const [from, to] = pair.entries;
  const [first, second] = group.pockets;
  const [both, lost, gained] = group.residues;
  const percent = name => Math.round(group.places[`${name}_Percent`]);
  const join = names => names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  const lone = group.subject !== undefined ? group.pockets[group.subject][0] : null;
  const other = lone && group.pockets[1 - group.subject][0];
  const here = pair.entries[group.subject || 0], there = pair.entries[1 - (group.subject || 0)];
  const lines = {
    kept: () => group.same
      ? [`${first[0]} is one pocket in both structures, lined by exactly the same ${both} amino acids.`]
      : [`${first[0]} is one pocket in both structures. Of the ${both + lost + gained} amino acids that line it in either one, ${both} line it in both.`],
    joined: () => [`${join(first)} are separate pockets in ${from}. In ${to} the resin between them no longer narrows enough to divide, so they form one pocket, ${second[0]}.`,
      'Each part of the merged pocket has the color of the pocket whose amino acids line it. Gray parts are lined by none of them.'],
    divided: () => [`${first[0]} is one pocket in ${from}. In ${to} the resin narrows inside it, which divides it into ${join(second)}.`,
      'Each part of the undivided pocket has the color of the piece whose amino acids line it. Gray parts are lined by none of them.'],
    'partly shared': () => [`${lone} of ${here} shares part of its lining with ${other} of ${there}, but ${other} is already counted in another match.`,
      `The colored part of ${other} is lined by the amino acids of ${lone}. The gray part is not.`],
    'no counterpart': () => explainLone()
  }[group.relation]();
  return { lines, check: checkElsewhere() };

  function explainLone() {
    // MODEL: Where the space of an unmatched pocket went (TERMINAL)
    if (!group.places) return [`Most of the amino acids lining ${lone} are missing from the ${there} model, so the pocket cannot be looked for there. It may still exist.`];
    const causes = [
      { share: percent('In_Pocket'), says: n => `${n}% of its space is still in pockets of ${there}, divided among its neighbors, so none of them matches it.` },
      { share: percent('Filled_By_Own_Walls') + percent('Filled_By_Other_Residues'), says: n => `Its walls sit closer together in ${there}: protein that both models include, with the gaps between its atoms, takes up ${n}% of its space.` },
      { share: percent('Filled_By_Second_Ring'), says: n => `The second ring takes up ${n}% of its space in ${there}${n >= 50 ? ', so the pocket opens where the rings are apart' : ''}.` },
      { share: percent('Filled_By_Unmodeled_Here'), says: n => `Amino acids that the ${here} model leaves out take up ${n}% of its space in ${there}, so part of this pocket may be a gap in the model.` },
      { share: percent('In_Channel'), says: n => `${n}% of its space belongs to the central channel in ${there}, which is not counted as a pocket.` },
      { share: percent('In_Open_Water'), says: n => `${n}% of its space lies in open water in ${there}, past the point where the rolling ball stops.` }
    ].sort((a, b) => b.share - a.share);
    return [`${lone} has no counterpart in ${there}.`, ...causes.filter((cause, i) => i === 0 || cause.share >= NOTABLE).map(cause => cause.says(cause.share))];
  }

  function checkElsewhere() {
    // MODEL: Whether the inactive structure left out of this pair shows the same thing (TERMINAL)
    if (group.elsewhere) {
      const wanted = group.relation === 'joined' ? 'apart' : 'together';
      if (group.only) return `In both rings of 7P5Z, the other inactive structure, ${wanted === 'apart' ? 'these pockets are still separate' : 'this is still one pocket'}. The change appears only in the active ring.`;
      if (group.elsewhere.every(reading => reading === (wanted === 'apart' ? 'together' : 'apart'))) {
        return `7P5Z, the other inactive structure, already has ${wanted === 'apart' ? 'these pockets merged' : 'this pocket divided'} on both rings, so activation is not needed to explain it.`;
      }
      return 'The two rings of 7P5Z, the other inactive structure, give no clear answer about this group.';
    }
    if (!group.witness || group.relation !== 'no counterpart' || !group.places) return '';
    return `In ${group.witness.entry}, the other inactive structure, ${Math.round(group.witness.open)}% of its space is in a pocket.`;
  }
}

function compareNoise(fates) {
  // MODEL: Merges and splits between two inactive structures, and between inactive and active (TERMINAL)
  const count = id => fates[id].filter(group => group.relation === 'joined' || group.relation === 'divided').length;
  return { same: count('5BK4 to 7P5Z'), activated: count('5BK4 to 3JC5') };
}

export { PAIRS, UNCLAIMED, loadFates, loadResidues, listGroups, chooseFirst, countOutcomes, colorPieces, captionPanels, describeGroup, compareNoise };
