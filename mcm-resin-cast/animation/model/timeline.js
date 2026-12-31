/* Animation model: turns a time into the state of the scene. */

import { CHAPTERS, TRACKS, CUT_TURNS, PROTEIN_START } from './chapters.js';

const DURATION = CHAPTERS[CHAPTERS.length - 1].end;

function sceneAt(time) {
  // MODEL: Every track's value at one time (TERMINAL)
  const scene = { showsProtein: time >= PROTEIN_START, cutTurn: 0 };
  for (const name in TRACKS) {
    const keys = TRACKS[name];
    const next = keys.findIndex(key => key[0] > time);
    if (next === 0) scene[name] = keys[0][1];
    else if (next === -1) scene[name] = keys[keys.length - 1][1];
    else {
      const [t0, v0] = keys[next - 1], [t1, v1] = keys[next];
      const x = (time - t0) / (t1 - t0);
      scene[name] = v0 + (v1 - v0) * x * x * (3 - 2 * x);
    }
  }
  CUT_TURNS.forEach(([start, turn]) => { if (time >= start) scene.cutTurn = turn; });
  return scene;
}

function chapterAt(time) {
  // MODEL: Index of the chapter playing at one time (TERMINAL)
  const index = CHAPTERS.findIndex(chapter => time < chapter.end);
  return index === -1 ? CHAPTERS.length - 1 : index;
}

export { DURATION, sceneAt, chapterAt };
