/* Telomere lesson view: fetches a panel of the telomere model and paints one
   frame of it, with the model's own painting code from engine/engine.js. */

/* global TELOMERE_PANELS, ANIM, clearAnimationClasses, paintHalves, paintActors, paintDerived, frameAt, frameInterval */

const drawing = {
  width: 880,
  narrow: { y: 44, w: 340, h: 250 },
  wide: { y: 44, w: 700, h: 250 },

  panel: (key) => TELOMERE_PANELS[key],
  frameCount: (key) => (ANIM[key] ? ANIM[key].frames.length : 1),
  interval: (key) => (ANIM[key] ? frameInterval(key) : 1000),

  paint(svg, key, n) {
    // VIEW: the panel as the model draws it at frame n (TERMINAL)
    clearAnimationClasses(svg);
    if (ANIM[key]) {
      const frame = frameAt(key, n);
      paintHalves(svg, frame.halves);
      paintActors(svg, frame.actors);
    }
    paintDerived(svg);
  }
};

export { drawing };
