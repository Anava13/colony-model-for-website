/* Compare view: the lesson steps, the choices, the captions, the account of one group and the list. */

import { el } from '../../../../shared/view/dom.js';

function buildCompare(root, lesson, pairs, actions) {
  // VIEW: Build the elements once and return them (TERMINAL)
  const canvas = el('canvas', { role: 'img', tabindex: '0' });
  const message = el('p', { class: 'stage-message', text: 'Loading the comparison' });
  const scale = el('span', { class: 'scale-bar', text: '10 Å' });
  const names = el('div', { class: 'panel-names' });
  const steps = lesson.map((step, i) => el('button', { type: 'button', text: `${i + 1} ${step.label}`, onclick: () => actions.onStep(i) }));
  const guide = el('div', { class: 'compare-guide', 'aria-live': 'polite' });
  const next = el('button', { type: 'button', class: 'primary', text: 'Next', onclick: actions.onNext });
  const back = el('button', { type: 'button', text: 'Back', onclick: actions.onBack });
  const turns = el('div', { class: 'cast-controls' }, [back, next]);
  const pairButtons = pairs.map(pair => el('button', { type: 'button', onclick: () => actions.onPair(pair.id) },
    [el('strong', { text: pair.label }), el('span', { text: pair.entries.length === 3 ? pair.entries.join(', ') : pair.entries.join(' and ') })]));
  const outcomes = el('div', { class: 'choices', role: 'group', 'aria-label': 'What became of the pocket' });
  const account = el('div', { class: 'compare-account', 'aria-live': 'polite' });
  const zoom = [['Close up', false], ['On the ring', true]].map(([text, onRing]) =>
    el('button', { type: 'button', text, onclick: () => actions.onZoom(onRing) }));
  const list = el('div', { class: 'compare-list', role: 'group', 'aria-label': 'Pockets with this outcome' });
  const noise = el('p', { class: 'figure-caption' });
  const choosers = el('div', { class: 'compare-choosers' }, [
    el('div', { class: 'compare-pairs', role: 'group', 'aria-label': 'Structures to compare' }, pairButtons), outcomes]);
  root.append(
    el('ol', { class: 'steps', 'aria-label': 'Guide', style: `--n:${lesson.length}` }, steps.map(button => el('li', {}, [button]))),
    choosers,
    el('div', { class: 'cast-stage' }, [
      el('div', { class: 'cast-view pocket-view' }, [canvas, scale, names, message]),
      el('div', { class: 'cast-side' }, [
        guide, account,
        el('div', { class: 'choices compact', role: 'group', 'aria-label': 'Distance' }, zoom),
        el('p', { class: 'figure-caption', text: 'Drag a picture to turn them all. They are drawn at one scale.' }),
        list, turns])]),
    noise);
  return { root, canvas, message, scale, names, steps, guide, next, back, choosers, pairButtons, outcomes, account, zoom, list, noise };
}

function showLesson(page, step, text, index, last) {
  // VIEW: One guided step, or the free choices once the guide is done (TERMINAL)
  const free = index === last;
  page.steps.forEach((button, i) => {
    if (i === index) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  });
  page.guide.replaceChildren(el('h4', { text: step.title }), el('p', { text }));
  page.guide.hidden = free;
  [page.choosers, page.account, page.list, page.noise].forEach(part => { part.hidden = !free; });
  page.back.disabled = index === 0;
  page.next.hidden = free;
}

function showPair(page, pairs, chosen, counts, outcome, onOutcome) {
  // VIEW: Which structures are compared, and how many groups have each outcome (TERMINAL)
  page.pairButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(pairs[i].id === chosen.id)));
  page.outcomes.replaceChildren(...counts.map(({ id, name, count }) => el('button', {
    type: 'button', text: `${name} (${count})`, disabled: count ? null : 'disabled',
    'aria-pressed': String(id === outcome), onclick: () => onOutcome(id) })));
}

function showNames(page, captions, off, onToggle) {
  // VIEW: Each panel's structure, and every element drawn in it as a switch in its own color (TERMINAL)
  page.names.style.gridTemplateColumns = `repeat(${captions.length}, 1fr)`;
  page.names.parentElement.dataset.panels = captions.length;
  page.names.replaceChildren(...captions.map(({ lead, items }) => el('p', { class: 'panel-name' }, [
    el('span', { class: 'panel-lead', text: lead }), ...items.map(({ id, label, color }) => el('button', {
      type: 'button', class: `part-word${off.has(id) ? ' is-off' : ''}`, style: color ? `--mark:${color}` : null,
      'aria-pressed': String(!off.has(id)), title: `${off.has(id) ? 'Show' : 'Hide'} ${label}`,
      text: label, onclick: () => onToggle(id) }))])));
}

function showAccount(page, pair, group, { lines, check }) {
  // VIEW: What happened to the group on show (TERMINAL)
  const volume = side => `${group.volumes[side].toLocaleString('en-US')} Å³`;
  const lone = group.pockets.filter(ids => ids.length).length === 1 || (group.relation === 'no counterpart');
  const held = pair.entries.map((entry, side) => side).filter(side => group.pockets[side].length);
  const title = pair.entries.length === 3 ? [...new Set(group.subject !== undefined ? group.pockets[group.subject] : group.pockets.flat())].join(' + ')
    : lone ? `${group.pockets.flat()[0]}, only in ${pair.entries[group.subject]}` : group.pockets.map(ids => ids.join(' + ')).join(' → ');
  page.account.replaceChildren(
    el('h4', { text: title }),
    el('p', { class: 'fact-note', text: held.map(side => `${volume(side)} in ${pair.entries[side]}`).join(', ') }),
    ...lines.map(text => el('p', { text })),
    ...(check ? [el('p', { class: 'compare-check', text: check })] : []));
  page.canvas.setAttribute('aria-label', `From left to right, ${pair.entries.join(', ')}. ${lines[0]}`);
}

function showGroups(page, groups, chosen, onChoose) {
  // VIEW: One button per group, largest first (TERMINAL)
  page.list.replaceChildren(...groups.map((group, i) => el('button', {
    type: 'button', 'aria-pressed': String(i === chosen), onclick: () => onChoose(i),
    text: group.outcome ? [...new Set(group.subject !== undefined ? group.pockets[group.subject] : group.pockets.flat())].join(' + ')
      : group.relation === 'kept' ? group.pockets[0][0] : group.pockets.every(ids => ids.length) ? group.pockets.map(ids => ids.join(' + ')).join(' → ') : group.pockets.flat().join('') })));
}

function markGroup(page, chosen) {
  // VIEW: Mark the chosen group in the list and keep it in sight (TERMINAL)
  [...page.list.children].forEach((button, i) => button.setAttribute('aria-pressed', String(i === chosen)));
  const button = page.list.children[chosen];
  if (!button) return;
  const top = button.offsetTop - page.list.offsetTop;
  if (top < page.list.scrollTop || top + button.offsetHeight > page.list.scrollTop + page.list.clientHeight) page.list.scrollTop = top - 8;
}

function showNoise(page, { same, activated, apart }, together) {
  // VIEW: The counts that say how far a single merge or split can be trusted (TERMINAL)
  page.noise.textContent = together
    ? `The active ring stands apart in ${apart[2]} places, 5BK4 in ${apart[0]} and 7P5Z in ${apart[1]}. If none of the three were special, each would stand apart in about ${Math.round((apart[0] + apart[1] + apart[2]) / 3)}, so the active ring's lead is small enough to be chance. The active form is represented by one structure.`
    : `The two inactive structures, 5BK4 and 7P5Z, differ by ${same} merges and splits, compared with ${activated} between 5BK4 and the active ring. A single merge or split is therefore not evidence that activation caused it. The active form is represented by one structure.`;
}

function showZoom(page, onRing, pixels) {
  // VIEW: The distance buttons, and the 10 Angstrom bar where the scale is flat (TERMINAL)
  page.zoom.forEach((button, i) => button.setAttribute('aria-pressed', String(Boolean(i) === onRing)));
  page.scale.hidden = onRing;
  page.scale.style.width = `${pixels}px`;
}

function showCompareMessage(page, text) {
  // VIEW: Text over the pictures; an empty string hides it (TERMINAL)
  page.message.textContent = text;
  page.message.hidden = text === '';
}

export { buildCompare, showLesson, showPair, showNames, showAccount, showGroups, markGroup, showNoise, showZoom, showCompareMessage };
