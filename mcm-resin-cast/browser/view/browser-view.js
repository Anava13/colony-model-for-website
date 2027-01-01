/* Browser view: the step bar, captions, facts, filters and list. */

import { el } from '../../../shared/view/dom.js';
import { STACKED } from '../../../shared/view/touch.js';
import { CLASSES, COLORINGS, FEATURES, PARTNERS, OPEN_RING, SHOWN_PARTNERS, STATES, headOf, nameOf, titleOf } from '../model/palette.js';
import { ORIGIN_STEPS } from '../model/origin-steps.js';

function buildPage(root, { guide, orders, subunits, colors, featured }, actions) {
  // VIEW: Build the page elements once and return them. featured lists the features that span several
  //       subunits where the plain browser lists the subunits (TERMINAL)
  const cells = ORIGIN_STEPS.map(step => {
    const picture = el('span', { class: 'origin-art' });
    picture.innerHTML = step.art;                  // fixed drawings from this file, no text from the data
    const words = el('span', { class: 'structure-words' }, [
      el('strong', { text: headOf(step.entry) }), el('span', { text: step.name })]);
    return el('button', { type: 'button', class: 'structure', title: step.note, 'data-entry': step.entry, onclick: () => actions.onState(step.entry) }, [picture, words]);
  });
  const stateNote = el('p', { class: 'figure-caption' });
  const steps = guide.slice(0, -1).map((step, i) => el('button', { type: 'button', onclick: () => actions.onStep(i) }, [el('span', { text: String(i + 1) }), ' ', el('span', { class: 'step-name', text: step.label })]));
  const canvas = el('canvas', { role: 'img', tabindex: '0' });
  const message = el('p', { class: 'stage-message', text: 'Loading the 3D data (about 2 MB)' });
  const scale = el('span', { class: 'scale-bar', text: '10 Å' });
  const reset = el('button', { type: 'button', class: 'view-reset', text: 'Reset zoom', hidden: '', onclick: actions.onReset });
  const panes = [['both', 'Both'], ['left', 'Left'], ['right', 'Right']].map(([id, text]) =>
    el('button', { type: 'button', 'data-pane': id, 'aria-pressed': String(id === 'both'), text, onclick: () => actions.onPane(id) }));
  const hint = matchMedia('(pointer: coarse)').matches ? 'Drag to turn, pinch to zoom' : 'Drag to turn both';
  const leftName = el('p', { class: 'panel-name' });
  const rightName = el('p', { class: 'panel-name' });
  const title = el('h3', { class: 'step-title' });
  const text = el('p', { class: 'prose' });
  const back = el('button', { type: 'button', text: 'Back', onclick: actions.onBack });
  const next = el('button', { type: 'button', class: 'primary', text: 'Next', onclick: actions.onNext });
  const toTool = el('button', { type: 'button', class: 'to-tool', text: `Open this ${featured ? 'feature' : 'pocket'} in the Explorer`, onclick: actions.onTool });
  const facts = el('section', { class: 'pocket-facts', 'aria-live': 'polite' });
  const tabs = subunits.map(({ subunit }) => el('button', {
    type: 'button', text: `Mcm${subunit}`, style: `border-bottom-color:${colors[subunit]}`, onclick: () => actions.onSubunit(subunit)
  }));
  const featureTabs = FEATURES.map(({ id, color }) => el('button', {
    type: 'button', class: 'feature-tab', style: `border-bottom-color:${color}`, onclick: () => actions.onTab(id) }));
  const order = el('select', { id: `${root.id}-order`, onchange: () => actions.onOrder(order.value) }, orders.map(({ id, label }) => el('option', { value: id, text: label })));
  const only = el('input', { type: 'checkbox', onchange: () => actions.onOnly(only.checked) });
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
    featured
      ? el('div', { role: 'group', 'aria-label': 'Feature' }, [el('span', { class: 'filter-name', text: 'Feature (pockets)' }), el('div', { class: 'choices feature-tabs' }, featureTabs)])
      : el('div', { role: 'group', 'aria-label': 'Subunit' }, [el('span', { class: 'filter-name', text: 'Subunit (pockets)' }), el('div', { class: 'choices subunit-tabs' }, tabs)]),
    el('div', {}, [el('label', { class: 'filter-name', for: `${root.id}-order`, text: 'Order' }), order]),
    el('label', { class: 'check' }, [only, 'Only pockets with partner atoms']),
    note, list]);

  const options = el('div', { class: 'explorer-options' }, [
    el('div', {}, [
      el('span', { class: 'filter-name', text: 'Color the surface by' }),
      el('div', { class: 'choices', role: 'group', 'aria-label': 'Color the surface by' }, colorings),
      legend, boundaryNote]),
    featured ? null : el('div', {}, [
      el('span', { class: 'filter-name', text: 'Partner proteins in this structure' }),
      el('div', { class: 'choices', role: 'group', 'aria-label': 'Partner proteins' }, partners),
      partnerNote])].filter(Boolean));

  const optionsFold = el('details', { class: 'fold' }, [el('summary', { text: featured ? 'Color the surface' : 'Color the surface or add partner proteins' }), options]);
  const factsFold = el('details', { class: 'fold' }, [el('summary', { text: featured ? 'Measurements of this feature' : 'Measurements of this pocket' }), facts]);
  const stacked = matchMedia(STACKED);             // the folds close in one column only; a wide page has no way to open them
  const setFolds = () => { optionsFold.open = !stacked.matches; factsFold.open = featured || !stacked.matches; };
  stacked.addEventListener('change', setFolds);
  setFolds();

  root.append(
    el('ol', { class: 'steps', 'aria-label': 'Guide', style: `--n:${steps.length}` }, steps.map(button => el('li', {}, [button]))),
    el('div', { class: 'explorer' }, [
      el('div', { class: 'explorer-bar' }, [
        el('span', { class: 'filter-name', text: 'Structure, in the order an origin fires' }),
        el('div', { class: 'structures', role: 'group', 'aria-label': 'Structure' }, cells),
        stateNote]),
      el('div', { class: 'explorer-body' }, [
        el('div', { class: 'cast-view pocket-view' }, [canvas, scale,
          el('span', { class: 'view-hint', text: hint }), reset,
          el('div', { class: 'pane-switch', role: 'group', 'aria-label': 'Pictures on show' }, panes),
          el('div', { class: 'panel-names' }, [leftName, rightName]), message]),
        el('div', { class: 'explorer-side' }, [guideText, picker, el('div', { class: 'cast-controls' }, [back, next]), toTool])]),
      optionsFold, factsFold]));
  return { steps, canvas, message, scale, leftName, rightName, legend, colorings, partners, partnerNote, cells, stateNote,
    options: optionsFold, toTool, reset, panes, picker, title, text, back, next, facts, tabs, featureTabs, subunits, only, note, list };
}

function showStep(page, guide, index) {
  // VIEW: Caption and step bar for one guided step (TERMINAL)
  page.title.textContent = guide[index].title;
  page.text.textContent = guide[index].text;
  page.back.disabled = index === 0;
  page.next.hidden = index >= guide.length - 2;             // the last entry belongs to the Explorer
  page.toTool.classList.toggle('primary', index === guide.length - 2);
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

function showPane(page, pane, zoom) {
  // VIEW: Which of the two pictures is on show, and the way back from a closer look (TERMINAL)
  page.canvas.parentElement.dataset.pane = pane;
  page.panes.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.pane === pane)));
  page.reset.hidden = zoom < 1.02;
}

function showState(page, entries, entry, open) {
  // VIEW: Which structure the pockets on show were cast from. open names the feature on show and the
  //       structures that have it, and then only those are offered; ajar is true while the open gate is on show (TERMINAL)
  const chosen = STATES.find(state => state.entry === entry);
  page.only.parentElement.hidden = Boolean(open) || !PARTNERS.some(one => one.source === entry);
  page.options.hidden = Boolean(open && open.ajar);     // no pocket is on show to color
  page.cells.forEach(cell => {
    const mine = cell.dataset.entry;
    cell.hidden = Boolean(open) && !open.entries.includes(mine);
    cell.disabled = !entries.includes(mine);
    cell.setAttribute('aria-pressed', String(mine === entry));
  });
  page.cells[0].parentElement.dataset.shown = page.cells.filter(cell => !cell.hidden).length;
  page.stateNote.textContent = !open ? chosen.note : {
    gap: 'The gap lies between two rings, so only the two double hexamers have it.',
    channel: chosen.rings > 1
      ? 'Each ring has a side channel of its own. Both are drawn as shapes, and the pockets listed are those of ring 1.'
      : 'Every ring has a side channel, including the active single hexamer.',
    gate: 'Every ring has a gate, between Mcm2 and Mcm5. It is partly open in the loading single hexamer and shut in the other three.'
  }[open.feature];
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
    : 'This structure was solved without partner proteins. Cdt1 is on the loading single hexamer (5V8F). Cdc7 and Dbf4 are on the DDK-bound double hexamer (7P5Z). Cdc45 and GINS are on the active single hexamer (3JC5).';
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
  page.facts.classList.remove('of-feature');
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

function showFeatureFacts(page, feature, found, entries, colors, actions) {
  // VIEW: One feature that spans several subunits as one thing, with a way into each of its pockets (TERMINAL)
  const fact = (name, value, notes) => el('div', {}, [el('p', { class: 'fact-name', text: name }),
    value ? el('p', { class: 'fact-value', text: value }) : null,
    ...notes.map(text => el('p', { class: 'fact-note', text }))]);
  const home = nameOf(found.entry), number = value => value.toLocaleString('en-US');
  const count = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][found.pockets.length] || found.pockets.length;
  const classes = CLASSES.map((entry, i) => [entry, found.classes[i]]).filter(([, share]) => share > 0);
  const told = { gap: tellGap, channel: tellChannel, gate: tellGate }[feature]();
  page.facts.classList.add('of-feature');
  page.facts.replaceChildren(...[
    el('div', { class: 'fact-head' }, [el('h3', { text: told.title }), el('p', { class: 'fact-note', text: told.place })]),
    el('div', { class: 'fact-stack' }, told.sizes.map(size => fact(...size))),
    el('div', {}, [el('p', { class: 'fact-name', text: 'Open one of its pockets' }),
      el('div', { class: 'partner-row' }, found.pockets.map(row => el('button', {
        type: 'button', class: 'feature-pocket', style: `--mark:${colors.get(row.key)}`, 'data-key': row.key,
        onclick: () => actions.onPocket(row) }, [el('i', {}), `${row.id}${feature === 'gap' ? `, ring ${row.ring}` : ''}: ${feature === 'gate' ? row.sides.map(share => `${share}%`).join(' and ') : `${row.shares[feature]}%`}`]))),
      ...told.shares.map(text => el('p', { class: 'fact-note', text }))]),
    el('div', {}, [fact(...told.way), feature === 'gate' ? el('div', { class: 'partner-row' }, [el('button', { type: 'button', class: 'show-open', text: 'Show the gate open', onclick: actions.onOpen })]) : null].filter(Boolean)),
    el('div', {}, [el('p', { class: 'fact-name', text: 'Amino acids around it' }),
      el('div', { class: 'share-bar' }, classes.map(([entry, share]) => el('i', {
        style: `background:${entry.color};flex:${share}`, title: `${entry.name} ${share}%` }))),
      el('p', { class: 'fact-note', text: classes.map(([entry, share]) => `${entry.name} ${share}%`).join(', ') }),
      el('p', { class: 'fact-note', text: `Facing most of it: ${found.lining.slice(0, 5).join(', ')}.` })]),
    el('div', {}, [el('p', { class: 'fact-name', text: told.across }),
      el('div', { class: 'partner-row' }, entries.map(entry => el('button', {
        type: 'button', 'aria-pressed': String(entry === found.entry),
        text: `${headOf(entry)}${entry === found.entry ? ': shown' : ''}`, onclick: () => actions.onState(entry) }))),
      el('p', { class: 'fact-note', text: told.compared })])]);
  page.canvas.setAttribute('aria-label', `${told.title} of the ${home}, and the ${count} pockets in its place.`);

  function tellGap() {
    // MODEL: What is said of the gap between the two rings (TERMINAL)
    return {
      title: 'The gap between the two rings',
      place: `The inter-ring gap of the ${titleOf(found.entry)}. It lies on the side of Mcm2, Mcm4 and Mcm6, where the rings lean apart.`,
      sizes: [['Volume', `${number(found.volume)} Å³`, [found.reference
        ? `Enough space for some ${number(Math.round(found.volume / 3000) * 100)} water molecules. The ${count} pockets total ${number(found.total)} Å³, because they also hold resin around the gap.`
        : `Measured by the same rule as the gap of the ${titleOf(entries[0])}. Nearly all of this shape lies in three of the ${count} pockets listed here. The other three sit in the same place, past passages too narrow for the ball.`,
      'The outline depends on the ball that finds it, which has a radius of 5 Å. From 4.8 to 5.2 Å the volume stays within 3%. At 4.6 Å the ball floods into 24 pockets of the DDK-bound double hexamer. At 5.4 Å the gap of the inactive one splits.']]],
      shares: [found.reference ? 'Each percentage is the share of the gap inside that pocket.'
        : `Each percentage is the share of the space of the gap in the ${nameOf(entries[0])} that the pocket fills. Together, all pockets of the ${home} fill ${found.pocketed}% of that space.`,
      ...(found.pockets.some(row => row.id.startsWith('R2')) ? ['A name starting with R2 is a pocket of the second ring, with its number in the cast.'] : [])],
      way: ['Way in from outside', `about ${Math.round(found.radius * 2)} Å across`, [
        'The widest ball that can travel through the gap to the center of the pair, with DNA and partner proteins left out. The cast measures the opening. It does not show that anything passes through.']],
      across: 'The gap in the two double hexamers',
      compared: 'The gap holds 36,425 Å³ in the inactive double hexamer and 21,961 Å³ in the DDK-bound one, where the way in is also narrower, about 9 Å against 11 Å. The two were solved separately, so neither difference can be credited to DDK.'
    };
  }

  function tellGate() {
    // MODEL: What is said of the gate between Mcm2 and Mcm5 (TERMINAL)
    const { 10: loose, 30: strict } = found.counts, chosen = STATES.find(state => state.entry === found.entry);
    return {
      title: 'The gate between Mcm2 and Mcm5',
      place: `The seam where the ring opens during loading, ${chosen.gate || 'shut'} in the ${titleOf(found.entry)}. Mcm2 and Mcm5 of the ring shown are in color.`,
      sizes: [['Pockets in the gate', String(found.pockets.length), [
        `Mcm2 and Mcm5 each supply at least ${found.cutoff}% of the lining of these pockets. That cutoff is a choice. At 10% the gate would hold ${loose} pockets, and at 30% it would hold ${strict}.`]],
      ['Volume of those pockets', `${number(found.volume)} Å³`, [
        'A seam has no single space to measure, so this is the sum of whole pockets, including the parts that reach past the gate.']]],
      shares: ['The two percentages are how much of the lining Mcm2 and Mcm5 supply, in that order.'],
      way: ['Amino acids touching across it', `${found.seam.tip.touching} and ${found.seam.motor.touching}`, [
        `The first count is for the N-terminal tier, the second for the motor tier. An amino acid counts when its backbone lies within 6 Å of the other subunit. At each of the other five seams of this ring, at least ${Math.min(found.seam.tip.fewest, found.seam.motor.fewest)} touch in either tier.`]],
      across: 'The gate in the four structures',
      compared: 'The gate holds 7 pockets in the loading single hexamer, 12 in the inactive double hexamer, 10 in the DDK-bound one and 17 in the active single hexamer. The four were solved separately, so the differences in count cannot be credited to a partner or to activation.'
    };
  }

  function tellChannel() {
    // MODEL: What is said of the side channel (TERMINAL)
    return {
      title: 'The side channel',
      place: `The space between the two tiers of ring 1 in the ${titleOf(found.entry)}. All six subunits line it. Papers use the name for the openings between the tiers, which are only part of this space.`,
      sizes: [['Way round the ring', `${found.arc}° of 360°`, [
        `The longest stretch that a ball of 5 Å radius fills without a break covers ${found.unbroken}°. The channel narrows between the stretches.`]],
      ['Volume', `${number(found.volume)} Å³`, [
        `The ${count} pockets total ${number(found.total)} Å³, because they also reach above, below or outside the channel.`,
        'The volume depends on where the channel is said to end. Here every point lies within 10 Å of both tiers. A limit of 8 Å halves the volume, and one of 12 Å raises it by half.']]],
      shares: ['Each percentage is the share of the channel inside that pocket. Pockets holding less than 1% are left out.'],
      way: ['Widest way to the central channel', `about ${Math.round(found.radius * 2)} Å across`, [
        `The widest ball that can travel from outside, through the side channel, to the channel that holds the DNA. It passes between Mcm${found.between[0]} and Mcm${found.between[1]}. DNA and partner proteins were left out.`,
        'All three models lack at least 12 amino acids of Mcm2 and 45 of Mcm6 where their chains cross from one tier to the other, so an opening beside either subunit may be narrower than measured.']],
      across: 'The side channel in the three structures',
      compared: 'The channel holds 31,539 Å³ in the inactive double hexamer, 31,962 Å³ in the DDK-bound one and 30,995 Å³ in the active single hexamer. The three were solved separately, so no difference between them can be credited to activation or to a partner.'
    };
  }
}

function showOpenGate(page, shut, open, actions) {
  // VIEW: How far apart Mcm2 and Mcm5 stand in the open ring, against the structure beside it (TERMINAL)
  const fact = (name, value, note) => el('div', {}, [
    el('p', { class: 'fact-name', text: name }), el('p', { class: 'fact-value', text: value }), el('p', { class: 'fact-note', text: note })]);
  page.facts.classList.add('of-feature');
  page.facts.replaceChildren(
    el('div', { class: 'fact-head' }, [el('h3', { text: `The gate ${STATES.find(state => state.entry === shut.entry).gate || 'shut'}, then open` }),
      el('div', { class: 'partner-row' }, [el('button', { type: 'button', class: 'whole-feature', text: 'The pockets of the gate on the left', onclick: actions.onShut })]),
      el('p', { class: 'fact-note', text: `On the left, one ring of the ${titleOf(shut.entry)}. On the right, the ${OPEN_RING.name} (${OPEN_RING.entry}), a single ring with Cdt1 attached, solved before it meets DNA. Cdt1 is not drawn.` })]),
    fact('N-terminal tier', `${shut.seam.tip.touching} left, ${open.seam.tip.touching} right`, `Amino acids whose backbone lies within 6 Å of the other subunit, in the tier where two rings meet. In the open ring, the two backbones come no closer than ${open.seam.tip.gate} Å.`),
    fact('Motor tier', `${shut.seam.motor.touching} left, ${open.seam.motor.touching} right`, `The same count in the tier of the motor domains. In the open ring, the two backbones come within ${open.seam.motor.gate} Å.`),
    fact('The other five seams', `at least ${Math.min(open.seam.tip.fewest, open.seam.motor.fewest)}`, 'The same count at each of the other seams of the open ring, in either tier. Only the seam between Mcm2 and Mcm5 is open.'),
    fact('Pockets of the open gate', 'not cast', `The model of ${OPEN_RING.entry} holds the backbone of each chain with only the first atom of its side chains. A cast of it would show pockets that side chains fill, so its pockets could not be compared with the others.`));
  page.canvas.setAttribute('aria-label', `One ring of the ${nameOf(shut.entry)}, beside the ${OPEN_RING.name} with its gate open, at the same angle and scale.`);
}

function showFacts(page, row, partner, places, parts, actions) {
  // VIEW: What is known about the chosen pocket, the features it holds part of, and the way to its neighbors in the list (TERMINAL)
  const fact = (name, value, note) => el('div', {}, [
    el('p', { class: 'fact-name', text: name }), el('p', { class: 'fact-value', text: value }), el('p', { class: 'fact-note', text: note })]);
  const place = `Mcm${row.subunit}${row.showRing ? ` of ring ${row.ring}` : ''}`;
  const names = Object.entries(row.partners).sort((a, b) => b[1] - a[1]);
  const classes = CLASSES.map((entry, i) => [entry, row.classes[i]]).filter(([, share]) => share > 0);
  page.facts.classList.remove('of-feature');
  page.facts.replaceChildren(
    el('div', { class: 'fact-head' }, [el('h3', { text: `${row.id} on ${place}` }),
      el('div', { class: 'partner-row' }, [
        el('button', { type: 'button', text: 'Previous', onclick: actions.onPrevious }),
        el('button', { type: 'button', text: 'Next pocket', onclick: actions.onFollowing }),
        partner && actions.onWhole ? el('button', { type: 'button', text: `All of ${partner}`, onclick: actions.onWhole }) : null,
        ...parts.map(feature => el('button', { type: 'button', class: 'whole-feature',
          text: `The whole ${FEATURES.find(one => one.id === feature).name}`, onclick: () => actions.onFeature(feature) }))].filter(Boolean)),
      ...parts.map(feature => el('p', { class: 'fact-note', text: feature === 'gate'
        ? `Part of the gate between Mcm2 and Mcm5, which supply ${row.sides[0]}% and ${row.sides[1]}% of its lining.`
        : feature === 'channel'
        ? `Part of the side channel between the two tiers. It holds ${row.shares.channel}% of that space.`
        : row.entry === '5BK4'
          ? `Part of the gap between the two rings. It holds ${row.shares.gap}% of that space.`
          : `Part of the gap between the two rings. It fills ${row.shares.gap}% of the space the gap takes up in the inactive double hexamer (5BK4).` }))]),
    fact('Volume', `${row.volume.toLocaleString('en-US')} Å³`,
      `${row.ring === 1 || row.extra ? `Number ${row.rank} of ${row.of} on ${place} by size.` : ''}${row.home && row.home !== row.subunit ? ` The pocket is named for Mcm${row.subunit}, although Mcm${row.home} lines more of it in this structure.` : ''}`),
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
    row.ring === 1 && STATES.find(state => state.entry === row.entry).compared !== false ? el('button', { type: 'button', class: 'compare-link', text: `Compare ${row.id} across structures`, onclick: () => actions.onCompare(row) }) : null,
    told.length ? el('p', { class: 'fact-note', text: told.map(place =>
      `${headOf(place.entry).replace(/ \(.*/, '')}: ${RELATIONS[place.relation] || place.relation}${place.relation === 'no counterpart' && place.reason ? ` (${place.reason})` : ''}${place.fate.pockets && place.fate.pockets.length > 1 ? ` as ${new Intl.ListFormat('en-US').format(place.fate.pockets)}` : ''}`).join('. ') + '.' }) : null,
    moved.length ? el('p', { class: 'fact-note', text: `This pocket changes by more than 1.55-fold in ${moved.map(place => `the ${nameOf(place.entry)}`).join(' and ')}. Between the two double hexamers, 95% of pockets stay within that limit. Six pockets of the inactive double hexamer and five of the active single hexamer pass it, ten in all because M5-018 is on both lists. Some of the ten are probably chance: the limit lets through one unchanged pocket in twenty, about seven of the 146 compared. The change could also come from an error in the structure of the active single hexamer, which was solved once at 4.7 Å.` }) : null,
    thin.length ? el('p', { class: 'fact-note', text: `${thin.map(place => `The model of the ${nameOf(place.entry)} holds ${place.modeled}% of its lining`).join('. ')}, so part of the difference may come from the missing pieces.` }) : null]);
}

function showList(page, rows, subunit, counts, onlyPartners, shown, features, onChoose) {
  // VIEW: One card per pocket; returns each card's canvas so its picture can be drawn (TERMINAL)
  page.tabs.forEach((tab, i) => {
    const entry = page.subunits[i];
    tab.setAttribute('aria-pressed', String(entry.subunit === subunit));
    tab.textContent = `Mcm${entry.subunit} (${counts[entry.subunit] || 0})`;
    tab.disabled = !counts[entry.subunit];
  });
  page.featureTabs.forEach((tab, i) => {
    const { id, tab: name } = FEATURES[i];
    tab.setAttribute('aria-pressed', String(Boolean(features) && features.open === id));
    tab.textContent = features && features.counts[i] ? `${name} (${features.counts[i]})` : name;
  });
  page.only.checked = onlyPartners;
  page.only.disabled = shown.length > 0;
  const kept = shown.length ? ` that ${shown.join(' or ')} reaches` : onlyPartners ? ' with partner atoms' : '';
  page.note.textContent = features
    ? `${rows.length} pockets ${features.open === 'gate' ? 'lie in' : 'hold part of'} the ${FEATURES.find(one => one.id === features.open).name}, all drawn at one scale.`
    : rows.length
    ? `${rows.length} ${rows.length === 1 ? 'pocket' : 'pockets'} on Mcm${subunit}${kept}, all drawn at one scale.`
    : `No pocket on Mcm${subunit}${kept}.`;
  const cards = rows.map(row => ({ row, canvas: el('canvas', { 'aria-hidden': 'true' }) }));
  page.list.replaceChildren(...cards.map(({ row, canvas }) => el('button', { type: 'button', 'data-key': row.key, onclick: () => onChoose(row) }, [
    canvas, row.id,
    el('span', { text: `${row.volume.toLocaleString('en-US')} Å³${row.showRing || features && features.open === 'gap' ? ` · ring ${row.ring}` : ''}` }),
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
  page.scale.hidden = pixels === 0;
  page.scale.style.width = `${pixels}px`;
}

function showMessage(page, text) {
  // VIEW: Text over the pictures; an empty string hides it (TERMINAL)
  page.message.textContent = text;
  page.message.hidden = text === '';
}

export { buildPage, showStep, showPanelKeys, showPane, showState, showColoring, showPartnerFacts, showFeatureFacts, showOpenGate, showFacts, showList, markCard, showScale, showMessage };
