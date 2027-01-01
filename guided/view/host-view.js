/* Guided lesson view: tells the page that frames this one how tall it is.

   The Showit page listens for this message and sizes its frame to match. It
   is the message the Colony Model sends, so the same embed code works here. */

function reportHeight() {
  // VIEW: post the content height now and each time it changes (TERMINAL)
  if (window.parent === window) return;
  let last = 0;
  const post = () => {
    const height = Math.ceil(document.body.getBoundingClientRect().height);
    if (height === last) return;
    last = height;
    window.parent.postMessage({ type: 'colony-model:height', height }, '*');
  };
  new ResizeObserver(post).observe(document.body);
  post();   // a tab opened in the background does not run the observer yet
}

export { reportHeight };
