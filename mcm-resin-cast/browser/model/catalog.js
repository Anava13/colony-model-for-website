/* Browser model: the pocket tables, one per state, and the questions the page asks of them. */

import { STATES } from './palette.js';

const ORDERS = [
  { id: 'volume', label: 'Largest first' },
  { id: 'atoms', label: 'Most partner atoms first' },
  { id: 'number', label: 'Pocket number' }
];

async function loadCatalog(url) {
  // MODEL: Pocket records for every state the pockets were cast from (TERMINAL)
  const response = await fetch(url);
  if (!response.ok) throw new Error(`The pocket table did not load (${response.status}).`);
  const tables = await response.json();
  const entries = STATES.map(state => state.entry).filter(entry => Array.isArray(tables[entry]));
  entries.forEach(entry => rankWithinRing(tables[entry], entry));
  return { tables, entries, method: tables.method || null };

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

function listReached(catalog, entry, partner) {
  // MODEL: Every pocket whose voxels hold atoms of one partner, most atoms first (TERMINAL)
  return tableFor(catalog, entry).filter(row => partner in row.partners)
    .sort((a, b) => b.partners[partner] - a.partners[partner]);
}

function findPocket(catalog, key) {
  // MODEL: One record, by the address that names its state, ring, subunit and number (TERMINAL)
  return Object.values(catalog.tables).filter(Array.isArray).flat().find(row => row.key === key);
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

export { ORDERS, loadCatalog, tableFor, listPockets, countPockets, listReached, findPocket, findById, acrossStates };
