/* Browser model: the pocket table, and the questions the page asks of it. */

const ORDERS = [
  { id: 'volume', label: 'Largest first' },
  { id: 'atoms', label: 'Most partner atoms first' },
  { id: 'number', label: 'Pocket number' }
];

async function loadCatalog(url) {
  // MODEL: One record per pocket, with its partner atoms added up and its rank by volume (TERMINAL)
  const response = await fetch(url);
  if (!response.ok) throw new Error(`The pocket table did not load (${response.status}).`);
  const rows = await response.json();
  const counts = {};
  [...rows].sort((a, b) => b.volume - a.volume).forEach(row => {
    counts[row.subunit] = (counts[row.subunit] || 0) + 1;
    row.rank = counts[row.subunit];
    row.atoms = Object.values(row.partners).reduce((sum, n) => sum + n, 0);
  });
  rows.forEach(row => { row.of = counts[row.subunit]; });
  return rows;
}

function listPockets(catalog, subunit, order, onlyPartners, shown = []) {
  // MODEL: One subunit's pockets in the chosen order, kept to the partners switched on (TERMINAL)
  const compare = {
    volume: (a, b) => b.volume - a.volume || a.pocket - b.pocket,
    atoms: (a, b) => b.atoms - a.atoms || b.volume - a.volume,
    number: (a, b) => a.pocket - b.pocket
  }[order];
  return catalog.filter(row => row.subunit === subunit && reaches(row, onlyPartners, shown)).sort(compare);
}

function reaches(row, onlyPartners, shown) {
  // MODEL: Whether a pocket passes the partner filter (TERMINAL)
  if (shown.length) return shown.some(name => name in row.partners);
  return !onlyPartners || row.atoms > 0;
}

function countPockets(catalog, onlyPartners, shown) {
  // MODEL: Pockets left on each subunit under the current filter (TERMINAL)
  const counts = {};
  catalog.forEach(row => {
    counts[row.subunit] = (counts[row.subunit] || 0) + (reaches(row, onlyPartners, shown) ? 1 : 0);
  });
  return counts;
}

function listReached(catalog, partner) {
  // MODEL: Every pocket whose voxels hold atoms of one partner, most atoms first (TERMINAL)
  return catalog.filter(row => partner in row.partners).sort((a, b) => b.partners[partner] - a.partners[partner]);
}

function findPocket(catalog, subunit, pocket) {
  // MODEL: One record (TERMINAL)
  return catalog.find(row => row.subunit === subunit && row.pocket === pocket);
}

export { ORDERS, loadCatalog, listPockets, countPockets, listReached, findPocket };
