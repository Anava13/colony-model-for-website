/* Lesson model: one founder's family tree over its first rounds (step 1).

   colony-growth.js grows the rest of the colony from this tree's last row.

   Each round, every dividing cell tries once to divide. A success puts two
   dividing cells in the next row. A failure puts one stopped cell in the
   next row; a stopped cell never divides again. Each cell remembers the
   span of the row it inherited, so the view can place it under its parent. */

function growTree(rounds, phi, random) {
  random = random || Math.random;
  const rows = [[{ x0: 0, x1: 1, mid: 0.5, dividing: true, parent: null }]];
  for (let r = 1; r <= rounds; r++) {
    const row = [];
    rows[r - 1].forEach(c => {
      if (!c.dividing) return;
      if (random() < phi) {
        const half = (c.x0 + c.x1) / 2;
        row.push({ x0: c.x0, x1: half, mid: (c.x0 + half) / 2, dividing: true, parent: c });
        row.push({ x0: half, x1: c.x1, mid: (half + c.x1) / 2, dividing: true, parent: c });
      } else {
        row.push({ x0: c.x0, x1: c.x1, mid: c.mid, dividing: false, parent: c });
      }
    });
    rows.push(row);
  }
  const last = rows[rows.length - 1];
  const dividing = last.filter(c => c.dividing).length;
  const stopped = rows.slice(1).reduce((a, row) => a + row.filter(c => !c.dividing).length, 0);
  return { rows: rows, dividing: dividing, stopped: stopped };
}

export { growTree };
