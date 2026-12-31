/* Browser model: the pocket tables, one per state, and the questions the page asks of them. */

import { SHADES, STATES } from './palette.js';

const ORDERS = [
  { id: 'volume', label: 'Largest first' },
  { id: 'atoms', label: 'Most partner atoms first' },
  { id: 'number', label: 'Pocket number' }
];

async function loadCatalog(url, gapUrl, channelUrl, gateUrl) {
  // SUB-CONTROLLER: Pocket records for every state the pockets were cast from, and the features that span several subunits
  const [tables, gap, channel, { open, ...shut }] = await Promise.all([url, gapUrl, channelUrl, gateUrl].map(readJson));
  const entries = STATES.map(state => state.entry).filter(entry => Array.isArray(tables[entry]));
  entries.forEach(entry => rankWithinRing(tables[entry], entry));
  const features = { gap: joinPockets('gap', gatherGaps(gap)), channel: joinPockets('channel', channel), gate: joinPockets('gate', shut) };
  return { tables, entries, features, open, method: tables.method || null };

  async function readJson(address) {
    // MODEL: One data file (TERMINAL)
    const response = await fetch(address, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`The pocket table did not load (${response.status}).`);
    return response.json();
  }

  function gatherGaps({ elsewhere, ...measured }) {
    // MODEL: The gap in each structure that has one. The first is the one the others are read against (TERMINAL)
    const found = { [measured.entry]: { ...measured, reference: true } };
    Object.entries(elsewhere).forEach(([entry, one]) => { found[entry] = { ...one.gap, ...one, entry, reference: false }; });
    return found;
  }

  function joinPockets(feature, found) {
    // MODEL: One feature in each structure with its pockets, largest share first. A pocket the tables
    // already hold keeps its record there; the others are kept with the feature, so the counts on the
    // subunits stay those of the ring shown. A pocket can hold part of several features. For the gate,
    // sides is the percentage of the lining that Mcm2 and Mcm5 each supply. (TERMINAL)
    Object.entries(found).forEach(([entry, one]) => {
      one.pockets = one.pockets.map(row => {
        const listed = tables[entry].find(other => other.id === row.id && other.ring === row.ring);
        const record = listed || { ...row, entry, key: `${entry}/${row.ring}/${row.subunit}/${row.pocket}`,
          atoms: 0, showRing: true, extra: true };
        return Object.assign(record, { shares: { ...record.shares, [feature]: row.share }, ...(row.sides ? { sides: row.sides } : {}) });
      }).sort((a, b) => b.shares[feature] - a.shares[feature]);
    });
    return found;
  }

  function rankWithinRing(rows, entry) {
    // MODEL: Each pocket's address, its rank by volume on its own ring and subunit, and its
    // partner atoms. A double hexamer holds the same subunit twice, so the ring is part of
    // the address. (TERMINAL)
    const counts = {};
    rows.forEach(row => {
      row.entry = entry;
      row.ring = row.ring || 1;
      row.id = row.id || `M${row.subunit}-${String(row.pocket).padStart(3, '0')}`;
      row.key = `${entry}/${row.ring}/${row.subunit}/${row.pocket}`;
      row.atoms = Object.values(row.partners).reduce((sum, n) => sum + n, 0);
    });
    [...rows].sort((a, b) => b.volume - a.volume).forEach(row => {
      const place = `${row.ring}/${row.subunit}`;
      counts[place] = (counts[place] || 0) + 1;
      row.rank = counts[place];
    });
    const named = {};
    rows.forEach(row => { named[row.id] = (named[row.id] || 0) + 1; });
    rows.forEach(row => {
      row.of = counts[`${row.ring}/${row.subunit}`];
      row.showRing = row.ring !== 1 || named[row.id] > 1;   // the ring matters where the ID is held twice
    });
  }
}

function tableFor(catalog, entry) {
  // MODEL: One state's pockets (TERMINAL)
  return catalog.tables[entry] || [];
}

function listPockets(catalog, entry, subunit, order, onlyPartners, shown = []) {
  // MODEL: One subunit's pockets in the chosen order, kept to the partners switched on (TERMINAL)
  const compare = {
    volume: (a, b) => b.volume - a.volume || a.pocket - b.pocket,
    atoms: (a, b) => b.atoms - a.atoms || b.volume - a.volume,
    number: (a, b) => a.pocket - b.pocket
  }[order];
  return tableFor(catalog, entry)
    .filter(row => row.subunit === subunit && reaches(row, onlyPartners, shown)).sort(compare);
}

function reaches(row, onlyPartners, shown) {
  // MODEL: Whether a pocket passes the partner filter (TERMINAL)
  if (shown.length) return shown.some(name => name in row.partners);
  return !onlyPartners || row.atoms > 0;
}

function countPockets(catalog, entry, onlyPartners, shown) {
  // MODEL: Pockets left on each subunit under the current filter (TERMINAL)
  const counts = {};
  tableFor(catalog, entry).forEach(row => {
    counts[row.subunit] = (counts[row.subunit] || 0) + (reaches(row, onlyPartners, shown) ? 1 : 0);
  });
  return counts;
}

function listFeature(catalog, feature, entry, order = 'share') {
  // MODEL: The pockets that hold one feature in one structure, or none (TERMINAL)
  const compare = { share: (a, b) => b.shares[feature] - a.shares[feature], volume: (a, b) => b.volume - a.volume,
    atoms: (a, b) => b.atoms - a.atoms || b.volume - a.volume,
    number: (a, b) => a.ring - b.ring || a.subunit - b.subunit || a.pocket - b.pocket }[order];
  const found = catalog.features[feature][entry];
  return found ? [...found.pockets].sort(compare) : [];
}

function shadePockets(rows, colors) {
  // MODEL: One color per pocket of a feature: its subunit's, shifted for each further pocket of that subunit (TERMINAL)
  const met = {};
  return new Map(rows.map(row => {
    const shift = SHADES[met[row.subunit] || 0];
    met[row.subunit] = (met[row.subunit] || 0) + 1;
    const parts = [1, 3, 5].map(at => parseInt(colors[row.subunit].slice(at, at + 2), 16));
    const moved = parts.map(value => Math.round(shift > 0 ? value + (255 - value) * shift : value * (1 + shift)));
    return [row.key, `#${moved.map(value => value.toString(16).padStart(2, '0')).join('')}`];
  }));
}

function listReached(catalog, entry, partner) {
  // MODEL: Every pocket whose voxels hold atoms of one partner, most atoms first (TERMINAL)
  return tableFor(catalog, entry).filter(row => partner in row.partners)
    .sort((a, b) => b.partners[partner] - a.partners[partner]);
}

function findPocket(catalog, key) {
  // MODEL: One record, by the address that names its state, ring, subunit and number (TERMINAL)
  const beside = Object.values(catalog.features).flatMap(found => Object.values(found).map(one => one.pockets));
  return [...Object.values(catalog.tables).filter(Array.isArray), ...beside].flat()
    .find(row => row.key === key);
}

function findById(catalog, entry, id, ring = 1) {
  // MODEL: The same pocket in another state, on the same ring. A double hexamer holds the
  // same ID twice, so a ring 1 record is not a counterpart for a ring 2 pocket. (TERMINAL)
  return tableFor(catalog, entry).find(row => row.id === id && row.ring === ring);
}

function acrossStates(catalog, row) {
  // MODEL: What became of one pocket in each of the other structures: how much of the resin
  // facing its lining is there, whether that resin is one pocket or several, and how much of
  // the lining that structure models. A pocket cast on the second ring was matched to nothing,
  // so it is marked as not compared rather than as missing. (TERMINAL)
  return catalog.entries.map(entry => {
    if (entry === row.entry) return { entry, row, here: true };
    if (row.ring !== 1) return { entry, row: null, offRing: true };
    const fate = (row.states || {})[entry] || null;
    const named = fate && fate.pockets && fate.pockets.length ? fate.pockets[0] : row.id;
    return { entry, row: findById(catalog, entry, named, 1), fate,
      kept: fate ? fate.kept : null, modeled: fate ? fate.modeled : null,
      relation: fate ? fate.relation : null, reason: fate ? fate.reason : null,
      beyond: Boolean(fate && fate.changed === 'beyond error') };
  });
}

export { ORDERS, loadCatalog, tableFor, listPockets, countPockets, listFeature, shadePockets, listReached, findPocket, findById, acrossStates };
