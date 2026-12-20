/* Shared view: paints a sampled plate (shared/model/plate-photo.js) as a
   backlit photo, for the lesson and the full model's results.

   drawDish(container, plate, o) adds two pictures side by side: the whole
   dish, and a magnified view of the boxed square on it, so small colonies
   stay visible.

   Painting follows the synthetic-plate generator:
     1. Agar: bright amber, dimmer toward the rim, with faint texture.
     2. Colonies: each adds its optical density (OD) to the pixels it
        covers. Edge pixels take the fraction of the pixel inside the
        outline, so edges blend smoothly. A faint mottling (6%) varies the
        OD inside each colony.
     3. Light through the colonies: pixel = agar * 10^(-OD * weight), with
        blue absorbed most and red least, which gives brown colonies on
        amber agar. */

const AGAR = [240, 198, 128];          // agar colour at the dish centre
const WEIGHTS = [0.7, 1.0, 1.3];       // OD weight for red, green, blue
const OUTSIDE = [58, 62, 70];          // the light box around the dish

function hash(x, y, seed) {
  // A repeatable pseudo-random value in [0, 1) for integer grid point (x, y).
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x, y, seed) {
  // Smooth noise in [-1, 1]: random values on a unit grid, blended between.
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, seed), b = hash(xi + 1, yi, seed), c = hash(xi, yi + 1, seed), d = hash(xi + 1, yi + 1, seed);
  return 2 * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy) - 1;
}

function paint(canvas, plate, view) {
  // view: { cx, cy } dish position (mm) at the canvas centre, mmPerPx at
  // device resolution. Returns nothing; draws into the canvas.
  const W = canvas.width, H = canvas.height, ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H), od = new Float32Array(W * H);
  const R = plate.dishMm / 2, toMm = (px, c, n) => c + (px + 0.5 - n / 2) * view.mmPerPx;

  plate.colonies.forEach(c => {
    const ext = c.r * 1.35;
    const x0 = Math.max(0, Math.floor((c.x - ext - view.cx) / view.mmPerPx + W / 2));
    const x1 = Math.min(W - 1, Math.ceil((c.x + ext - view.cx) / view.mmPerPx + W / 2));
    const y0 = Math.max(0, Math.floor((c.y - ext - view.cy) / view.mmPerPx + H / 2));
    const y1 = Math.min(H - 1, Math.ceil((c.y + ext - view.cy) / view.mmPerPx + H / 2));
    for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
      const dx = toMm(px, view.cx, W) - c.x, dy = toMm(py, view.cy, H) - c.y;
      const th = Math.atan2(dy, dx);
      let edge = 1; c.lobes.forEach(l => { edge += l.a * Math.cos(l.k * th + l.phase); });
      const depth = c.r * edge - Math.hypot(dx, dy);                    // mm inside the outline
      const cover = Math.max(0, Math.min(1, depth / view.mmPerPx + 0.5)); // share of the pixel inside
      if (cover <= 0) continue;
      const mottle = 1 + 0.06 * valueNoise((c.x + dx) / 0.12, (c.y + dy) / 0.12, c.grain);
      od[py * W + px] += cover * c.A * (1 - Math.exp(-Math.max(depth, 0) / c.w)) * mottle;
    }
  });

  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const x = toMm(px, view.cx, W), y = toMm(py, view.cy, H), rho = Math.hypot(x, y), k = 4 * (py * W + px);
    let base;
    if (rho > R) base = OUTSIDE;
    else {
      const rim = rho > R - plate.rimMm ? 0.84 : 1;
      // Two faint noise layers at unrelated scales, so no grid shows.
      const texture = 0.012 * valueNoise(x / 3.7 + 0.31, y / 3.7 + 0.73, 7) + 0.008 * valueNoise(x / 1.3 + 0.57, y / 1.3 + 0.19, 11);
      const fall = (1 - 0.14 * (rho / R) * (rho / R)) * rim * (1 + texture);
      base = AGAR.map(v => v * fall);
    }
    const o = od[py * W + px];
    for (let ch = 0; ch < 3; ch++) img.data[k + ch] = Math.round(base[ch] * Math.pow(10, -o * WEIGHTS[ch]));
    img.data[k + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

function scaleBar(ctx, mm, mmPerPx, label, H) {
  // A white scale bar with its length, at the lower left.
  const len = mm / mmPerPx, dpr = window.devicePixelRatio || 1;
  ctx.fillStyle = '#fff';
  ctx.fillRect(10 * dpr, H - 14 * dpr, len, 3 * dpr);
  ctx.font = `${11 * dpr}px "Libre Franklin", sans-serif`;
  ctx.fillText(label, 10 * dpr, H - 19 * dpr);
}

function drawCalipers(canvas, plate, centre, mmPerPx, count) {
  // Marks up to `count` colonies in the magnified view with a caliper-style
  // radius line: from the colony's centre to its edge, a tick at each end,
  // and the radius in µm. Picks colonies that sit wholly inside the view,
  // spread across the sizes shown. The radius is the colony's model radius,
  // the size QuantaColony would report for it.
  const ctx = canvas.getContext('2d'), n = canvas.width, dpr = window.devicePixelRatio || 1;
  const toPx = (x, c) => (x - c) / mmPerPx + n / 2;
  const half = n / 2 * mmPerPx;
  const inside = plate.colonies.filter(c =>
    Math.abs(c.x - centre.x) + c.r * 1.2 < half && Math.abs(c.y - centre.y) + c.r * 1.2 < half &&
    c.y - centre.y - c.r > -half + 16 * dpr * mmPerPx)   // room above for the label
    .sort((a, b) => a.r - b.r);
  const picks = [];
  if (inside.length) {
    for (let k = 0; k < Math.min(count, inside.length); k++) {
      const idx = count === 1 ? inside.length - 1 : Math.round(k * (inside.length - 1) / Math.max(1, Math.min(count, inside.length) - 1));
      if (!picks.includes(inside[idx])) picks.push(inside[idx]);
    }
  }
  picks.forEach(c => {
    const x0 = toPx(c.x, centre.x), y0 = toPx(c.y, centre.y), x1 = x0 + c.r / mmPerPx, tick = 6 * dpr;
    const line = (color, width) => {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, y0); ctx.lineTo(x1, y0);
      ctx.moveTo(x0, y0 - tick); ctx.lineTo(x0, y0 + tick);
      ctx.moveTo(x1, y0 - tick); ctx.lineTo(x1, y0 + tick);
      ctx.stroke();
    };
    line('rgba(0,0,0,0.55)', 4 * dpr);                 // dark outline, readable on agar and colony
    line('#ffffff', 1.8 * dpr);
    const label = Math.round(c.r * 1000).toLocaleString('en-US') + ' µm';
    ctx.font = `600 ${12 * dpr}px Raleway, "Libre Franklin", sans-serif`;
    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 3 * dpr;
    ctx.strokeText(label, (x0 + x1) / 2, y0 - tick - 4 * dpr);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, (x0 + x1) / 2, y0 - tick - 4 * dpr);
    ctx.textAlign = 'start';
  });
}

function busiestSquare(plate, side, reach) {
  // The centre of the square, of width `side` mm, that wholly holds the
  // most colonies, tried on every colony as a centre. Used when colonies
  // are to be measured, so the magnified view has several to mark.
  let best = null, bestCount = 0;
  plate.colonies.forEach(c => {
    if (Math.hypot(c.x, c.y) > reach) return;
    const count = plate.colonies.filter(d => Math.abs(d.x - c.x) + d.r * 1.2 < side / 2 && Math.abs(d.y - c.y) + d.r * 1.2 < side / 2).length;
    if (count > bestCount) { bestCount = count; best = { x: c.x, y: c.y }; }
  });
  return best;
}

function drawDish(container, plate, o) {
  // o: { size (CSS px of each picture), zoomMm (width of the magnified
  // square), label, measure (optional: how many colonies to mark with a
  // radius line in the magnified view) }. The magnified square sits on the
  // colony nearest the dish centre whose size is typical for the plate.
  const dpr = window.devicePixelRatio || 1, n = Math.round(o.size * dpr);
  const row = document.createElement('div');
  row.className = 'dish-row';
  const make = (aria) => {
    const c = document.createElement('canvas');
    c.width = n; c.height = n; c.style.width = c.style.height = o.size + 'px';
    c.setAttribute('role', 'img'); c.setAttribute('aria-label', aria);
    return c;
  };
  const whole = make(o.label), zoom = make(`${o.label}, magnified`);

  const sorted = [...plate.colonies].sort((a, b) => a.r - b.r), typical = sorted.length ? sorted[Math.floor(sorted.length / 2)].r : 1;
  const focus = plate.colonies.filter(c => c.r >= 0.6 * typical && c.r <= 1.6 * typical)
    .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0] || plate.colonies[0] || { x: 0, y: 0 };
  const half = o.zoomMm / 2, reach = plate.dishMm / 2 - plate.rimMm - half;
  const k = Math.min(1, reach / Math.max(1e-6, Math.hypot(focus.x, focus.y)));
  let zc = { x: focus.x * k, y: focus.y * k };
  if (o.measure) zc = busiestSquare(plate, o.zoomMm, reach) || zc;

  const wholeScale = (plate.dishMm + 4) / n, zoomScale = o.zoomMm / n;
  paint(whole, plate, { cx: 0, cy: 0, mmPerPx: wholeScale });
  paint(zoom, plate, { cx: zc.x, cy: zc.y, mmPerPx: zoomScale });

  const wctx = whole.getContext('2d');
  wctx.strokeStyle = '#fff'; wctx.lineWidth = 1.5 * dpr;
  wctx.strokeRect((zc.x - half) / wholeScale + n / 2, (zc.y - half) / wholeScale + n / 2, o.zoomMm / wholeScale, o.zoomMm / wholeScale);
  scaleBar(wctx, 10, wholeScale, '10 mm', n);
  scaleBar(zoom.getContext('2d'), 1, zoomScale, '1 mm', n);
  if (o.measure) drawCalipers(zoom, plate, zc, zoomScale, o.measure);

  const cap = (text, canvas) => {
    const f = document.createElement('figure');
    const c = document.createElement('figcaption');
    c.textContent = text;
    f.append(canvas, c);
    return f;
  };
  row.append(cap(`Whole dish, ${plate.dishMm} mm`, whole),
             cap(`Boxed square, magnified ${Math.round((plate.dishMm + 4) / o.zoomMm)}×`, zoom));
  container.appendChild(row);
}

export { drawDish };
