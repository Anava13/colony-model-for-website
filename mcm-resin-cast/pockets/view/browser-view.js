/* Browser view: the step bar, captions, facts, filters and list. */

import { el } from '../../../shared/view/dom.js';
import { CLASSES, COLORINGS, PARTNERS } from '../model/palette.js';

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
  const legend = el('div', { class: 'legend-row key-row' });
  const colorings = COLORINGS.map(({ id, name }) => el('button', {
    type: 'button', text: name, onclick: () => actions.onColoring(id) }));
  const partners = PARTNERS.map(({ name, color, source, complex }) => el('button', {
    type: 'button', class: 'partner-toggle', style: `--mark:${color}`,
    title: `${name}, part of the ${complex}, placed from PDB ${source}`, onclick: () => actions.onPartner(name) },
    [el('i', {}), name]));
  const cut = el('input', { type: 'checkbox', id: 'cut', checked: 'checked', onchange: () => actions.onCut(cut.checked) });
  const list = el('div', { class: 'pocket-list' });

  root.append(
    el('ol', { class: 'steps', 'aria-label': 'Guide', style: `--n:${guide.length}` }, steps.map(button => el('li', {}, [button]))),
    el('div', { class: 'cast-stage' }, [
      el('div', { class: 'cast-view pocket-view' }, [canvas, scale,
        el('div', { class: 'panel-names' }, [el('p', { class: 'panel-name', text: 'Where it is on the ring, seen from outside' }), closeName]), message]),
      el('div', { class: 'cast-side' }, [
        el('div', { class: 'guide-text', 'aria-live': 'polite' }, [title, text]),
        el('div', { class: 'cast-controls' }, [back, next]),
        el('p', { class: 'figure-caption', text: 'Drag either picture to turn both.' }),
        el('div', { class: 'control-section', text: 'Color the surface by' }),
        el('div', { class: 'choices compact', role: 'group', 'aria-label': 'Color the surface by' }, colorings),
        legend,
        el('label', { class: 'check' }, [cut, 'Shade the faces left by the cut']),
        el('p', { class: 'figure-caption', text: 'The cast was cut 54 Å from the axis. That limit is a choice, so the outer face of a pocket, and where one pocket ends and the next begins, come from the cut and not from the protein.' }),
        el('div', { class: 'control-section', text: 'Partners placed from a structure' }),
        el('div', { class: 'choices', role: 'group', 'aria-label': 'Partner proteins' }, partners),
        el('p', { class: 'figure-caption', text: 'Each one is carried onto this ring from a structure of yeast Mcm2-7 bound to it, so its place is measured, not inferred. Switching one on keeps the list to the pockets it reaches. CST, which interacts with Mcm2 and Mcm5 in two-hybrid assays, has no such structure and is not shown.' })
      ])
    ]),
    facts,
    el('div', { class: 'pocket-filters' }, [
      el('div', { role: 'group', 'aria-label': 'Subunit' }, [el('span', { class: 'filter-name', text: 'Subunit (pockets)' }), el('div', { class: 'choices' }, tabs)]),
      el('div', {}, [el('label', { class: 'filter-name', for: 'order', text: 'Order' }), order]),
      el('label', { class: 'check' }, [only, 'Only pockets with partner atoms'])
    ]),
    note, list);
  return { steps, canvas, message, scale, closeName, legend, colorings, partners, cut, title, text, back, next, facts, tabs, subunits, only, note, list };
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

function showColoring(page, coloring, shown, markCut) {
  // VIEW: The chosen scheme, its key, and which partners are switched on (TERMINAL)
  page.colorings.forEach((button, i) => button.setAttribute('aria-pressed', String(COLORINGS[i].id === coloring)));
  page.partners.forEach((button, i) => button.setAttribute('aria-pressed', String(shown.includes(PARTNERS[i].name))));
  page.cut.checked = markCut;
  const keys = {
    subunit: [],
    class: CLASSES.map(entry => [entry.color, `${entry.name}: ${entry.holds}`]),
    charge: [[CLASSES[2].color, 'Acidic: Asp Glu'], [CLASSES[3].color, 'Basic: Lys Arg His'], ['#c3c9d2', 'Neither']],
    contact: shown.length
      ? PARTNERS.filter(entry => shown.includes(entry.name)).map(entry => [entry.color, `Within 4 Å of ${entry.name}, placed from ${entry.source}`])
      : [['#c3c9d2', 'Switch on a partner below to mark where it touches the surface']]
  }[coloring];
  page.legend.replaceChildren(...keys.map(([color, text]) => el('span', {}, [el('i', { style: `background:${color}` }), text])));
}

function showPartnerFacts(page, partner, rows, actions) {
  // VIEW: What one partner reaches, over all subunits (TERMINAL)
  const entry = PARTNERS.find(one => one.name === partner);
  const atoms = rows.reduce((sum, row) => sum + row.partners[partner], 0);
  const bySubunit = [...new Set(rows.map(row => row.subunit))].sort().map(subunit => {
    const mine = rows.filter(row => row.subunit === subunit);
    return `${mine.length} on Mcm${subunit} holding ${mine.reduce((sum, row) => sum + row.partners[partner], 0)} atoms`;
  });
  page.facts.replaceChildren(
    el('div', {}, [el('h3', { text: `${partner}, part of the ${entry.complex}` }),
      el('p', { class: 'fact-note', text: `Carried onto this ring from PDB ${entry.source}, a structure of yeast Mcm2-7 with ${partner} bound.` })]),
    el('div', {}, [el('p', { class: 'fact-name', text: 'Pockets its atoms reach' }),
      el('p', { class: 'fact-value', text: String(rows.length) }),
      el('p', { class: 'fact-note', text: `${bySubunit.join(', ')}. Shown together on the ring.` })]),
    el('div', {}, [el('p', { class: 'fact-name', text: 'Atoms inside those pockets' }),
      el('p', { class: 'fact-value', text: `${atoms} of ${partner}` }),
      el('p', { class: 'fact-note', text: `A pocket here is a place ${partner} sits over in this alignment. Which part of the contact holds ${partner} on MCM is not measured, so these are not its binding sites.` })]),
    el('div', {}, [el('p', { class: 'fact-name', text: 'Open one of them' }),
      el('div', { class: 'partner-row' }, rows.slice(0, 6).map(row => el('button', {
        type: 'button', text: `Mcm${row.subunit} ${row.pocket}: ${row.partners[partner]}`,
        onclick: () => actions.onPocket(row.subunit, row.pocket) })))]));
  page.closeName.textContent = `${partner} and the pockets it reaches`;
  page.canvas.setAttribute('aria-label', `${partner} in place on the ring, with the ${rows.length} pockets its atoms reach.`);
}

function showFacts(page, row, partner, actions) {
  // VIEW: What is known about the chosen pocket, and the way to its neighbors in the list (TERMINAL)
  const fact = (name, value, note) => el('div', {}, [
    el('p', { class: 'fact-name', text: name }), el('p', { class: 'fact-value', text: value }), el('p', { class: 'fact-note', text: note })]);
  const names = Object.entries(row.partners).sort((a, b) => b[1] - a[1]);
  const classes = CLASSES.map((entry, i) => [entry, row.classes[i]]).filter(([, share]) => share > 0);
  page.facts.replaceChildren(
    el('div', {}, [el('h3', { text: `Mcm${row.subunit} pocket ${row.pocket}` }),
      el('div', { class: 'partner-row' }, [
        el('button', { type: 'button', text: 'Previous', onclick: actions.onPrevious }),
        el('button', { type: 'button', text: 'Next pocket', onclick: actions.onFollowing }),
        partner ? el('button', { type: 'button', text: `All of ${partner}`, onclick: actions.onWhole }) : null])]),
    fact('Volume', `${row.volume.toLocaleString('en-US')} Å³`,
      `Number ${row.rank} of ${row.of} on Mcm${row.subunit} by size. ${row.edge ? 'Touches the cut edge of the resin.' : 'Clear of the cut edge.'}`),
    fact('Open to outside water', `${row.open}%`, 'Share of the volume that water can reach.'),
    el('div', {}, [el('p', { class: 'fact-name', text: 'Amino acids around it' }),
      el('div', { class: 'share-bar' }, classes.map(([entry, share]) => el('i', {
        style: `background:${entry.color};flex:${share}`, title: `${entry.name} ${share}%` }))),
      el('p', { class: 'fact-note', text: classes.map(([entry, share]) => `${entry.name} ${share}%`).join(', ') }),
      el('p', { class: 'fact-note', text: `Facing most of it: ${row.lining.slice(0, 5).join(', ')}.` })]),
    el('div', {}, [el('p', { class: 'fact-name', text: 'Partner atoms inside' }),
      names.length
        ? el('div', { class: 'partner-row' }, names.map(([name, atoms]) => el('button', {
          type: 'button', text: `${name === partner ? 'Hide' : 'Show'} ${name}: ${atoms} ${atoms === 1 ? 'atom' : 'atoms'}`,
          'aria-pressed': String(name === partner), onclick: () => actions.onPartner(name) })))
        : el('p', { class: 'fact-value', text: '0' }),
      el('p', { class: 'fact-note', text: names.length ? 'Counted from the partner\u2019s position in its own structure.' : 'None of the placed partners reaches this pocket.' })]));
  page.closeName.textContent = partner ? `The face against the protein, with ${partner}` : 'The face against the protein';
  page.canvas.setAttribute('aria-label', `Mcm${row.subunit} pocket ${row.pocket} on the ring, and alone.${partner ? ` ${partner} is shown in place.` : ''}`);
}

function showList(page, rows, subunit, counts, onlyPartners, shown, onChoose) {
  // VIEW: One card per pocket; returns each card's canvas so its picture can be drawn (TERMINAL)
  page.tabs.forEach((tab, i) => {
    const entry = page.subunits[i];
    tab.setAttribute('aria-pressed', String(entry.subunit === subunit));
    tab.textContent = `Mcm${entry.subunit} (${counts[entry.subunit] || 0})`;
    tab.disabled = !counts[entry.subunit];
  });
  page.only.checked = onlyPartners;
  page.only.disabled = shown.length > 0;
  const kept = shown.length ? ` that ${shown.join(' or ')} reaches` : onlyPartners ? ' with partner atoms' : '';
  page.note.textContent = rows.length
    ? `${rows.length} ${rows.length === 1 ? 'pocket' : 'pockets'} on Mcm${subunit}${kept}, all drawn at one scale.`
    : `No pocket on Mcm${subunit}${kept}.`;
  const cards = rows.map(row => ({ row, canvas: el('canvas', { 'aria-hidden': 'true' }) }));
  page.list.replaceChildren(...cards.map(({ row, canvas }) => el('button', { type: 'button', 'data-pocket': row.pocket, onclick: () => onChoose(row.pocket) }, [
    canvas, `Pocket ${row.pocket}`, el('span', { text: `${row.volume.toLocaleString('en-US')} Å³` }),
    row.atoms ? el('span', { class: 'has-partner', text: Object.keys(row.partners).join(', ') }) : null])));
  page.list.scrollTop = 0;
  page.list.hidden = rows.length === 0;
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

export { buildPage, showStep, showColoring, showPartnerFacts, showFacts, showList, markCard, showScale, showMessage };
