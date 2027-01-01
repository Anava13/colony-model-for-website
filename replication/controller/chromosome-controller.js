/* Replication lesson: the chromosome step. Its figure and its side column are
   drawn from the same simulated run. */

import { renderControls } from '../../lesson/view/frame-view.js';
import { CELLS, RUNS, simulateRun, countStarts } from '../model/cells.js';
import { buildFrame, drawRun, drawEmpty, revealRun, writeSummary, drawCounts } from '../view/chromosome-view.js';

function buildChromosomeFigure(figure, side) {
  // CONTROLLER: the cell buttons, the run, and the counts beside it
  const state = { cell: CELLS[0], seed: 1 };
  const ui = buildFrame(figure, side, { onRun: newRun });
  chooseCell(CELLS[0].value);
  watchWidth();

  function chooseCell(value) {
    // SUB-CONTROLLER: switch cell, then show a run and the counts for it
    state.cell = CELLS.find(c => c.value === value);
    renderControls(ui.choose, [{ id: 'cell', label: 'Cell', options: CELLS }], { cell: value }, (id, v) => chooseCell(v));
    drawCounts(ui, countStarts(state.cell), RUNS);
    showRun(true);
  }
  function newRun() {
    // SUB-CONTROLLER: draw the same cell again with new random numbers
    state.seed += 1;
    showRun(true);
  }
  function showRun(play) {
    // SUB-CONTROLLER: simulate and draw the current run
    const run = simulateRun(state.cell, state.seed);
    if (run.viable) drawRun(ui, run); else drawEmpty(ui);
    writeSummary(ui, state.cell, run);
    if (play && run.viable) revealRun(ui);
  }
  function watchWidth() {
    // SUB-CONTROLLER: redraw at the new size when the figure changes width
    let width = ui.plot.clientWidth;
    new ResizeObserver(() => {
      if (ui.plot.clientWidth === width || !ui.plot.isConnected) return;
      width = ui.plot.clientWidth; showRun(false);
    }).observe(ui.plot);
  }
}

export { buildChromosomeFigure };
