/* Lesson view: the frame every step shares.

   The step bar, headline and text; the stage (figure on the left, controls
   and readout on the right); the plate boxes; the sliders and choices; and
   the Back / Next row. The controller passes in what to show and what to
   call when the reader acts. These functions hold no lesson state. */

import { el } from '../../shared/view/dom.js';
import { drawTrajectory, drawHistogram } from './figures-view.js';

function renderStepBar(root, steps, current, visited, onGo) {
  const list = el('ol', { class: 'steps', 'aria-label': 'Lesson steps', style: `--n:${steps.length}` });
  steps.forEach((st, i) => {
    const b = el('button', {
      type: 'button', class: visited.has(i) ? 'visited' : '',
      'aria-label': `Step ${i + 1} of ${steps.length}: ${st.label}`, text: `${i + 1} ${st.label}`,
      onclick: () => onGo(i)
    });
    if (i === current) b.setAttribute('aria-current', 'step');
    list.appendChild(el('li', {}, [b]));
  });
  root.appendChild(list);
}

function richText(tag, s, attrs) {
  // A paragraph or list item whose *starred* words are set in italics,
  // for species names. Text is added as text, never as HTML.
  const node = el(tag, attrs);
  String(s).split(/\*([^*]+)\*/).forEach((part, i) => {
    if (!part) return;
    node.appendChild(i % 2 ? el('em', { text: part }) : document.createTextNode(part));
  });
  return node;
}

function renderHeading(root, step) {
  const h = el('h2', { class: 'step-title', text: step.headline, tabindex: '-1' });
  root.appendChild(h);
  const box = el('div', { class: 'step-text prose' });
  step.text.forEach(t => box.appendChild(richText('p', t)));
  if (step.derivation) box.appendChild(el('ol', { class: 'derivation' }, step.derivation.map(a => richText('li', a))));
  if (step.assumptions) {
    // A step with a list of assumptions sets the list in a right-hand
    // column beside the text, so the two balance on the page.
    const side = el('div', { class: 'assumptions-box prose' }, [
      richText('p', step.assumptionsLead, { class: 'assumptions-lead' }),
      el('ul', { class: 'assumptions' }, step.assumptions.map(a => richText('li', a)))]);
    root.appendChild(el('div', { class: 'step-head' }, [box, side]));
  } else root.appendChild(box);
  return h;
}

function renderStage(root) {
  // Figure on the left; controls, then the readout, on the right. The
  // controller redraws only the figure and readout when a control moves,
  // so a slider is never replaced while the reader is dragging it.
  const figure = el('div', { class: 'figure-col' });
  const controls = el('div', { class: 'controls' });
  const readout = el('div', { class: 'readout', 'aria-live': 'polite' });
  const side = el('div', { class: 'side' }, [controls, readout]);
  root.appendChild(el('div', { class: 'stage' }, [figure, side]));
  return { figure: figure, controls: controls, readout: readout };
}

function renderPlate(container, o) {
  // One plate: its label and model settings, its trajectory beside its
  // histogram, and an optional caption.
  // o: { label, settings, traj (or null), hist (drawHistogram options), caption }
  const box = el('div', { class: 'figure-box' });
  if (o.label) box.appendChild(el('p', { class: 'plate-label', text: o.label }));
  if (o.settings) box.appendChild(el('p', { class: 'plate-settings', text: o.settings }));
  const row = el('div', { class: 'plate-row' });
  const t = el('div'), h = el('div');
  if (o.traj) drawTrajectory(t, o.traj);
  else t.appendChild(el('p', { class: 'figure-caption', text: o.trajNote || '' }));
  drawHistogram(h, o.hist);
  row.appendChild(t); row.appendChild(h);
  box.appendChild(row);
  if (o.caption) box.appendChild(el('p', { class: 'figure-caption', text: o.caption }));
  container.appendChild(box);
  return box;
}

function renderLegend(container, items) {
  // items: [{ color, label }], [{ dash: true, label }] or [{ outline: true, label }]
  container.appendChild(el('div', { class: 'legend-row' }, items.map(it => {
    const style = it.dash ? 'border-top: 2px dashed currentColor; height: 0; width: 14px; vertical-align: 3px'
      : it.outline ? 'border: 2px solid #1b2638; background: none'
      : `background:${it.color}`;
    return el('span', {}, [el('i', { style: style }), it.label]);
  })));
}

function renderControls(container, controls, values, onChange) {
  // One row per visible control: a slider over the control's listed values
  // with the current value beside its label, or a row of choice buttons.
  // Controls with only a few settings use buttons, so every setting shows.
  container.innerHTML = '';
  controls.forEach(c => {
    if (c.when && !c.when(values)) return;
    // A control may open a named group, such as "Your candidate".
    if (c.section) container.appendChild(el('p', { class: 'control-section', text: c.section }));
    const id = 'ctl-' + c.id;
    if (c.options) {
      const row = el('div', { class: c.options.length > 3 ? 'choices compact' : 'choices', role: 'group', 'aria-label': c.label });
      c.options.forEach(opt => row.appendChild(el('button', {
        type: 'button', text: opt.label, 'aria-pressed': values[c.id] === opt.value ? 'true' : 'false',
        onclick: () => onChange(c.id, opt.value, true)
      })));
      container.appendChild(el('div', { class: 'control' }, [el('p', { class: 'control-label', text: c.label }), row]));
    } else {
      const idx = Math.max(0, c.values.indexOf(values[c.id]));
      const out = el('span', { class: 'control-value', text: c.format(values[c.id]) });
      const input = el('input', { type: 'range', id: id, min: 0, max: c.values.length - 1, step: 1, value: idx, 'aria-valuetext': c.format(values[c.id]) });
      input.addEventListener('input', () => {
        const v = c.values[+input.value];
        out.textContent = c.format(v); input.setAttribute('aria-valuetext', c.format(v));
        onChange(c.id, v, false);
      });
      container.appendChild(el('div', { class: 'control slider' }, [
        el('label', { for: id }, [el('span', { text: c.label }), out]), input]));
    }
  });
}

function renderTry(container, items) {
  if (!items || !items.length) return;
  container.appendChild(el('div', { class: 'try' }, [
    el('p', { class: 'control-label', text: 'Try this' }),
    el('ul', {}, items.map(t => el('li', { text: t })))]));
}

function renderReadout(container, paragraphs) {
  container.innerHTML = '';
  paragraphs.forEach(p => container.appendChild(el('p', { class: 'feedback', text: p })));
}

function renderNav(root, o) {
  // o: { first, last, onBack, onNext, onSkip, onOpen }
  const row = el('div', { class: 'nav-row' });
  if (!o.first) row.appendChild(el('button', { type: 'button', text: 'Back', onclick: o.onBack }));
  if (o.last) row.appendChild(el('button', { type: 'button', class: 'primary', text: 'Open the full model', onclick: o.onOpen }));
  else row.appendChild(el('button', { type: 'button', class: 'primary', text: 'Next', onclick: o.onNext }));
  row.appendChild(el('span', { class: 'spacer' }));
  if (!o.last) row.appendChild(el('button', { type: 'button', class: 'link', text: 'Skip to the full model', onclick: o.onSkip }));
  root.appendChild(row);
}

export { renderStepBar, renderHeading, renderStage, renderPlate, renderLegend, renderControls, renderTry, renderReadout, renderNav };
