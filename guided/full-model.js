/* Full models: what the website adds to each original page.

   On a phone the drawing fills the width of the screen, the player stays at the
   bottom edge, and one bar at the top holds the way back, the zoom and the list
   of every drawing, which replaces the flowchart. The list calls the page's own
   selectStep, so the model itself is unchanged. */

/* global META, selectStep, currentStep, CURRENT_KEY, ANIM_STATE */

import { reportHeight } from './view/host-view.js';
import { PHONE } from './view/screen-view.js';

const SITE = 'https://alejandronavarrogenetics.showit.site/';   // the lesson's page is <model>-model

// Drawings with parts that pass the edge of the original window. Each gets the
// window [x, y, width, height] that holds them.
const ROOM = { telomere: { offC: [0, 0, 888, 300] }, replication: {
  step03: [0, -36, 880, 336], step05: [0, -36, 880, 336], step07: [0, 0, 880, 346],
  step09: [0, -55, 880, 355], step11: [-56, 0, 994, 300]
} };

function startFullModel() {
  // CONTROLLER: add the phone layout and, in a Showit page, report the height
  const page = findParts(), steps = listSteps(), model = document.body.dataset.model;
  const framed = window.parent !== window;
  if (framed) { document.body.classList.add('framed'); placeKeyDialog(); }
  if (location.search === '?site') linkToSite(page.bar, SITE + model + '-model');
  addZoom();
  const picker = drawPicker(page.bar, steps, showStep);
  const note = addNote(page.stage), nav = addDrawingNav(page.caption, showStep);
  if (page.cell) { arrangeChromosome(); whenReady(fixPlayButton); }
  keepDrawingInSight();
  refreshStep();
  new MutationObserver(refreshStep).observe(page.title, { childList: true, characterData: true, subtree: true });
  followAction();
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
    giveRoom(page.stage, ROOM[model][currentKey()]);
  }
  function giveRoom(stage, box) {
    // VIEW: widen the drawing's window so that no part is cut off (TERMINAL)
    const svg = [...stage.querySelectorAll('.panelsvg')].find(s => s.getClientRects().length);
    if (!svg || !box) return;
    svg.setAttribute('viewBox', box.join(' '));
    svg.classList.toggle('untrimmed', box[1] + box[3] > 300);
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

  function addZoom() {
    // VIEW: the button that shows the whole drawing and back (TERMINAL)
    const button = document.createElement('button'), hint = document.createElement('p');
    button.type = 'button'; button.className = 'bar-button zoom-button'; button.textContent = 'Zoom out';
    hint.className = 'turn-hint'; hint.textContent = 'Turn your phone sideways to see the whole drawing larger.';
    button.addEventListener('click', () => {
      const whole = document.body.classList.toggle('whole');
      button.textContent = whole ? 'Zoom in' : 'Zoom out';
      if (!whole) scrollToAction(page.stage, null);
    });
    page.bar.append(button);
    page.stage.after(hint);
  }
  function addNote(stage) {
    // VIEW: a place under the title for the notes drawn below the figure (TERMINAL)
    const p = document.createElement('p');
    p.className = 'drawing-note';
    (page.cell || stage).after(p);
    return p;
  }
  function refreshNote() {
    // SUB-CONTROLLER: repeat the drawing's bottom notes at reading size
    paintNote(note, findNotes());
  }
  function findNotes() {
    // MODEL: the notes on show in the strip below the figure. In the replication
    // drawings they are lines of one paragraph, in the telomere ones separate (TERMINAL)
    const svg = [...page.stage.querySelectorAll('.panelsvg')].find(s => s.getClientRects().length);
    const labels = svg ? [...svg.querySelectorAll('.notelab')].filter(t => Number(t.getAttribute('y')) >= 240) : [];
    const shown = labels.filter(t => !t.closest('.gone, .off, .pending:not(.shown)')).map(t => t.textContent.trim());
    return { labels, text: shown.join(model === 'replication' ? ' ' : '\n') };
  }
  function paintNote(place, found) {
    // VIEW: write the notes as text and mark the drawn ones (TERMINAL)
    found.labels.forEach(t => { if (!t.classList.contains('noted')) t.classList.add('noted'); });
    if (place.dataset.text === found.text) return;
    place.dataset.text = found.text;
    place.replaceChildren(...found.text.split('\n').flatMap((line, i) => i ? [document.createElement('br'), line] : [line]));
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
  function followAction() {
    // SUB-CONTROLLER: keep what moves in sight while the drawing is wider than the screen
    let moved = new Set(), wait = 0, lastKey = null;
    new MutationObserver((changes) => {
      changes.forEach(c => moved.add(c.target));
      clearTimeout(wait);
      wait = setTimeout(() => {
        const fresh = currentKey() !== lastKey;
        lastKey = currentKey();
        scrollToAction(page.stage, fresh ? null : moved);
        refreshNote();
        moved = new Set();
      }, 60);
    }).observe(page.stage, { attributes: true, attributeFilter: ['class', 'transform'], subtree: true });
    scrollToAction(page.stage, null);
  }
  function scrollToAction(stage, moved) {
    // VIEW: center the proteins that moved, or on a new drawing all of them,
    // if their middle is out of sight (TERMINAL)
    if (stage.scrollWidth <= stage.clientWidth + 4) return;
    const all = [...stage.querySelectorAll('[id^="actor-"]')].filter(e => e.getClientRects().length && !e.closest('.gone, .off, .pending:not(.shown)') && !e.id.includes('camera'));
    const parts = moved ? all.filter(e => moved.has(e)) : all;
    if (!parts.length) return;
    const left = stage.getBoundingClientRect().left;
    const mids = parts.map(e => { const r = e.getBoundingClientRect(); return r.left + r.width / 2 - left; }).sort((a, b) => a - b);
    const mid = mids[mids.length >> 1];
    if (moved && mid > stage.clientWidth * 0.35 && mid < stage.clientWidth * 0.65) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    stage.scrollTo({ left: stage.scrollLeft + mid - stage.clientWidth / 2, behavior: calm || !moved ? 'auto' : 'smooth' });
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
