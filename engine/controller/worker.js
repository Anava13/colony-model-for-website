/* Engine controller: background-worker entry point.
   The explorer starts workers from this file. A worker receives either a
   batch of colony sets to simulate or one colony set to fit, and posts
   results back. Workers run beside the page, so long fits never freeze it. */

import { runBatch } from '../model/batch.js';
import { fitJob } from '../model/analysis.js';

self.addEventListener('message', (e) => {
  try {
    if (e.data.kind === 'fit') self.postMessage(fitJob(e.data));
    else runBatch(e.data, (m) => self.postMessage(m));
  } catch (err) {
    self.postMessage({ type: 'error', o: e.data.o, n: e.data.n, kind: e.data.kind, message: String(err && err.message || err) });
  }
});
