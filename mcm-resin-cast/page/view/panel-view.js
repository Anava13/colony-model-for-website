/* Panel view: the page's collapsible parts. */

import { scrollToElement } from '../../../shared/view/scroll.js';

function findParts() {
  // VIEW: Every part of the page, by its id (TERMINAL)
  return Object.fromEntries([...document.querySelectorAll('details.unit')].map(part => [part.id, part]));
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

function showPartFailure(part, error) {
  // VIEW: Say that one part could not start, with a way to try again (TERMINAL)
  const note = document.createElement('p'), again = document.createElement('button');
  note.className = 'part-failure';
  note.textContent = `This part could not start. ${error.message} `;
  Object.assign(again, { type: 'button', textContent: 'Reload the page' });
  again.addEventListener('click', () => location.reload());
  note.append(again);
  part.querySelector('#browser, #feature-browser, #compare').append(note);
}

export { findParts, openPart, closeOthers, bringUp, showPartFailure };
