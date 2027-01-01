/* Browser controller: loads the data, keeps the page state, and passes the
   reader's choices to the pictures, the facts and the list. */

import { watchPinch, keepInSight } from '../../../shared/view/touch.js';
import { SUBUNIT_COLORS } from '../../animation/model/chapters.js';
import { loadSceneFile } from '../../animation/model/scene-file.js';
import { ORDERS, loadCatalog, listPockets, countPockets, listFeature, shadePockets, listReached, findPocket, findById,
  acrossStates } from '../model/catalog.js';
import { createPocketStage } from '../view/pocket-stage.js';
import { FEATURES, FIRST, NEUTRAL, OPEN_RING, PARTNERS, SHOWN_PARTNERS, STATES, titleOf } from '../model/palette.js';
import { buildPage, showStep, showPanelKeys, showPane, showState, showColoring, showPartnerFacts, showFeatureFacts, showOpenGate, showFacts,
  showList,
  markCard, showScale, showMessage } from '../view/browser-view.js';

const DATA = name => new URL(`../../data/${name}`, import.meta.url);

async function loadMarks(url) {
  // MODEL: Two bytes for each point of each pocket surface (TERMINAL)
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`The surface marks did not load (${response.status}).`);
  const packed = await response.arrayBuffer();
  const start = new Uint8Array(packed, 0, 2);
  const zipped = start[0] === 0x1f && start[1] === 0x8b;   // a server may have unzipped it already
  return new Uint8Array(zipped
    ? await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    : packed);
}
const SUBUNITS = [2, 3, 4, 5, 6, 7].map(subunit => ({ subunit }));
const PITCH = 0.32, GATE_PITCH = 0.15, TURN_TIME = 700, CARDS_PER_FRAME = 8;
const RING_WORDS = [{ id: 'ring:1', label: 'ring 1, as glass', color: '#4a74a8' },
  { id: 'ring:2', label: 'ring 2', color: '#9c6f28' }];
const ONE_RING = [{ id: 'ring:1', label: 'the ring, as glass', color: '#6b7585' }];
const SUBUNIT_WORD = { id: 'subunits', label: 'each subunit in its own color' };
const OFF_AT_FIRST = ['subunits', 'feature:pockets', ...FEATURES.map(one => `other:${one.id}`)];   // switches that start struck through, because the plain picture is the calmer one

async function startBrowser(root, sceneFile, { guide, featured = false, onTool, onCompare, onFeature }) {
  // CONTROLLER: Build the page, load the data, then follow the reader
  //             sceneFile is the ring geometry the lesson above has already loaded
  //             onTool runs when the reader asks to see what a guided step shows in the Explorer
  //             onCompare takes a structure and a pocket ID to the side-by-side comparison
  //             featured opens the features that span several subunits in place of the subunits;
  //             without it, onFeature takes a feature and a structure to the part that shows them
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const state = { view: 'pocket', group: featured ? FEATURES[0].id : 'subunit', step: 0, entry: FIRST, ring: 1, subunit: 0, pocket: 0, partner: null,
    partners: [], coloring: 'subunit', off: new Set(OFF_AT_FIRST),
    order: 'volume', only: false, yaw: 0, pitch: PITCH, zoom: 1, pane: 'both', turning: 0, listing: 0 };
  const FREE = guide.length - 1;                   // the entry of the guide where the Explorer starts
  const kept = { step: 0, tool: null };            // where the reader left the lesson and the Explorer
  let stage = null, catalog = null;
  const page = buildPage(root, { guide, orders: ORDERS, subunits: SUBUNITS, colors: SUBUNIT_COLORS, featured }, {
    onStep: goToStep,
    onBack: () => goToStep(state.step - 1),
    onNext: () => goToStep(state.step + 1),
    onSubunit: subunit => { state.only = false; browse(subunit); },
    onTab: feature => showFeature(feature),
    onOrder: order => { state.order = order; refreshList(); },
    onOnly: only => { state.only = only; browse(state.subunit); },
    onColoring: coloring => { state.coloring = coloring; refreshColoring(); refresh(); },
    onPartner: name => togglePartner(name),
    onState: entry => goToState(entry),
    onToggle: id => togglePart(id),
    onTool: () => onTool(),
    onPane: pane => { state.pane = pane; refresh(); },
    onReset: () => { state.zoom = 1; refresh(); }
  });
  showStep(page, guide, 0);
  try {
    const [scene, partners, pocketFile, marks, gapFile, gapMarks, channelFile, channelMarks, openFile, rows] = await Promise.all([
      sceneFile || loadSceneFile(DATA('scene.bin.gz')), loadSceneFile(DATA('partners.bin.gz')),
      loadSceneFile(DATA('states/pockets.bin.gz')), loadMarks(DATA('states/surface.bin.gz')),
      loadSceneFile(DATA('states/gap.bin.gz')), loadMarks(DATA('states/gap_surface.bin.gz')),
      loadSceneFile(DATA('states/channel.bin.gz')), loadMarks(DATA('states/channel_surface.bin.gz')),
      loadSceneFile(DATA('states/gate.bin.gz')),
      loadCatalog(DATA('states/details.json'), DATA('states/gap.json'), DATA('states/channel.json'), DATA('states/gate.json'))]);
    catalog = rows;
    stage = createPocketStage(page.canvas, { scene, partners, pockets: pocketFile, marks, features: [[gapFile, gapMarks], [channelFile, channelMarks]], open: openFile }, SUBUNIT_COLORS);
    await stage.prepare();
  } catch (error) {
    showMessage(page, `The 3D view could not start. ${error.message}`);
    return;
  }
  showMessage(page, '');
  refreshStructures();
  refreshColoring();
  goToStep(0);
  new ResizeObserver(fitStage).observe(page.canvas);
  watchPointer();
  keepInSight(root, page.canvas, 'mcm-resin-cast:scroll', button => Boolean(button.closest('.steps, .panel-names, .to-tool')));
  page.canvas.addEventListener('webglcontextrestored', refresh);   // a phone drops the picture while the browser is in the background
  watchNarrow();
  root.dataset.mode = 'lesson';
  return { showFeature, enterTool, leaveTool };

  // === SUB-CONTROLLERS ===

  function goToStep(index) {
    // SUB-CONTROLLER: Show one guided step and the pocket it describes
    if (!stage) return;
    state.step = index;
    resetSwitches();
    showStep(page, guide, index);
    const step = guide[index];
    if (step.entry !== state.entry) setState(step.entry);
    if (step.feature) {
      state.coloring = 'subunit';
      if (step.open) openGate(); else openFeature(step.feature);
      return;
    }
    const row = findById(catalog, state.entry, step.id, step.ring || 1);
    if (!row) return;
    if (state.only && !row.atoms) state.only = false;
    state.partners = step.partner ? [step.partner] : [];
    state.coloring = step.partner ? 'contact' : 'subunit';
    refreshColoring();
    choose(row, step.partner);
  }

  function enterTool(carry) {
    // SUB-CONTROLLER: Free choice of everything. carry keeps what the lesson has on show;
    //                 without it the reader finds the Explorer as they left it
    root.dataset.mode = 'tool';
    if (state.step !== FREE) kept.step = state.step;
    if (carry) {
      state.step = FREE;
      showStep(page, guide, FREE);
      refreshStructures();
      refreshList();
    } else if (kept.tool) restoreTool(kept.tool);
    else goToStep(FREE);
  }

  function leaveTool() {
    // SUB-CONTROLLER: Back to the guided step the reader left
    if (state.step !== FREE) return;
    const { view, group, entry, ring, subunit, pocket, partner, partners, coloring, only } = state;
    kept.tool = { view, group, entry, ring, subunit, pocket, partner, partners, coloring, only };
    root.dataset.mode = 'lesson';
    Object.assign(state, { only: false, pane: 'both' });
    goToStep(kept.step);
  }

  function restoreTool(was) {
    // SUB-CONTROLLER: Bring back what the Explorer last showed
    state.step = FREE;
    resetSwitches();
    showStep(page, guide, FREE);
    Object.assign(state, { group: was.group, partners: was.partners, coloring: was.coloring, only: was.only, listing: '' });
    setState(was.entry);
    if (was.view === 'open') openGate();
    else if (was.view === 'feature') openFeature(was.group);
    else if (was.view === 'partner') showWhole(was.partner);
    else choose(findPocket(catalog, keyOf(was)), was.partner);
  }

  function resetSwitches() {
    // SUB-CONTROLLER: Every element back on, and the ones that start off back off
    state.off.clear();
    OFF_AT_FIRST.forEach(id => state.off.add(id));
  }

  function browse(subunit) {
    // SUB-CONTROLLER: Open one subunit at the first pocket of its list
    if (!stage) return;
    const rows = chosenList(subunit);
    if (rows.length) { state.listing = 0; chooseFreely(rows[0]); }
    else { state.subunit = subunit; refreshStructures(); refreshList(); }
  }

  function chooseFreely(row) {
    // SUB-CONTROLLER: A pocket the reader picked, which ends the guide
    if (state.step !== FREE) {
      state.step = FREE;
      showStep(page, guide, state.step);
    }
    choose(row, null);
  }

  function choose(row, partner) {
    // SUB-CONTROLLER: Bring the pictures, facts and list to one pocket
    const listed = `${state.entry} ${featured ? state.group : row.subunit} ${state.only} ${state.partners}`;
    const moved = row.key !== keyOf(state);
    if (moved) state.zoom = 1;
    Object.assign(state, { view: 'pocket', ring: row.ring, subunit: row.subunit, pocket: row.pocket });
    state.partner = partner || state.partners.find(name => name in row.partners) || null;
    if (listed !== state.listing) { state.listing = listed; refreshList(); }
    else markCard(page, row.key);
    refreshStructures();
    refreshFacts();
    if (moved) turnTo(stage.faceOn(row.key));
    else refresh();
  }

  function keyOf({ entry, ring, subunit, pocket }) {
    // MODEL: The address of the pocket on show (TERMINAL)
    return `${entry}/${ring}/${subunit}/${pocket}`;
  }

  function setState(entry) {
    // SUB-CONTROLLER: Put one structure's cast in front, keeping only the partners solved with it
    state.entry = entry;
    state.partners = state.partners.filter(name => partnerBelongs(name, entry));
    if (!partnersHere().length) state.only = false;
    if (!partnersHere().length && state.coloring === 'contact') state.coloring = 'subunit';
    refreshStructures();
    refreshColoring();
  }

  function refreshStructures() {
    // SUB-CONTROLLER: Bring the structure buttons to the current choice
    showState(page, catalog.entries, state.entry, featured ? { feature: state.group, entries: featureEntries(state.group), ajar: state.view === 'open' } : null);
  }

  function featureEntries(feature) {
    // MODEL: The structures that have this feature; the gap needs two rings
    return catalog.entries.filter(entry => listFeature(catalog, feature, entry).length > 0);
  }

  function goToState(entry, id) {
    // SUB-CONTROLLER: Show the pocket this one became in another structure, or the nearest one
    if (!stage || entry === state.entry || !catalog.entries.includes(entry)) return;
    const was = findPocket(catalog, keyOf(state)), whole = state.view === 'feature', ajar = state.view === 'open';
    setState(entry);
    if (ajar) { openGate(); return; }
    if (whole) { showFeature(state.group); return; }
    const here = was && findById(catalog, entry, id || was.id, was.ring);
    state.listing = '';
    if (here && (!featured || here.shares && state.group in here.shares)) chooseFreely(here);
    else if (featured) showFeature(state.group);
    else browse(bestSubunit());
  }

  function partnerBelongs(name, entry) {
    // MODEL: Whether a partner was solved with the structure now on show (TERMINAL)
    return PARTNERS.find(one => one.name === name).source === entry;
  }

  function partnersHere() {
    // MODEL: The partners this structure holds, which are the only ones with a place in it (TERMINAL)
    return SHOWN_PARTNERS.filter(one => partnerBelongs(one.name, state.entry)).map(one => one.name);
  }

  function togglePartner(name) {
    // SUB-CONTROLLER: Switch one partner on or off, and show where it touches the surface
    if (!partnerBelongs(name, state.entry)) return;
    if (featured) { showBeside(name); return; }
    state.partners = state.partners.includes(name)
      ? state.partners.filter(entry => entry !== name) : [...state.partners, name];
    if (state.partners.length && state.coloring === 'subunit') state.coloring = 'contact';
    if (!state.partners.length && state.coloring === 'contact') state.coloring = 'subunit';
    refreshColoring();
    if (state.partners.includes(name)) showWhole(name); else browse(bestSubunit());
    
  }

  function showBeside(name) {
    // SUB-CONTROLLER: One partner over the pocket on show, on or off, while the reader stays on the feature
    const on = state.partner !== name;
    Object.assign(state, { partner: on ? name : null, partners: on ? [name] : [], coloring: on ? 'contact' : 'subunit' });
    refreshColoring();
    refreshFacts();
    refresh();
  }

  function bestSubunit() {
    // MODEL: The subunit to show: the one in front if the filter leaves it any, else the fullest
    const counts = countPockets(catalog, state.entry, state.only, state.partners);
    if (counts[state.subunit]) return state.subunit;
    return Number(Object.keys(counts).reduce((best, key) => (counts[key] > counts[best] ? key : best), '2'));
  }

  function chosenList(subunit) {
    // MODEL: The pockets the list shows for one subunit
    if (featured) return listFeature(catalog, state.group, state.entry, state.order);
    return listPockets(catalog, state.entry, subunit, state.order, state.only, state.partners);
  }

  function refreshColoring() {
    // SUB-CONTROLLER: Bring the scheme buttons and the key to the current choice
    showColoring(page, state.coloring, state.partners, featured ? state.partners : partnersHere());
  }

  function showWhole(partner) {
    // SUB-CONTROLLER: One partner in place, with every pocket its atoms reach
    const rows = listReached(catalog, state.entry, partner);
    if (!rows.length) return;
    state.zoom = 1;
    Object.assign(state, { view: 'partner', partner, ring: rows[0].ring, subunit: rows[0].subunit, pocket: rows[0].pocket });
    if (state.step !== FREE) { state.step = FREE; showStep(page, guide, state.step); }
    refreshStructures();
    showPartnerFacts(page, partner, rows, { onPocket: row => chooseFreely(row) });
    state.listing = '';
    refreshList();
    turnTo(stage.faceOn(rows[0].key));
  }

  function showFeature(feature, entry = state.entry) {
    // SUB-CONTROLLER: One feature as the reader asked for it, which ends the guide
    if (!stage) return;
    if (state.step !== FREE) { state.step = FREE; showStep(page, guide, state.step); }
    if (!featureEntries(feature).includes(entry)) [entry] = featureEntries(feature);
    if (entry !== state.entry) setState(entry);
    openFeature(feature);
  }

  function openFeature(feature) {
    // SUB-CONTROLLER: One feature that spans several subunits, with every pocket that holds part of it
    const rows = listFeature(catalog, feature, state.entry), [first] = rows;
    state.zoom = 1;
    Object.assign(state, { view: 'feature', group: feature, partner: null, partners: [], only: false,
      ring: first.ring, subunit: first.subunit, pocket: first.pocket, listing: '' });
    if (state.coloring === 'contact') state.coloring = 'subunit';
    rows.forEach(row => state.off.delete(`pocket:${row.key}`));
    refreshStructures();
    refreshColoring();
    showFeatureFacts(page, feature, catalog.features[feature][state.entry], featureEntries(feature), shadePockets(rows, SUBUNIT_COLORS),
      { onPocket: row => chooseFreely(row), onState: entry => goToState(entry), onOpen: () => openGate() });
    refreshList();
    turnTo(stage.faceOn(feature === 'channel' ? first.key : rows.map(row => row.key)));   // the channel goes all the way round, so its largest pocket faces the reader
  }

  function openGate() {
    // SUB-CONTROLLER: The gate of the structure on show, beside the ring that was solved with it open
    const rows = listFeature(catalog, 'gate', state.entry), [first] = rows;
    state.zoom = 1;
    Object.assign(state, { view: 'open', group: 'gate', partner: null, partners: [], only: false, coloring: 'subunit',
      ring: first.ring, subunit: first.subunit, pocket: first.pocket, listing: '' });
    refreshStructures();
    refreshColoring();
    showOpenGate(page, catalog.features.gate[state.entry], catalog.open, { onShut: () => showFeature('gate') });
    refreshList();
    turnTo(stage.faceOn(rows.map(row => row.key)), GATE_PITCH);
  }

  function refreshFacts() {
    // SUB-CONTROLLER: Facts for the chosen pocket, with its buttons
    const row = findPocket(catalog, keyOf(state));
    const places = acrossStates(catalog, row).filter(place => !featured || featureEntries(state.group).includes(place.entry));
    const parts = Object.keys(row.shares || {}).filter(feature => !featured || feature === state.group);
    showFacts(page, row, state.partner, places, parts, {
      onPrevious: () => stepThroughList(-1),
      onFollowing: () => stepThroughList(1),
      onPartner: name => togglePartner(name),
      onWhole: featured ? null : () => showWhole(state.partner),
      onFeature: feature => (featured ? showFeature(feature) : onFeature(feature, state.entry)),
      onState: (entry, id) => goToState(entry, id),
      onCompare: one => onCompare(one.entry, one.id)
    });

    function stepThroughList(move) {
      // SUB-CONTROLLER: The pocket before or after this one, wrapping at the ends
      const rows = chosenList(state.subunit);
      const place = rows.findIndex(one => one.key === keyOf(state));
      chooseFreely(rows[(place + move + rows.length) % rows.length]);
    }
  }

  function refreshList() {
    // SUB-CONTROLLER: Rebuild the list, then draw its pictures a few at a time
    if (!stage) return;
    const { subunit } = state;
    const rows = chosenList(subunit);
    const waiting = showList(page, rows, subunit, countPockets(catalog, state.entry, state.only, state.partners),
      state.only, state.partners, featured ? { open: state.group, counts: FEATURES.map(one => listFeature(catalog, one.id, state.entry).length) } : null,
      row => chooseFreely(row));
    const shades = featured ? shadePockets(listFeature(catalog, state.group, state.entry), SUBUNIT_COLORS) : new Map();
    const [first] = waiting;
    markCard(page, ['feature', 'open'].includes(state.view) ? null : keyOf(state));
    requestAnimationFrame(drawSome);

    function drawSome() {
      if (first && !first.canvas.isConnected) return;   // the list changed while this one was being drawn
      waiting.splice(0, CARDS_PER_FRAME).forEach(({ row, canvas }) => stage.drawThumbnail(canvas, row.key, shades.get(row.key) || SUBUNIT_COLORS[row.subunit]));
      if (waiting.length) requestAnimationFrame(drawSome);
    }
  }

  function turnTo(yaw, pitch = PITCH) {
    // SUB-CONTROLLER: Turn the short way round until the pocket faces the reader
    const from = { yaw: state.yaw, pitch: state.pitch };
    const way = Math.atan2(Math.sin(yaw - from.yaw), Math.cos(yaw - from.yaw));
    const started = performance.now(), turn = ++state.turning;
    if (still) { Object.assign(state, { yaw, pitch }); refresh(); return; }
    requestAnimationFrame(tick);

    function tick(now) {
      if (turn !== state.turning) return;
      const x = Math.min(1, Math.max(0, now - started) / TURN_TIME), eased = x * x * (3 - 2 * x);
      state.yaw = from.yaw + way * eased;
      state.pitch = from.pitch + (pitch - from.pitch) * eased;
      refresh();
      if (x < 1) requestAnimationFrame(tick);
    }
  }

  function togglePart(id) {
    // SUB-CONTROLLER: Switch one element of the pictures off or back on from its caption
    if (id === 'touch') {
      state.coloring = state.coloring === 'contact' ? 'subunit' : 'contact';
      refreshColoring();
    } else if (state.off.has(id)) state.off.delete(id);
    else state.off.add(id);
    refresh();
  }

  function refresh() {
    // SUB-CONTROLLER: Draw both pictures with their captions, then size the scale bar to match
    const reached = state.view === 'partner' ? listReached(catalog, state.entry, state.partner) : [];
    const gathered = featured ? listFeature(catalog, state.group, state.entry) : [];
    const shades = shadePockets(gathered, SUBUNIT_COLORS);
    showPanelKeys(page, panels(reached), state.off, id => togglePart(id));
    showPane(page, state.pane, state.zoom);
    showScale(page, stage.draw({ ...state, reached, shades }));

    function panels(held) {
      // MODEL: What each picture draws, named in the color it is drawn in (TERMINAL)
      const shownPartner = state.partner;
      const partnerColor = shownPartner ? PARTNERS.find(one => one.name === shownPartner).color : null;
      const cast = state.coloring === 'subunit' ? shades.get(keyOf(state)) || SUBUNIT_COLORS[state.subunit]
        : state.coloring === 'contact' ? NEUTRAL : null;
      const partnerItem = shownPartner
        ? [{ id: `partner:${shownPartner}`, label: shownPartner, color: partnerColor }] : [];
      const touchItem = shownPartner && state.coloring === 'contact'
        ? [{ id: 'touch', label: `where ${shownPartner} touches it`, color: partnerColor }] : [];
      const rings = ringWords();
      if (state.view === 'partner') {
        const subunits = new Set(held.map(row => row.subunit));
        const reachedItem = { id: 'pocket', color: subunits.size === 1 ? SUBUNIT_COLORS[[...subunits][0]] : null,
          label: `the ${held.length} ${held.length === 1 ? 'pocket' : 'pockets'} it reaches${subunits.size > 1 ? ', by subunit color' : ''}` };
        return {
          left: { lead: 'On the ring:', items: [...rings, SUBUNIT_WORD, reachedItem, ...partnerItem] },
          right: { lead: 'Close up, same angle:', items: [reachedItem, ...partnerItem] }
        };
      }
      const sides = (FEATURES.find(one => one.id === state.group) || {}).sides || [];
      const sideItems = sides.map(subunit => ({ id: `side:${subunit}`, label: `Mcm${subunit}`, color: SUBUNIT_COLORS[subunit] }));
      if (state.view === 'open') {
        const rest = { id: 'ring:1', label: 'the other four, as glass', color: '#6b7585' };
        return {
          left: { lead: `Gate ${STATES.find(one => one.entry === state.entry).gate || 'shut'}, ${titleOf(state.entry)}:`, items: [...sideItems, rest] },
          right: { lead: `Gate open, ${OPEN_RING.name} (${OPEN_RING.entry}):`, items: [...sideItems, rest] }
        };
      }
      if (state.view === 'feature') {
        const plain = state.coloring === 'subunit', shown = FEATURES.find(one => one.id === state.group);
        const others = FEATURES.filter(one => one.id !== state.group && one.shape && featureEntries(one.id).includes(state.entry)), several = STATES.find(one => one.entry === state.entry).rings > 1;
        const otherItems = others.map(one => ({ id: `other:${one.id}`, label: `the ${one.name}`, color: one.color }));
        const shapeItems = shown.shape
          ? [{ id: 'feature', label: `the ${shown.name} as one shape`, color: plain ? shown.color : null }, { id: 'feature:pockets', label: `the ${gathered.length} pockets there` }]
          : [...sideItems, { id: 'pocket', label: `the ${gathered.length} pockets there` }];
        return {
          left: { lead: several ? 'On the two rings:' : 'On the ring:', items: [...rings, SUBUNIT_WORD, ...shapeItems, ...otherItems] },
          right: { lead: 'The pockets there, same angle:', items: gathered.map(row => ({ id: `pocket:${row.key}`,
            label: `${row.id}${state.group !== 'gap' || row.id.startsWith('R2') ? '' : ` (ring ${row.ring})`}`, color: plain ? shades.get(row.key) : null })) }
        };
      }
      const pocketItem = { id: 'pocket', label: 'this pocket', color: cast };
      return {
        left: { lead: 'On the ring:', items: [...rings, SUBUNIT_WORD, pocketItem,
          featured
            ? { id: 'neighbors', label: `the other pockets of the ${FEATURES.find(one => one.id === state.group).name}`, faint: true, color: null }
            : { id: 'neighbors', label: `the other pockets on Mcm${state.subunit}`, faint: true, color: SUBUNIT_COLORS[state.subunit] }, ...touchItem, ...partnerItem] },
        right: { lead: 'Close up, same angle:', items: [pocketItem, ...touchItem, ...partnerItem] }
      };

      function ringWords() {
        // MODEL: One word per hexamer the structure holds, in its glass where the rings carry the color (TERMINAL)
        const words = STATES.find(one => one.entry === state.entry).rings > 1 ? RING_WORDS : ONE_RING;
        return state.off.has('subunits') ? words : words.map(word => ({ ...word, color: null }));
      }
    }
  }

  function fitStage() {
    // SUB-CONTROLLER: Match the drawing size to the canvas
    const { clientWidth, clientHeight } = page.canvas;
    if (!clientWidth || !clientHeight) return;
    stage.resize(clientWidth, clientHeight, Math.min(window.devicePixelRatio || 1, 2));
    refresh();
  }

  function watchNarrow() {
    // SUB-CONTROLLER: The switch between the pictures exists on a phone only, so a wider page goes back to both
    const narrow = matchMedia('(max-width: 560px)');
    narrow.addEventListener('change', () => { if (!narrow.matches) { state.pane = 'both'; refresh(); } });
  }

  function watchPointer() {
    // SUB-CONTROLLER: Drag or arrow keys turn both pictures; a click picks a pocket
    let from = null;
    page.canvas.addEventListener('pointerdown', event => {
      from = { x: event.clientX, y: event.clientY, moved: 0 };
      page.canvas.setPointerCapture(event.pointerId);
    });
    watchPinch(page.canvas, {
      onStart: () => { from = null; },
      onPinch: (x, y, spread) => { state.zoom = Math.max(1, Math.min(4, state.zoom * spread)); turnBy(x * 0.008, y * 0.006); },
      onEnd: () => {}
    });
    page.canvas.addEventListener('pointermove', event => {
      if (!from) return;
      const x = event.clientX - from.x, y = event.clientY - from.y;
      from = { x: event.clientX, y: event.clientY, moved: from.moved + Math.hypot(x, y) };
      if (from.moved > 4) turnBy(x * 0.008, y * 0.006);
    });
    page.canvas.addEventListener('pointerup', event => {
      const clicked = from && from.moved <= 4 && state.step === FREE;   // the lesson stays on the pocket it describes
      from = null;
      if (!clicked) return;
      const box = page.canvas.getBoundingClientRect();
      const shown = chosenList(state.subunit).filter(row => featured || row.ring === state.ring);
      const key = stage.pick(event.clientX - box.left, event.clientY - box.top, shown.map(row => row.key));
      if (key === null || (key === keyOf(state) && state.view === 'pocket')) return;
      chooseFreely(findPocket(catalog, key));
    });
    page.canvas.addEventListener('pointercancel', () => { from = null; });
    page.canvas.addEventListener('keydown', event => {
      const move = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[event.key];
      if (!move) return;
      event.preventDefault();
      turnBy(...move);
    });

    function turnBy(yaw, pitch) {
      state.turning++;
      state.yaw += yaw;
      state.pitch = Math.max(-1.4, Math.min(1.4, state.pitch + pitch));
      refresh();
    }
  }
}

export { startBrowser };
