/* Animation view: the step bar, caption, scrubber and play button. */

import { el } from '../../../shared/view/dom.js';

function buildPlayer(root, chapters, duration, actions) {
  // VIEW: Build the player's page elements once and return them (TERMINAL)
  const steps = chapters.map((chapter, i) => el('button', {
    type: 'button', text: `${i + 1} ${chapter.label}`, onclick: () => actions.onChapter(i)
  }));
  const canvas = el('canvas', { role: 'img', tabindex: '0' });
  const message = el('p', { class: 'stage-message', text: 'Loading the 3D data (about 2 MB)' });
  const title = el('h2', { class: 'step-title' });
  const text = el('p', { class: 'prose' });
  const play = el('button', { type: 'button', class: 'primary', text: 'Play', onclick: actions.onPlay });
  const scrub = el('input', { type: 'range', min: 0, max: duration, step: 0.05, value: 0, 'aria-label': 'Position in the animation' });
  scrub.addEventListener('input', () => actions.onScrub(Number(scrub.value)));
  const back = el('button', { type: 'button', text: 'Back', onclick: actions.onBack });
  const next = el('button', { type: 'button', text: 'Next', onclick: actions.onNext });

  root.append(
    el('ol', { class: 'steps', 'aria-label': 'Parts of the animation', style: `--n:${chapters.length}` },
      steps.map(button => el('li', {}, [button]))),
    el('div', { class: 'cast-stage' }, [
      el('div', { class: 'cast-view' }, [canvas, message]),
      el('div', { class: 'cast-side' }, [
        el('div', { class: 'cast-caption', 'aria-live': 'polite' }, [title, text]),
        el('div', { class: 'cast-controls' }, [play, back, next]),
        scrub,
        el('p', { class: 'figure-caption', text: 'Drag the picture to turn it.' })
      ])
    ]));
  return { steps, canvas, message, title, text, play, scrub, back, next };
}

function showChapter(player, chapters, index) {
  // VIEW: Caption and step bar for one chapter (TERMINAL)
  player.title.textContent = chapters[index].title;
  player.text.textContent = chapters[index].text;
  player.canvas.setAttribute('aria-label', `${chapters[index].title}. ${chapters[index].text}`);
  player.back.disabled = index === 0;
  player.next.disabled = index === chapters.length - 1;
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

function showMessage(player, text) {
  // VIEW: Text over the picture; an empty string hides it (TERMINAL)
  player.message.textContent = text;
  player.message.hidden = text === '';
}

export { buildPlayer, showChapter, showTime, showMessage };
