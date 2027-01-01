/* Replication lesson model: the cells the chromosome step can simulate, and
   counts over many runs. The simulation itself is CHROM_RULE in engine/rule.js,
   the one the full model uses. */

/* global CHROM_RULE */

const CELLS = [
  { value: 'wt', label: 'Normal cell', key: 'wt', bob1: false,
    note: 'DDK reaches the origins beside the centromere first, then the ones on the arms. The origins near the chromosome ends are last, because Rif1 removes the marks DDK makes there. R3 is copied by a passing fork before it gets its turn.' },
  { value: 'low', label: 'Less DDK', key: 'dbf4-1', bob1: false,
    note: 'With less DDK, marks build up more slowly. Both late origins are overtaken by passing forks, and the chromosome takes longer to copy.' },
  { value: 'rif1', label: 'No Rif1', key: 'rif1', bob1: false,
    note: 'With no Rif1 to remove marks, the late origins are ready much earlier. All six start, and copying finishes sooner.' },
  { value: 'none', label: 'No DDK', key: 'dbf4', bob1: false,
    note: 'No brake is released, so no origin can start and the chromosome is not copied. The cell cannot live like this.' },
  { value: 'bypass', label: 'No DDK, brake bypassed', key: 'dbf4', bob1: true,
    note: 'A mutation in Mcm5, mcm5-bob1, lets the motors start with no DDK. These cells live, but nothing tells them which origin goes first. Press New run a few times: the pattern changes every time.' }
];

const RUNS = 200;

function simulateRun(cell, seed) {
  // MODEL: one run for one cell (TERMINAL)
  return CHROM_RULE.simulate(cell.key, cell.bob1, seed, {});
}

function countStarts(cell) {
  // MODEL: how many of RUNS runs each origin started in, or null when none can (TERMINAL)
  const counts = {};
  for (let seed = 1; seed <= RUNS; seed++) {
    const run = CHROM_RULE.simulate(cell.key, cell.bob1, seed, {});
    if (!run.viable) return null;
    for (const [name, o] of Object.entries(run.origins)) counts[name] = (counts[name] || 0) + (o.fate === 'fired' ? 1 : 0);
  }
  return counts;
}

export { CELLS, RUNS, simulateRun, countStarts };
