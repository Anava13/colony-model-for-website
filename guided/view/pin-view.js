/* Guided lesson view: labels that hold their place while the window moves.
   moveWindow in camera-view.js moves them with it. */

function unpin(svg, pins) {
  // VIEW: pinned labels return to their own places (TERMINAL)
  for (const p of pins) svg.querySelectorAll(p.sel).forEach(e => e.removeAttribute('transform'));
}

export { unpin };
