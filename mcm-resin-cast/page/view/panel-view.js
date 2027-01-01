/* Panel view: the page's collapsible parts. */

import { scrollToElement } from '../../../shared/view/scroll.js';

function findParts() {
  // VIEW: Every part of the page, by its id (TERMINAL)
  return Object.fromEntries([...document.querySelectorAll('details.unit')].map(part => [part.id, part]));
}

function findRoot(id) {
  // VIEW: The element that holds one part's pictures, wherever it is now (TERMINAL)
  return document.getElementById({ explore: 'browser', features: 'feature-browser', follow: 'compare' }[id]);
}

function watchSwitch({ onView, onTool }) {
  // VIEW: The switch at the top of the page, and the three views of the Explorer (TERMINAL)
  document.querySelectorAll('.view-switch button').forEach(button => button.addEventListener('click', () => onView(button.dataset.view)));
  document.querySelectorAll('.tool-tabs button').forEach(button => button.addEventListener('click', () => onTool(button.dataset.tool)));
}

function markView(view, tool) {
  // VIEW: Show the lesson or one view of the Explorer, and mark its buttons (TERMINAL)
  document.getElementById('lesson').hidden = view !== 'lesson';
  document.getElementById('tool').hidden = view !== 'explorer';
  document.querySelectorAll('.view-switch button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
  document.querySelectorAll('.tool-tabs button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.tool === tool)));
  document.querySelectorAll('.tool-slot').forEach(slot => { slot.hidden = slot.dataset.slot !== tool; });
  document.querySelector('.tool-note').textContent = {
    pockets: 'Choose a structure, then a subunit, then one of its pockets.',
    features: 'Three features of MCM are larger than one pocket. Choose one to see the pockets that make it up.',
    compare: 'See what became of each pocket in two or three structures. Any difference is a difference in shape.'
  }[tool];
}

function moveRoot(tool, toTool) {
  // VIEW: Put one set of pictures in its place in the Explorer or in the lesson (TERMINAL)
  const slot = document.querySelector(`.${toTool ? 'tool' : 'lesson'}-slot[data-slot="${tool}"]`);
  const root = document.getElementById({ pockets: 'browser', features: 'feature-browser', compare: 'compare' }[tool]);
  if (root.parentElement !== slot) slot.append(root);
}

function openPart(part) {
  // VIEW: Open one panel (TERMINAL)
  part.open = true;
}

function closeOthers(parts, kept) {
  // VIEW: Close the rest, for browsers that ignore the shared name on the panels (TERMINAL)
  Object.values(parts).forEach(part => { if (part !== kept) part.open = false; });
}

function bringUp(element, jump) {
  // VIEW: Bring an element to the top once the page has its new height (TERMINAL)
  requestAnimationFrame(() => requestAnimationFrame(() => scrollToElement(element, 'mcm-resin-cast:scroll', jump)));
}

function showPartFailure(root, error) {
  // VIEW: Say that one part could not start, with a way to try again (TERMINAL)
  const note = document.createElement('p'), again = document.createElement('button');
  note.className = 'part-failure';
  note.textContent = `This part could not start. ${error.message} `;
  Object.assign(again, { type: 'button', textContent: 'Reload the page' });
  again.addEventListener('click', () => location.reload());
  note.append(again);
  root.append(note);
}

export { findParts, findRoot, watchSwitch, markView, moveRoot, openPart, closeOthers, bringUp, showPartFailure };
