/* Animation controller: loads the data, runs the clock, and passes the
   reader's actions to the timeline and the stage. */

import { CHAPTERS, SUBUNIT_COLORS } from '../model/chapters.js';
import { DURATION, sceneAt, chapterAt, readingPause } from '../model/timeline.js';
import { loadSceneFile } from '../model/scene-file.js';
import { watchPinch, keepInSight } from '../../../shared/view/touch.js';
import { createStage } from '../view/stage-view.js';
import { buildPlayer, showChapter, showTime, showLabels, showZoomed, showMessage } from '../view/player-view.js';

const DATA_URL = new URL('../../data/scene.bin.gz', import.meta.url);
const SETTLE = 0.05;             // seconds before a chapter's end where it comes to rest

async function startAnimation(root, sceneFile, onEnd) {
  // CONTROLLER: Build the player, load the stage, then wire up the reader's controls
  //             sceneFile is the loaded geometry, where the page has already asked for it
  //             onEnd runs once, when the last step has played out
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const state = { time: 0, stopAt: DURATION, playing: false, chapter: -1, turn: { yaw: 0, pitch: 0, zoom: 1 }, density: 1, dragging: false, hold: 0, last: 0, cost: 0, sharp: false, sharpen: 0, quick: 0, waiting: false, ended: false };
  const player = buildPlayer(root, CHAPTERS, DURATION, {
    onPlay: togglePlay,
    onChapter: goToChapter,
    onBack: () => goToChapter(state.chapter - 1),
    onNext: () => goToChapter(state.chapter + 1),
    onReset: () => { zoomTo(1); fitStage(); },
    onScrub: time => { state.playing = false; state.time = time; stillAt(time); }
  });
  let stage = null;
  refresh();
  try {
    stage = createStage(player.canvas, await (sceneFile || loadSceneFile(DATA_URL)), SUBUNIT_COLORS);
    await stage.prepare(['protein', 'mcm']);
  } catch (error) {
    showMessage(player, `The 3D view could not start. ${error.message}`);
    return null;
  }
  showMessage(player, '');
  state.density = Math.min(window.devicePixelRatio || 1, 1.5);
  const SHARPEST = Math.min(2, Math.max(window.devicePixelRatio || 1, 1.5));
  const SLOW_FRAME = 0.1, QUICK_FRAME = 0.025;   // seconds: a frame that drags, and one with room to spare
  const PIXEL_BUDGET = 2.2e6;                    // the resin costs one march per pixel, so cap how many there are
  new ResizeObserver(fitStage).observe(player.canvas);
  fitStage();
  watchDragging();
  keepInSight(root, player.canvas, 'mcm-resin-cast:scroll', button => Boolean(button.closest('.steps')));
  player.canvas.addEventListener('webglcontextrestored', refresh);   // a phone drops the picture while the browser is in the background
  prepareRest();
  if (still) goToChapter(0);
  else playWhenSeen();
  return { seek: time => { state.playing = false; stillAt(time); }, pause: () => { if (state.playing) togglePlay(); } };

  function stillAt(time) {
    // SUB-CONTROLLER: Show one moment at the moving size, then sharpen it if the machine keeps up
    state.playing = false;
    state.time = time;
    clearTimeout(state.sharpen);
    if (state.sharp) { state.sharp = false; fitStage(); return; }
    refresh();
    askForSharper();
  }

  // === SUB-CONTROLLERS ===

  async function prepareRest() {
    // SUB-CONTROLLER: Compile what the later steps draw while the first ones play, in the order they need it
    for (const names of [['nuts', 'pockets'], ['mcmResin', 'nutsResin']]) {
      await stage.prepare(names);
      if (state.waiting) refresh();
    }
  }

  function refresh() {
    // SUB-CONTROLLER: Bring the picture, caption and controls to the current time
    const chapter = chapterAt(state.time);
    if (chapter !== state.chapter) { state.chapter = chapter; showChapter(player, CHAPTERS, chapter); }
    showTime(player, state.time, state.playing, state.time >= DURATION);
    if (!stage) return;
    const scene = sceneAt(state.time);
    const waiting = !stage.isReady(scene);
    if (waiting !== state.waiting) { state.waiting = waiting; showMessage(player, waiting ? 'Preparing this view' : ''); }
    if (waiting) return;                         // prepareRest draws it when its programs are in
    const began = performance.now();
    showLabels(player, stage.draw(scene, state.turn), scene.labels, SUBUNIT_COLORS, scene.split);
    state.cost = performance.now() - began;
  }

  function askForSharper() {
    // SUB-CONTROLLER: Redraw a resting picture with more pixels, where the machine can afford it
    clearTimeout(state.sharpen);
    if (state.playing || state.dragging || state.sharp) return;
    const share = (SHARPEST / state.density) ** 2;                 // pixels the sharper draw would cost
    if (state.cost * share > 120) return;                          // leave it as it is on a slow machine
    state.sharpen = setTimeout(() => {
      if (state.playing || state.dragging) return;
      state.sharp = true;
      fitStage();
    }, 140);
  }

  function goToChapter(index) {
    // SUB-CONTROLLER: Play one chapter and rest at its end; with reduced motion, show its end
    const chapter = CHAPTERS[index];
    zoomTo(1);
    state.stopAt = index === CHAPTERS.length - 1 ? DURATION : chapter.end - SETTLE;
    state.time = still ? state.stopAt : chapter.start;
    if (still) refresh();
    else run();
  }

  function zoomTo(zoom) {
    // SUB-CONTROLLER: Set how close the picture is, from the whole object to three times the size
    state.turn.zoom = Math.max(1, Math.min(3, zoom));
    showZoomed(player, state.turn.zoom);
  }

  function togglePlay() {
    // SUB-CONTROLLER: Pause, or play on to the end of the animation
    if (state.playing) { state.playing = false; fitStage(); return; }
    if (state.time >= DURATION) state.time = 0;
    const { end } = CHAPTERS[state.chapter];
    if (state.time > 0 && end - state.time <= SETTLE * 1.01 && end < DURATION) state.time = end;   // already rested here
    state.stopAt = DURATION;
    run();
  }

  function run() {
    // SUB-CONTROLLER: Advance the clock every frame until it reaches the stop time
    const alreadyRunning = state.playing;
    clearTimeout(state.sharpen);
    state.sharp = false;
    state.playing = true;
    state.last = performance.now();
    state.hold = 0;
    if (alreadyRunning) refresh();
    else { fitStage(); requestAnimationFrame(tick); }   // back to the moving size before the first frame is drawn

    function tick(now) {
      if (!state.playing) return;
      const gap = Math.max(0, now - state.last) / 1000;   // a frame can be stamped before the click that restarted it
      state.last = now;
      advance(Math.min(gap, 0.1));
      if (state.time >= state.stopAt) { state.playing = false; reachedTheEnd(); }
      keepPace(gap);
      refresh();
      if (state.playing) requestAnimationFrame(tick);
      else fitStage();
    }

    function reachedTheEnd() {
      // SUB-CONTROLLER: Tell the page once that the animation has nothing more to show
      if (state.time < DURATION || state.ended || !onEnd) return;
      state.ended = true;
      onEnd();
    }

    function advance(step) {
      // Hold at the end of each chapter long enough to read its caption, then go on
      if (state.waiting) return;
      const end = CHAPTERS[state.chapter].end;
      if (state.hold > 0) {
        state.hold -= step;
        if (state.hold <= 0) state.time = end;
        return;
      }
      const next = Math.min(state.time + step, state.stopAt);
      const pause = next >= end && end < state.stopAt ? readingPause(state.chapter) : 0;
      state.hold = pause;
      state.time = pause > 0 ? end - SETTLE : next;
    }

    function keepPace(gap) {
      // Draw fewer pixels as soon as a frame drags, and more again once there is room
      const ceiling = Math.min(window.devicePixelRatio || 1, 1.5);
      if (gap > SLOW_FRAME && state.density > 0.5) {
        state.density = Math.max(0.5, state.density * (gap > 0.3 ? 0.5 : 0.75));
        state.quick = 0;
        fitStage();
        return;
      }
      state.quick = gap < QUICK_FRAME ? state.quick + gap : 0;
      if (state.quick < 1.5 || state.density >= ceiling) return;
      state.density = Math.min(ceiling, state.density * 1.3);
      state.quick = 0;
      fitStage();
    }
  }

  function fitStage() {
    // SUB-CONTROLLER: Match the drawing size to the canvas, and redraw
    const { clientWidth, clientHeight } = player.canvas;
    if (!clientWidth || !clientHeight) return;
    const wanted = state.sharp ? SHARPEST : state.density;
    const affordable = Math.sqrt(PIXEL_BUDGET / (clientWidth * clientHeight));
    const changed = stage.resize(clientWidth, clientHeight, Math.max(0.5, Math.min(wanted, affordable)));
    if (!changed && !state.playing && !state.dragging && state.sharp) return;   // already drawn at this size
    refresh();
    if (!state.playing && !state.dragging) askForSharper();
  }

  function watchDragging() {
    // SUB-CONTROLLER: Turn the picture with a drag or the arrow keys
    let from = null;
    player.canvas.addEventListener('pointerdown', event => {
      from = { x: event.clientX, y: event.clientY };
      player.canvas.setPointerCapture(event.pointerId);
      startMoving();
    });
    watchPinch(player.canvas, {
      onStart: () => { from = null; startMoving(); },
      onPinch: (x, y, spread) => { zoomTo(state.turn.zoom * spread); turnBy(x * 0.008, y * 0.006); },
      onEnd: () => { state.dragging = false; fitStage(); }
    });
    player.canvas.addEventListener('pointermove', event => {
      if (!from) return;
      turnBy((event.clientX - from.x) * 0.008, (event.clientY - from.y) * 0.006);
      from = { x: event.clientX, y: event.clientY };
    });
    ['pointerup', 'pointercancel'].forEach(name => player.canvas.addEventListener(name, () => {
      if (!from) return;
      from = null;
      state.dragging = false;
      fitStage();
    }));
    player.canvas.addEventListener('keydown', event => {
      const move = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[event.key];
      if (!move) return;
      event.preventDefault();
      turnBy(...move);
    });

    function startMoving() {
      state.dragging = true;
      clearTimeout(state.sharpen);
      state.sharp = false;
      fitStage();
    }

    function turnBy(yaw, pitch) {
      state.turn = { ...state.turn, yaw: state.turn.yaw + yaw, pitch: Math.max(-1.4, Math.min(1.4, state.turn.pitch + pitch)) };
      if (state.playing) return;
      if (state.sharp) { state.sharp = false; fitStage(); return; }
      refresh();
      askForSharper();
    }
  }

  function playWhenSeen() {
    // SUB-CONTROLLER: Start once, the first time the picture is on screen
    const watcher = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      watcher.disconnect();
      if (state.time === 0 && !state.playing) togglePlay();
    }, { threshold: 0.4 });
    watcher.observe(player.canvas);
  }
}

export { startAnimation };
