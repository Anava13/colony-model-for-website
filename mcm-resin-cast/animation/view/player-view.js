/* Animation view: the step bar, caption, scrubber and play button. */

import { el } from '../../../shared/view/dom.js';

function buildPlayer(root, chapters, duration, actions) {
  // VIEW: Build the player's page elements once and return them (TERMINAL)
  const steps = chapters.map((chapter, i) => el('button', {
    type: 'button', onclick: () => actions.onChapter(i) }, [el('span', { text: String(i + 1) }), ' ', el('span', { class: 'step-name', text: chapter.label })]));
  const canvas = el('canvas', { role: 'img', tabindex: '0' });
  const message = el('p', { class: 'stage-message', text: 'Loading the 3D data (about 1.3 MB)' });
  const names = ['Castle nuts', 'MCM double hexamer'].map(text => el('p', { class: 'panel-name', text }));
  const labels = Array.from({ length: 12 }, () => el('span', { class: 'subunit-label', 'aria-hidden': 'true' }));
  const callouts = Array.from({ length: 4 }, () => el('span', { class: 'callout', 'aria-hidden': 'true' }));
  const why = el('p', { class: 'prose cast-why' });
  const title = el('h3', { class: 'step-title' });
  const text = el('p', { class: 'prose' });
  const play = el('button', { type: 'button', class: 'primary', text: 'Play', onclick: actions.onPlay });
  const scrub = el('input', { type: 'range', min: 0, max: duration, step: 0.05, value: 0, 'aria-label': 'Position in the animation' });
  scrub.addEventListener('input', () => actions.onScrub(Number(scrub.value)));
  const back = el('button', { type: 'button', text: 'Back', onclick: actions.onBack });
  const next = el('button', { type: 'button', text: 'Next', onclick: actions.onNext });
  const nextBelow = el('button', { type: 'button', class: 'next-below', text: 'Next step', onclick: actions.onNext });   // one column only, after the text
  const reset = el('button', { type: 'button', class: 'view-reset', text: 'Reset zoom', hidden: '', onclick: actions.onReset });
  const hint = matchMedia('(pointer: coarse)').matches ? 'Drag to turn, pinch to zoom' : 'Drag to turn';

  root.append(
    el('ol', { class: 'steps', 'aria-label': 'Parts of the animation', style: `--n:${chapters.length}` },
      steps.map(button => el('li', {}, [button]))),
    el('div', { class: 'cast-stage' }, [
      el('div', {}, [
        el('div', { class: 'cast-view' }, [canvas, ...labels, ...callouts, el('div', { class: 'panel-names' }, names),
          el('span', { class: 'view-hint', text: hint }), reset, message]),
        el('div', { class: 'player-bar' }, [el('div', { class: 'cast-controls' }, [play, back, next]), scrub])]),
      el('div', { class: 'cast-side' }, [
        el('div', { class: 'cast-caption', 'aria-live': 'polite' }, [title, why, text]), nextBelow])
    ]));
  return { steps, canvas, names, labels, callouts, why, message, title, text, play, scrub, back, next, nextBelow, reset };
}

function showChapter(player, chapters, index) {
  // VIEW: Caption and step bar for one chapter (TERMINAL)
  player.title.textContent = chapters[index].title;
  player.why.textContent = chapters[index].why || '';
  player.why.hidden = !chapters[index].why;
  player.text.textContent = chapters[index].text;
  player.canvas.setAttribute('aria-label', [chapters[index].title, chapters[index].why, chapters[index].text].filter(Boolean).join(' '));
  player.back.disabled = index === 0;
  player.next.disabled = player.nextBelow.hidden = index === chapters.length - 1;
  player.steps.forEach((button, i) => {
    if (i < index) button.classList.add('visited');
    if (i === index) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  });
}

function showTime(player, time, playing, finished) {
  // VIEW: Scrubber position and play button label (TERMINAL)
  player.scrub.value = time;
  player.play.textContent = playing ? 'Pause' : finished ? 'Play again' : 'Play';
}

function showLabels(player, places, subunits, colors, split) {
  // VIEW: Subunit labels, labels that point at a feature, and the two panel names once both are on screen (TERMINAL)
  const placed = [];
  player.labels.forEach((label, i) => {
    const place = places.subunits[i];
    const shown = place && place.faces && subunits.includes(place.subunit);
    label.hidden = !shown;
    if (!shown) return;
    label.textContent = `Mcm${place.subunit}`;
    label.style.borderColor = colors[place.subunit];
    const width = label.offsetWidth + 2, height = label.offsetHeight + 2;
    const y = placed.reduce((at, other) => {               // step clear of a label already set, up or down
      const apart = at - other.y;
      return Math.abs(place.x - other.x) < width && Math.abs(apart) < height ? other.y + (apart < 0 ? -height : height) : at;
    }, place.y);
    placed.push({ x: place.x, y });
    label.style.left = `${place.x}px`;
    label.style.top = `${y}px`;
  });
  player.callouts.forEach((callout, i) => {
    const place = places.callouts[i];
    callout.hidden = !place;
    if (!place) return;
    callout.textContent = place.text;
    callout.style.left = `${place.x}px`;
    callout.style.top = `${place.y}px`;
  });
  player.names.forEach(name => { name.style.opacity = Math.max(0, split * 4 - 3); });
}

function showZoomed(player, zoom) {
  // VIEW: The way back to the whole picture, once the reader has zoomed in (TERMINAL)
  player.reset.hidden = zoom < 1.02;
}

function showMessage(player, text) {
  // VIEW: Text over the picture; an empty string hides it (TERMINAL)
  player.message.textContent = text;
  player.message.hidden = text === '';
}

export { buildPlayer, showChapter, showTime, showLabels, showZoomed, showMessage };
