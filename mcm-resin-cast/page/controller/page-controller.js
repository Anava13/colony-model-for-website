/* Page controller: switches between the lesson and the Explorer, opens one part of the lesson at a time, loads each part's
   geometry when it is first opened, and moves the reader on when a part ends. */

import { loadSceneFile } from '../../animation/model/scene-file.js';
import { startBrowser } from '../../browser/controller/browser-controller.js';
import { GUIDE, FEATURE_GUIDE } from '../../browser/model/guide.js';
import { startCompare } from '../../browser/compare/controller/compare-controller.js';
import { startAnimation } from '../../animation/controller/animation-controller.js';
import { reportHeight } from '../../animation/view/host-view.js';
import { findParts, findRoot, openPart, closeOthers, bringUp, watchSwitch, markView, moveRoot, showPartFailure } from '../view/panel-view.js';

const LATER = ['partners.bin.gz', 'states/pockets.bin.gz', 'states/surface.bin.gz', 'states/gap.bin.gz', 'states/gap_surface.bin.gz',
  'states/channel.bin.gz', 'states/channel_surface.bin.gz', 'states/gate.bin.gz', 'states/details.json', 'states/gap.json', 'states/channel.json', 'states/gate.json',
   'states/residues.bin.gz', 'states/fates.json'];   // what parts 2 to 4 read

const TOOLS = { pockets: 'explore', features: 'features', compare: 'follow' };   // the views of the Explorer, and the part of the lesson each shares its pictures with

function startPage(sceneDownload) {
  // CONTROLLER: Start the animation, then wait for the reader to open the other parts
  //             sceneDownload is the animation's file, which the page asks for before any script is in
  const parts = findParts();
  const sceneFile = loadSceneFile(new URL('../../data/scene.bin.gz', import.meta.url), sceneDownload);
  const started = new Map(), inTool = new Set();
  const place = { view: 'lesson', tool: 'pockets', returnTo: null, turn: 0 };
  reportHeight();
  window.castAnimation = startAnimation(document.getElementById('animation'), sceneFile, () => moveOn('explore'));
  Object.values(parts).forEach(watchPart);
  window.castAnimation.then(fetchAhead);
  watchSwitch({ onView: view => (view === 'explorer' ? showTool(place.tool) : showLesson()), onTool: tool => showTool(tool) });
  window.addEventListener('hashchange', followAddress);
  followAddress();

  // === SUB-CONTROLLERS ===

  function watchPart(part) {
    // SUB-CONTROLLER: Follow one panel as the reader opens and closes it
    part.addEventListener('toggle', () => settle(part));
    part.querySelector('summary').addEventListener('click', () => { if (!part.open) bringUp(part, true); });   // about to open
    if (part.open) settle(part);
  }

  async function fetchAhead() {
    // MODEL: Bring the files of parts 2 to 4 into the browser's cache while part 1 plays, one at a time
    //        and behind everything else. Skipped where the reader has asked to save data (TERMINAL)
    if (navigator.connection && navigator.connection.saveData) return;
    for (const name of LATER) {
      try { await (await fetch(new URL(`../../data/${name}`, import.meta.url), { cache: 'no-cache', priority: 'low' })).arrayBuffer(); }
      catch { return; }                          // the part asks again when it opens
    }
  }

  function settle(part) {
    // SUB-CONTROLLER: Close the other panels and start what this one holds, or rest what it held
    if (part.open) { closeOthers(parts, part); startPart(part.id); }
    else if (part.id === 'make') window.castAnimation.then(animation => animation && animation.pause());
  }

  function startPart(id) {
    // SUB-CONTROLLER: Load a part's pictures the first time the lesson or the Explorer needs them, once the animation has its geometry
    const loaders = {
      explore: root => startBrowser(root, sceneFile, { guide: GUIDE, onTool: () => showTool('pockets', true),
        onCompare: comparePocket, onFeature: openFeature }),
      features: root => startBrowser(root, sceneFile, { guide: FEATURE_GUIDE, featured: true, onTool: () => showTool('features', true),
        onCompare: comparePocket }),
      follow: root => startCompare(root, sceneFile, { onTool: () => showTool('compare', true) })
    };
    if (!loaders[id]) return null;
    if (!started.has(id)) {
      const root = findRoot(id);
      started.set(id, window.castAnimation.then(() => loaders[id](root)).catch(error => { showPartFailure(root, error); return null; }));
    }
    return started.get(id);
  }

  // The lesson and the Explorer share one set of pictures. Each set moves between its place in
  // the lesson and its place in the Explorer, so a phone holds it in memory once.

  async function showTool(tool, carry = false) {
    // SUB-CONTROLLER: Open the Explorer at one of its three views. carry brings along what the lesson has on show
    const from = place.view, turn = ++place.turn;
    Object.assign(place, { view: 'explorer', tool });
    if (carry) place.returnTo = tool;
    markView('explorer', tool);
    window.castAnimation.then(animation => animation && animation.pause());
    moveRoot(tool, true);
    if (carry && from === 'lesson') bringUp(document.querySelector('.view-switch'), true);
    const pictures = await startPart(TOOLS[tool]);
    if (!pictures || turn !== place.turn) return pictures;      // the reader has gone elsewhere meanwhile
    if (!inTool.has(tool)) { inTool.add(tool); pictures.enterTool(carry); }
    return pictures;
  }

  async function showLesson() {
    // SUB-CONTROLLER: Back to the lesson, at the step the reader left
    if (place.view === 'lesson') return;
    place.turn++;
    place.view = 'lesson';
    markView('lesson', place.tool);
    Object.keys(TOOLS).forEach(tool => moveRoot(tool, false));
    if (place.returnTo) bringUp(document.querySelector(`.lesson-slot[data-slot="${place.returnTo}"]`), true);
    place.returnTo = null;
    for (const tool of [...inTool]) {
      inTool.delete(tool);
      (await started.get(TOOLS[tool])).leaveTool();
    }
  }

  function followAddress() {
    // SUB-CONTROLLER: An address ending in #explorer, or #explorer/features, opens the Explorer directly
    const [view, tool] = location.hash.slice(1).split('/');
    if (view === 'explorer') showTool(TOOLS[tool] ? tool : 'pockets');
  }

  async function openFeature(feature, entry) {
    // SUB-CONTROLLER: The feature that the pocket on show belongs to
    const browser = await showTool('features');
    if (browser) browser.showFeature(feature, entry);
    bringUp(document.querySelector('.tool-tabs'), true);
  }

  async function comparePocket(entry, id) {
    // SUB-CONTROLLER: The pocket on show, in the three structures side by side
    const compare = await showTool('compare');
    if (compare) compare.showPocket(entry, id);
    bringUp(document.querySelector('.tool-tabs'), true);
  }

  function moveOn(id) {
    // SUB-CONTROLLER: Open the next part and bring its title up
    openPart(parts[id]);
    bringUp(parts[id], true);
  }
}

export { startPage };
