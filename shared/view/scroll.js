/* Shared view: bring an element into view.

   On its own, the page scrolls itself. Inside the Showit site the page sits
   in a frame that grows to its full height, so the frame never scrolls:
   the hosting page has to. The page then posts the element's position to
   the host, whose embed script scrolls to it (see README).

   A reader who prefers reduced motion is not moved, unless the page has just
   changed height under them and `needed` is set: then the jump is not animated. */

function scrollToElement(element, type = 'colony-model:scroll', needed = false) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!element || (still && !needed)) return;
  if (window.parent === window) { element.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' }); return; }
  const top = Math.max(0, element.getBoundingClientRect().top + window.scrollY - 12);
  window.parent.postMessage({ type: type, top: top }, '*');
}

export { scrollToElement };
