/* Checks the guided lessons against the models they are drawn from.

     node tests/guided-frames.mjs <path to Dissertation-External-features>

   1. Every panel the lessons use, at every frame, has the same elements in the
      same state (class and transform) as the original page paints. Labels may
      move or hide where model/labels.js says so, and each such entry must name
      the label that the drawing has at that place.
   2. Each element's drawn box and color match the original, so no style of the
      site has leaked into a drawing.
   3. Each step names panels, frames and parts that exist.
   4. The chromosome simulation gives the same runs at fixed seeds.
   5. The whole-chromosome panel has every part its frames move. It comes from
      the defense lecture; tools/split-lecture.mjs --check compares it with that.
   Needs Playwright and Chrome; set CHROME to the browser's path if it is not
   found. Exits 1 on any difference. */

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { extname, join, resolve } from 'node:path';
import { fitLabels } from '../tools/fit-labels.mjs';

const original = process.argv[2];
if (!original) { console.error('usage: node tests/guided-frames.mjs <path to Dissertation-External-features>'); process.exit(2); }
const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch { playwright = require(execSync('npm root -g').toString().trim() + '/playwright'); }

const MODELS = [
  { name: 'telomere', file: 'telomere_workflow.html' },
  { name: 'replication', file: 'replication-initiation.html' }
];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const site = resolve(import.meta.dirname, '..');
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.startsWith('/original/') ? join(resolve(original), path.slice(10)) : join(site, path.endsWith('/') ? path + 'index.html' : path);
  try { const raw = await readFile(file), body = path.startsWith('/original/') && file.endsWith('.html') ? fitLabels(raw.toString().replace(/\r\n/g, '\n')) : raw; res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await playwright.chromium.launch({ executablePath: process.env.CHROME || (process.platform === 'linux' ? '/usr/bin/google-chrome' : undefined), args: ['--no-sandbox'] });
let failed = 0;
const report = (ok, text) => { if (!ok) failed++; console.log((ok ? 'ok    ' : 'FAIL  ') + text); };

const SNAPSHOT = `window.snapshot = (svg) => {
  const still = document.createElement('style'); still.textContent = '*{transition:none!important;animation:none!important}'; document.head.appendChild(still);
  const r0 = svg.getBoundingClientRect(), k = 880 / r0.width;
  const rows = [...svg.querySelectorAll('*')].filter(e => !e.closest('defs, .capbar') && !e.matches('.notelab, .polelab')).map(e => {
    const c = getComputedStyle(e), t = e.tagName, r = e.getBoundingClientRect();
    const text = /^(text|tspan|g|svg|a)$/.test(t);
    return [t, e.id, (e.getAttribute('class') || '').replace(/ ?label-off/, ''), /^text$/.test(t) ? '' : e.getAttribute('transform'), c.opacity, c.fill, c.stroke, c.display, /^t/.test(t) ? '' : c.visibility,
      text ? '' : [(r.x - r0.x) * k, (r.y - r0.y) * k, r.width * k, r.height * k].map(v => Math.round(v)).join(' ')].join('|');
  });
  still.remove();
  return rows;
};`;

await Promise.all(MODELS.map(async (model) => {
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await context.route(u => u.hostname !== '127.0.0.1', r => r.abort());
  await context.addInitScript(SNAPSHOT);
  const [was, now] = await Promise.all([context.newPage(), context.newPage()]);
  const errors = [];
  now.on('pageerror', e => errors.push(e.message));
  await Promise.all([was.goto(`${base}/original/${model.file}`), now.goto(`${base}/${model.name}/`)]);

  const steps = await now.evaluate(async (name) => {
    // the clips each step plays, and any frame or part that does not exist
    const { STEPS } = await import(`/${name}/model/steps.js`), { drawing } = await import(`/${name}/view/drawing.js`);
    const keys = new Set(), bad = [];
    const holder = document.body.appendChild(document.createElement('div'));
    for (const step of STEPS.filter(s => s.scenes)) {
      const markup = step.scenes.flatMap(s => s.clips).map(c => { keys.add(c.key); return drawing.panel(c.key) || (bad.push('no panel ' + c.key), ''); }).join('');
      holder.innerHTML = markup;
      for (const c of step.scenes.flatMap(s => s.clips)) {
        const n = drawing.frameCount(c.key);
        for (const f of [...[...c.says, ...(c.view || []), ...(c.mark || [])].map(v => v[0]), ...(c.range || [])]) if (f >= n) bad.push(`${step.label}: ${c.key} has ${n} frames, not ${f + 1}`);
        if (c.says[0][0] !== (c.range || [0])[0]) bad.push(`${step.label}: ${c.key} says nothing at its first frame`);
        if (c.follow && !holder.querySelector(c.follow.sel)) bad.push(`${step.label}: nothing matches ${c.follow.sel}`);
      }
      for (const part of step.parts || []) for (const sel of part.sel.split(',')) if (!holder.querySelector(sel)) part.sel.split(',').some(s => holder.querySelector(s)) || bad.push(`${step.label}: ${part.label} is not in the drawing`);
    }
    holder.remove();
    return { keys: [...keys], bad, count: STEPS.length };
  }, model.name);
  report(!steps.bad.length, `${model.name}: ${steps.count} steps name real panels, frames and parts ${steps.bad.join('; ')}`);

  let frames = 0; const differ = [];
  const lecture = await now.evaluate(() => typeof CHROMOSOME_PANELS === 'undefined' ? [] : Object.keys(CHROMOSOME_PANELS));
  const own = steps.keys.filter(k => !lecture.includes(k));
  for (const key of own) {
    const before = await was.evaluate((key) => {
      const root = document.querySelector('#p-' + key) || document.querySelector('#stage svg[data-key="' + key + '"]'), svg = root.matches('svg') ? root : root.querySelector('svg'), out = [];
      document.querySelectorAll('[id^="p-"], #stage svg.panelsvg').forEach(p => { p.style.display = 'none'; });
      for (let p = root; p && p !== document.body; p = p.parentElement) p.style.display = 'block';
      svg.style.cssText = 'display:block;width:880px;max-width:none;height:auto';
      const n = ANIM[key] ? ANIM[key].frames.length : 1;
      for (let i = 0; i < n; i++) {
        if (typeof paintHalves === 'function') { clearAnimationClasses(root); if (ANIM[key]) { paintHalves(root, frameAt(key, i).halves); paintActors(root, frameAt(key, i).actors); } paintDerived(root); }
        else { matchTransitions(key, root); clearPanel(key, root); applyFrame(key, i, root); paintDerived(key, root); }
        out.push(snapshot(svg));
      }
      return out;
    }, key);
    const after = await now.evaluate(async ({ key, name }) => {
      const { drawing } = await import(`/${name}/view/drawing.js`), { showPanel } = await import('/guided/view/player-view.js');
      const host = document.body.appendChild(document.createElement('div')); host.className = 'drawing'; host.style.width = '880px';
      const svg = showPanel(host, key, drawing.panel), out = [];
      for (let i = 0; i < drawing.frameCount(key); i++) { drawing.paint(svg, key, i); out.push(snapshot(svg)); }
      host.remove(); return out;
    }, { key, name: model.name });
    if (before.length !== after.length) differ.push(`${key}: ${before.length} frames, now ${after.length}`);
    before.forEach((rows, i) => {
      frames++;
      const k = rows.findIndex((row, j) => row !== (after[i] || [])[j]);
      if (k >= 0) differ.push(`${key} frame ${i}: ${rows[k]}  now  ${(after[i] || [])[k]}`);
    });
  }
  const astray = await now.evaluate(async (name) => {
    const { labels } = await import(`/${name}/model/labels.js`), { drawing } = await import(`/${name}/view/drawing.js`), bad = [];
    for (const [key, moves] of Object.entries(labels)) {
      const holder = document.createElement('div'); holder.innerHTML = drawing.panel(key) || ''; if (!holder.firstChild) continue;
      const texts = holder.querySelectorAll('text');
      for (const [i, [words]] of Object.entries(moves)) if (words && (!texts[i] || texts[i].textContent.replace(/\s+/g, ' ').trim() !== words)) bad.push(`${key} ${i} ${words}`);
    }
    return bad;
  }, model.name);
  report(!astray.length, `${model.name}: every entry of model/labels.js names a label in its drawing ${astray.join('; ')}`);
  report(!differ.length, `${model.name}: ${frames} frames in ${own.length} panels match the original ${differ.length ? `(${differ.length} differ)\n      ` + differ.slice(0, 8).join('\n      ') : ''}`);

  if (model.name === 'replication') {
    const runs = () => JSON.stringify(['wt', 'dbf4-1', 'rif1', 'dbf4'].flatMap(g => [1, 2, 3, 4, 5].map(seed => CHROM_RULE.simulate(g, g === 'dbf4', seed, {}))));
    const [a, b] = await Promise.all([was.evaluate(runs), now.evaluate(runs)]);
    const lost = await now.evaluate(() => {
      const holder = document.createElement('div'); holder.innerHTML = CHROMOSOME_PANELS.chrLIVE;
      const ids = new Set([...holder.querySelectorAll('[id]')].map(e => e.id));
      return CHROMOSOME_TABLE.frames.flatMap(f => [...Object.keys(f.fx), ...Object.keys(f.actors)]).filter(id => !ids.has(id) && !ids.has(id + '-b')).length;
    });
    report(!lost, `replication: the whole-chromosome panel has every part its frames move ${lost || ''}`);
    report(a === b, 'replication: the simulation gives the same 20 runs at fixed seeds');
  }
  report(!errors.length, `${model.name}: no page errors ${errors.join('; ')}`);
}));

await browser.close(); server.close();
console.log(failed ? `${failed} checks failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
