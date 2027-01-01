/* Full model view, upright phones: the whole drawing in small, below the
   enlarged part, with a frame around the part that is enlarged. */

const SVG = 'http://www.w3.org/2000/svg';

function addOverview(stage) {
  // VIEW: an empty overview under the drawing, with a line on how to use it (TERMINAL)
  const box = document.createElement('div'), svg = document.createElementNS(SVG, 'svg'), frame = document.createElementNS(SVG, 'rect');
  const hint = document.createElement('p');
  box.className = 'overview';
  svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'The whole drawing, with the enlarged part framed');
  frame.setAttribute('class', 'overview-frame');
  hint.className = 'overview-hint'; hint.textContent = 'Tap to enlarge a part, or turn the phone sideways.';
  svg.append(frame); box.append(svg); stage.after(box); box.after(hint);
  return { stage, svg, frame };
}

function fitOverview(overview, shape) {
  // VIEW: tell the style sheet how tall the enlarged part is for its width, so
  // that the overview takes the height that is left (TERMINAL)
  overview.svg.parentNode.style.setProperty('--tall', (shape.near.h / shape.near.w).toFixed(3));
}

function paintOverview(overview, source, whole, pins) {
  // VIEW: copy the drawing as its frame leaves it. Names are dropped so that the
  // model's code never finds the copy, and pinned labels return to their own
  // places (TERMINAL)
  const copy = source.cloneNode(true);
  copy.querySelectorAll('defs').forEach(d => d.remove());
  pins.forEach(p => copy.querySelectorAll(p.sel).forEach(e => e.removeAttribute('transform')));
  copy.querySelectorAll('[id]').forEach(e => { e.dataset.part = e.id; e.removeAttribute('id'); });
  overview.svg.setAttribute('class', source.getAttribute('class'));
  overview.svg.setAttribute('style', source.getAttribute('style') || '');
  overview.svg.setAttribute('viewBox', [whole.x, whole.y, whole.w, whole.h].join(' '));
  overview.svg.replaceChildren(...copy.childNodes, overview.frame);
}

function frameOverview(overview, part) {
  // VIEW: frame the enlarged part (TERMINAL)
  const at = { x: part.x + 2, y: part.y + 2, width: part.w - 4, height: part.h - 4, rx: 6 };
  Object.entries(at).forEach(([name, value]) => overview.frame.setAttribute(name, value));
}

function onSlide(overview, findDrawing, move) {
  // VIEW: report the left edge that a finger asks for, in drawing units. Up and
  // down still scrolls the page (TERMINAL)
  const unit = (svg) => svg.getScreenCTM().a;
  let start = null;
  const center = (e) => {
    const svg = findDrawing();
    move(svg, (e.clientX - overview.svg.getScreenCTM().e) / unit(overview.svg) - svg.viewBox.baseVal.width / 2);
  };
  overview.svg.addEventListener('pointerdown', (e) => { overview.svg.setPointerCapture(e.pointerId); center(e); });
  overview.svg.addEventListener('pointermove', (e) => { if (e.buttons) center(e); });
  overview.stage.addEventListener('pointerdown', (e) => {
    const svg = findDrawing();
    start = svg && { svg, at: e.clientX, x: svg.viewBox.baseVal.x, unit: unit(svg) };
  });
  overview.stage.addEventListener('pointermove', (e) => {
    if (start && e.buttons && Math.abs(e.clientX - start.at) > 6) move(start.svg, start.x - (e.clientX - start.at) / start.unit);
  });
  ['pointerup', 'pointercancel'].forEach(type => window.addEventListener(type, () => { start = null; }));
}

export { addOverview, fitOverview, paintOverview, frameOverview, onSlide };
