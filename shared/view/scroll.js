/* Shared view: bring an element into view.

   On its own, the page scrolls itself. Inside the Showit site the page sits
   in a frame that grows to its full height, so the frame never scrolls:
   the hosting page has to. The page then posts the element's position to
   the host, whose embed script scrolls to it (see README). */

function scrollToElement(element, type = 'colony-model:scroll') {
  if (!element || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (window.parent === window) { element.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  const top = Math.max(0, element.getBoundingClientRect().top + window.scrollY - 12);
  window.parent.postMessage({ type: type, top: top }, '*');
}

export { scrollToElement };
