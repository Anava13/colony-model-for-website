/* Replication lesson view: fetches a panel of the replication model and paints
   one frame of it, with the model's own painting code from engine/engine.js. */

/* global REPLICATION_PANELS, ANIM, matchTransitions, clearPanel, applyFrame, paintDerived, frameCount */

const drawing = {
  width: 880,
  narrow: { y: 10, w: 340, h: 246 },
  wide: { y: 10, w: 620, h: 246 },

  panel: (key) => REPLICATION_PANELS[key],
  frameCount: (key) => frameCount(key),
  interval: (key) => Math.round(1000 / (ANIM[key].fps || 1.3)),

  paint(svg, key, n) {
    // VIEW: the panel as the model draws it at frame n (TERMINAL)
    matchTransitions(key, svg);
    clearPanel(key, svg);
    applyFrame(key, n, svg);
    paintDerived(key, svg);
  }
};

export { drawing };
