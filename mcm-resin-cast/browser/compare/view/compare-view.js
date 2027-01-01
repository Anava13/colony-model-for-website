/* Compare view: the lesson steps, the choices, the captions, the account of one group and the list. */

import { el } from '../../../../shared/view/dom.js';
import { headOf, nameOf, titleOf } from '../../model/palette.js';
import { ORIGIN_STEPS } from '../../model/origin-steps.js';

function buildCompare(root, lesson, pairs, actions) {
  // VIEW: Build the elements once and return them (TERMINAL)
  const canvas = el('canvas', { role: 'img', tabindex: '0' });
  const message = el('p', { class: 'stage-message', text: 'Loading the comparison' });
  const scale = el('span', { class: 'scale-bar', text: '10 Å' });
  const reset = el('button', { type: 'button', class: 'view-reset', text: 'Reset zoom', hidden: '', onclick: actions.onReset });
  const hint = matchMedia('(pointer: coarse)').matches ? 'Drag to turn, pinch to zoom' : 'Drag to turn all';
  const names = el('div', { class: 'panel-names' });
  const heads = el('div', { class: 'compare-heads' });
  const steps = lesson.slice(0, -1).map((step, i) => el('button', { type: 'button', onclick: () => actions.onStep(i) }, [el('span', { text: String(i + 1) }), ' ', el('span', { class: 'step-name', text: step.label })]));
  const guide = el('div', { class: 'compare-guide', 'aria-live': 'polite' });
  const next = el('button', { type: 'button', class: 'primary', text: 'Next', onclick: actions.onNext });
  const back = el('button', { type: 'button', text: 'Back', onclick: actions.onBack });
  const toTool = el('button', { type: 'button', class: 'to-tool', text: 'Open this comparison in the Explorer', onclick: actions.onTool });
  const turns = el('div', { class: 'cast-controls' }, [back, next]);
  const pairButtons = pairs.map(pair => el('button', { type: 'button', class: 'structure', onclick: () => actions.onPair(pair.id) },
    [el('span', { class: 'structure-words' }, [el('strong', { text: pair.label }), el('span', { text: pair.entries.length === 3 ? pair.entries.join(', ') : pair.entries.join(' and ') })])]));
  const outcomes = el('div', { class: 'outcomes', role: 'group', 'aria-label': 'What became of the pocket' });
  const account = el('div', { class: 'compare-account', 'aria-live': 'polite' });
  const zoom = [['Close up', false], ['On the ring', true]].map(([text, onRing]) =>
    el('button', { type: 'button', text, onclick: () => actions.onZoom(onRing) }));
  const list = el('div', { class: 'compare-list', role: 'group', 'aria-label': 'Pockets with this outcome' });
  const noise = el('p', { class: 'figure-caption' });
  const outcomeName = el('span', { class: 'filter-name' });
  const choosers = el('div', { class: 'explorer-bar' }, [
    el('span', { class: 'filter-name', text: '1. Structures to compare' }),
    el('div', { class: 'structures', role: 'group', 'aria-label': 'Structures to compare' }, pairButtons)]);
  const picker = el('div', { class: 'picker' }, [outcomeName,
    el('div', { class: 'depends' }, [outcomes,
      el('span', { class: 'filter-name', text: '3. Pocket with that outcome' }),
      el('div', { class: 'depends' }, [list])])]);
  root.append(
    el('ol', { class: 'steps', 'aria-label': 'Guide', style: `--n:${steps.length}` }, steps.map(button => el('li', {}, [button]))),
    el('div', { class: 'explorer' }, [
      choosers,
      el('div', { class: 'explorer-body' }, [
        el('div', { class: 'compare-panels' }, [heads, el('div', { class: 'cast-view pocket-view' }, [canvas, scale,
          el('span', { class: 'view-hint', text: hint }), reset, names, message])]),
        el('div', { class: 'explorer-side' }, [guide, picker,
          el('div', { class: 'side-foot' }, [
            el('div', { class: 'choices compact', role: 'group', 'aria-label': 'Distance' }, zoom),
            el('p', { class: 'figure-caption', text: 'All pictures are drawn at one scale.' }), turns, toTool])])]),
      account]),
    noise);
  return { root, canvas, message, scale, reset, names, heads, steps, guide, next, back, toTool, choosers, picker, pairButtons, outcomeName, outcomes, account, zoom, list, noise };
}

function showLesson(page, step, text, index, last) {
  // VIEW: One guided step, or the free choices once the guide is done (TERMINAL)
  const free = index === last;
  page.steps.forEach((button, i) => {
    button.classList.toggle('visited', i < index);
    if (i === index) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  });
  page.guide.replaceChildren(el('h4', { text: step.title }), el('p', { text }));
  page.guide.hidden = free;
  [page.choosers, page.account, page.picker, page.noise].forEach(part => { part.hidden = !free; });
  page.back.disabled = index === 0;
  page.next.hidden = index >= last - 1;                   // the last entry belongs to the Explorer
  page.toTool.classList.toggle('primary', index === last - 1);
}

function showPair(page, pairs, chosen, counts, outcome, onOutcome) {
  // VIEW: Which structures are compared, and how many groups have each outcome (TERMINAL)
  page.pairButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(pairs[i].id === chosen.id)));
  page.outcomeName.textContent = chosen.entries.length === 3 ? '2. What happened across these three' : '2. What happened between these two';
  page.outcomes.replaceChildren(...counts.map(({ id, name, count }) => el('button', {
    type: 'button', disabled: count ? null : 'disabled',
    'aria-pressed': String(id === outcome), onclick: () => onOutcome(id) },
    [el('span', { text: name }), el('span', { class: 'count', text: String(count) })])));
}

function showHeads(page, captions) {
  // VIEW: Above each panel, the drawing of its place in origin firing, the one part 2 uses, with the structure's name (TERMINAL)
  page.heads.style.gridTemplateColumns = `repeat(${captions.length}, minmax(0, 1fr))`;
  page.heads.replaceChildren(...captions.map(({ entry, title }) => {
    const step = ORIGIN_STEPS.find(one => one.entry === entry), picture = el('span', { class: 'origin-art' });
    picture.innerHTML = step.art;                  // fixed drawings from this project, no text from the data
    return el('div', { class: 'compare-head', title: step.note }, [picture, el('strong', { text: title }), el('span', { text: step.name })]);
  }));
}

function showNames(page, captions, off, onToggle) {
  // VIEW: Every element drawn in each panel, as a switch in its own color (TERMINAL)
  page.names.style.gridTemplateColumns = `repeat(${captions.length}, 1fr)`;
  page.names.parentElement.dataset.panels = captions.length;
  page.names.replaceChildren(...captions.map(({ title, items }) => el('p', { class: 'panel-name', 'aria-label': title },
    items.map(({ id, label, color }) => el('button', {
      type: 'button', class: `part-word${off.has(id) ? ' is-off' : ''}`, style: color ? `--mark:${color}` : null,
      'aria-pressed': String(!off.has(id)), title: `${off.has(id) ? 'Show' : 'Hide'} ${label}`,
      text: label, onclick: () => onToggle(id) })))));
}

function showAccount(page, pair, group, { lines, check }) {
  // VIEW: What happened to the group on show (TERMINAL)
  const volume = side => `${group.volumes[side].toLocaleString('en-US')} Å³`;
  const lone = group.pockets.filter(ids => ids.length).length === 1 || (group.relation === 'no counterpart');
  const held = pair.entries.map((entry, side) => side).filter(side => group.pockets[side].length);
  const title = pair.entries.length === 3 ? [...new Set(group.subject !== undefined ? group.pockets[group.subject] : group.pockets.flat())].join(' + ')
    : lone ? `${group.pockets.flat()[0]}, only in the ${nameOf(pair.entries[group.subject])}` : group.pockets.map(ids => ids.join(' + ')).join(' → ');
  page.account.replaceChildren(
    el('div', {}, [el('h4', { text: title }),
      ...held.map(side => el('p', { class: 'fact-note', text: `${volume(side)} in the ${titleOf(pair.entries[side])}` }))]),
    el('div', {}, [...lines.map(text => el('p', { text })),
      ...(check ? [el('p', { class: 'compare-check', text: check })] : [])]));
  page.canvas.setAttribute('aria-label', `In order, the ${pair.entries.map(titleOf).join(', the ')}. ${lines[0]}`);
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
    ? `Merges and splits are changes in geometry. The active single hexamer (3JC5) differs alone in ${apart[2]} places, the inactive double hexamer (5BK4) in ${apart[0]} and the DDK-bound double hexamer (7P5Z) in ${apart[1]}. If none of the three were special, each would differ alone in about ${Math.round((apart[0] + apart[1] + apart[2]) / 3)}, so the lead of the active single hexamer is small enough to be chance.`
    : `Merges and splits are changes in geometry. The two double hexamers, inactive (5BK4) and DDK-bound (7P5Z), differ from each other by ${same} of them, compared with ${activated} between the inactive double hexamer and the active single hexamer (3JC5). A merge or split says nothing about what a pocket does.`;
}

function showZoom(page, onRing, pixels, zoom) {
  // VIEW: The distance buttons, and the 10 Angstrom bar where the scale is flat (TERMINAL)
  page.zoom.forEach((button, i) => button.setAttribute('aria-pressed', String(Boolean(i) === onRing)));
  page.reset.hidden = zoom < 1.02;
  page.scale.hidden = onRing;
  page.scale.style.width = `${pixels}px`;
}

function showCompareMessage(page, text) {
  // VIEW: Text over the pictures; an empty string hides it (TERMINAL)
  page.message.textContent = text;
  page.message.hidden = text === '';
}

export { buildCompare, showLesson, showPair, showHeads, showNames, showAccount, showGroups, markGroup, showNoise, showZoom, showCompareMessage };
