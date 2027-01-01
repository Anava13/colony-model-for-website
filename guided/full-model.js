/* Full models: what the website adds to each original page.

   On a phone the flowchart is replaced by a list of the same steps, and the
   drawing scrolls sideways to whatever is moving. The list calls the page's
   own selectStep, so the model itself is unchanged. */

/* global META, selectStep, currentStep, CURRENT_KEY */

import { reportHeight } from './view/host-view.js';

function startFullModel() {
  // CONTROLLER: add the phone layout and, in a Showit page, report the height
  const page = findParts();
  if (window.parent !== window) { document.body.classList.add('framed'); placeKeyDialog(); }
  const pickers = page.charts.map(addPicker);
  addStageTools(page.stage, () => { document.body.classList.toggle('fit'); });
  markCurrent();
  new MutationObserver(markCurrent).observe(page.title, { childList: true, characterData: true, subtree: true });
  followAction();
  reportHeight();

  function findParts() {
    // MODEL: the parts of the page, which the two models name differently (TERMINAL)
    return {
      charts: [...document.querySelectorAll('#flow, .navchart')].filter(c => c.querySelector('[data-key]')),
      stage: document.querySelector('.stage, #stage'),
      title: document.querySelector('#steptitle, #title')
    };
  }
  function currentKey() {
    // MODEL: the step on show (TERMINAL)
    return typeof currentStep === 'string' ? currentStep : CURRENT_KEY;
  }

  /* ---- the list of steps ---- */

  function addPicker(chart) {
    // SUB-CONTROLLER: a list of the steps in one flowchart
    return drawPicker(chart, listSteps(chart), (key) => { selectStep(key); page.title.scrollIntoView({ block: 'start' }); });
  }
  function listSteps(chart) {
    // MODEL: the chart's steps in the model's order, gathered by group (TERMINAL)
    const inChart = new Set([...chart.querySelectorAll('[data-key]')].map(n => n.getAttribute('data-key')));
    const plain = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent; };
    const steps = Object.keys(META).filter(k => inChart.has(k)).map(key => ({
      key, group: META[key].phaseLabel || '', title: (META[key].num ? META[key].num + '. ' : '') + plain(META[key].title) }));
    const groups = [...new Set(steps.map(s => s.group))];
    return steps.sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group));
  }
  function drawPicker(chart, steps, onPick) {
    // VIEW: the list, closed until it is opened (TERMINAL)
    const box = document.createElement('details'), head = document.createElement('summary');
    box.className = 'step-picker';
    box.append(head);
    head.textContent = `All ${steps.length} drawings`;
    if (steps.length === 1) head.textContent = 'The drawing';
    let group = '';
    for (const s of steps) {
      if (s.group && s.group !== group) {
        const p = document.createElement('p'); p.className = 'group'; p.textContent = group = s.group; box.append(p);
      }
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = s.title; b.dataset.pick = s.key;
      b.addEventListener('click', () => { box.open = false; onPick(s.key); });
      box.append(b);
    }
    chart.classList.add('listed');
    chart.after(box);
    return box;
  }
  function markCurrent() {
    // VIEW: the step on show is marked in the lists (TERMINAL)
    const key = currentKey();
    pickers.forEach(p => p.querySelectorAll('button').forEach(b => b.setAttribute('aria-current', String(b.dataset.pick === key))));
  }

  /* ---- the drawing ---- */

  function addStageTools(stage, onFit) {
    // VIEW: the button that shrinks the drawing to the screen and back (TERMINAL)
    const row = document.createElement('div'), hint = document.createElement('span'), fit = document.createElement('button');
    row.className = 'stage-tools';
    hint.textContent = 'Swipe the drawing sideways to see the rest.';
    fit.type = 'button'; fit.textContent = 'Fit to screen';
    fit.addEventListener('click', () => { onFit(); fit.textContent = document.body.classList.contains('fit') ? 'Zoom in' : 'Fit to screen'; });
    row.append(hint, fit);
    stage.after(row);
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
    if (moved && mid > stage.clientWidth * 0.2 && mid < stage.clientWidth * 0.8) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    stage.scrollTo({ left: stage.scrollLeft + mid - stage.clientWidth / 2, behavior: calm || !moved ? 'auto' : 'smooth' });
  }

  function placeKeyDialog() {
    // VIEW: in a tall frame the cap key opens beside its button, not at mid-window (TERMINAL)
    const button = document.querySelector('.capkeybtn'), dialog = document.querySelector('.capkey');
    if (button && dialog) button.addEventListener('click', () => { dialog.style.top = button.getBoundingClientRect().bottom + window.scrollY + 8 + 'px'; });
  }
}

startFullModel();
