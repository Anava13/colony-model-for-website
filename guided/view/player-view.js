/* Guided lesson view: the player, the "What you're looking at" buttons, and
   the notes beside them. These functions hold no lesson state. */

import { el } from '../../shared/view/dom.js';

function renderColumns(root) {
  // VIEW: the figure on the left, notes on the right; one column on a phone (TERMINAL)
  const figure = el('div', { class: 'figure-col' }), side = el('div', { class: 'side guided-side' });
  root.appendChild(el('div', { class: 'stage' }, [figure, side]));
  return { figure, side };
}

function renderPlayer(container, on) {
  // VIEW: the drawing, its line of text, and the play controls (TERMINAL)
  // on: { onPlay, onStep, onScrub, onWhole }
  const host = el('div', { class: 'drawing', role: 'img' });
  const line = el('p', { class: 'narration', 'aria-live': 'polite' });
  const play = el('button', { type: 'button', class: 'primary play', text: 'Play', onclick: on.onPlay });
  const back = el('button', { type: 'button', 'aria-label': 'Previous frame', text: '‹', onclick: () => on.onStep(-1) });
  const next = el('button', { type: 'button', 'aria-label': 'Next frame', text: '›', onclick: () => on.onStep(1) });
  const scrub = el('input', { type: 'range', min: 0, value: 0, step: 1, 'aria-label': 'Frame' });
  scrub.addEventListener('input', () => on.onScrub(+scrub.value));
  const whole = el('button', { type: 'button', class: 'link whole', onclick: on.onWhole });
  const bar = el('div', { class: 'player-row' }, [play, back, scrub, next]);
  container.appendChild(el('div', { class: 'figure-box' }, [host, line, bar, whole]));
  return { host, line, play, back, next, scrub, whole, bar };
}

function paintTransport(ui, s) {
  // VIEW: the controls match the frame on screen (TERMINAL)
  ui.bar.hidden = s.total < 2;
  ui.play.textContent = s.playing ? 'Pause' : s.at === s.total - 1 ? 'Replay' : 'Play';
  ui.back.disabled = s.at === 0;
  ui.next.disabled = s.at === s.total - 1;
  ui.scrub.max = s.total - 1;
  ui.scrub.value = s.at;
  ui.scrub.setAttribute('aria-valuetext', `Frame ${s.at + 1} of ${s.total}`);
  ui.whole.hidden = !s.zooms;
  ui.whole.textContent = s.whole ? 'Zoom back in' : 'Show the whole drawing';
}

function paintNarration(ui, text) {
  // VIEW: the line under the drawing, written only when it changes, so a
  // screen reader hears each line once (TERMINAL)
  if (ui.line.textContent !== text) ui.line.textContent = text;
  ui.host.setAttribute('aria-label', text);
}

function showPanel(host, key, panelMarkup) {
  // VIEW: the named panel on screen, added the first time it is needed (TERMINAL)
  let svg = host.querySelector(`svg[data-panel="${key}"]`);
  if (!svg) {
    const holder = document.createElement('div');
    holder.innerHTML = panelMarkup(key);
    svg = holder.querySelector('svg');
    svg.setAttribute('data-panel', key);
    host.appendChild(svg);
  }
  host.querySelectorAll('svg[data-panel]').forEach(s => s.classList.toggle('on', s === svg));
  return svg;
}

function spotlight(svg, sel) {
  // VIEW: fade every protein except the chosen one; null brings all back.
  // Returns false, and fades nothing, when the chosen one is not in this frame (TERMINAL)
  const units = svg.querySelectorAll('[id^="actor-"]:not([id*="camera"]), .rap1, .rpa, .cdc13, .prot');
  const HIDDEN = '.gone, .off, .pending:not(.shown)';
  const present = !!sel && [...svg.querySelectorAll(sel)].some(e => !e.closest(HIDDEN));
  units.forEach(u => {
    const chosen = !present || u.matches(sel) || u.closest(sel) || u.querySelector(sel);
    u.style.opacity = chosen || u.matches(HIDDEN) ? '' : '0.18';
  });
  return present;
}

function renderParts(container, parts, onPick) {
  // VIEW: one button per named part; pressing it again clears it.
  // Returns the line that says the chosen part is not on screen (TERMINAL)
  if (!parts) return null;
  const text = el('p', { class: 'part-text', 'aria-live': 'polite', text: 'Press a name to find it in the drawing.' });
  const missing = el('p', { class: 'part-missing', hidden: '', text: 'It is not in the drawing at this moment.' });
  const buttons = parts.map(part => el('button', { type: 'button', 'aria-pressed': 'false', text: part.label, onclick: (e) => {
    const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
    buttons.forEach(b => b.setAttribute('aria-pressed', 'false'));
    e.currentTarget.setAttribute('aria-pressed', String(on));
    text.textContent = on ? part.text : 'Press a name to find it in the drawing.';
    onPick(on ? part : null);
  } }));
  container.appendChild(el('div', { class: 'parts' }, [
    el('p', { class: 'control-label', text: 'What you’re looking at' }),
    el('div', { class: 'choices' }, buttons), text, missing]));
  return missing;
}

function renderNotes(container, notes) {
  // VIEW: short paragraphs beside the figure (TERMINAL)
  if (notes) container.appendChild(el('div', { class: 'readout' }, notes.map(t => el('p', { class: 'feedback', text: t }))));
}

function renderSources(container, sources) {
  // VIEW: the papers behind the step, closed until asked for (TERMINAL)
  if (!sources) return;
  container.appendChild(el('details', { class: 'reveal sources' }, [
    el('summary', { text: 'Papers behind this step' }),
    el('ul', {}, sources.map(s => el('li', {}, [el('a', { href: s.href, target: '_blank', rel: 'noopener', text: s.text })])))]));
}

export { renderColumns, renderPlayer, paintTransport, paintNarration, showPanel, spotlight, renderParts, renderNotes, renderSources };
