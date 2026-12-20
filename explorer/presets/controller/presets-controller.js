/* Explorer presets controller: the preset menu and its Load or Run button. */

import { buildGridScenario } from '../../../engine/index.js';
import { renderBuilder } from '../../builder/view/builder-view.js';
import { TRAJECTORY_PRESETS, GRID_PRESETS } from '../model/presets.js';
import { startRun } from '../../run/controller/run-controller.js';
import { writeUniversal } from '../../settings/controller/settings-controller.js';
import { state } from '../../state/model/state.js';
import { $, el } from '../../../shared/view/dom.js';
import { scrollToElement } from '../../../shared/view/scroll.js';

/* ================= Presets panel ================= */

function buildPresetMenu() {
  const sel = $('#preset');
  const g1 = el('optgroup', { label: 'Trajectory presets (load into the builder)' });
  TRAJECTORY_PRESETS.forEach(p => g1.appendChild(el('option', { value: 't:' + p.id, text: p.title })));
  const g2 = el('optgroup', { label: 'Grid presets (run a parameter sweep)' });
  GRID_PRESETS.forEach(p => g2.appendChild(el('option', { value: 'g:' + p.id, text: p.title })));
  sel.appendChild(g1); sel.appendChild(g2);
  sel.addEventListener('change', showPresetInfo);
  showPresetInfo();
}
function selectedPreset() {
  const v = $('#preset').value, kind = v[0], id = v.slice(2);
  return kind === 't' ? { kind: 'trajectory', p: TRAJECTORY_PRESETS.find(x => x.id === id) } : { kind: 'grid', p: GRID_PRESETS.find(x => x.id === id) };
}
function showPresetInfo() {
  const s = selectedPreset();
  $('#preset-desc').textContent = s.p.desc;
  $('#preset-go').textContent = s.kind === 'trajectory' ? 'Load into builder' : 'Run grid preset';
}
function presetAction() {
  const s = selectedPreset();
  if (s.kind === 'trajectory') {
    state.tree = s.p.tree(); state.arrested = []; state.sel = null; state.presetId = s.p.id; writeUniversal(s.p.u); renderBuilder();
    scrollToElement($('#builder'));
  } else {
    const grid = buildGridScenario(s.p.id);
    startRun(grid, s.p.title, s.p.id);
  }
}

export { buildPresetMenu, selectedPreset, showPresetInfo, presetAction };
