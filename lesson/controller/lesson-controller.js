/* Lesson controller: runs the eight steps.

   It keeps the reader's place and answers, asks the lesson model for the
   plates a step needs, and asks the lesson views to draw them. Every
   click changes the progress record, then the whole step is drawn again
   from that record. Drawing a step takes a few milliseconds, so redrawing
   is simpler and safer than patching the page piece by piece.

   Step kinds (set in steps.js):
     tree       a founder's family tree, regrown on request
     radius     colony radius against cell number, with a question
     question   one or more plates hidden until the reader answers
     founders   founder classes, then a slider for the gap
     twoPart    two questions in turn, each with its own plate
     readPlate  three unlabeled plates, read by hump count and position */

import { STEPS } from '../model/steps.js';
import { getRun, getRuns, getFounders } from '../model/lesson-runs.js';
import { growTree } from '../model/cell-tree.js';
import { fmtInt } from '../model/numbers.js';
import { binComposition } from '../../explorer/api.js';
import { renderStepBar, renderHeading, renderStage, renderPlate, renderLegend, renderQuestion,
         renderFeedback, renderSlider, renderNav } from '../view/frame-view.js';
import { drawCellTree, drawRadiusCurve, drawFounderBar, logEdges } from '../view/figures-view.js';
import { el } from '../../shared/view/dom.js';

const BASELINE = 'rgb(77,115,191)', BRANCH = 'rgb(191,140,26)';

const progress = {
  current: 0,
  visited: new Set([0]),
  answers: STEPS.map(() => ({}))   // per step: what the reader chose
};

let root = null, handlers = null;

function startLesson(rootElement, h) {
  // h: { openExplorer(presetId) } supplied by the page shell.
  root = rootElement; handlers = h;
  render(false);
}

function goTo(i) {
  progress.current = Math.max(0, Math.min(STEPS.length - 1, i));
  progress.visited.add(progress.current);
  render(true);
}

function render(moved) {
  const i = progress.current, step = STEPS[i], ans = progress.answers[i];
  root.innerHTML = '';
  renderStepBar(root, STEPS, i, progress.visited, goTo);
  const heading = renderHeading(root, step);
  const complete = STEP_KINDS[step.kind](step, ans);
  renderNav(root, {
    first: i === 0, last: i === STEPS.length - 1, complete: complete,
    onBack: () => goTo(i - 1), onNext: () => goTo(i + 1),
    onSkip: () => handlers.openExplorer(step.explore), onOpen: () => handlers.openExplorer(step.explore)
  });
  if (moved) { window.scrollTo(0, 0); heading.focus({ preventScroll: true }); }
}

function pick(ans, key, value) { ans[key] = value; render(false); }

/* ---------------- Plates ---------------- */

function histOptions(run, edges, o) {
  // Drawing options for one plate's histogram. o: { hidden, colored, reference, showPeaks }
  const multi = run.shares.length && run.shares[0].length > 1;
  return {
    bins: binComposition(run.radii, run.shares, edges), edges: edges, hidden: !!o.hidden,
    colored: o.colored !== undefined ? o.colored && multi : multi, color: o.colored === false ? null : BASELINE,
    peaks: o.showPeaks ? run.peaks : [], reference: o.reference || null
  };
}

function plateCaption(run) {
  const humps = run.nPeaks === 1 ? 'one hump' : `${run.nPeaks} humps`;
  return `The model counted ${fmtInt(run.n)} colonies, typical radius ${fmtInt(run.median)} µm, ${humps}.`;
}

const HUMP_KEY = { dash: true, label: 'Humps the model counts' };

/* ---------------- Step kinds ---------------- */
// Each returns true when the step is complete, which fills the Next button.

const STEP_KINDS = {
  tree(step, ans) {
    // The first tree shown is one that survives, so the reader meets a
    // growing colony first. "Grow another" shows whatever chance gives.
    if (!ans.tree) { do { ans.tree = growTree(4, 0.75); } while (ans.tree.dividing < 4); }
    const stage = renderStage(root);
    const box = el('div', { class: 'figure-box' });
    drawCellTree(box, ans.tree);
    renderLegend(box, [{ color: BASELINE, label: 'Dividing cell' }, { color: '#fff; border: 1.5px solid #55607a', label: 'Stopped cell' }]);
    stage.figure.appendChild(box);
    renderFeedback(stage.side, null, ans.tree.summary);
    stage.side.appendChild(el('button', { type: 'button', text: 'Grow another', onclick: () => { ans.tree = growTree(4, 0.75); render(false); } }));
    return true;
  },

  radius(step, ans) {
    // Radius from cell number: r = cube root of 3n / (2 pi iota), for a
    // half-sphere colony packed at iota cells per cubic micrometre.
    const answered = ans.choice !== undefined;
    const radiusOf = (n) => Math.cbrt(3 * n / (2 * Math.PI * step.packing));
    const stage = renderStage(root);
    const box = el('div', { class: 'figure-box' });
    box.appendChild(el('p', { class: 'plate-settings', text: `Model settings: half-sphere colonies, ι = ${step.packing} cells per µm³, detection threshold ${step.threshold} µm.` }));
    drawRadiusCurve(box, { radiusOf: radiusOf, threshold: step.threshold, marks: step.marks });
    stage.figure.appendChild(box);
    const q = step.question;
    renderQuestion(stage.side, q.ask, q.choices.map(c => c.text), answered ? ans.choice : null, (k) => pick(ans, 'choice', k));
    if (answered) renderFeedback(stage.side, !!q.choices[ans.choice].correct, step.reveal());
    return answered;
  },

  question(step, ans) {
    const answered = ans.choice !== undefined;
    const keys = step.plates.map(p => p.run), runs = getRuns(keys);
    const edges = logEdges(keys.map(k => runs[k].radii), 40);
    const stage = renderStage(root);
    step.plates.forEach(p => renderPlate(stage.figure, {
      label: p.label, settings: p.settings, traj: runs[p.run].traj,
      hist: histOptions(runs[p.run], edges, { hidden: !answered, showPeaks: true }),
      caption: answered ? plateCaption(runs[p.run]) : null
    }));
    if (answered) renderLegend(stage.figure, [HUMP_KEY]);
    if (answered && step.founderBar) {
      // What became of every founder: counted, or stopped below the threshold.
      const f = runs[step.founderBar], box = el('div', { class: 'figure-box' });
      box.appendChild(el('p', { class: 'plate-label', text: `What became of the ${fmtInt(f.nSimulated)} founders` }));
      drawFounderBar(box, { total: f.nSimulated, counted: f.n, stopped: f.nStopped, small: f.nSmall });
      stage.figure.appendChild(box);
    }
    const q = step.question;
    renderQuestion(stage.side, q.ask, q.choices.map(c => c.text), answered ? ans.choice : null, (k) => pick(ans, 'choice', k));
    if (answered) renderFeedback(stage.side, !!q.choices[ans.choice].correct, step.reveal(runs));
    return answered;
  },

  founders(step, ans) {
    const answered = ans.choice !== undefined;
    if (ans.lower === undefined) ans.lower = step.revealLower;
    const shown = getFounders(answered ? ans.lower : step.revealLower);
    const ends = [getFounders(Math.min(...step.sliderLowers)), getFounders(Math.max(...step.sliderLowers))];
    const edges = logEdges(ends.map(f => f.radii), 40);
    const stage = renderStage(root);
    renderPlate(stage.figure, {
      label: answered ? step.plateLabel(ans.lower) : 'Half the founders at 0.75, half at a lower chance',
      settings: answered ? step.plateSettings(ans.lower) : null,
      traj: answered ? shown.traj : null,
      hist: histOptions(shown, edges, { hidden: !answered, showPeaks: true }),
      caption: answered ? `The model counted ${fmtInt(shown.n)} colonies, ${shown.nPeaks === 1 ? 'one hump' : shown.nPeaks + ' humps'}.` : null
    });
    if (answered) renderLegend(stage.figure, [{ color: BASELINE, label: 'Class at 0.75' }, { color: BRANCH, label: 'Lower class' }, HUMP_KEY]);
    const q = step.question;
    renderQuestion(stage.side, q.ask, q.choices.map(c => c.text), answered ? ans.choice : null, (k) => pick(ans, 'choice', k));
    if (answered) {
      renderFeedback(stage.side, !!q.choices[ans.choice].correct, step.reveal(getFounders(step.revealLower)));
      const values = step.sliderLowers, idx = values.indexOf(ans.lower);
      renderSlider(stage.side, {
        id: 'founder-gap', label: 'Try other gaps: lower division chance', values: values, index: idx, format: v => v.toFixed(2),
        onChange: (k) => { ans.lower = values[k]; render(false); document.getElementById('founder-gap').focus(); }
      });
      renderFeedback(stage.side, null, step.sliderReveal(shown, ans.lower));
    }
    return answered;
  },

  twoPart(step, ans) {
    ans.parts = ans.parts || [];
    const stage = renderStage(root);
    let complete = true;
    for (let k = 0; k < step.parts.length; k++) {
      if (k > 0 && ans.parts[k - 1] === undefined) { complete = false; break; }
      const part = step.parts[k], run = getRun(part.plate.run), answered = ans.parts[k] !== undefined;
      const edges = logEdges([run.radii], 40);
      renderPlate(stage.figure, {
        label: part.plate.label, settings: part.plate.settings, traj: run.traj,
        hist: histOptions(run, edges, { hidden: !answered, showPeaks: true }),
        caption: answered ? plateCaption(run) : null
      });
      const q = part.question;
      renderQuestion(stage.side, q.ask, q.choices.map(c => c.text), answered ? ans.parts[k] : null, (c) => { ans.parts[k] = c; render(false); });
      if (answered) renderFeedback(stage.side.lastChild, !!q.choices[ans.parts[k]].correct, part.reveal(getRuns([part.plate.run])));
      else complete = false;
    }
    if (ans.parts[0] !== undefined) renderLegend(stage.figure, [{ color: BASELINE, label: 'Original lineage' }, { color: BRANCH, label: 'Switched lineage' }, HUMP_KEY]);
    return complete;
  },

  readPlate(step, ans) {
    ans.cases = ans.cases || step.cases.map(() => ({}));
    if (ans.at === undefined) ans.at = 0;
    const c = step.cases[ans.at], a = ans.cases[ans.at], run = getRun(c.run);
    // A case is settled once the reader misses a question or answers all it needs.
    const humpsRight = a.humps !== undefined && step.humps.choices[a.humps] === (c.humps === 1 ? 'One' : 'Two');
    const needSide = humpsRight && c.humps === 2;
    const settled = a.humps !== undefined && (!humpsRight || !needSide || a.side !== undefined);
    const correct = humpsRight && (!needSide || step.side.choices[a.side] === c.side);
    const stage = renderStage(root);
    renderPlate(stage.figure, {
      label: `Plate ${ans.at + 1} of ${step.cases.length}`, settings: settled ? c.settings : 'Model settings hidden until you answer.', traj: settled ? run.traj : null,
      hist: histOptions(run, logEdges([run.radii], 40), { colored: settled ? undefined : false, reference: step.reference, showPeaks: settled }),
      caption: settled ? plateCaption(run) : null
    });
    if (settled) renderLegend(stage.figure, [{ color: BASELINE, label: 'Baseline or class at 0.75' }, { color: BRANCH, label: 'Switched lineage or lower class' }, HUMP_KEY]);
    stage.side.appendChild(el('p', { class: 'counter', text: `Plate ${ans.at + 1} of ${step.cases.length}` }));
    renderQuestion(stage.side, step.humps.ask, step.humps.choices, a.humps === undefined ? null : a.humps, (k) => { a.humps = k; delete a.side; render(false); });
    if (needSide) renderQuestion(stage.side, step.side.ask, step.side.choices, a.side === undefined ? null : a.side, (k) => pick(a, 'side', k));
    if (settled) {
      renderFeedback(stage.side, correct, c.verdict);
      if (ans.at < step.cases.length - 1) {
        stage.side.appendChild(el('button', { type: 'button', class: 'primary', text: 'Next plate', onclick: () => { ans.at++; render(false); } }));
      } else {
        renderFeedback(stage.side, null, step.limit);
      }
    }
    if (ans.at > 0) stage.side.appendChild(el('p', {}, [el('button', { type: 'button', class: 'link', text: 'Previous plate', onclick: () => { ans.at--; render(false); } })]));
    return ans.cases.every((x, k) => x.humps !== undefined) && settled && ans.at === step.cases.length - 1;
  }
};

export { startLesson };
