/* Browser view: the step bar, captions, facts, filters and list. */

import { el } from '../../../shared/view/dom.js';
import { CLASSES, COLORINGS, PARTNERS, SHOWN_PARTNERS, STATES } from '../model/palette.js';
import { ORIGIN_STEPS } from '../model/origin-steps.js';

function buildPage(root, guide, orders, subunits, colors, actions) {
  // VIEW: Build the page elements once and return them (TERMINAL)
  const states = STATES.map(state => el('button', {
    type: 'button', class: 'state-toggle', text: state.entry,
    title: `${state.name}: ${state.note}`, onclick: () => actions.onState(state.entry) }));
  const stateNote = el('p', { class: 'figure-caption' });
  const origin = el('div', { class: 'origin-strip' }, ORIGIN_STEPS.map(step => {
    const picture = el('span', { class: 'origin-art' });
    picture.innerHTML = step.art;                  // fixed drawings from this file, no text from the data
    return el('button', {
      type: 'button', class: 'origin-step', disabled: step.entry ? null : 'disabled',
      title: `${step.name}. ${step.note}`,
      onclick: step.entry ? () => actions.onState(step.entry) : null
    }, [picture, el('span', { class: 'origin-name', text: step.name })]);
  }));
  const originNote = el('p', { class: 'figure-caption' });
  const stateGroup = el('div', {}, [
    el('div', { class: 'control-section', text: 'Cast from' }),
    el('div', { class: 'choices compact', role: 'group', 'aria-label': 'Cast from' }, states),
    stateNote,
    el('div', { class: 'control-section', text: 'Where that is in origin firing' }),
    origin, originNote]);
  const steps = guide.map((step, i) => el('button', { type: 'button', text: `${i + 1} ${step.label}`, onclick: () => actions.onStep(i) }));
  const canvas = el('canvas', { role: 'img', tabindex: '0' });
  const message = el('p', { class: 'stage-message', text: 'Loading the 3D data (about 2 MB)' });
  const scale = el('span', { class: 'scale-bar', text: '10 Å' });
  const leftName = el('p', { class: 'panel-name' });
  const rightName = el('p', { class: 'panel-name' });
  const title = el('h2', { class: 'step-title' });
  const text = el('p', { class: 'prose' });
  const back = el('button', { type: 'button', text: 'Back', onclick: actions.onBack });
  const next = el('button', { type: 'button', class: 'primary', text: 'Next', onclick: actions.onNext });
  const facts = el('section', { class: 'pocket-facts', 'aria-live': 'polite' });
  const tabs = subunits.map(({ subunit }) => el('button', {
    type: 'button', text: `Mcm${subunit}`, style: `border-bottom-color:${colors[subunit]}`, onclick: () => actions.onSubunit(subunit)
  }));
  const order = el('select', { id: 'order', onchange: () => actions.onOrder(order.value) }, orders.map(({ id, label }) => el('option', { value: id, text: label })));
  const only = el('input', { type: 'checkbox', id: 'only', onchange: () => actions.onOnly(only.checked) });
  const note = el('p', { class: 'list-note' });
  const legend = el('div', { class: 'legend-row key-row' });
  const colorings = COLORINGS.map(({ id, name }) => el('button', {
    type: 'button', text: name, onclick: () => actions.onColoring(id) }));
  const partners = SHOWN_PARTNERS.map(({ name, color, source, complex }) => el('button', {
    type: 'button', class: 'partner-toggle', style: `--mark:${color}`,
    title: `${name}, part of ${complex}, solved with PDB ${source}`, onclick: () => actions.onPartner(name) },
    [el('i', {}), name]));
  const list = el('div', { class: 'pocket-list' });
  const boundaryNote = el('p', { class: 'figure-caption', text: 'The resin ends where a 15 Å sphere rolling over the surface stops, so the boundary follows each structure and not a fixed radius, and one pocket ends where the resin narrows. The pale face of a pocket is where the resin ended with no protein beside it.' });

  root.append(
    el('ol', { class: 'steps', 'aria-label': 'Guide', style: `--n:${guide.length}` }, steps.map(button => el('li', {}, [button]))),
    el('div', { class: 'cast-stage' }, [
      el('div', { class: 'cast-view pocket-view' }, [canvas, scale,
        el('div', { class: 'panel-names' }, [leftName, rightName]), message]),
      el('div', { class: 'cast-side' }, [
        el('div', { class: 'guide-text', 'aria-live': 'polite' }, [title, text]),
        el('div', { class: 'cast-controls' }, [back, next]),
        el('p', { class: 'figure-caption', text: 'Drag either picture to turn both.' }),
        stateGroup,
        el('div', { class: 'control-section', text: 'Color the surface by' }),
        el('div', { class: 'choices compact', role: 'group', 'aria-label': 'Color the surface by' }, colorings),
        legend,
        boundaryNote,
        el('div', { class: 'control-section', text: 'Partner proteins in this structure' }),
        el('div', { class: 'choices', role: 'group', 'aria-label': 'Partner proteins' }, partners),
        el('p', { class: 'figure-caption', text: 'A partner switches on for the structure it was solved with, where the surface it sits on is the surface it was solved against, and the list then keeps to the pockets it reaches. CST, which interacts with Mcm2 and Mcm5 in two-hybrid assays, has no structure with Mcm2-7, so no position is shown for it, and a two-hybrid positive can also come from a bridge through a third protein.' })
      ])
    ]),
    facts,
    el('div', { class: 'pocket-filters' }, [
      el('div', { role: 'group', 'aria-label': 'Subunit' }, [el('span', { class: 'filter-name', text: 'Subunit (pockets)' }), el('div', { class: 'choices' }, tabs)]),
      el('div', {}, [el('label', { class: 'filter-name', for: 'order', text: 'Order' }), order]),
      el('label', { class: 'check' }, [only, 'Only pockets with partner atoms'])
    ]),
    note, list);
  return { steps, canvas, message, scale, leftName, rightName, legend, colorings, partners, states, stateNote,
    origin, originNote,
    stateGroup, boundaryNote, title, text, back, next, facts, tabs, subunits, only, note, list };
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

function showPanelKeys(page, panels, off, onToggle) {
  // VIEW: Each panel's caption, with every element it draws named in the color it is drawn in (TERMINAL)
  const caption = ({ lead, items }) => [el('span', { class: 'panel-lead', text: lead }),
    ...items.flatMap((item, i) => [
      i ? el('span', { class: 'panel-gap', text: '\u00b7' }) : null,
      el('button', {
        type: 'button', class: `part-word${off.has(item.id) ? ' is-off' : ''}${item.faint ? ' is-faint' : ''}`,
        style: item.color ? `--mark:${item.color}` : null,
        'aria-pressed': String(!off.has(item.id)),
        title: `${off.has(item.id) ? 'Show' : 'Hide'} ${item.label}`,
        onclick: () => onToggle(item.id), text: item.label })])
      .filter(Boolean)];
  page.leftName.replaceChildren(...caption(panels.left));
  page.rightName.replaceChildren(...caption(panels.right));
}

function showState(page, entries, entry) {
  // VIEW: Which structure the pockets on show were cast from (TERMINAL)
  const chosen = STATES.find(state => state.entry === entry);
  page.only.parentElement.hidden = !PARTNERS.some(one => one.source === entry);
  page.states.forEach((button, i) => {
    button.disabled = !entries.includes(STATES[i].entry);
    button.setAttribute('aria-pressed', String(STATES[i].entry === entry));
  });
  page.stateNote.textContent = `PDB ${chosen.entry}. ${chosen.note}`;
  const here = ORIGIN_STEPS.findIndex(step => step.entry === entry);
  page.origin.children[here].setAttribute('aria-current', 'step');
  [...page.origin.children].forEach((button, i) => {
    if (i !== here) button.removeAttribute('aria-current');
    button.disabled = ORIGIN_STEPS[i].entry ? !entries.includes(ORIGIN_STEPS[i].entry) : true;
  });
  page.originNote.textContent = ORIGIN_STEPS[here].note;
}

function showColoring(page, coloring, shown, here) {
  // VIEW: The chosen scheme, its key, and which partners this structure holds (TERMINAL)
  page.colorings.forEach((button, i) => button.setAttribute('aria-pressed', String(COLORINGS[i].id === coloring)));
  page.partners.forEach((button, i) => {
    button.disabled = !here.includes(SHOWN_PARTNERS[i].name);
    button.setAttribute('aria-pressed', String(shown.includes(SHOWN_PARTNERS[i].name)));
  });
  const keys = {
    subunit: [],
    class: CLASSES.map(entry => [entry.color, `${entry.name}: ${entry.holds}`]),
    charge: [[CLASSES[2].color, 'Acidic: Asp Glu'], [CLASSES[3].color, 'Basic: Lys Arg His'], ['#c3c9d2', 'Neither']],
    contact: shown.length
      ? SHOWN_PARTNERS.filter(entry => shown.includes(entry.name)).map(entry => [entry.color, `Within 4 Å of ${entry.name}, from PDB ${entry.source}`])
      : [['#c3c9d2', here.length
        ? 'Switch on a partner below to mark where it touches the surface'
        : 'No partner protein is bound in this structure, so there is nothing to mark']]
  }[coloring];
  page.legend.replaceChildren(...keys.map(([color, text]) => el('span', {}, [el('i', { style: `background:${color}` }), text])));
}

function showPartnerFacts(page, partner, rows, actions) {
  // VIEW: What one partner reaches, over all subunits (TERMINAL)
  const entry = PARTNERS.find(one => one.name === partner);
  const atoms = rows.reduce((sum, row) => sum + row.partners[partner], 0);
  const places = [...new Set(rows.map(row => `${row.ring}/${row.subunit}`))].sort();
  const bySubunit = places.map(place => {
    const mine = rows.filter(row => `${row.ring}/${row.subunit}` === place);
    const [ring, subunit] = place.split('/');
    return `${mine.length} on Mcm${subunit}${mine.some(row => row.showRing) ? ` of ring ${ring}` : ''} holding ${mine.reduce((sum, row) => sum + row.partners[partner], 0)} ${mine.reduce((sum, row) => sum + row.partners[partner], 0) === 1 ? 'atom' : 'atoms'}`;
  });
  page.facts.replaceChildren(
    el('div', {}, [el('h3', { text: `${partner}, part of ${entry.complex}` }),
      el('p', { class: 'fact-note', text: `From PDB ${entry.source}, a structure of yeast Mcm2-7 with ${partner} bound. The pockets shown are cast from that same structure, so the surface ${partner} sits on is the surface it was solved against.` })]),
    el('div', {}, [el('p', { class: 'fact-name', text: 'Pockets its atoms reach' }),
      el('p', { class: 'fact-value', text: String(rows.length) }),
      el('p', { class: 'fact-note', text: `${bySubunit.join(', ')}. Shown together on the ring.${places.length > 1 && new Set(rows.map(row => row.ring)).size > 1 ? ` ${partner} is modeled once here, touching both rings, and the double hexamer is symmetric, so the same contact is available on the opposite pair of subunits.` : ''}` })]),
    el('div', {}, [el('p', { class: 'fact-name', text: 'Atoms inside those pockets' }),
      el('p', { class: 'fact-value', text: `${atoms} of ${partner}` }),
      el('p', { class: 'fact-note', text: `A pocket here is a place ${partner} sits over in the structure both were solved in. Which part of the contact holds ${partner} on MCM is not measured, so these are not its binding sites.` })]),
    el('div', {}, [el('p', { class: 'fact-name', text: 'Open one of them' }),
      el('div', { class: 'partner-row' }, rows.slice(0, 6).map(row => el('button', {
        type: 'button', text: `${row.id}: ${row.partners[partner]}`,
        onclick: () => actions.onPocket(row) })))]));
  page.canvas.setAttribute('aria-label', `${partner} in place on the ring, with the ${rows.length} pockets its atoms reach.`);
}

function showFacts(page, row, partner, places, actions) {
  // VIEW: What is known about the chosen pocket, and the way to its neighbors in the list (TERMINAL)
  const fact = (name, value, note) => el('div', {}, [
    el('p', { class: 'fact-name', text: name }), el('p', { class: 'fact-value', text: value }), el('p', { class: 'fact-note', text: note })]);
  const place = `Mcm${row.subunit}${row.showRing ? ` of ring ${row.ring}` : ''}`;
  const names = Object.entries(row.partners).sort((a, b) => b[1] - a[1]);
  const classes = CLASSES.map((entry, i) => [entry, row.classes[i]]).filter(([, share]) => share > 0);
  page.facts.replaceChildren(
    el('div', {}, [el('h3', { text: `${row.id} on ${place}` }),
      el('div', { class: 'partner-row' }, [
        el('button', { type: 'button', text: 'Previous', onclick: actions.onPrevious }),
        el('button', { type: 'button', text: 'Next pocket', onclick: actions.onFollowing }),
        partner ? el('button', { type: 'button', text: `All of ${partner}`, onclick: actions.onWhole }) : null])]),
    fact('Volume', `${row.volume.toLocaleString('en-US')} Å³`,
      `Number ${row.rank} of ${row.of} on ${place} by size.${row.home && row.home !== row.subunit ? ` Mcm${row.home} lines more of it here than Mcm${row.subunit}, which named it.` : ''}`),
    showAcross(row, places, actions),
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
      el('p', { class: 'fact-note', text: names.length
        ? `Counted where the partner sits in ${row.entry}, the structure this pocket is cast from.`
        : PARTNERS.some(one => one.source === row.entry)
          ? `No partner bound in ${row.entry} reaches this pocket.`
          : `No partner protein is bound in ${row.entry}, so none can reach it. Switch to another structure above to see where one sits.` })]));
  page.canvas.setAttribute('aria-label', `Mcm${row.subunit} pocket ${row.pocket} on the ring, and alone.${partner ? ` ${partner} is shown in place.` : ''}`);
}

function showAcross(row, places, actions) {
  // VIEW: What became of this pocket in each of the other structures (TERMINAL)
  const RELATIONS = {
    kept: 'one pocket there too',
    divided: 'divided there',
    joined: 'joined with a neighbor there',
    'partly shared': 'shares its resin with a neighbor there',
    'no counterpart': 'no pocket there'
  };
  const told = places.filter(place => place.fate);
  const moved = places.filter(place => place.beyond);
  const thin = places.filter(place => place.modeled !== null && place.modeled !== undefined && place.modeled < 95);
  const label = place => {
    if (place.here) return `${place.entry}: shown`;
    if (place.offRing) return `${place.entry}: not compared`;
    if (!place.fate) return `${place.entry}: not measured`;
    return `${place.entry}: ×${place.kept.toFixed(2)}`;
  };
  return el('div', {}, [el('p', { class: 'fact-name', text: 'The same pocket in the other structures' }),
    el('div', { class: 'partner-row' }, places.map(place => el('button', {
      type: 'button', disabled: place.row && !place.here ? null : 'disabled',
      class: place.beyond ? 'beyond-error' : null,
      'aria-pressed': String(Boolean(place.here)),
      text: label(place),
      onclick: () => actions.onState(place.entry, place.row ? place.row.id : row.id) }))),
    el('p', { class: 'fact-note', text: places.some(place => place.offRing)
      ? 'Both rings were cast, and only the pockets DDK reaches are shown from the second, without a comparison. The two rings are symmetric, so the pocket of the same name on the first ring lies against the same part of Mcm2, though the two casts do not divide it identically.'
      : `Matched by the residues lining it, which are the same residues in each structure. A factor is the resin facing those residues there against the resin facing them here, so 1.00 is no change.` }),
    told.length ? el('p', { class: 'fact-note', text: told.map(place =>
      `${place.entry}: ${RELATIONS[place.relation] || place.relation}${place.relation === 'no counterpart' && place.reason ? ` (${place.reason})` : ''}${place.fate.pockets && place.fate.pockets.length > 1 ? ` as ${place.fate.pockets.join(' and ')}` : ''}`).join('. ') + '.' }) : null,
    moved.length ? el('p', { class: 'fact-note', text: `The resin facing its lining changes by more in ${moved.map(place => place.entry).join(' and ')} than the 1.57-fold within which 95% of pockets stay between two models of the same state. Five pockets of 5BK4 and five of 3JC5 are marked this way, nine in all because M5-018 is on both lists. The cutoff lets through one unchanged pocket in twenty, about seven of the 150 compared, so some of the nine are marked by chance, and with one structure of CMG at 4.7 Å a change of state cannot be told apart from an error in that model.` }) : null,
    thin.length ? el('p', { class: 'fact-note', text: `${thin.map(place => `${place.entry} models ${place.modeled}% of its lining`).join(', ')}, so part of the difference is what the model lacks.` }) : null]);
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
  page.list.replaceChildren(...cards.map(({ row, canvas }) => el('button', { type: 'button', 'data-key': row.key, onclick: () => onChoose(row) }, [
    canvas, row.id,
    el('span', { text: `${row.volume.toLocaleString('en-US')} Å³${row.showRing ? ` · ring ${row.ring}` : ''}` }),
    row.atoms ? el('span', { class: 'has-partner', text: Object.keys(row.partners).join(', ') }) : null])));
  page.list.scrollTop = 0;
  page.list.hidden = rows.length === 0;
  return cards;
}

function markCard(page, key) {
  // VIEW: Outline the chosen card and scroll the list, not the page, to it (TERMINAL)
  [...page.list.children].forEach(card => {
    const chosen = card.dataset.key === key;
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

export { buildPage, showStep, showPanelKeys, showState, showColoring, showPartnerFacts, showFacts, showList, markCard, showScale, showMessage };
