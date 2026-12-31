/* Compare view: the choices, the two captions, the account of one group and the list. */

import { el } from '../../../../shared/view/dom.js';

function buildCompare(root, pairs, actions) {
  // VIEW: Build the elements once and return them (TERMINAL)
  const canvas = el('canvas', { role: 'img', tabindex: '0' });
  const message = el('p', { class: 'stage-message', text: 'Loading the comparison' });
  const scale = el('span', { class: 'scale-bar', text: '10 Å' });
  const names = [el('p', { class: 'panel-name' }), el('p', { class: 'panel-name' })];
  const pairButtons = pairs.map(pair => el('button', { type: 'button', onclick: () => actions.onPair(pair.id) },
    [el('strong', { text: pair.label }), el('span', { text: pair.entries.join(' and ') })]));
  const outcomes = el('div', { class: 'choices', role: 'group', 'aria-label': 'What became of the pocket' });
  const account = el('div', { class: 'compare-account', 'aria-live': 'polite' });
  const zoom = [['Close up', false], ['On the ring', true]].map(([text, onRing]) =>
    el('button', { type: 'button', text, onclick: () => actions.onZoom(onRing) }));
  const list = el('div', { class: 'compare-list', role: 'group', 'aria-label': 'Pockets with this outcome' });
  const noise = el('p', { class: 'figure-caption' });
  root.append(
    el('div', { class: 'compare-pairs', role: 'group', 'aria-label': 'Structures to compare' }, pairButtons),
    outcomes,
    el('div', { class: 'cast-stage' }, [
      el('div', { class: 'cast-view pocket-view' }, [canvas, scale, el('div', { class: 'panel-names' }, names), message]),
      el('div', { class: 'cast-side' }, [
        account,
        el('div', { class: 'choices compact', role: 'group', 'aria-label': 'Distance' }, zoom),
        el('p', { class: 'figure-caption', text: 'Drag either picture to turn both. Both are drawn at one scale.' }),
        list])]),
    noise);
  return { canvas, message, scale, names, pairButtons, outcomes, account, zoom, list, noise };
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
  page.names.forEach((name, side) => {
    const { lead, items } = captions[side];
    name.replaceChildren(el('span', { class: 'panel-lead', text: lead }), ...items.map(({ id, label, color }) => el('button', {
      type: 'button', class: `part-word${off.has(id) ? ' is-off' : ''}`, style: color ? `--mark:${color}` : null,
      'aria-pressed': String(!off.has(id)), title: `${off.has(id) ? 'Show' : 'Hide'} ${label}`,
      text: label, onclick: () => onToggle(id) })));
  });
}

function showAccount(page, pair, group, { lines, check }) {
  // VIEW: What happened to the group on show (TERMINAL)
  const volume = side => `${group.volumes[side].toLocaleString('en-US')} Å³`;
  const title = group.pockets.every(ids => ids.length) ? group.pockets.map(ids => ids.join(' + ')).join(' → ')
    : `${group.pockets.flat()[0]}, only in ${pair.entries[group.subject]}`;
  page.account.replaceChildren(
    el('h4', { text: title }),
    el('p', { class: 'fact-note', text: group.pockets.every(ids => ids.length)
      ? `${volume(0)} in ${pair.entries[0]}, ${volume(1)} in ${pair.entries[1]}`
      : `${volume(group.subject)} in ${pair.entries[group.subject]}` }),
    ...lines.map(text => el('p', { text })),
    ...(check ? [el('p', { class: 'compare-check', text: check })] : []));
  page.canvas.setAttribute('aria-label', `${pair.entries[0]} on the left and ${pair.entries[1]} on the right. ${lines[0]}`);
}

function showGroups(page, groups, chosen, onChoose) {
  // VIEW: One button per group, largest first (TERMINAL)
  page.list.replaceChildren(...groups.map((group, i) => el('button', {
    type: 'button', 'aria-pressed': String(i === chosen), onclick: () => onChoose(i),
    text: group.relation === 'kept' ? group.pockets[0][0] : group.pockets.every(ids => ids.length) ? group.pockets.map(ids => ids.join(' + ')).join(' → ') : group.pockets.flat().join('') })));
}

function markGroup(page, chosen) {
  // VIEW: Mark the chosen group in the list and keep it in sight (TERMINAL)
  [...page.list.children].forEach((button, i) => button.setAttribute('aria-pressed', String(i === chosen)));
  const button = page.list.children[chosen];
  if (!button) return;
  const top = button.offsetTop - page.list.offsetTop;
  if (top < page.list.scrollTop || top + button.offsetHeight > page.list.scrollTop + page.list.clientHeight) page.list.scrollTop = top - 8;
}

function showNoise(page, { same, activated }) {
  // VIEW: The count that says how far a single merge or split can be trusted (TERMINAL)
  page.noise.textContent = `The two inactive structures, 5BK4 and 7P5Z, differ by ${same} merges and splits, against ${activated} between 5BK4 and the active ring. A single merge or split is therefore not evidence that activation caused it. The active form is represented by one structure.`;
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

export { buildCompare, showPair, showNames, showAccount, showGroups, markGroup, showNoise, showZoom, showCompareMessage };
