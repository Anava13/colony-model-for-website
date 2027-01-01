/* Guided lesson view: opens the full model. */

import { onPhone } from './screen-view.js';

function openFullModel(path) {
  // VIEW: open the full model. On a phone it leaves the site's frame, so it has
  // the whole screen; "site" tells it where its way back leads (TERMINAL)
  const framed = window.parent !== window;
  if (framed && onPhone()) window.top.location.href = new URL(path + '?site', location.href).href;
  else location.href = path;
}

export { openFullModel };
