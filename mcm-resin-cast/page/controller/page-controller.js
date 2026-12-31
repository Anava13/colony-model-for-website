/* Page controller: opens one part of the lesson at a time, loads each part's
   geometry when it is first opened, and moves the reader on when a part ends. */

import { loadSceneFile } from '../../animation/model/scene-file.js';
import { startAnimation } from '../../animation/controller/animation-controller.js';
import { reportHeight } from '../../animation/view/host-view.js';
import { findParts, openPart, closeOthers, bringUp } from '../view/panel-view.js';

function startPage() {
  // CONTROLLER: Start the animation, then wait for the reader to open the other parts
  const parts = findParts();
  const sceneFile = loadSceneFile(new URL('../../data/scene.bin.gz', import.meta.url));
  const started = new Set();
  reportHeight();
  window.castAnimation = startAnimation(document.getElementById('animation'), sceneFile, () => moveOn('explore'));
  Object.values(parts).forEach(watchPart);

  // === SUB-CONTROLLERS ===

  function watchPart(part) {
    // SUB-CONTROLLER: Follow one panel as the reader opens and closes it
    part.addEventListener('toggle', () => settle(part));
    part.querySelector('summary').addEventListener('click', () => { if (!part.open) bringUp(part); });   // about to open
    if (part.open) settle(part);
  }

  function settle(part) {
    // SUB-CONTROLLER: Close the other panels and start what this one holds, or rest what it held
    if (part.open) { closeOthers(parts, part); startPart(part.id); }
    else if (part.id === 'make') window.castAnimation.then(animation => animation && animation.pause());
  }

  async function startPart(id) {
    // SUB-CONTROLLER: Load a part's pictures the first time it is opened, once the animation has its geometry
    if (started.has(id)) return;
    started.add(id);
    await window.castAnimation;
    if (id === 'explore') {
      const { startBrowser } = await import('../../browser/controller/browser-controller.js');
      window.pocketBrowser = startBrowser(document.getElementById('browser'), sceneFile,
        () => bringUp(document.querySelector('.pocket-filters')));
    }
    if (id === 'follow') {
      const { startCompare } = await import('../../browser/compare/controller/compare-controller.js');
      window.pocketCompare = startCompare(document.getElementById('compare'), sceneFile);
    }
  }

  function moveOn(id) {
    // SUB-CONTROLLER: Open the next part and bring its title up
    openPart(parts[id]);
    bringUp(parts[id]);
  }
}

export { startPage };
