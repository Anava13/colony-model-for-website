/* Animation model: turns a time into the state of both pictures. */

import { CHAPTERS, SHARED, NUTS, MCM, LABELS, CALLOUTS } from './chapters.js';

const DURATION = CHAPTERS[CHAPTERS.length - 1].end;

function sceneAt(time) {
  // MODEL: Every track's value at one time (TERMINAL)
  const [shared, nuts, mcm] = [SHARED, NUTS, MCM].map(tracks => {
    const values = {};
    for (const name in tracks) {
      const keys = tracks[name];
      const next = keys.findIndex(key => key[0] > time);
      if (next === 0) values[name] = keys[0][1];
      else if (next === -1) values[name] = keys[keys.length - 1][1];
      else {
        const [t0, v0] = keys[next - 1], [t1, v1] = keys[next];
        const x = (time - t0) / (t1 - t0);
        values[name] = v0 + (v1 - v0) * x * x * (3 - 2 * x);
      }
    }
    return values;
  });
  const labels = LABELS.find(group => time >= group.start && time < group.end);
  return { ...shared, nuts, mcm, labels: labels ? labels.subunits : [], onWedges: Boolean(labels && labels.onWedges),
    callouts: CALLOUTS.filter(callout => time >= callout.start && time < callout.end) };
}

function chapterAt(time) {
  // MODEL: Index of the step playing at one time (TERMINAL)
  const index = CHAPTERS.findIndex(chapter => time < chapter.end);
  return index === -1 ? CHAPTERS.length - 1 : index;
}

function readingPause(index) {
  // MODEL: Seconds to hold a step's last frame so its caption can be read (TERMINAL)
  const chapter = CHAPTERS[index];
  const words = `${chapter.title} ${chapter.why || ''} ${chapter.text}`.split(/\s+/).length;
  return Math.max(0, words * 0.27 - (chapter.end - chapter.start));
}

export { DURATION, sceneAt, chapterAt, readingPause };
