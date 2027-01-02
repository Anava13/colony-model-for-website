/* Replication lesson view: fetches a panel of the replication model and paints
   one frame of it, with the model's own painting code from engine/engine.js.
   The whole-chromosome panels come from the defense lecture (engine/chromosome.js). */

/* global REPLICATION_PANELS, CHROMOSOME_PANELS, CHROMOSOME_TABLE, ANIM, matchTransitions, clearPanel, applyFrame, paintDerived, frameCount */

import { labels } from '../model/labels.js';
import { placeLabels } from '../../guided/view/label-view.js';

ANIM.chrLIVE = CHROMOSOME_TABLE;
ANIM.pools = { fps: 1, label: 'The three pools', frames: [{}, {}, {}] };   // one frame for each pool

const drawing = {
  width: 880,
  wide: { y: 0, w: 880, h: 274 },
  narrow: { y: 0, w: 384, h: 274 },
  shapes: { step11: { wide: { y: 0, w: 560, h: 274 }, narrow: { y: 0, w: 384, h: 274 } } },   // follows one fork

  panel: (key) => REPLICATION_PANELS[key] || CHROMOSOME_PANELS[key],
  frameCount: (key) => Math.max(1, frameCount(key)),   // a still panel is one frame
  interval: (key) => Math.round(1000 / ((ANIM[key] || {}).fps || 1.3)),

  paint(svg, key, n, clip = {}) {
    // VIEW: the panel as the model draws it at frame n, with the clip's
    // features shown, its names emphasized and its labels clear of the parts (TERMINAL)
    matchTransitions(key, svg);
    clearPanel(key, svg);
    applyFrame(key, n, svg);
    paintDerived(key, svg);
    placeLabels(svg, labels[key], n);
    if (clip.show) svg.setAttribute('data-show', clip.show.join(' '));
    const marked = (clip.mark || []).filter(m => m[0] <= n).pop();
    svg.querySelectorAll('.chrstate').forEach(t => t.classList.toggle('marked', !!marked && marked[1].includes(t.textContent)));
    svg.querySelectorAll('.chrtray').forEach((tray, k) => tray.classList.toggle('marked', key === 'pools' && k === n));
  }
};

export { drawing };
