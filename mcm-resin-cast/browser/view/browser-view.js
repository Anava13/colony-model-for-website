/* Browser view: the step bar, captions, facts, filters and list. */

import { el } from '../../../shared/view/dom.js';
import { CLASSES, COLORINGS, PARTNERS, SHOWN_PARTNERS, STATES, headOf, nameOf, titleOf } from '../model/palette.js';
import { ORIGIN_STEPS } from '../model/origin-steps.js';

function buildPage(root, guide, orders, subunits, colors, actions) {
  // VIEW: Build the page elements once and return them (TERMINAL)
  const cells = ORIGIN_STEPS.map(step => {
    const picture = el('span', { class: 'origin-art' });
    picture.innerHTML = step.art;                  // fixed drawings from this file, no text from the data
    const words = el('span', { class: 'structure-words' }, [
      el('strong', { text: step.entry ? headOf(step.entry) : step.name }),
      el('span', { text: step.entry ? step.name : 'No cast' })]);
    return step.entry
      ? el('button', { type: 'button', class: 'structure', title: step.note, 'data-entry': step.entry, onclick: () => actions.onState(step.entry) }, [picture, words])
      : el('div', { class: 'structure no-cast', title: step.note }, [picture, words]);
  });
  const stateNote = el('p', { class: 'figure-caption' });
  const steps = guide.map((step, i) => el('button', { type: 'button', text: `${i + 1} ${step.label}`, onclick: () => actions.onStep(i) }));
  const canvas = el('canvas', { role: 'img', tabindex: '0' });
  const message = el('p', { class: 'stage-message', text: 'Loading the 3D data (about 2 MB)' });
  const scale = el('span', { class: 'scale-bar', text: '10 Å' });
  const leftName = el('p', { class: 'panel-name' });
  const rightName = el('p', { class: 'panel-name' });
  const title = el('h3', { class: 'step-title' });
  const text = el('p', { class: 'prose' });
  const back = el('button', { type: 'button', text: 'Back', onclick: actions.onBack });
  const next = el('button', { type: 'button', class: 'primary', text: 'Next', onclick: actions.onNext });
  const facts = el('section', { class: 'pocket-facts', 'aria-live': 'polite' });
  const tabs = subunits.map(({ subunit }) => el('button', {
    type: 'button', text: `Mcm${subunit}`, style: `border-bottom-color:${colors[subunit]}`, onclick: () => actions.onSubunit(subunit)
  }));
  const gapTab = el('button', { type: 'button', class: 'gap-tab', onclick: actions.onGap });
  const gapGroup = el('div', { role: 'group', 'aria-label': 'Between the rings' }, [el('span', { class: 'filter-name', text: 'Between the rings' }), gapTab]);
  const order = el('select', { id: 'order', onchange: () => actions.onOrder(order.value) }, orders.map(({ id, label }) => el('option', { value: id, text: label })));
  const only = el('input', { type: 'checkbox', id: 'only', onchange: () => actions.onOnly(only.checked) });
  const note = el('p', { class: 'list-note' });
  const legend = el('div', { class: 'legend-row key-row' });
  const colorings = COLORINGS.map(({ id, name }) => el('button', {
    type: 'button', text: name, onclick: () => actions.onColoring(id) }));
  const partners = SHOWN_PARTNERS.map(({ name, color, source, complex }) => el('button', {
    type: 'button', class: 'partner-toggle', style: `--mark:${color}`,
    title: `${name}, part of ${complex}, solved with the ${titleOf(source)}`, onclick: () => actions.onPartner(name) },
    [el('i', {}), name]));
  const partnerNote = el('p', { class: 'figure-caption' });
  const list = el('div', { class: 'pocket-list' });
  const boundaryNote = el('p', { class: 'figure-caption', text: 'The pale face of a pocket is where the resin ended with no protein beside it.' });

  const guideText = el('div', { class: 'guide-text', 'aria-live': 'polite' }, [title, text]);
  const picker = el('div', { class: 'picker', role: 'group', 'aria-label': 'Choose a pocket' }, [
    el('div', { role: 'group', 'aria-label': 'Subunit' }, [el('span', { class: 'filter-name', text: 'Subunit (pockets)' }), el('div', { class: 'choices subunit-tabs' }, tabs)]),
    el('div', { class: 'picker-row' }, [gapGroup,
      el('div', {}, [el('label', { class: 'filter-name', for: 'order', text: 'Order' }), order])]),
    el('label', { class: 'check' }, [only, 'Only pockets with partner atoms']),
    note, list]);

  root.append(
    el('ol', { class: 'steps', 'aria-label': 'Guide', style: `--n:${guide.length}` }, steps.map(button => el('li', {}, [button]))),
    el('div', { class: 'explorer' }, [
      el('div', { class: 'explorer-bar' }, [
        el('span', { class: 'filter-name', text: 'Structure, in the order an origin fires' }),
        el('div', { class: 'structures', role: 'group', 'aria-label': 'Structure' }, cells),
        stateNote]),
      el('div', { class: 'explorer-body' }, [
        el('div', { class: 'cast-view pocket-view' }, [canvas, scale,
          el('span', { class: 'view-hint', text: 'Drag to turn both' }),
          el('div', { class: 'panel-names' }, [leftName, rightName]), message]),
        el('div', { class: 'explorer-side' }, [guideText, picker, el('div', { class: 'cast-controls' }, [back, next])])]),
      el('div', { class: 'explorer-options' }, [
        el('div', {}, [
          el('span', { class: 'filter-name', text: 'Color the surface by' }),
          el('div', { class: 'choices', role: 'group', 'aria-label': 'Color the surface by' }, colorings),
          legend, boundaryNote]),
        el('div', {}, [
          el('span', { class: 'filter-name', text: 'Partner proteins in this structure' }),
          el('div', { class: 'choices', role: 'group', 'aria-label': 'Partner proteins' }, partners),
          partnerNote])]),
      facts]));
  return { steps, canvas, message, scale, leftName, rightName, legend, colorings, partners, partnerNote, cells, stateNote,
    picker, title, text, back, next, facts, tabs, gapTab, gapGroup, subunits, only, note, list };
}

function showStep(page, guide, index) {
  // VIEW: Caption and step bar for one guided step (TERMINAL)
  page.title.textContent = guide[index].title;
  page.text.textContent = guide[index].text;
  page.back.disabled = index === 0;
  page.next.hidden = index === guide.length - 1;
  page.picker.hidden = index !== guide.length - 1;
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

function showState(page, entries, entry, gapEntries) {
  // VIEW: Which structure the pockets on show were cast from. gapEntries is a list while the
  //       gap between the rings is open, and then only the structures that have the gap are offered (TERMINAL)
  const chosen = STATES.find(state => state.entry === entry);
  page.only.parentElement.hidden = !PARTNERS.some(one => one.source === entry);
  page.cells.forEach(cell => {
    const mine = cell.dataset.entry;
    cell.hidden = Boolean(gapEntries) && !gapEntries.includes(mine);
    if (!mine) return;
    cell.disabled = !entries.includes(mine);
    cell.setAttribute('aria-pressed', String(mine === entry));
  });
  page.cells[0].parentElement.dataset.shown = page.cells.filter(cell => !cell.hidden).length;
  page.stateNote.textContent = gapEntries
    ? 'The gap lies between two rings, so only the two double hexamers have it. Choose a subunit to see all of the structures again.'
    : chosen.note;
}

function showColoring(page, coloring, shown, here) {
  // VIEW: The chosen scheme, its key, and which partners this structure holds (TERMINAL)
  page.colorings.forEach((button, i) => {
    button.setAttribute('aria-pressed', String(COLORINGS[i].id === coloring));
    button.hidden = COLORINGS[i].id === 'contact' && !here.length;
  });
  page.partners.forEach((button, i) => {
    button.hidden = !here.includes(SHOWN_PARTNERS[i].name);
    button.setAttribute('aria-pressed', String(shown.includes(SHOWN_PARTNERS[i].name)));
  });
  page.partnerNote.textContent = here.length
    ? 'Switch one on to list the pockets it reaches. CST is missing because it has no solved structure with MCM.'
    : 'This structure was solved without partner proteins. Cdc7 and Dbf4 are on the DDK-bound double hexamer (7P5Z). Cdc45 and GINS are on the active single hexamer (3JC5).';
  const keys = {
    subunit: [],
    class: CLASSES.map(entry => [entry.color, `${entry.name}: ${entry.holds}`]),
    charge: [[CLASSES[2].color, 'Acidic: Asp Glu'], [CLASSES[3].color, 'Basic: Lys Arg His'], ['#c3c9d2', 'Neither']],
    contact: shown.length
      ? SHOWN_PARTNERS.filter(entry => shown.includes(entry.name)).map(entry => [entry.color, `Within 4 Å of ${entry.name}, from the ${titleOf(entry.source)}`])
      : [['#c3c9d2', 'Switch on a partner to mark where it touches the surface']]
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
  page.facts.classList.remove('of-gap');
  page.facts.replaceChildren(
    el('div', { class: 'fact-head' }, [el('h3', { text: `${partner}, part of ${entry.complex}` }),
      el('p', { class: 'fact-note', text: `From the ${titleOf(entry.source)}, a structure of yeast Mcm2-7 with ${partner} bound. The pockets shown are cast from the same structure.` })]),
    el('div', {}, [el('p', { class: 'fact-name', text: 'Pockets its atoms reach' }),
      el('p', { class: 'fact-value', text: String(rows.length) }),
      el('p', { class: 'fact-note', text: `${bySubunit.join(', ')}. Shown together on the ring.${places.length > 1 && new Set(rows.map(row => row.ring)).size > 1 ? ` The structure holds one copy of ${partner}, which touches both rings. The double hexamer is symmetric, so an equivalent site lies on the opposite pair of subunits.` : ''}` })]),
    el('div', {}, [el('p', { class: 'fact-name', text: 'Atoms inside those pockets' }),
      el('p', { class: 'fact-value', text: `${atoms} of ${partner}` }),
      el('p', { class: 'fact-note', text: `These are the pockets ${partner} sits over. Which contacts hold ${partner} on MCM was not measured, so the map does not call them binding sites.` })]),
    el('div', {}, [el('p', { class: 'fact-name', text: 'Open one of them' }),
      el('div', { class: 'partner-row' }, rows.slice(0, 6).map(row => el('button', {
        type: 'button', text: `${row.id}: ${row.partners[partner]}`,
        onclick: () => actions.onPocket(row) })))]));
  page.canvas.setAttribute('aria-label', `${partner} in place on the ring, with the ${rows.length} pockets its atoms reach.`);
}

function showGapFacts(page, gap, entries, colors, actions) {
  // VIEW: The gap between the two rings as one thing, with a way into each of its pockets (TERMINAL)
  const fact = (name, value, notes) => el('div', {}, [el('p', { class: 'fact-name', text: name }),
    value ? el('p', { class: 'fact-value', text: value }) : null,
    ...notes.map(text => el('p', { class: 'fact-note', text }))]);
  const [reference] = entries, home = nameOf(gap.entry);
  const count = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'][gap.pockets.length];
  const classes = CLASSES.map((entry, i) => [entry, gap.classes[i]]).filter(([, share]) => share > 0);
  const size = fact('Volume', `${gap.volume.toLocaleString('en-US')} Å³`, [gap.reference
    ? `Enough space for some ${(Math.round(gap.volume / 3000) * 100).toLocaleString('en-US')} water molecules. The ${count} pockets total ${gap.total.toLocaleString('en-US')} Å³, because they also hold resin around the gap.`
    : `Measured by the same rule as the gap of the ${titleOf(reference.entry)}. Nearly all of this shape lies in three of the ${count} pockets listed here. The other three sit in the same place, past passages too narrow for the ball.`,
  'The outline depends on the ball that finds it, which has a radius of 5 Å. From 4.8 to 5.2 Å the volume stays within 3%. At 4.6 Å the ball floods into 24 pockets of the DDK-bound double hexamer. At 5.4 Å the gap of the inactive one splits.']);
  page.facts.classList.add('of-gap');
  page.facts.replaceChildren(...[
    el('div', { class: 'fact-head' }, [el('h3', { text: 'The gap between the two rings' }),
      el('p', { class: 'fact-note', text: `The inter-ring gap of the ${titleOf(gap.entry)}. It lies on the side of Mcm2, Mcm4 and Mcm6, where the rings lean apart.` })]),
    size,
    el('div', {}, [el('p', { class: 'fact-name', text: 'Open one of its pockets' }),
      el('div', { class: 'partner-row' }, gap.pockets.map(row => el('button', {
        type: 'button', class: 'gap-pocket', style: `--mark:${colors.get(row.key)}`, 'data-key': row.key,
        onclick: () => actions.onPocket(row) }, [el('i', {}), `${row.id}, ring ${row.ring}: ${row.share}%`]))),
      el('p', { class: 'fact-note', text: gap.reference ? 'Each percentage is the share of the gap inside that pocket.'
        : `Each percentage is the share of the space of the gap in the ${nameOf(reference.entry)} that the pocket fills. Together, all pockets of the ${home} fill ${gap.pocketed}% of that space.` }),
      gap.pockets.some(row => row.id.startsWith('R2')) ? el('p', { class: 'fact-note', text: 'A name starting with R2 is a pocket of the second ring, with its number in the cast.' }) : null]),
    fact('Way in from outside', `about ${Math.round(gap.radius * 2)} Å across`, [
      'The widest ball that can travel through the gap to the center of the pair, with DNA and partner proteins left out. The cast measures the opening. It does not show that anything passes through.']),
    el('div', {}, [el('p', { class: 'fact-name', text: 'Amino acids around it' }),
      el('div', { class: 'share-bar' }, classes.map(([entry, share]) => el('i', {
        style: `background:${entry.color};flex:${share}`, title: `${entry.name} ${share}%` }))),
      el('p', { class: 'fact-note', text: classes.map(([entry, share]) => `${entry.name} ${share}%`).join(', ') }),
      el('p', { class: 'fact-note', text: `Facing most of it: ${gap.lining.slice(0, 5).join(', ')}.` })]),
    el('div', {}, [el('p', { class: 'fact-name', text: 'The gap in the two double hexamers' }),
      el('div', { class: 'partner-row' }, entries.map(({ entry }) => el('button', {
        type: 'button', 'aria-pressed': String(entry === gap.entry),
        text: `${headOf(entry)}${entry === gap.entry ? ': shown' : ''}`, onclick: () => actions.onState(entry) }))),
      el('p', { class: 'fact-note', text: 'The gap holds 36,425 Å³ in the inactive double hexamer and 21,961 Å³ in the DDK-bound one, where the way in is also narrower, about 9 Å against 11 Å. The two were solved separately, so neither difference can be credited to DDK.' })])].filter(Boolean));
  page.canvas.setAttribute('aria-label', `The gap between the two rings of the ${home}, and the ${count} pockets in its place.`);
}

function showFacts(page, row, partner, places, actions) {
  // VIEW: What is known about the chosen pocket, and the way to its neighbors in the list (TERMINAL)
  const fact = (name, value, note) => el('div', {}, [
    el('p', { class: 'fact-name', text: name }), el('p', { class: 'fact-value', text: value }), el('p', { class: 'fact-note', text: note })]);
  const place = `Mcm${row.subunit}${row.showRing ? ` of ring ${row.ring}` : ''}`;
  const names = Object.entries(row.partners).sort((a, b) => b[1] - a[1]);
  const classes = CLASSES.map((entry, i) => [entry, row.classes[i]]).filter(([, share]) => share > 0);
  page.facts.classList.remove('of-gap');
  page.facts.replaceChildren(
    el('div', { class: 'fact-head' }, [el('h3', { text: `${row.id} on ${place}` }),
      el('div', { class: 'partner-row' }, [
        el('button', { type: 'button', text: 'Previous', onclick: actions.onPrevious }),
        el('button', { type: 'button', text: 'Next pocket', onclick: actions.onFollowing }),
        partner ? el('button', { type: 'button', text: `All of ${partner}`, onclick: actions.onWhole }) : null,
        row.share ? el('button', { type: 'button', class: 'whole-gap', text: 'The whole gap', onclick: actions.onGap }) : null]),
      row.share ? el('p', { class: 'fact-note', text: row.entry === '5BK4'
        ? `Part of the gap between the two rings. It holds ${row.share}% of that space.`
        : `Part of the gap between the two rings. It fills ${row.share}% of the space the gap takes up in the inactive double hexamer (5BK4).` }) : null]),
    fact('Volume', `${row.volume.toLocaleString('en-US')} Å³`,
      `${row.ring === 1 || row.gapOnly ? `Number ${row.rank} of ${row.of} on ${place} by size.` : ''}${row.home && row.home !== row.subunit ? ` The pocket is named for Mcm${row.subunit}, although Mcm${row.home} lines more of it in this structure.` : ''}`),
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
        ? `Counted where the partner sits in the ${titleOf(row.entry)}, the structure this pocket is cast from.`
        : PARTNERS.some(one => one.source === row.entry)
          ? `No partner bound in the ${titleOf(row.entry)} reaches this pocket.`
          : `No partner protein is bound in the ${titleOf(row.entry)}, so none can reach it. Switch to another structure above to see where one sits.` })]));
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
    if (place.here) return `${headOf(place.entry)}: shown`;
    if (place.offRing) return `${headOf(place.entry)}: not compared`;
    if (!place.fate || typeof place.kept !== 'number') return `${headOf(place.entry)}: not measured`;
    return `${headOf(place.entry)}: ×${place.kept.toFixed(2)}`;
  };
  return el('div', { class: 'wide-fact' }, [el('p', { class: 'fact-name', text: 'The same pocket in the other structures' }),
    el('div', { class: 'partner-row' }, places.map(place => el('button', {
      type: 'button', disabled: place.row && !place.here ? null : 'disabled',
      class: place.beyond ? 'beyond-error' : null,
      'aria-pressed': String(Boolean(place.here)),
      text: label(place),
      onclick: () => actions.onState(place.entry, place.row ? place.row.id : row.id) }))),
    el('p', { class: 'fact-note', text: places.some(place => place.offRing)
      ? `Pockets on the second ring were not compared with the other structures. ${row.id.startsWith('R2')
        ? `This one is named by its number in the cast. ${row.match
          ? `Its match on the first ring is ${row.match}, which is lined by mostly the same amino acids of the other ring.`
          : 'No pocket of the first ring is lined by mostly the same amino acids.'}`
        : `Only the ones that DDK reaches or that hold part of the gap are shown. The pocket of the same name on the first ring lies against the same part of Mcm${row.subunit}, although the two casts do not divide it identically.`}`
      : `Pockets are matched by the amino acids lining them. Each number compares the resin facing those amino acids there with the resin facing them here, so 1.00 means no change.` }),
    row.ring === 1 ? el('button', { type: 'button', class: 'compare-link', text: `Compare ${row.id} across structures`, onclick: () => actions.onCompare(row) }) : null,
    told.length ? el('p', { class: 'fact-note', text: told.map(place =>
      `${headOf(place.entry).replace(/ \(.*/, '')}: ${RELATIONS[place.relation] || place.relation}${place.relation === 'no counterpart' && place.reason ? ` (${place.reason})` : ''}${place.fate.pockets && place.fate.pockets.length > 1 ? ` as ${new Intl.ListFormat('en-US').format(place.fate.pockets)}` : ''}`).join('. ') + '.' }) : null,
    moved.length ? el('p', { class: 'fact-note', text: `This pocket changes by more than 1.55-fold in ${moved.map(place => `the ${nameOf(place.entry)}`).join(' and ')}. Between the two double hexamers, 95% of pockets stay within that limit. Six pockets of the inactive double hexamer and five of the active single hexamer pass it, ten in all because M5-018 is on both lists. Some of the ten are probably chance: the limit lets through one unchanged pocket in twenty, about seven of the 146 compared. The change could also come from an error in the structure of the active single hexamer, which was solved once at 4.7 Å.` }) : null,
    thin.length ? el('p', { class: 'fact-note', text: `${thin.map(place => `The model of the ${nameOf(place.entry)} holds ${place.modeled}% of its lining`).join('. ')}, so part of the difference may come from the missing pieces.` }) : null]);
}

function showList(page, rows, subunit, counts, onlyPartners, shown, gap, onChoose) {
  // VIEW: One card per pocket; returns each card's canvas so its picture can be drawn (TERMINAL)
  page.tabs.forEach((tab, i) => {
    const entry = page.subunits[i];
    tab.setAttribute('aria-pressed', String(!gap.open && entry.subunit === subunit));
    tab.textContent = `Mcm${entry.subunit} (${counts[entry.subunit] || 0})`;
    tab.disabled = !counts[entry.subunit];
  });
  page.gapTab.setAttribute('aria-pressed', String(gap.open));
  page.gapTab.textContent = `The gap (${gap.count})`;
  page.gapGroup.hidden = !gap.count;
  page.only.checked = onlyPartners;
  page.only.disabled = shown.length > 0;
  const kept = shown.length ? ` that ${shown.join(' or ')} reaches` : onlyPartners ? ' with partner atoms' : '';
  page.note.textContent = gap.open
    ? `${rows.length} pockets sit in the gap between the two rings, all drawn at one scale.`
    : rows.length
    ? `${rows.length} ${rows.length === 1 ? 'pocket' : 'pockets'} on Mcm${subunit}${kept}, all drawn at one scale.`
    : `No pocket on Mcm${subunit}${kept}.`;
  const cards = rows.map(row => ({ row, canvas: el('canvas', { 'aria-hidden': 'true' }) }));
  page.list.replaceChildren(...cards.map(({ row, canvas }) => el('button', { type: 'button', 'data-key': row.key, onclick: () => onChoose(row) }, [
    canvas, row.id,
    el('span', { text: `${row.volume.toLocaleString('en-US')} Å³${row.showRing || gap.open ? ` · ring ${row.ring}` : ''}` }),
    row.atoms ? el('span', { class: 'has-partner', text: Object.keys(row.partners).join(', ') }) : null])));
  page.list.scrollTop = page.list.scrollLeft = 0;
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
    const left = card.offsetLeft - page.list.offsetLeft;     // on a phone the list is one row
    if (left < page.list.scrollLeft || left + card.offsetWidth > page.list.scrollLeft + page.list.clientWidth) page.list.scrollLeft = left - 8;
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

export { buildPage, showStep, showPanelKeys, showState, showColoring, showPartnerFacts, showGapFacts, showFacts, showList, markCard, showScale, showMessage };
