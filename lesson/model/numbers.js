/* Lesson model: how numbers read in the lesson text. */

function fmtInt(x) { return Number.isFinite(x) ? Math.round(x).toLocaleString('en-US') : '–'; }
function fmtRatio(x) { return Number.isFinite(x) ? x.toFixed(2) : '–'; }

export { fmtInt, fmtRatio };
