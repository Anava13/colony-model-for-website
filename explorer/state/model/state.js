/* Explorer state model: the one object that holds the builder tree, the
   current run, the selection, and the drag in progress. */

import { TRAJECTORY_PRESETS } from '../../presets/model/presets.js';

/* ================= State ================= */

const state = {
  tree: TRAJECTORY_PRESETS[0].tree(),
  presetId: 'flat_control',
  run: null,          // { grid, results, label }
  selected: [],       // [[o,n], ...] colony sets shown in detail
  workers: [],
  running: false,
  arrested: [],       // branches anchored on the arrested pool of the baseline
  sel: null,          // selected segment, branch, or ARRESTED
  drag: null          // live drag readout
};

export { state };
