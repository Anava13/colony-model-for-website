/* Full replication model: the same styles without the :has() selector.

   The original page has two styles that depend on what a strand or a drawing
   contains. Safari restyles the whole page for them on every frame, which
   stops the playback for up to a second. Here a class on the strand or the
   drawing says the same, and the rules read that class. */

const SWAPS = [
  ['.strand:has(.nasc.lag.laid)', '.strand.has-laid.has-laid.has-laid'],   // repeated to weigh the same
  ['svg:not(.chrinset):has(#fx-nosynth.present)', 'svg:not(.chrinset).has-nosynth:not(#none)']
];

function speedUpRules(roots) {
  // CONTROLLER: swap the rules, then keep the two classes true
  const marks = [
    { part: '.nasc.lag', holder: '.strand', holds: '.nasc.lag.laid', name: 'has-laid' },
    { part: '#fx-nosynth', holder: 'svg', holds: '#fx-nosynth.present', name: 'has-nosynth' }
  ];
  roots.forEach(root => marks.forEach(m => root.querySelectorAll(m.holder).forEach(h => markHolder(h, m))));
  swapRules();
  const watcher = new MutationObserver(changes => findHolders(changes).forEach(([h, m]) => markHolder(h, m)));
  roots.forEach(root => watcher.observe(root, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true }));

  function findHolders(changes) {
    // MODEL: the strands and drawings that a change can affect (TERMINAL)
    const found = new Map();
    for (const c of changes) for (const m of marks) {
      const hits = c.type === 'childList' ? [...c.addedNodes].filter(n => n.nodeType === 1).flatMap(n => [n, ...n.querySelectorAll(m.holder)]) : [c.target];
      for (const n of hits) {
        const holder = n.matches(m.holder) ? n : n.matches(m.part) || c.type === 'childList' ? n.closest(m.holder) : null;
        if (holder) found.set(holder, [...(found.get(holder) || []), m]);
      }
    }
    return [...found].flatMap(([h, list]) => [...new Set(list)].map(m => [h, m]));
  }
  function markHolder(holder, mark) {
    // VIEW: set the class that stands for what the holder contains (TERMINAL)
    const holds = !!holder.querySelector(mark.holds);
    if (holder.classList.contains(mark.name) !== holds) holder.classList.toggle(mark.name, holds);
  }
  function swapRules() {
    // VIEW: rewrite the page's own rules that use :has() (TERMINAL)
    for (const sheet of [...document.styleSheets].filter(s => !s.href)) for (const rule of sheet.cssRules) {
      if (!rule.selectorText || !rule.selectorText.includes(':has(')) continue;
      rule.selectorText = SWAPS.reduce((text, [from, to]) => text.replaceAll(from, to), rule.selectorText);
    }
  }
}

export { speedUpRules };
