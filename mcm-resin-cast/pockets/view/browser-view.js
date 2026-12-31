/* Browser view: the step bar, captions, facts, filters and list. */

import { el } from '../../../shared/view/dom.js';

function buildPage(root, guide, orders, subunits, colors, actions) {
  // VIEW: Build the page elements once and return them (TERMINAL)
  const steps = guide.map((step, i) => el('button', { type: 'button', text: `${i + 1} ${step.label}`, onclick: () => actions.onStep(i) }));
  const canvas = el('canvas', { role: 'img', tabindex: '0' });
  const message = el('p', { class: 'stage-message', text: 'Loading the 3D data (about 2 MB)' });
  const scale = el('span', { class: 'scale-bar', text: '10 Å' });
  const closeName = el('p', { class: 'panel-name' });
  const title = el('h2', { class: 'step-title' });
  const text = el('p', { class: 'prose' });
  const back = el('button', { type: 'button', text: 'Back', onclick: actions.onBack });
  const next = el('button', { type: 'button', class: 'primary', text: 'Next', onclick: actions.onNext });
  const facts = el('section', { class: 'pocket-facts', 'aria-live': 'polite' });
  const tabs = subunits.map(({ subunit, count }) => el('button', {
    type: 'button', text: `Mcm${subunit} (${count})`, style: `border-bottom-color:${colors[subunit]}`, onclick: () => actions.onSubunit(subunit)
  }));
  const order = el('select', { id: 'order', onchange: () => actions.onOrder(order.value) }, orders.map(({ id, label }) => el('option', { value: id, text: label })));
  const only = el('input', { type: 'checkbox', id: 'only', onchange: () => actions.onOnly(only.checked) });
  const note = el('p', { class: 'list-note' });
  const list = el('div', { class: 'pocket-list' });

  root.append(
    el('ol', { class: 'steps', 'aria-label': 'Guide', style: `--n:${guide.length}` }, steps.map(button => el('li', {}, [button]))),
    el('div', { class: 'cast-stage' }, [
      el('div', { class: 'cast-view pocket-view' }, [canvas, scale,
        el('div', { class: 'panel-names' }, [el('p', { class: 'panel-name', text: 'Where it is on the ring' }), closeName]), message]),
      el('div', { class: 'cast-side' }, [
        el('div', { class: 'guide-text', 'aria-live': 'polite' }, [title, text]),
        el('div', { class: 'cast-controls' }, [back, next]),
        el('p', { class: 'figure-caption', text: 'Drag either picture to turn both.' })
      ])
    ]),
    facts,
    el('div', { class: 'pocket-filters' }, [
      el('div', { role: 'group', 'aria-label': 'Subunit' }, [el('span', { class: 'filter-name', text: 'Subunit (pockets)' }), el('div', { class: 'choices' }, tabs)]),
      el('div', {}, [el('label', { class: 'filter-name', for: 'order', text: 'Order' }), order]),
      el('label', { class: 'check' }, [only, 'Only pockets with partner atoms'])
    ]),
    note, list);
  return { steps, canvas, message, scale, closeName, title, text, back, next, facts, tabs, subunits, only, note, list };
}

function showStep(page, guide, index) {
  // VIEW: Caption and step bar for one guided step (TERMINAL)
  page.title.textContent = guide[index].title;
  page.text.textContent = guide[index].text;
  page.back.disabled = index === 0;
  page.next.disabled = index === guide.length - 1;
  page.steps.forEach((button, i) => {
    button.classList.toggle('visited', i < index);
    if (i === index) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  });
}

function showFacts(page, row, partner, actions) {
  // VIEW: What is known about the chosen pocket, and the way to its neighbors in the list (TERMINAL)
  const fact = (name, value, note) => el('div', {}, [
    el('p', { class: 'fact-name', text: name }), el('p', { class: 'fact-value', text: value }), el('p', { class: 'fact-note', text: note })]);
  const names = Object.entries(row.partners).sort((a, b) => b[1] - a[1]);
  page.facts.replaceChildren(
    el('div', {}, [el('h3', { text: `Mcm${row.subunit} pocket ${row.pocket}` }),
      el('div', { class: 'partner-row' }, [
        el('button', { type: 'button', text: 'Previous', onclick: actions.onPrevious }),
        el('button', { type: 'button', text: 'Next pocket', onclick: actions.onFollowing })])]),
    fact('Volume', `${row.volume.toLocaleString('en-US')} Å³`,
      `Number ${row.rank} of ${row.of} on Mcm${row.subunit} by size. ${row.edge ? 'Touches the cut edge of the resin.' : 'Clear of the cut edge.'}`),
    fact('Open to outside water', `${row.open}%`, 'Share of the volume that water can reach.'),
    el('div', {}, [el('p', { class: 'fact-name', text: 'Partner atoms inside' }),
      names.length
        ? el('div', { class: 'partner-row' }, names.map(([name, atoms]) => el('button', {
          type: 'button', text: `${name === partner ? 'Hide' : 'Show'} ${name}: ${atoms} ${atoms === 1 ? 'atom' : 'atoms'}`,
          'aria-pressed': String(name === partner), onclick: () => actions.onPartner(name) })))
        : el('p', { class: 'fact-value', text: '0' }),
      el('p', { class: 'fact-note', text: names.length ? 'Counted from the partner\u2019s position in its own structure.' : 'None of the placed partners reaches this pocket.' })]));
  page.closeName.textContent = partner ? `The pocket, with ${partner} in gray` : 'The pocket alone';
  page.canvas.setAttribute('aria-label', `Mcm${row.subunit} pocket ${row.pocket} on the ring, and alone.${partner ? ` ${partner} is shown in place.` : ''}`);
}

function showList(page, rows, subunit, onlyPartners, onChoose) {
  // VIEW: One card per pocket; returns each card's canvas so its picture can be drawn (TERMINAL)
  page.tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', String(page.subunits[i].subunit === subunit)));
  page.only.checked = onlyPartners;
  page.note.textContent = `${rows.length} ${rows.length === 1 ? 'pocket' : 'pockets'} on Mcm${subunit}${onlyPartners ? ' with partner atoms' : ''}, all drawn at one scale.`;
  const cards = rows.map(row => ({ row, canvas: el('canvas', { 'aria-hidden': 'true' }) }));
  page.list.replaceChildren(...cards.map(({ row, canvas }) => el('button', { type: 'button', 'data-pocket': row.pocket, onclick: () => onChoose(row.pocket) }, [
    canvas, `Pocket ${row.pocket}`, el('span', { text: `${row.volume.toLocaleString('en-US')} Å³` }),
    row.atoms ? el('span', { class: 'has-partner', text: Object.keys(row.partners).join(', ') }) : null])));
  page.list.scrollTop = 0;
  return cards;
}

function markCard(page, pocket) {
  // VIEW: Outline the chosen card and scroll the list, not the page, to it (TERMINAL)
  [...page.list.children].forEach(card => {
    const chosen = Number(card.dataset.pocket) === pocket;
    card.setAttribute('aria-pressed', String(chosen));
    if (!chosen) return;
    const top = card.offsetTop - page.list.offsetTop;
    if (top < page.list.scrollTop || top + card.offsetHeight > page.list.scrollTop + page.list.clientHeight) page.list.scrollTop = top - 8;
  });
}

function showScale(page, pixels) {
  // VIEW: Length of the 10 Angstrom bar in the right picture (TERMINAL)
  page.scale.style.width = `${pixels}px`;
}

function showMessage(page, text) {
  // VIEW: Text over the pictures; an empty string hides it (TERMINAL)
  page.message.textContent = text;
  page.message.hidden = text === '';
}

export { buildPage, showStep, showFacts, showList, markCard, showScale, showMessage };
