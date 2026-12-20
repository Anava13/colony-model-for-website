/* Explorer run controller: background workers.
   A worker is a second thread that runs engine code beside the page, so a
   long simulation or fit never freezes the screen. Each worker loads the
   engine's worker entry point as a module. Some hosts block workers; then
   workersAvailable() returns false and the explorer runs on the page. */

const WORKER_URL = new URL('../../../engine/controller/worker.js', import.meta.url);
let available = null;

function workersAvailable() {
  if (available === null) {
    try { new Worker(WORKER_URL, { type: 'module' }).terminate(); available = true; }
    catch (err) { available = false; }
  }
  return available;
}

function makeWorker() { return new Worker(WORKER_URL, { type: 'module' }); }

export { workersAvailable, makeWorker };
