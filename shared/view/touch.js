/* Shared view: what a touch screen needs around a picture.

   watchPinch reports two fingers on a canvas. One finger is left to the page, which
   scrolls up and down, and to the caller, which turns the picture sideways.
   keepInSight brings a picture back once a tap has changed it from further down the page. */

import { scrollToElement } from './scroll.js';

const STACKED = '(max-width: 860px)';           // the width below which the page puts everything in one column

function watchPinch(canvas, { onStart, onPinch, onEnd }) {
  // VIEW: Two fingers: how far they moved together, and by what factor they spread (TERMINAL)
  let last = null;
  canvas.addEventListener('touchstart', event => {
    if (event.targetTouches.length !== 2 || !event.cancelable) return;
    event.preventDefault();
    last = measure(event.targetTouches);
    onStart();
  }, { passive: false });
  canvas.addEventListener('touchmove', event => {
    if (!last || event.targetTouches.length !== 2) return;
    event.preventDefault();
    const now = measure(event.targetTouches);
    onPinch(now.x - last.x, now.y - last.y, now.spread / last.spread);
    last = now;
  }, { passive: false });
  ['touchend', 'touchcancel'].forEach(name => canvas.addEventListener(name, () => {
    if (!last) return;
    last = null;
    onEnd();
  }));

  function measure([one, two]) {
    return { x: (one.clientX + two.clientX) / 2, y: (one.clientY + two.clientY) / 2,
      spread: Math.max(20, Math.hypot(one.clientX - two.clientX, one.clientY - two.clientY)) };
  }
}

function keepInSight(root, canvas, messageType, leaveAlone = () => false) {
  // VIEW: In one column, a button below the picture changes something the reader cannot see.
  //       After such a tap the picture is scrolled back, unless half of it is still on screen (TERMINAL)
  let share = 0;
  new IntersectionObserver(entries => { share = entries[entries.length - 1].intersectionRatio; },
    { threshold: [0, 0.25, 0.5, 0.75, 1] }).observe(canvas);
  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || !matchMedia(STACKED).matches || leaveAlone(button)) return;
    setTimeout(() => {                             // the tap may have opened another part, which hides this one
      if (share < 0.5 && canvas.offsetParent) scrollToElement(canvas.parentElement, messageType, matchMedia('(prefers-reduced-motion: reduce)').matches);
    }, 80);
  });
}

export { STACKED, watchPinch, keepInSight };
