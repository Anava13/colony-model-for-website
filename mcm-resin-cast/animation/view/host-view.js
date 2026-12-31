/* Host view: tells the page that frames this one how tall the content is.

   A framed page can't resize its own frame. It posts its height, and the
   embed script on the hosting page sets the frame to match (see README). */

function reportHeight() {
  // VIEW: Post the content height now and each time it changes (TERMINAL)
  if (window.parent === window) return;
  let last = 0;
  new ResizeObserver(() => {
    const height = Math.ceil(document.body.getBoundingClientRect().height);
    if (height === last) return;
    last = height;
    window.parent.postMessage({ type: 'mcm-resin-cast:height', height }, '*');
  }).observe(document.body);
}

export { reportHeight };
