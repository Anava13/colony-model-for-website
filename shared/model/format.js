/* Shared model: number formatting, clamping, and the pool colors. */

function rgb(c, a) { const r = Math.round(c[0] * 255), g = Math.round(c[1] * 255), b = Math.round(c[2] * 255); return a === undefined ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`; }
function fmtNum(x, d) { return Number.isFinite(x) ? x.toFixed(d) : '–'; }
function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
const POOL_PALETTE = [[0.30, 0.45, 0.75], [0.75, 0.55, 0.10], [0.55, 0.75, 0.30], [0.75, 0.30, 0.45], [0.45, 0.30, 0.75], [0.30, 0.75, 0.55]];
const CONTROL_COLOR = [0.45, 0.45, 0.45];

export { rgb, fmtNum, clamp, POOL_PALETTE, CONTROL_COLOR };
