/* Telomere lesson view: fetches a panel of the telomere model and paints one
   frame of it, with the model's own painting code from engine/engine.js. */

/* global TELOMERE_PANELS, ANIM, clearAnimationClasses, paintHalves, paintActors, paintDerived, frameAt, frameInterval */

import { labels } from '../model/labels.js';
import { placeLabels } from '../../guided/view/label-view.js';

// The drawings about the cap carry a name and a readout above the DNA. A phone
// shows them on two lines of their own, held in place while the window moves.
const CAPPED = ['step09', 'offA', 'offC', 'offD', 'offE'];
const cap = { wide: { y: 0, w: 888, h: 290 }, narrow: { y: -24, w: 340, h: 290 } };

const drawing = {
  width: 880,
  wide: { y: 0, w: 880, h: 290 },
  narrow: { y: 18, w: 340, h: 265 },
  shapes: Object.fromEntries(CAPPED.map(key => [key, cap])),
  pins: [
    { sel: '.capbar', x: 576, to: 27, dy: -4 },
    { sel: '.allelelab', x: 12, to: 8, dy: -32 },
    { sel: '.condlab', x: 375, to: 332, dy: -33 }
  ],

  panel: (key) => TELOMERE_PANELS[key],
  frameCount: (key) => (ANIM[key] ? ANIM[key].frames.length : 1),
  interval: (key) => (ANIM[key] ? frameInterval(key) : 1000),

  paint(svg, key, n) {
    // VIEW: the panel as the model draws it at frame n, labels clear of the parts (TERMINAL)
    svg.toggleAttribute('data-capped', CAPPED.includes(key));
    clearAnimationClasses(svg);
    if (ANIM[key]) {
      const frame = frameAt(key, n);
      paintHalves(svg, frame.halves);
      paintActors(svg, frame.actors);
    }
    paintDerived(svg);
    placeLabels(svg, labels[key], n);
  }
};

export { drawing };
