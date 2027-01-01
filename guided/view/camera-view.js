/* Guided lesson view: the zoomed window onto a drawing.

   The drawings are 880 units wide, which is too wide to read on a phone when
   it is shrunk to fit. The window shows part of one at a readable size and
   glides as the action moves. */

const GLIDE_MS = 500;

function moveWindow(svg, to, jump, pins = []) {
  // VIEW: glide the drawing's viewBox to the new window, or jump there. Pinned
  // labels keep their place in the window as it moves (TERMINAL)
  cancelAnimationFrame(+svg.dataset.glide || 0);
  const now = svg.viewBox.baseVal, from = { x: now.x, y: now.y, w: now.width, h: now.height };
  const set = (k) => {
    svg.setAttribute('viewBox', ['x', 'y', 'w', 'h'].map(d => (from[d] + (to[d] - from[d]) * k).toFixed(1)).join(' '));
    for (const p of pins) svg.querySelectorAll(p.sel).forEach(e => e.setAttribute('transform', `translate(${(now.x + p.to - p.x).toFixed(1)} ${p.dy})`));
  };
  svg.classList.toggle('pinned', pins.length > 0);
  const reshaped = Math.abs(from.w / from.h - to.w / to.h) > 0.01;   // gliding would change the page's height
  if (jump || reshaped || matchMedia('(prefers-reduced-motion: reduce)').matches) { set(1); return; }
  const start = performance.now();
  const tick = (t) => {
    const k = Math.min(1, Math.max(0, (t - start) / GLIDE_MS));
    set(k * (2 - k));
    if (k < 1) svg.dataset.glide = requestAnimationFrame(tick);
  };
  svg.dataset.glide = requestAnimationFrame(tick);
}

function partCenter(svg, sel) {
  // MODEL: where a part sits across the drawing, in drawing units. It reads the
  // positions the frame sets, not the ones on screen, because a part may still
  // be gliding to its place (TERMINAL)
  const part = svg.querySelector(sel), box = part.getBBox();
  let x = box.x + box.width / 2;
  for (let n = part; n && n !== svg; n = n.parentNode) {
    const m = /translate\(\s*(-?[\d.]+)/.exec(n.getAttribute('transform') || '');
    if (m) x += +m[1];
  }
  return x;
}

export { moveWindow, partCenter };
