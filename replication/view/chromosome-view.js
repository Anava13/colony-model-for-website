/* Replication lesson view: a chromosome being copied. Across is position, down
   is time. A copied stretch widens from each origin that starts. */

import { el, svg } from '../../shared/view/dom.js';

const LENGTH = 240, CENTROMERE = 120;   // kb, as in engine/rule.js
const SHORTEST = 45;                    // minutes shown; a slower run gets a longer axis
const REVEAL_MS = 2600;

function buildFrame(figure, side, on) {
  // VIEW: the empty figure and side column (TERMINAL)
  const choose = el('div', { class: 'scene-choice' }), plot = el('div', { class: 'plot' });
  const run = el('button', { type: 'button', class: 'primary', text: 'New run', onclick: on.onRun });
  const key = el('p', { class: 'chrom-key', text: '● started here   ○ copied by a passing fork   shaded: already copied' });
  figure.append(choose, el('div', { class: 'figure-box' }, [plot, key, el('div', { class: 'run-row' }, [run])]));
  const summary = el('div', { class: 'readout', 'aria-live': 'polite' }), counts = el('div', { class: 'counts' });
  side.append(summary, counts, el('div', { class: 'readout' }, [
    el('p', { class: 'feedback', text: 'Order and limits follow published experiments. The minutes, and the amount of each protein, are values chosen for this drawing, and a real chromosome varies more from cell to cell.' }),
    el('p', { class: 'feedback' }, ['The full model adds the checkpoint, more mutants, and three proposals for how ', 'a telomere complex, CST, could start an origin without DDK. ', el('a', { href: 'full/', text: 'Open the full model' }), '.'])]));
  return { choose, plot, run, key, summary, counts };
}

function drawRun(ui, run) {
  // VIEW: the run as shaded copied DNA, fork lines and origins (TERMINAL)
  const W = Math.max(300, Math.min(700, ui.plot.clientWidth)), H = Math.round(Math.min(430, 250 + W * 0.22));
  const left = 34, right = 12, top = 44, bottom = 26;
  const t0 = Math.min(...Object.values(run.origins).filter(o => o.fate === 'fired').map(o => o.time));
  const last = Math.max(SHORTEST, Math.ceil((run.completeAt - t0) / 15) * 15), gap = last > 90 ? 30 : 15;
  const x = (kb) => left + kb / LENGTH * (W - left - right), y = (min) => top + min / last * (H - top - bottom);
  const root = svg('svg', { class: 'chrom', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Position along the chromosome against time. Shaded areas are copied.' });
  const put = (tag, attrs, text, parent = root) => { const n = svg(tag, attrs); if (text != null) n.textContent = text; parent.appendChild(n); return n; };

  const clip = put('clipPath', { id: 'chrom-reveal' });
  const window_ = put('rect', { x: 0, y: 0, width: W, height: H }, null, clip);
  for (let m = 0; m <= last; m += gap) {
    put('line', { class: 'grid', x1: left, x2: W - right, y1: y(m), y2: y(m) });
    put('text', { class: 'quiet', x: left - 6, y: y(m) + 4, 'text-anchor': 'end' }, m);
  }
  put('text', { class: 'quiet', x: 0, y: H - 6 }, 'minutes');
  put('text', { class: 'quiet', x: W - right, y: H - 6, 'text-anchor': 'end' }, '240 thousand base pairs');

  const drawn = put('g', { 'clip-path': 'url(#chrom-reveal)' });
  for (const f of run.forks) {
    const line = f.path.map(([t, kb]) => `${x(kb).toFixed(1)},${y(t - t0).toFixed(1)}`);
    const end = f.path[f.path.length - 1];
    put('polygon', { class: 'copied', points: [...line, `${x(end[1])},${y(last)}`, `${x(f.x0)},${y(last)}`].join(' ') }, null, drawn);
  }
  for (const f of run.forks) put('polyline', { class: 'fork', points: f.path.map(([t, kb]) => `${x(kb).toFixed(1)},${y(t - t0).toFixed(1)}`).join(' ') }, null, drawn);

  put('rect', { class: 'track', x: x(0), y: top - 16, width: x(LENGTH) - x(0), height: 7, rx: 3 });
  put('circle', { class: 'centromere', cx: x(CENTROMERE), cy: top - 12.5, r: 5 });
  for (const [name, o] of Object.entries(run.origins)) {
    put('line', { class: 'origin-line', x1: x(o.position), x2: x(o.position), y1: top - 9, y2: y(o.time - t0) });
    put('text', { x: x(o.position), y: top - 24, 'text-anchor': 'middle' }, name);
    put('circle', { class: o.fate === 'fired' ? 'fired' : 'passive', cx: x(o.position), cy: y(o.time - t0), r: 6 }, null, drawn);
  }
  ui.plot.replaceChildren(root);
  ui.reveal = { rect: window_, top, height: H - top };
  ui.run.disabled = false;
}

function drawEmpty(ui) {
  // VIEW: the message shown in place of a run that cannot start (TERMINAL)
  ui.plot.replaceChildren(el('p', { class: 'no-run', text: 'No origin can start, so there is nothing to draw.' }));
  ui.reveal = null;
  ui.run.disabled = true;
}

function revealRun(ui) {
  // VIEW: uncover the run from the top, as time passes (TERMINAL)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const { rect, top, height } = ui.reveal, start = performance.now();
  const tick = (t) => {
    const k = Math.min(1, Math.max(0, (t - start) / REVEAL_MS));
    rect.setAttribute('height', top + 6 + k * height);
    if (k < 1 && rect.isConnected) requestAnimationFrame(tick);
  };
  tick(start);
}

function writeSummary(ui, cell, run) {
  // VIEW: what happened in this run, in words (TERMINAL)
  const lines = [cell.note];
  if (run.viable) {
    const all = Object.entries(run.origins), times = all.filter(([, o]) => o.fate === 'fired').map(([, o]) => o.time);
    lines.unshift(`${times.length} of ${all.length} origins started. Copying took ${Math.round(run.completeAt - Math.min(...times))} minutes.`);
  }
  ui.summary.replaceChildren(...lines.map(t => el('p', { class: 'feedback', text: t })));
}

function drawCounts(ui, counts, runs) {
  // VIEW: one bar per origin, the share of runs it started in (TERMINAL)
  ui.counts.replaceChildren();
  if (!counts) return;
  ui.counts.append(el('p', { class: 'control-label', text: `How often each origin starts, in ${runs} runs` }),
    ...Object.entries(counts).map(([name, n]) => {
      const bar = el('span', { class: 'share-bar' }), share = Math.round(n / runs * 100);
      bar.style.width = share + '%';
      return el('div', { class: 'count-row' }, [el('span', { text: name }), el('span', { class: 'share-track' }, [bar]), el('span', { class: 'share', text: share + '%' })]);
    }));
}

export { buildFrame, drawRun, drawEmpty, revealRun, writeSummary, drawCounts };
