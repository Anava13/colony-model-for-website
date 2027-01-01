/* Shared view: small helpers that build page and SVG elements. */

const $ = (sel, root) => (root || document).querySelector(sel);
const SVGNS = 'http://www.w3.org/2000/svg';
function el(tag, attrs, children) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    if (k === 'class') e.className = attrs[k];
    else if (k === 'text') e.textContent = attrs[k];
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]);
    else if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
  }
  (children || []).forEach(c => { if (c !== null && c !== undefined) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
  return e;
}
function svg(tag, attrs, parent) {
  const e = document.createElementNS(SVGNS, tag);
  for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}

// Phones draw each chart near its size on screen, so labels keep their size
// instead of shrinking with the picture.
const onPhone = () => window.matchMedia('(max-width: 760px)').matches;

export { $, SVGNS, el, svg, onPhone };
