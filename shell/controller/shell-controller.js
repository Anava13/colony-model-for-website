/* Shell controller: the page around the lesson and the explorer.

   It decides which of the two is on screen, moves between them, and tells
   a hosting page (the Showit site) how tall the content is, so the frame
   that holds this page can grow to fit it. The address ends in #explorer
   while the full model is showing, so a link can open it directly. */

import { startLesson } from '../../lesson/controller/lesson-controller.js';
import { openExplorer } from '../../explorer/api.js';
import { scrollToElement } from '../../shared/view/scroll.js';

function startShell() {
  const lesson = document.getElementById('lesson'), explorer = document.getElementById('explorer');

  function showExplorer(presetId) {
    lesson.hidden = true; explorer.hidden = false;
    openExplorer(presetId);
    if (location.hash !== '#explorer') history.replaceState(null, '', '#explorer');
    scrollToElement(document.body);
  }
  function showLesson() {
    explorer.hidden = true; lesson.hidden = false;
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    scrollToElement(document.body);
  }

  startLesson(lesson, { openExplorer: showExplorer, scrollToTop: () => scrollToElement(document.body) });
  document.getElementById('back-to-lesson').addEventListener('click', showLesson);
  if (location.hash === '#explorer') showExplorer('flat_control');
  reportHeight();
}

function reportHeight() {
  // A page inside a frame can't resize the frame itself. It posts its
  // height to the hosting page, which resizes the frame (see README).
  if (window.parent === window) return;
  let last = 0;
  const post = () => {
    const h = Math.ceil(document.body.getBoundingClientRect().height);
    if (h !== last) { last = h; window.parent.postMessage({ type: 'colony-model:height', height: h }, '*'); }
  };
  new ResizeObserver(post).observe(document.body);
  post();
}

export { startShell };
