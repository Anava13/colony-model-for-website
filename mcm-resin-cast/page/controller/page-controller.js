/* Page controller: opens one part of the lesson at a time, loads each part's
   geometry when it is first opened, and moves the reader on when a part ends. */

import { loadSceneFile } from '../../animation/model/scene-file.js';
import { startBrowser } from '../../browser/controller/browser-controller.js';
import { GUIDE, FEATURE_GUIDE } from '../../browser/model/guide.js';
import { startCompare } from '../../browser/compare/controller/compare-controller.js';
import { startAnimation } from '../../animation/controller/animation-controller.js';
import { reportHeight } from '../../animation/view/host-view.js';
import { findParts, openPart, closeOthers, bringUp, showPartFailure } from '../view/panel-view.js';

const LATER = ['partners.bin.gz', 'states/pockets.bin.gz', 'states/surface.bin.gz', 'states/gap.bin.gz', 'states/gap_surface.bin.gz',
  'states/channel.bin.gz', 'states/channel_surface.bin.gz', 'states/gate.bin.gz', 'states/details.json', 'states/gap.json', 'states/channel.json', 'states/gate.json',
   'states/residues.bin.gz', 'states/fates.json'];   // what parts 2 to 4 read

function startPage(sceneDownload) {
  // CONTROLLER: Start the animation, then wait for the reader to open the other parts
  //             sceneDownload is the animation's file, which the page asks for before any script is in
  const parts = findParts();
  const sceneFile = loadSceneFile(new URL('../../data/scene.bin.gz', import.meta.url), sceneDownload);
  const started = new Map();
  reportHeight();
  window.castAnimation = startAnimation(document.getElementById('animation'), sceneFile, () => moveOn('explore'));
  Object.values(parts).forEach(watchPart);
  window.castAnimation.then(fetchAhead);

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
    // SUB-CONTROLLER: Load a part's pictures the first time it is opened, once the animation has its geometry
    const loaders = { explore: loadBrowser, features: loadFeatures, follow: loadCompare };
    if (loaders[id] && !started.has(id)) started.set(id, window.castAnimation.then(loaders[id]).catch(error => showPartFailure(parts[id], error)));
    return started.get(id);

    async function loadBrowser() {
      // SUB-CONTROLLER: The pocket browser of part 2
      window.pocketBrowser = startBrowser(document.getElementById('browser'), sceneFile, { guide: GUIDE,
        onLastStep: () => bringUp(document.querySelector('#browser .explorer'), false), onCompare: comparePocket, onFeature: openFeature });
      await window.pocketBrowser;
    }

    async function loadFeatures() {
      // SUB-CONTROLLER: The same browser in part 3, on the features that span several subunits
      window.featureBrowser = startBrowser(document.getElementById('feature-browser'), sceneFile, { guide: FEATURE_GUIDE, featured: true,
        onLastStep: () => bringUp(document.querySelector('#feature-browser .explorer'), false), onCompare: comparePocket });
      await window.featureBrowser;
    }

    async function loadCompare() {
      // SUB-CONTROLLER: The three structures side by side in part 4
      window.pocketCompare = startCompare(document.getElementById('compare'), sceneFile);
      await window.pocketCompare;
    }
  }

  async function openFeature(feature, entry) {
    // SUB-CONTROLLER: Open part 3 at the feature that the pocket on show in part 2 belongs to
    openPart(parts.features);
    await startPart('features');
    const browser = await window.featureBrowser;
    if (browser) browser.showFeature(feature, entry);
    bringUp(document.querySelector('#feature-browser .explorer'), true);
  }

  async function comparePocket(entry, id) {
    // SUB-CONTROLLER: Open part 4 at the pocket the reader was looking at in part 2 or 3
    openPart(parts.follow);
    await startPart('follow');
    const compare = await window.pocketCompare;
    if (compare) compare.showPocket(entry, id);
    bringUp(document.getElementById('compare'), true);
  }

  function moveOn(id) {
    // SUB-CONTROLLER: Open the next part and bring its title up
    openPart(parts[id]);
    bringUp(parts[id], true);
  }
}

export { startPage };
