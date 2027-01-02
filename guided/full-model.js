/* Full models: what the website adds to each original page.

   On a phone a window onto the drawing fills the width of the screen and moves
   with the action, and the whole drawing sits below it with that window framed.
   Nothing is wider than the screen. The player stays at the bottom edge, and
   one bar at the top holds the way back and the list of every drawing, which
   replaces the flowchart. The list calls the page's own
   selectStep, so the model itself is unchanged. */

/* global META, selectStep, currentStep, CURRENT_KEY, ANIM_STATE, animState */

import { reportHeight } from './view/host-view.js';
import { PHONE } from './view/screen-view.js';
import { moveWindow } from './view/camera-view.js';
import { unpin } from './view/pin-view.js';
import { placeLabels } from './view/label-view.js';
import { speedUpRules } from './view/fast-rules.js';
import { addReadout, paintReadout } from './view/readout-view.js';
import { addOverview, fitOverview, paintOverview, frameOverview, onSlide } from './view/overview-view.js';

const SITE = 'https://alejandronavarrogenetics.showit.site/';   // the lesson's page is <model>-model

const SIDEWAYS = '(max-height: 500px) and (pointer: coarse) and (orientation: landscape)';

// Drawings with parts that pass the edge of the original window. Each gets the
// window [x, y, width, height] that holds them.
const ROOM = { telomere: { offC: [0, 0, 888, 300] }, replication: {
  step03: [0, -36, 880, 336], step05: [0, -36, 880, 336], step07: [0, 0, 880, 346],
  step09: [0, -55, 880, 355], step11: [-56, 0, 994, 300]
} };
// Where the notes or the origin state were moved out of a part's way, a larger screen shows more
const DESK_ROOM = { step07: [0, 0, 880, 350], step09: [0, -55, 880, 405], step11: [-56, -74, 994, 374] };
const NOTES_FROM = 280;   // below this line a drawing holds only its notes, which a phone repeats as text

// The phone's window onto a drawing: as wide as the lesson's. Readouts that sit
// in one place on the whole drawing hold a place in the window instead.
const NEAR = { telomere: 340, replication: 384 };
const OTHERS = { telomere: 206, replication: 276 };   // the bar, the readout, the smallest overview and the player, in pixels
const NAMED = ['offA', 'offC', 'offD', 'offE'];   // a strain's name sits above the cap readout
const PIN_TOP = -24;
const PINS = [
  { sel: '.capbar', x: 576, to: 27, dy: -22 },
  { sel: '.allelelab', x: 12, to: 8, dy: -32 },
  { sel: '.condlab', x: 375, to: 332, dy: -33 }
];
const NAMED_PINS = [{ ...PINS[0], dy: -4 }, PINS[1], PINS[2]];

// Labels that explain the figure. Cut by the window's edge, they are text below it.
const WORDS = '.notelab, .polelab, .brlab, .endlab:not(.off), .arrowlab, .condlab, .chrpar, .chrtag, .chrout';
const SENTENCE = 16;   // characters; a shorter label is only hidden while it is cut

function startFullModel() {
  // CONTROLLER: add the phone layout and, in a Showit page, report the height
  let settle = 0;
  const page = findParts(), steps = listSteps(), model = document.body.dataset.model;
  const framed = window.parent !== window;
  if (framed) { document.body.classList.add('framed'); placeKeyDialog(); }
  if (location.search === '?site') linkToSite(page.bar, SITE + model + '-model');
  const overview = addOverview(page.stage), readout = addReadout(page.stage);
  const picker = drawPicker(page.bar, steps, showStep);
  const note = addNote(page.stage), nav = addDrawingNav(page.caption, showStep);
  if (page.cell) { speedUpRules([page.stage, page.closeUp]); arrangeChromosome(); whenReady(fixPlayButton); }
  keepDrawingInSight();
  refreshStep();
  new MutationObserver(refreshStep).observe(page.title, { childList: true, characterData: true, subtree: true });
  keepLabelsClear();
  followAction();
  slideByHand();
  fitToScreen();
  reportHeight();

  function findParts() {
    // MODEL: the parts of the page, which the two models name differently (TERMINAL)
    return {
      bar: document.querySelector('.model-bar'),
      charts: [...document.querySelectorAll('#flow, .navchart')].filter(c => c.querySelector('[data-key]')),
      stage: document.querySelector('.stage, #stage'),
      title: document.querySelector('#steptitle, #title'),
      caption: document.querySelector('#captiontext, #cap'),
      player: document.querySelector('#transport'),
      cell: document.querySelector('#chrcontrols'),
      closeUp: document.querySelector('#chrinsetwrap')
    };
  }
  function currentKey() {
    // MODEL: the step on show (TERMINAL)
    return typeof currentStep === 'string' ? currentStep : CURRENT_KEY;
  }
  function listSteps() {
    // MODEL: every step in the charts, in the model's order, gathered by group (TERMINAL)
    const plain = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent; };
    return page.charts.flatMap(chart => {
      const tab = chart.closest('[data-page]');
      const name = tab ? document.querySelector(`.navtab[data-page="${tab.dataset.page}"]`).textContent : '';
      const found = Object.keys(META).filter(k => chart.querySelector(`[data-key="${k}"]`)).map(key => {
        const label = chart.querySelector(`[data-key="${key}"] .navnum`);
        const num = META[key].num || (label ? label.textContent.trim() : '');
        return { key, group: name || META[key].phaseLabel || '', title: (num ? num + '. ' : '') + plain(META[key].title) };
      });
      const groups = [...new Set(found.map(s => s.group))];
      return found.sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group));
    });
  }

  /* ---- moving between drawings ---- */

  function showStep(key) {
    // SUB-CONTROLLER: open a drawing and return to the top of it
    selectStep(key);
    scrollToDrawing('auto');
  }
  function refreshStep() {
    // SUB-CONTROLLER: the list, the note and the two buttons match the step on show
    const at = steps.findIndex(s => s.key === currentKey());
    markCurrent(picker, currentKey());
    paintNav(nav, steps[at - 1], steps[at + 1]);
    refreshNote();
  }
  function drawPicker(bar, list, onPick) {
    // VIEW: the list of drawings, closed until it is opened (TERMINAL)
    const box = document.createElement('details'), head = document.createElement('summary'), body = document.createElement('div');
    box.className = 'step-picker'; body.className = 'step-list';
    head.textContent = `All ${list.length} drawings`;
    let group = '';
    for (const s of list) {
      if (s.group && s.group !== group) {
        const p = document.createElement('p'); p.className = 'group'; p.textContent = group = s.group; body.append(p);
      }
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = s.title; b.dataset.pick = s.key;
      b.addEventListener('click', () => { box.open = false; onPick(s.key); });
      body.append(b);
    }
    box.addEventListener('toggle', () => {
      const now = body.querySelector('[aria-current="true"]');
      if (box.open && now) body.scrollTop = now.offsetTop - body.clientHeight / 3;
    });
    document.addEventListener('click', (e) => { if (!box.contains(e.target)) box.open = false; });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') box.open = false; });
    box.append(head, body);
    bar.append(box);
    document.body.classList.add('has-picker');
    return box;
  }
  function markCurrent(box, key) {
    // VIEW: the step on show is marked in the list (TERMINAL)
    box.querySelectorAll('button').forEach(b => b.setAttribute('aria-current', String(b.dataset.pick === key)));
  }
  function addDrawingNav(caption, onPick) {
    // VIEW: the previous and next drawing, after the text (TERMINAL)
    const row = document.createElement('div');
    row.className = 'drawing-nav';
    for (let i = 0; i < 2; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.addEventListener('click', () => onPick(b.dataset.to));
      row.append(b);
    }
    caption.after(row);
    return row;
  }
  function paintNav(row, before, after) {
    // VIEW: name the two drawings (TERMINAL)
    [[before, '‹ ', ''], [after, '', ' ›']].forEach(([step, a, b], i) => {
      const button = row.children[i];
      button.disabled = !step;
      button.textContent = step ? a + step.title + b : '';
      button.dataset.to = step ? step.key : '';
    });
  }
  function linkToSite(bar, address) {
    // VIEW: opened from the website, the way back is the website's page (TERMINAL)
    bar.querySelector('a').href = address;
  }

  /* ---- the drawing ---- */

  function addNote(stage) {
    // VIEW: a place under the title for the notes drawn below the figure (TERMINAL)
    const p = document.createElement('p');
    p.className = 'drawing-note';
    (page.cell || stage).after(p);
    return p;
  }
  function refreshNote() {
    // SUB-CONTROLLER: repeat the drawing's bottom notes at reading size
    paintNote(note, findNotes(), findCutWords());
  }
  function findNotes() {
    // MODEL: the notes on show in the strip below the figure. In the replication
    // drawings they are lines of one paragraph, in the telomere ones separate (TERMINAL)
    const svg = shownDrawing();
    const labels = svg ? [...svg.querySelectorAll('.notelab')].filter(t => Number(t.getAttribute('y')) >= 240) : [];
    const shown = labels.filter(t => !t.closest('.gone, .off, .pending:not(.shown)')).map(t => t.textContent.trim());
    return { labels, text: shown.join(model === 'replication' ? ' ' : '\n') };
  }
  function findCutWords() {
    // MODEL: the labels that the window's edge cuts, and the sentences that it
    // cuts or leaves out (TERMINAL)
    const svg = shownDrawing(), near = svg && screenKind() === 'phone' ? shapesFor(currentKey()).near : null;
    if (!near) return { cut: [], labels: [], lines: [] };
    const left = +svg.dataset.aim, right = left + near.w, cut = [], lines = [];
    const labels = [...svg.querySelectorAll(WORDS)].filter(t => !t.closest('.capbar, .noted') && !(t.matches('.notelab') && Number(t.getAttribute('y')) >= 240));
    const groups = new Map();   // the lines of one label share a parent, a class and a middle
    for (const t of labels) {
      if (t.closest('.gone, .off, .pending:not(.shown)') || (t.matches('.condlab') && model === 'telomere')) continue;
      const box = t.getBBox(), a = box.x + shiftOf(t, svg), line = { t, a, b: a + box.width, y: box.y, words: t.textContent.replace(/\s+/g, ' ').trim() };
      const near = (groups.get(t.parentNode) || []).find(g => g[0].t.classList[0] === t.classList[0] && Math.abs(g[0].a + g[0].b - line.a - line.b) < 4 && line.y - g[g.length - 1].y < 15);
      if (near) near.push(line); else groups.set(t.parentNode, [...(groups.get(t.parentNode) || []), [line]]);
    }
    for (const g of [...groups.values()].flat()) {
      const a = Math.min(...g.map(l => l.a)), b = Math.max(...g.map(l => l.b)), words = g.map(l => l.words).join(' ');
      if (a >= left - 1 && b <= right + 1) continue;
      if (b > left && a < right) cut.push(...g.map(l => l.t));
      if (words.length >= SENTENCE && !isFaint(g[0].t, svg)) lines.push({ words, y: g[0].y, x: a });
    }
    return { cut, labels, lines: [...new Set(lines.sort((m, n) => m.y - n.y || m.x - n.x).map(l => l.words))] };
  }
  function isFaint(part, svg) {
    // MODEL: whether the drawing dims a label because it does not apply now (TERMINAL)
    let seen = 1;
    for (let n = part; n && n !== svg; n = n.parentNode) seen *= +getComputedStyle(n).opacity;
    return seen < 0.5;
  }
  function shiftOf(part, svg) {
    // MODEL: how far a part and its groups are moved across the drawing. It reads
    // the places the frame sets, since a part may still be gliding (TERMINAL)
    let x = 0;
    for (let n = part; n && n !== svg; n = n.parentNode) {
      const m = /translate\(\s*(-?[\d.]+)/.exec(n.getAttribute('transform') || '');
      if (m) x += +m[1];
    }
    return x;
  }
  function paintNote(place, found, words) {
    // VIEW: write the notes as text and mark the drawn ones (TERMINAL)
    found.labels.forEach(t => { if (!t.classList.contains('noted')) t.classList.add('noted'); });
    words.labels.forEach(t => { if (t.classList.contains('cut') !== words.cut.includes(t)) t.classList.toggle('cut'); });
    const text = [...words.lines, found.text].filter(Boolean).join('\n');
    if (place.dataset.text === text) return;
    place.dataset.text = text;
    place.replaceChildren(...text.split('\n').flatMap((line, i) => i ? [document.createElement('br'), line] : [line]));
  }
  function keepDrawingInSight() {
    // SUB-CONTROLLER: using the player from further down the page returns to the drawing
    ['click', 'input'].forEach(type => page.player.addEventListener(type, () => scrollToDrawing('smooth')));
  }
  function scrollToDrawing(behavior) {
    // VIEW: back to the top of the drawing, if it is not in sight (TERMINAL)
    if (!matchMedia(PHONE).matches) { if (behavior === 'auto') page.title.scrollIntoView({ block: 'start' }); return; }
    const box = page.stage.getBoundingClientRect(), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (framed) { if (behavior === 'auto') page.stage.scrollIntoView({ block: 'start' }); return; }
    if (behavior === 'auto' || box.top < 0) window.scrollTo({ top: 0, behavior: calm ? 'auto' : behavior });
  }
  function shownDrawing() {
    // MODEL: the drawing on show (TERMINAL)
    return [...page.stage.querySelectorAll('.panelsvg')].find(s => s.getClientRects().length);
  }
  function screenKind() {
    // MODEL: a phone upright, a phone on its side, or a larger screen (TERMINAL)
    if (matchMedia(SIDEWAYS).matches) return 'sideways';
    return matchMedia(PHONE).matches ? 'phone' : 'desk';
  }
  function shapesFor(key) {
    // MODEL: the whole drawing, without its strip of notes on a phone, and the
    // size of the window that an upright phone moves over it. On a short screen
    // that window is wider, so that the drawing clears the player (TERMINAL)
    const [x, y, w, h] = ROOM[model][key] || [0, 0, 880, 300], pinned = model === 'telomere', desk = model === 'replication' && DESK_ROOM[key];
    const bottom = y + h > 300 ? y + h : NOTES_FROM, top = pinned ? PIN_TOP : y;
    const room = framed ? Infinity : document.documentElement.clientHeight - OTHERS[model];
    return {
      full: desk ? { x: desk[0], y: desk[1], w: desk[2], h: desk[3] } : { x, y, w, h },
      whole: { x, y, w, h: bottom - y },
      near: { y: top, w: Math.round(Math.max(NEAR[model], (bottom - top) * innerWidth / Math.max(room, 200))), h: bottom - top },
      pins: !pinned ? [] : NAMED.includes(key) ? NAMED_PINS : PINS
    };
  }

  async function keepLabelsClear() {
    // SUB-CONTROLLER: after each frame, and before it is drawn, every label
    // takes the place that model/labels.js gives it. A drawing that is left
    // gets its own places back, since the close-up copies it
    const { labels } = await import(`../${model}/model/labels.js`);
    let last = null;
    const place = () => {
      const svg = shownDrawing(), key = currentKey();
      if (last && last.svg !== svg) placeLabels(last.svg, labels[last.key], -1);
      last = svg && { svg, key };
      if (svg) placeLabels(svg, labels[key], currentFrame());
    };
    new MutationObserver(place).observe(page.stage, { attributes: true, attributeFilter: ['class', 'transform'], subtree: true });
    place();
  }
  function currentFrame() {
    // MODEL: the frame on show, 0 in a still drawing (TERMINAL)
    return (typeof ANIM_STATE === 'object' ? ANIM_STATE : animState).frame || 0;
  }
  function fitToScreen() {
    // SUB-CONTROLLER: turning the phone or resizing the page fits the drawing again
    [PHONE, SIDEWAYS].forEach(q => matchMedia(q).addEventListener('change', () => aimWindow(null, true)));
  }
  function followAction() {
    // SUB-CONTROLLER: after each frame the window moves to the parts that moved
    let moved = new Set(), wait = 0, lastKey = null;
    new MutationObserver((changes) => {
      const real = changes.filter(c => !PINS.some(p => c.target.matches(p.sel)));
      if (!real.length) return;
      real.forEach(c => moved.add(c.target));
      clearTimeout(wait);
      wait = setTimeout(() => {
        const fresh = currentKey() !== lastKey;
        lastKey = currentKey();
        aimWindow(fresh ? null : moved, fresh);
        moved = new Set();
      }, 60);
    }).observe(page.stage, { attributes: true, attributeFilter: ['class', 'transform'], subtree: true });
    aimWindow(null, true);
  }
  function aimWindow(moved, jump) {
    // SUB-CONTROLLER: fit the drawing to the screen. On an upright phone, center
    // the window on what moved, or on a new drawing on all of its parts
    const svg = shownDrawing(), kind = screenKind();
    if (!svg) return;
    const shape = shapesFor(currentKey());
    if (kind === 'phone') {
      placeWindow(svg, shape, windowX(svg, shape, partSpans(svg, moved), moved && !jump), jump);
      fitOverview(overview, shape);
      paintOverview(overview, svg, shape.whole, shape.pins);
    } else {
      moveWindow(svg, kind === 'desk' ? shape.full : shape.whole, true);
      unpin(svg, shape.pins);
    }
    refreshNote();
    clearTimeout(settle);
    settle = setTimeout(refreshNote, 700);   // labels that were fading have settled
    paintReadout(readout, model === 'replication' ? svg : null);
  }
  function placeWindow(svg, shape, x, jump) {
    // SUB-CONTROLLER: move the window and its frame on the whole drawing
    const to = { x, ...shape.near };
    svg.dataset.aim = x;
    moveWindow(svg, to, jump, shape.pins);
    frameOverview(overview, to);
  }
  function partSpans(svg, moved) {
    // MODEL: where the parts on show begin and end across the drawing, and
    // which of them the window should follow
    const all = [...svg.querySelectorAll('[id^="actor-"]')].filter(e => e.getClientRects().length && !e.closest('.gone, .off, .pending:not(.shown)') && !e.id.includes('camera'));
    return all.map(part => {
      const box = part.getBBox(), from = box.x + shiftOf(part, svg);
      return { from, to: from + box.width, mid: from + box.width / 2, lead: !moved || moved.has(part) };
    });
  }
  function windowX(svg, shape, spans, steady) {
    // MODEL: the window's left edge, kept inside the drawing, around the middle
    // of the parts it follows, where its two edges cut the fewest parts. It
    // stays where it is while those parts are well inside (TERMINAL)
    const { whole, near } = shape, last = svg.dataset.aim === undefined ? whole.x + (whole.w - near.w) / 2 : +svg.dataset.aim;
    const mids = spans.filter(s => s.lead).map(s => s.mid).sort((a, b) => a - b);
    if (!mids.length) return last;
    const mid = mids[mids.length >> 1], end = whole.x + whole.w - near.w, inside = (x) => Math.round(Math.max(whole.x, Math.min(end, x)));
    const solid = spans.filter(s => s.to - s.from < near.w * 0.6);
    const cuts = (x) => solid.reduce((n, s) => n + ((s.from < x - 2 && s.to > x + 2) || (s.from < x + near.w - 2 && s.to > x + near.w + 2) ? (s.lead ? 3 : 1) : 0), 0);
    if (steady && mid > last + near.w * 0.3 && mid < last + near.w * 0.7 && !cuts(last)) return last;
    let best = inside(mid - near.w / 2), cost = Infinity;
    for (let off = -0.36; off <= 0.361; off += 0.03) {
      const x = inside(mid - near.w / 2 + off * near.w), c = cuts(x) + Math.abs(off) + (steady ? Math.abs(x - last) / near.w / 2 : 0);
      if (c < cost) { cost = c; best = x; }
    }
    return best;
  }
  function slideByHand() {
    // SUB-CONTROLLER: a finger on the whole drawing picks the part to enlarge,
    // and a finger on the enlarged part slides it
    onSlide(overview, shownDrawing, (svg, x) => {
      if (screenKind() !== 'phone') return;
      const shape = shapesFor(currentKey()), { whole, near } = shape;
      placeWindow(svg, shape, Math.round(Math.max(whole.x, Math.min(whole.x + whole.w - near.w, x))), true);
      refreshNote();
    });
  }

  /* ---- the replication model's player ---- */

  function whenReady(run) {
    // CONTROLLER: run after the page's own scripts have set themselves up, which
    // they do at DOMContentLoaded; a module runs just before it
    if (document.readyState !== 'complete') document.addEventListener('DOMContentLoaded', run); else run();
  }
  function fixPlayButton() {
    // SUB-CONTROLLER: the original button keeps saying Pause after the last
    // frame and then does nothing. Here it says Play, and starts again.
    const show = window.onFrameChange, run = window.runAnimation;
    window.onFrameChange = (key, frame, total, playing) => show(key, frame, total, playing && frame < total - 1);
    window.runAnimation = (command, arg) => {
      if (command === 'play' && atEnd()) run('goto', 0);
      run(command, arg);
    };

    function atEnd() {
      // MODEL: whether the last frame is on show (TERMINAL)
      return ANIM_STATE.frame > 0 && ANIM_STATE.frame === Number(page.player.querySelector('#scrub').max);
    }
  }

  /* ---- the chromosome's settings and close-up ---- */

  function arrangeChromosome() {
    // SUB-CONTROLLER: on a phone the settings open on request, and the close-up
    // moves from the flowchart's column to below the drawing
    addCellRow(page.cell, () => scrollToDrawing('smooth'));
    const home = page.closeUp.parentNode, phone = matchMedia(PHONE);
    const place = () => placeCloseUp(phone.matches ? page.cell.parentNode : home);
    phone.addEventListener('change', place);
    place();
  }
  function addCellRow(cell, onRun) {
    // VIEW: one button for the settings and one for a new run (TERMINAL)
    const row = document.createElement('div'), change = document.createElement('button'), run = document.createElement('button');
    row.className = 'chr-row';
    change.type = run.type = 'button';
    change.textContent = 'Change the cell'; run.textContent = 'New run';
    change.setAttribute('aria-expanded', 'false'); change.setAttribute('aria-controls', cell.id);
    change.addEventListener('click', () => change.setAttribute('aria-expanded', String(cell.classList.toggle('open'))));
    run.addEventListener('click', () => { cell.querySelector('#chrnew').click(); onRun(); });
    row.append(change, run);
    cell.after(row);
  }
  function placeCloseUp(parent) {
    // VIEW: put the close-up in its column or below the drawing (TERMINAL)
    if (page.closeUp.parentNode !== parent) parent.append(page.closeUp);
  }

  function placeKeyDialog() {
    // VIEW: in a tall frame the cap key opens beside its button, not at mid-window (TERMINAL)
    const button = document.querySelector('.capkeybtn'), dialog = document.querySelector('.capkey');
    if (button && dialog) button.addEventListener('click', () => { dialog.style.top = button.getBoundingClientRect().bottom + window.scrollY + 8 + 'px'; });
  }
}

startFullModel();
