/* Explorer controller: wires the full model's controls to their actions.
   startExplorer runs once, the first time the explorer is shown. */

import { buildPresetMenu, presetAction } from '../presets/controller/presets-controller.js';
import { runBuilder, stopRun, alertRun } from '../run/controller/run-controller.js';
import { readUniversal } from '../settings/controller/settings-controller.js';
import { allSegments } from '../builder/controller/builder-controller.js';
import { renderBuilder } from '../builder/view/builder-view.js';
import { renderResults } from '../results/view/results-view.js';
import { exportCSV, exportJSON } from '../results/controller/export-controller.js';
import { state } from '../state/model/state.js';
import { segDur, clampDurations } from '../trajectory/model/tree.js';
import { $ } from '../../shared/view/dom.js';

let started = false;

function startExplorer() {
  if (started) return;
  started = true;
  buildPresetMenu();
  $('#preset-go').addEventListener('click', presetAction);
  $('#run').addEventListener('click', runBuilder);
  $('#cancel').addEventListener('click', () => { stopRun(); alertRun('Run cancelled.'); });
  $('#u-v').addEventListener('change', onRoundsChanged);
  $('#print').addEventListener('click', () => window.print());
  $('#shared-axis').addEventListener('change', renderResults);
  $('#export-csv').addEventListener('click', exportCSV);
  $('#export-json').addEventListener('click', exportJSON);
  renderBuilder();

  function onRoundsChanged() {
    // Every leaf segment that ended on the old last round follows the new
    // total, so the trajectory keeps running to the end.
    const vNew = readUniversal().v, vOld = state.lastV || vNew;
    allSegments().forEach(s => {
      if (s._chain && !s._chain.branch && s._index === s._chain.segments.length - 1 && s._start + segDur(s) - 1 === vOld) s.dur = Math.max(1, vNew - s._start + 1);
    });
    clampDurations(state.tree, state.arrested, vNew);
    renderBuilder();
  }
}

export { startExplorer };
