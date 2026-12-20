/* Lesson view: the frame every step shares.

   The step bar, headline and text; the stage (figure on the left, question
   on the right); the plate boxes; the question buttons and their feedback;
   and the Back / Next row. The controller passes in what to show and what
   to call when the reader clicks. These functions hold no lesson state. */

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
  if (step.assumptions) box.appendChild(el('ul', { class: 'assumptions' }, step.assumptions.map(a => richText('li', a))));
  if (step.derivation) box.appendChild(el('ol', { class: 'derivation' }, step.derivation.map(a => richText('li', a))));
  root.appendChild(box);
  return h;
}

function renderStage(root, wide) {
  const figure = el('div', { class: 'figure-col' }), side = el('div', { class: 'side', 'aria-live': 'polite' });
  root.appendChild(el('div', { class: wide ? 'stage wide' : 'stage' }, [figure, side]));
  return { figure: figure, side: side };
}

function renderPlate(container, o) {
  // One plate: its label, its trajectory beside its histogram, a caption.
  // o: { label, settings, traj (or null to hide), hist (drawHistogram options), caption }
  // settings lists the model assumptions behind the plate.
  const box = el('div', { class: 'figure-box' });
  if (o.label) box.appendChild(el('p', { class: 'plate-label', text: o.label }));
  if (o.settings) box.appendChild(el('p', { class: 'plate-settings', text: o.settings }));
  const row = el('div', { class: 'plate-row' });
  const t = el('div'), h = el('div');
  if (o.traj) drawTrajectory(t, o.traj);
  else t.appendChild(el('p', { class: 'figure-caption', text: 'Model history hidden until you answer.' }));
  drawHistogram(h, o.hist);
  row.appendChild(t); row.appendChild(h);
  box.appendChild(row);
  if (o.caption) box.appendChild(el('p', { class: 'figure-caption', text: o.caption }));
  container.appendChild(box);
  return box;
}

function renderLegend(container, items) {
  // items: [{ color, label }] or [{ dash: true, label }]
  container.appendChild(el('div', { class: 'legend-row' }, items.map(it =>
    el('span', {}, [el('i', { style: it.dash ? 'border-top: 2px dashed currentColor; height: 0; width: 14px; vertical-align: 3px' : `background:${it.color}` }), it.label]))));
}

function renderQuestion(container, ask, choices, chosen, onPick) {
  // choices: array of strings. chosen: index or null.
  const part = el('div', { class: 'part' });
  part.appendChild(el('p', { class: 'ask', text: ask }));
  const row = el('div', { class: 'choices', role: 'group', 'aria-label': ask });
  choices.forEach((c, i) => {
    const b = el('button', { type: 'button', text: c, 'aria-pressed': chosen === i ? 'true' : 'false', onclick: () => onPick(i) });
    row.appendChild(b);
  });
  part.appendChild(row);
  container.appendChild(part);
  return part;
}

function renderFeedback(container, correct, body) {
  // A verdict word, then the explanation. correct: true, false, or null for
  // text that follows no question.
  const p = el('p', { class: 'feedback' });
  if (correct !== null) p.appendChild(el('strong', { text: correct ? 'Right. ' : 'Not quite. ' }));
  p.appendChild(document.createTextNode(body));
  container.appendChild(p);
  return p;
}

function renderSlider(container, o) {
  // o: { id, label, values, index, format, onChange }
  const id = o.id;
  const input = el('input', { type: 'range', id: id, min: 0, max: o.values.length - 1, step: 1, value: o.index,
                              'aria-valuetext': o.format(o.values[o.index]) });
  input.addEventListener('input', () => o.onChange(+input.value));
  const box = el('div', { class: 'slider' }, [
    el('label', { for: id, text: o.label }), input,
    el('div', { class: 'ticks' }, o.values.map(v => el('span', { text: o.format(v) })))]);
  container.appendChild(box);
  return input;
}

function renderNav(root, o) {
  // o: { first, last, complete, onBack, onNext, onSkip, onOpen }
  const row = el('div', { class: 'nav-row' });
  if (!o.first) row.appendChild(el('button', { type: 'button', text: 'Back', onclick: o.onBack }));
  if (o.last) row.appendChild(el('button', { type: 'button', class: 'primary', text: 'Open the full model', onclick: o.onOpen }));
  else row.appendChild(el('button', { type: 'button', class: o.complete ? 'primary' : '', text: 'Next', onclick: o.onNext }));
  row.appendChild(el('span', { class: 'spacer' }));
  if (!o.last) row.appendChild(el('button', { type: 'button', class: 'link', text: 'Skip to the full model', onclick: o.onSkip }));
  root.appendChild(row);
}

export { renderStepBar, renderHeading, renderStage, renderPlate, renderLegend, renderQuestion, renderFeedback, renderSlider, renderNav };
