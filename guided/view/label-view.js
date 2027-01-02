/* Both lessons and both full models: names and letters that stay clear of the
   parts around them. Each model's model/labels.js says which label moves or
   hides in which frames. */

function placeLabels(svg, moves, frame) {
  // VIEW: put each listed label in its place for this frame (TERMINAL)
  const texts = svg.querySelectorAll('text');
  for (const [i, [words, ...runs]] of Object.entries(moves || {})) {
    const label = texts[i];
    if (!label || (words && label.textContent.replace(/\s+/g, ' ').trim() !== words)) continue;
    if (label.dataset.home === undefined) label.dataset.home = label.getAttribute('transform') || '';
    const run = runs.find(r => frame >= r[0] && frame <= r[1]), moved = run && run.length > 2;
    const place = ((moved ? `translate(${run[2]} ${run[3]}) ` : '') + label.dataset.home).trim();
    if ((label.getAttribute('transform') || '') !== place) { if (place) label.setAttribute('transform', place); else label.removeAttribute('transform'); }
    if (label.classList.contains('label-off') !== !!(run && !moved)) label.classList.toggle('label-off');
  }
}

export { placeLabels };
