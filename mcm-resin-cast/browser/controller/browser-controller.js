/* Browser controller: loads the data, keeps the page state, and passes the
   reader's choices to the pictures, the facts and the list. */

import { SUBUNIT_COLORS } from '../../animation/model/chapters.js';
import { loadSceneFile } from '../../animation/model/scene-file.js';
import { GUIDE } from '../model/guide.js';
import { ORDERS, loadCatalog, listPockets, countPockets, listGap, shadeGap, listReached, findPocket, findById,
  acrossStates } from '../model/catalog.js';
import { createPocketStage } from '../view/pocket-stage.js';
import { GAP_COLOR, NEUTRAL, PARTNERS, SHOWN_PARTNERS, STATES } from '../model/palette.js';
import { buildPage, showStep, showPanelKeys, showState, showColoring, showPartnerFacts, showGapFacts, showFacts,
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
const PITCH = 0.32, TURN_TIME = 700, CARDS_PER_FRAME = 8;
const RING_WORDS = [{ id: 'ring:1', label: 'ring 1, as glass', color: '#4a74a8' },
  { id: 'ring:2', label: 'ring 2', color: '#9c6f28' }];
const ONE_RING = [{ id: 'ring:1', label: 'the ring, as glass', color: '#6b7585' }];
const SUBUNIT_WORD = { id: 'subunits', label: 'each subunit in its own color' };
const OFF_AT_FIRST = ['subunits', 'gap:pockets'];   // switches that start struck through, because the plain picture is the calmer one

async function startBrowser(root, sceneFile, onLastStep, onCompare) {
  // CONTROLLER: Build the page, load the data, then follow the reader
  //             sceneFile is the ring geometry the lesson above has already loaded
  //             onLastStep runs when the reader reaches the step that opens the whole set
  //             onCompare takes a structure and a pocket ID to the side-by-side comparison
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const state = { view: 'pocket', group: 'subunit', step: 0, entry: STATES[0].entry, ring: 1, subunit: 0, pocket: 0, partner: null,
    partners: [], coloring: 'subunit', off: new Set(OFF_AT_FIRST),
    order: 'volume', only: false, yaw: 0, pitch: PITCH, turning: 0, listing: 0 };
  let stage = null, catalog = null;
  const page = buildPage(root, GUIDE, ORDERS, SUBUNITS, SUBUNIT_COLORS, {
    onStep: goToStep,
    onBack: () => goToStep(state.step - 1),
    onNext: () => goToStep(state.step + 1),
    onSubunit: subunit => { state.only = false; browse(subunit); },
    onGap: () => showGap(),
    onOrder: order => { state.order = order; refreshList(); },
    onOnly: only => { state.only = only; browse(state.subunit); },
    onColoring: coloring => { state.coloring = coloring; refreshColoring(); refresh(); },
    onPartner: name => togglePartner(name),
    onState: entry => goToState(entry),
    onToggle: id => togglePart(id)
  });
  showStep(page, GUIDE, 0);
  try {
    const [scene, partners, pocketFile, marks, gapFile, gapMarks, rows] = await Promise.all([
      sceneFile || loadSceneFile(DATA('scene.bin.gz')), loadSceneFile(DATA('partners.bin.gz')),
      loadSceneFile(DATA('states/pockets.bin.gz')), loadMarks(DATA('states/surface.bin.gz')),
      loadSceneFile(DATA('states/gap.bin.gz')), loadMarks(DATA('states/gap_surface.bin.gz')),
      loadCatalog(DATA('states/details.json'), DATA('states/gap.json'))]);
    catalog = rows;
    stage = createPocketStage(page.canvas, { scene, partners, pockets: pocketFile, marks, gap: gapFile, gapMarks }, SUBUNIT_COLORS);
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

  // === SUB-CONTROLLERS ===

  function goToStep(index) {
    // SUB-CONTROLLER: Show one guided step and the pocket it describes
    if (!stage) return;
    state.step = index;
    resetSwitches();
    showStep(page, GUIDE, index);
    if (index === GUIDE.length - 1 && onLastStep) onLastStep();
    const step = GUIDE[index];
    if (step.entry !== state.entry) setState(step.entry);
    if (step.view === 'gap') { state.coloring = 'subunit'; openGap(); return; }
    state.group = 'subunit';
    const row = findById(catalog, state.entry, step.id, step.ring || 1);
    if (!row) return;
    if (state.only && !row.atoms) state.only = false;
    state.partners = step.partner ? [step.partner] : [];
    state.coloring = step.partner ? 'contact' : 'subunit';
    refreshColoring();
    choose(row, step.partner);
  }

  function resetSwitches() {
    // SUB-CONTROLLER: Every element back on, and the ones that start off back off
    state.off.clear();
    OFF_AT_FIRST.forEach(id => state.off.add(id));
  }

  function browse(subunit) {
    // SUB-CONTROLLER: Open one subunit at the first pocket of its list
    if (!stage) return;
    state.group = 'subunit';
    const rows = chosenList(subunit);
    if (rows.length) { state.listing = 0; chooseFreely(rows[0]); }
    else { state.subunit = subunit; refreshStructures(); refreshList(); }
  }

  function chooseFreely(row) {
    // SUB-CONTROLLER: A pocket the reader picked, which ends the guide
    if (state.step !== GUIDE.length - 1) {
      state.step = GUIDE.length - 1;
      showStep(page, GUIDE, state.step);
    }
    choose(row, null);
  }

  function choose(row, partner) {
    // SUB-CONTROLLER: Bring the pictures, facts and list to one pocket
    if (!row.share) state.group = 'subunit';
    const listed = `${state.entry} ${state.group === 'gap' ? 'gap' : row.subunit} ${state.only} ${state.partners}`;
    const moved = row.key !== keyOf(state);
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
    showState(page, catalog.entries, state.entry, state.group === 'gap' ? gapEntries() : null);
  }

  function gapEntries() {
    // MODEL: The structures with two rings, which are the only ones with a gap between them
    return catalog.entries.filter(entry => listGap(catalog, entry).length > 0);
  }

  function goToState(entry, id) {
    // SUB-CONTROLLER: Show the pocket this one became in another structure, or the nearest one
    if (!stage || entry === state.entry || !catalog.entries.includes(entry)) return;
    const was = findPocket(catalog, keyOf(state)), whole = state.view === 'gap';
    setState(entry);
    if (whole && listGap(catalog, entry).length) { showGap(); return; }
    const here = was && findById(catalog, entry, id || was.id, was.ring);
    state.listing = '';
    if (here) chooseFreely(here);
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
    state.partners = state.partners.includes(name)
      ? state.partners.filter(entry => entry !== name) : [...state.partners, name];
    if (state.partners.length && state.coloring === 'subunit') state.coloring = 'contact';
    if (!state.partners.length && state.coloring === 'contact') state.coloring = 'subunit';
    refreshColoring();
    if (state.partners.includes(name)) showWhole(name); else browse(bestSubunit());
    
  }

  function bestSubunit() {
    // MODEL: The subunit to show: the one in front if the filter leaves it any, else the fullest
    const counts = countPockets(catalog, state.entry, state.only, state.partners);
    if (counts[state.subunit]) return state.subunit;
    return Number(Object.keys(counts).reduce((best, key) => (counts[key] > counts[best] ? key : best), '2'));
  }

  function chosenList(subunit) {
    // MODEL: The pockets the list shows for one subunit
    if (state.group === 'gap') return listGap(catalog, state.entry, state.order);
    return listPockets(catalog, state.entry, subunit, state.order, state.only, state.partners);
  }

  function refreshColoring() {
    // SUB-CONTROLLER: Bring the scheme buttons and the key to the current choice
    showColoring(page, state.coloring, state.partners, partnersHere());
  }

  function showWhole(partner) {
    // SUB-CONTROLLER: One partner in place, with every pocket its atoms reach
    const rows = listReached(catalog, state.entry, partner);
    if (!rows.length) return;
    Object.assign(state, { view: 'partner', group: 'subunit', partner, ring: rows[0].ring, subunit: rows[0].subunit, pocket: rows[0].pocket });
    if (state.step !== GUIDE.length - 1) { state.step = GUIDE.length - 1; showStep(page, GUIDE, state.step); }
    refreshStructures();
    showPartnerFacts(page, partner, rows, { onPocket: row => chooseFreely(row) });
    state.listing = '';
    refreshList();
    turnTo(stage.faceOn(rows[0].key));
  }

  function showGap() {
    // SUB-CONTROLLER: The gap as the reader asked for it, which ends the guide
    if (!stage || !listGap(catalog, state.entry).length) return;
    if (state.step !== GUIDE.length - 1) { state.step = GUIDE.length - 1; showStep(page, GUIDE, state.step); }
    openGap();
  }

  function openGap() {
    // SUB-CONTROLLER: The gap between the two rings, with every pocket that holds part of it
    const rows = listGap(catalog, state.entry), [first] = rows;
    Object.assign(state, { view: 'gap', group: 'gap', partner: null, partners: [], only: false,
      ring: first.ring, subunit: first.subunit, pocket: first.pocket, listing: '' });
    if (state.coloring === 'contact') state.coloring = 'subunit';
    rows.forEach(row => state.off.delete(`pocket:${row.key}`));
    refreshStructures();
    refreshColoring();
    showGapFacts(page, catalog.gaps[state.entry],
      gapEntries().map(entry => ({ entry })), shadeGap(rows, SUBUNIT_COLORS),
      { onPocket: row => chooseFreely(row), onState: entry => goToState(entry) });
    refreshList();
    turnTo(stage.faceOn(rows.map(row => row.key)));
  }

  function refreshFacts() {
    // SUB-CONTROLLER: Facts for the chosen pocket, with its buttons
    const row = findPocket(catalog, keyOf(state));
    const places = acrossStates(catalog, row).filter(place => state.group !== 'gap' || gapEntries().includes(place.entry));
    showFacts(page, row, state.partner, places, {
      onPrevious: () => stepThroughList(-1),
      onFollowing: () => stepThroughList(1),
      onPartner: name => togglePartner(name),
      onWhole: () => showWhole(state.partner),
      onGap: () => showGap(),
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
      state.only, state.partners, { open: state.group === 'gap', count: listGap(catalog, state.entry).length },
      row => chooseFreely(row));
    const shades = state.group === 'gap' ? shadeGap(listGap(catalog, state.entry), SUBUNIT_COLORS) : new Map();
    const [first] = waiting;
    markCard(page, state.view === 'gap' ? null : keyOf(state));
    requestAnimationFrame(drawSome);

    function drawSome() {
      if (first && !first.canvas.isConnected) return;   // the list changed while this one was being drawn
      waiting.splice(0, CARDS_PER_FRAME).forEach(({ row, canvas }) => stage.drawThumbnail(canvas, row.key, shades.get(row.key) || SUBUNIT_COLORS[row.subunit]));
      if (waiting.length) requestAnimationFrame(drawSome);
    }
  }

  function turnTo(yaw) {
    // SUB-CONTROLLER: Turn the short way round until the pocket faces the reader
    const from = { yaw: state.yaw, pitch: state.pitch };
    const way = Math.atan2(Math.sin(yaw - from.yaw), Math.cos(yaw - from.yaw));
    const started = performance.now(), turn = ++state.turning;
    if (still) { Object.assign(state, { yaw, pitch: PITCH }); refresh(); return; }
    requestAnimationFrame(tick);

    function tick(now) {
      if (turn !== state.turning) return;
      const x = Math.min(1, Math.max(0, now - started) / TURN_TIME), eased = x * x * (3 - 2 * x);
      state.yaw = from.yaw + way * eased;
      state.pitch = from.pitch + (PITCH - from.pitch) * eased;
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
    const gathered = state.group === 'gap' ? listGap(catalog, state.entry) : [];
    const shades = shadeGap(gathered, SUBUNIT_COLORS);
    showPanelKeys(page, panels(reached), state.off, id => togglePart(id));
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
      if (state.view === 'gap') {
        const { reference } = catalog.gaps[state.entry], plain = state.coloring === 'subunit';
        const together = { id: 'gap:pockets', label: reference ? `its ${gathered.length} pockets` : `the ${gathered.length} pockets there` };
        return {
          left: { lead: 'On the two rings:', items: [...rings, SUBUNIT_WORD,
            { id: 'gap', label: 'the gap as one shape', color: plain ? GAP_COLOR : null }, together] },
          right: { lead: reference ? 'Its pockets, same angle:' : 'The pockets there, same angle:', items: gathered.map(row => ({ id: `pocket:${row.key}`,
            label: `${row.id}${row.id.startsWith('R2') ? '' : ` (ring ${row.ring})`}`, color: plain ? shades.get(row.key) : null })) }
        };
      }
      const pocketItem = { id: 'pocket', label: 'this pocket', color: cast };
      return {
        left: { lead: 'On the ring:', items: [...rings, SUBUNIT_WORD, pocketItem,
          state.group === 'gap'
            ? { id: 'neighbors', label: 'the other pockets of the gap', faint: true, color: null }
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

  function watchPointer() {
    // SUB-CONTROLLER: Drag or arrow keys turn both pictures; a click picks a pocket
    let from = null;
    page.canvas.addEventListener('pointerdown', event => {
      from = { x: event.clientX, y: event.clientY, moved: 0 };
      page.canvas.setPointerCapture(event.pointerId);
    });
    page.canvas.addEventListener('pointermove', event => {
      if (!from) return;
      const x = event.clientX - from.x, y = event.clientY - from.y;
      from = { x: event.clientX, y: event.clientY, moved: from.moved + Math.hypot(x, y) };
      if (from.moved > 4) turnBy(x * 0.008, y * 0.006);
    });
    page.canvas.addEventListener('pointerup', event => {
      const clicked = from && from.moved <= 4;
      from = null;
      if (!clicked) return;
      const box = page.canvas.getBoundingClientRect();
      const shown = chosenList(state.subunit).filter(row => state.group === 'gap' || row.ring === state.ring);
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
