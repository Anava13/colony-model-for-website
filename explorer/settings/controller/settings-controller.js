/* Explorer settings controller: reads and writes the Run panel fields. */

import { clamp } from '../../../shared/model/format.js';
import { $ } from '../../../shared/view/dom.js';

/* ================= Universal parameters ================= */

function readUniversal() {
  return {
    n: clamp(Math.round(+$('#u-n').value || 1000), 10, 100000),
    v: clamp(Math.round(+$('#u-v').value || 40), 5, 200),
    det: clamp(+$('#u-det').value || 50, 0, 100000),
    seed: Math.max(0, Math.round(+$('#u-seed').value || 0)),
    control: $('#u-control').checked,
    sweeps: +$('#u-sweeps').value,
    methods: ['LogNormal', 'Gaussian'].filter(m => $('#m-' + m.toLowerCase()).checked)
  };
}
function writeUniversal(u) { $('#u-n').value = u.n; $('#u-v').value = u.v; $('#u-det').value = u.det; }

export { readUniversal, writeUniversal };
