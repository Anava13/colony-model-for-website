/* Guided lesson: one controller for the telomere and the replication lesson.

   It keeps the reader's place, builds each step, and plays the drawings. A
   lesson passes in its steps (words and settings) and its drawing (how to
   fetch a panel and paint one frame of it), so nothing here knows any biology.

   A step is { label, headline, text, and either scenes or figure }.
     scenes   [{ value, label, clips }]; with more than one, buttons choose
              between them. A clip is one panel of the model:
                key     the panel's name in the model
                view    where a zoomed window starts, [[frame, x], ...], with
                        y as a third value when a part enters from above or
                        below. In
                        place of x, { wide, narrow } gives the whole window,
                        each [x, y, width, height], for a wide and a phone
                        screen; keep one shape per step so the page holds still
                whole   the window for "Show the whole drawing", if not the
                        drawing's own
                range   [first, last]: play only these frames of the panel
                show    features of the drawing to show; the rest are hidden
                mark    [[frame, [name, ...]], ...] what to emphasize from then on
                follow  { sel, at }: or keep this part in the window, `at`
                        being its place across the window from 0 to 1. A view
                        entry takes over from the frame it names
                says    [[frame, text], ...] the line shown from that frame on
     parts    [{ label, sel, text }] the "What you're looking at" buttons
     figure   a function that draws the step's own figure instead of scenes
     notes    paragraphs beside the figure
     sources  [{ text, href }] the papers behind the step */

import { openFullModel } from '../view/open-view.js';
import { renderStepBar, renderHeading, renderControls, renderNav } from '../../lesson/view/frame-view.js';
import { scrollToElement } from '../../shared/view/scroll.js';
import { renderPlayer, paintTransport, paintNarration, showPanel, spotlight, renderParts, renderNotes, renderSources, renderColumns } from '../view/player-view.js';
import { moveWindow, partCenter } from '../view/camera-view.js';
import { unpin } from '../view/pin-view.js';
import { reportHeight } from '../view/host-view.js';

const NARROW = 560;   // figure width, in pixels, under which the drawing zooms in for a phone

function startGuidedLesson(root, lesson) {
  // CONTROLLER: run one lesson. lesson: { steps, drawing, fullModel }
  const place = { step: stepFromAddress(), visited: new Set([0]) };
  let player = null;   // the playing state of the step on screen

  showStep(false);
  reportHeight();

  function stepFromAddress() {
    // MODEL: #step-3 in the address opens step 3 (TERMINAL)
    const m = /^#step-(\d+)$/.exec(location.hash);
    return m ? Math.min(lesson.steps.length, Math.max(1, +m[1])) - 1 : 0;
  }

  function goTo(i) {
    // SUB-CONTROLLER: move to step i
    place.step = Math.max(0, Math.min(lesson.steps.length - 1, i));
    history.replaceState(null, '', place.step ? `#step-${place.step + 1}` : location.pathname + location.search);
    showStep(true);
  }

  function showStep(moved) {
    // SUB-CONTROLLER: build the step on screen
    const i = place.step, step = lesson.steps[i];
    if (player) stopPlaying();
    player = null;
    place.visited.add(i);
    root.innerHTML = '';
    renderStepBar(root, lesson.steps, i, place.visited, goTo);
    const heading = renderHeading(root, step);
    const columns = renderColumns(root);
    if (step.figure) step.figure(columns.figure, columns.side);
    else startPlayer(step, columns);
    renderNotes(columns.side, step.notes);
    renderSources(columns.side, step.sources);
    const openFull = () => openFullModel(lesson.fullModel);
    renderNav(root, { first: i === 0, last: i === lesson.steps.length - 1,
      onBack: () => goTo(i - 1), onNext: () => goTo(i + 1), onSkip: openFull, onOpen: openFull });
    if (moved) { scrollToElement(root); heading.focus({ preventScroll: true }); }
  }

  /* ---- the player: one scene's clips as a single run of frames ---- */

  function startPlayer(step, columns) {
    // SUB-CONTROLLER: build the player for a step and show its first scene
    player = { step, scene: step.scenes[0], frames: [], at: 0, playing: false, timer: 0, whole: false, part: null, lastKey: null, ui: null };
    const me = player;
    const choose = columns.figure.appendChild(document.createElement('div'));
    choose.className = 'scene-choice';
    drawChoices();
    player.ui = renderPlayer(columns.figure, {
      onPlay: () => (me.playing ? stopPlaying() : startPlaying()),
      onStep: (d) => { stopPlaying(); showFrame(me.at + d); },
      onScrub: (n) => { stopPlaying(); showFrame(n); },
      onWhole: () => { me.whole = !me.whole; showFrame(me.at); }
    });
    player.ui.missing = renderParts(columns.side, step.parts, (part) => { me.part = part; showFrame(me.at); });
    showScene();
    watchWidth();

    function drawChoices() {
      // VIEW: the buttons that switch scenes (TERMINAL)
      if (step.scenes.length < 2) return;
      renderControls(choose, [{ id: 'scene', label: step.sceneLabel, options: step.scenes }], { scene: me.scene.value }, (id, value) => {
        stopPlaying();
        me.scene = step.scenes.find(s => s.value === value);
        drawChoices(); showScene();
      });
    }
    function showScene() {
      // SUB-CONTROLLER: load the scene's panels and show the first frame
      me.frames = me.scene.clips.flatMap(clip =>
        Array.from({ length: lesson.drawing.frameCount(clip.key) }, (x, frame) => ({ clip, frame }))
          .filter(f => !clip.range || (f.frame >= clip.range[0] && f.frame <= clip.range[1])));
      me.lastKey = null;
      me.ui.host.innerHTML = '';
      showFrame(0);
    }
    function watchWidth() {
      // SUB-CONTROLLER: redraw when the figure changes width, as when a phone turns
      let width = me.ui.host.clientWidth;
      const watcher = new ResizeObserver(() => {
        if (player !== me) { watcher.disconnect(); return; }
        if (me.ui.host.clientWidth === width) return;
        width = me.ui.host.clientWidth; showFrame(me.at);
      });
      watcher.observe(me.ui.host);
    }
  }

  function showFrame(n) {
    // SUB-CONTROLLER: paint frame n of the scene, its window and its line of text
    const p = player;
    p.at = Math.max(0, Math.min(p.frames.length - 1, n));
    const { clip, frame } = p.frames[p.at], changed = clip.key !== p.lastKey;
    const svg = showPanel(p.ui.host, clip.key, lesson.drawing.panel);
    lesson.drawing.paint(svg, clip.key, frame, clip);
    const found = spotlight(svg, p.part ? p.part.sel : null);
    if (p.ui.missing) p.ui.missing.hidden = !p.part || found;
    p.ui.host.classList.toggle('narrow', p.ui.host.clientWidth < NARROW);
    const pins = lesson.drawing.pins || [], pinned = !p.whole && p.ui.host.clientWidth < NARROW && !!lesson.drawing.shapes?.[clip.key];
    if (!pinned) unpin(svg, pins);
    moveWindow(svg, windowFor(svg, clip, frame), changed || p.whole, pinned ? pins : []);
    p.lastKey = clip.key;
    paintNarration(p.ui, lineFor(p.at));
    paintTransport(p.ui, { at: p.at, total: p.frames.length, playing: p.playing, whole: p.whole, zooms: sceneZooms() });
  }

  function windowFor(svg, clip, frame) {
    // MODEL: the part of the drawing to show, in drawing units (TERMINAL)
    const d = lesson.drawing, size = player.ui.host.clientWidth < NARROW ? 'narrow' : 'wide';
    const shapes = (d.shapes && d.shapes[clip.key]) || d, shape = shapes[size];
    if (player.whole) return box(clip.whole || [0, shapes.wide.y, d.width, shapes.wide.h]);
    const set = (clip.view || []).filter(v => v[0] <= frame).pop();
    if (set && !Array.isArray(set[1]) && typeof set[1] === 'object') return box(set[1][size]);
    const center = set ? set[1] + shapes.narrow.w / 2
      : partCenter(svg, clip.follow.sel) + (0.5 - clip.follow.at) * shapes.narrow.w;
    const y = set && set[2] !== undefined ? set[2] : shape.y;
    return { x: Math.max(0, Math.min(d.width - shape.w, center - shape.w / 2)), y, w: shape.w, h: shape.h };

    function box([x, y, w, h]) {
      // MODEL: a window written as four numbers (TERMINAL)
      return { x, y, w, h };
    }
  }

  function sceneZooms() {
    // MODEL: false when every frame already shows the whole drawing (TERMINAL)
    const d = lesson.drawing, size = player.ui.host.clientWidth < NARROW ? 'narrow' : 'wide';
    return player.scene.clips.some(c => c.whole
      ? c.view.some(v => String(v[1][size]) !== String(c.whole))
      : ((d.shapes && d.shapes[c.key]) || d)[size].w < d.width);
  }

  function lineFor(n) {
    // MODEL: the line of text that goes with frame n of the scene (TERMINAL)
    const { clip, frame } = player.frames[n];
    return clip.says.reduce((s, v) => (v[0] <= frame ? v[1] : s), '');
  }

  function startPlaying() {
    // SUB-CONTROLLER: play to the end, holding each new line long enough to read
    const p = player;
    p.playing = true;
    if (p.at === p.frames.length - 1) showFrame(0); else showFrame(p.at);
    queueNext();

    function queueNext() {
      // SUB-CONTROLLER: wait, then show the next frame
      p.timer = setTimeout(() => {
        showFrame(p.at + 1);
        if (p.at === p.frames.length - 1) stopPlaying(); else queueNext();
      }, holdTime());
    }
    function holdTime() {
      // MODEL: milliseconds to stay on this frame (TERMINAL)
      const beat = lesson.drawing.interval(p.frames[p.at].clip.key), next = p.frames[p.at + 1];
      const line = lineFor(p.at), leaving = next && lineFor(p.at + 1) !== line;
      const shown = p.frames.filter((f, k) => k <= p.at && lineFor(k) === line).length;
      return leaving ? Math.max(beat, 900 + 210 * line.split(' ').length - beat * (shown - 1)) : beat;
    }
  }

  function stopPlaying() {
    // SUB-CONTROLLER: stop the timer and show that in the buttons
    const p = player;
    if (!p) return;
    clearTimeout(p.timer);
    p.playing = false;
    if (p.ui) paintTransport(p.ui, { at: p.at, total: p.frames.length, playing: false, whole: p.whole, zooms: sceneZooms() });
  }
}

export { startGuidedLesson };
