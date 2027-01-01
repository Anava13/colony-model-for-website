/* Full model view, upright phones: the replication drawings' "Origin state"
   plate as a row under the drawing, so it never leaves the screen. */

function addReadout(stage) {
  // VIEW: an empty row under the drawing (TERMINAL)
  const row = document.createElement('dl');
  row.className = 'origin-state';
  row.setAttribute('aria-label', 'Origin state');
  stage.after(row);
  return row;
}

function paintReadout(row, svg) {
  // VIEW: one box for each line of the plate, in the plate's own colors (TERMINAL)
  const slots = svg ? [...svg.querySelectorAll('.capbar .capslot')].filter(s => s.querySelector('.capname') && s.getClientRects().length) : [];
  row.hidden = !slots.length;
  row.replaceChildren(...slots.map(slot => {
    const box = document.createElement('div'), name = document.createElement('dt'), state = document.createElement('dd');
    const pill = getComputedStyle(slot.querySelector('.cappill')), word = slot.querySelector('.capword');
    name.textContent = slot.querySelector('.capname').textContent;
    state.textContent = word.textContent;
    Object.assign(state.style, { background: pill.fill, borderColor: pill.stroke, borderStyle: pill.strokeDasharray === 'none' ? 'solid' : 'dashed', color: getComputedStyle(word).fill });
    box.append(name, state);
    return box;
  }));
}

export { addReadout, paintReadout };
