'use strict';
/* THE DROWNING ARCHIVE — a first-person escape room inside a flooded
   cathedral library. Pure canvas 1280x720, no external assets.
   Three chained mechanisms: brass combination wheel, mirror-and-crystal
   laser, four coloured levers — against a 180 second rising-water timer.
   Deterministic stills: ?shot=cover|play|mech|victory&seed=7            */
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const W = 1280, H = 720;
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';
const SEED = parseInt(params.get('seed') || '7', 10) || 7;

/* ---------- deterministic rng ---------- */
function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rng = mulberry(SEED * 7919 + 13);
const R = (a, b) => a + rng() * (b - a);
const RI = (a, b) => Math.floor(R(a, b + 1));
const pick = arr => arr[Math.floor(rng() * arr.length)];

/* ---------- palette: deep teal / brass gold / saturated crimson ---------- */
const PAL = {
  ink: '#03131a', teal0: '#06222c', teal1: '#0a3542', teal2: '#11505f',
  teal3: '#1b7a86', aqua: '#3fd2c0', gold0: '#7a5210', gold1: '#c9971f',
  gold2: '#f2c14e', gold3: '#ffe9a8', crim0: '#5d0f1c', crim1: '#a3162e',
  crim2: '#e0344f', cream: '#f7ead0', parchment: '#e8d5a8', wood0: '#2a1608',
  wood1: '#4a2a12', wood2: '#6e421e', wood3: '#96602e', stone: '#33505a'
};
const BOOK_COLS = ['#a3162e', '#c9971f', '#11505f', '#1b7a86', '#5d2a72',
  '#274e13', '#8a4b12', '#7a1f3d', '#1d4e89', '#b3541e', '#386641', '#6a040f'];

/* ---------- small drawing helpers ---------- */
function lin(x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}
function rad(x, y, r0, r1, stops) {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function poly(pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
}
function circle(x, y, r, fill) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
}
function text(str, x, y, size, color, align, weight, font, spacing) {
  ctx.save();
  ctx.font = (weight || 700) + ' ' + size + 'px ' + (font || 'Georgia, "Times New Roman", serif');
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  if (spacing) { try { ctx.letterSpacing = spacing + 'px'; } catch (e) { /* older engines */ } }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}
function glowText(str, x, y, size, color, glow, align, spacing) {
  ctx.save();
  ctx.shadowColor = glow; ctx.shadowBlur = 26;
  text(str, x, y, size, color, align, 700, undefined, spacing);
  ctx.shadowBlur = 0;
  text(str, x, y, size, color, align, 700, undefined, spacing);
  ctx.restore();
}
function lightLift() {
  // warm ambient bounce: lifts shadows/midtones, keeps saturation
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  ctx.fillStyle = '#ffd9a0'; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = lin(0, 0, 0, H, [[0, 'rgba(255,205,120,0.2)'], [0.6, 'rgba(255,190,100,0.12)'], [1, 'rgba(63,210,192,0.08)']]);
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
function vignette(strength) {
  const g = rad(W / 2, H / 2, H * 0.42, H * 0.98,
    [[0, 'rgba(0,0,0,0)'], [1, 'rgba(1,8,12,' + strength + ')']]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

/* ---------- architecture: one-point perspective flooded library ---------- */
const VP = { x: 640, y: 330 };           // vanishing point
function backWall(bright) {
  ctx.fillStyle = lin(0, 0, 0, H, [[0, '#1d6274'], [0.55, '#144a5a'], [1, '#0a2e3a']]);
  ctx.fillRect(0, 0, W, H);
  // stone courses on the far wall
  ctx.save();
  ctx.strokeStyle = 'rgba(120,190,200,0.10)'; ctx.lineWidth = 2;
  for (let y = 40; y < 560; y += 46) { ctx.beginPath(); ctx.moveTo(330, y); ctx.lineTo(950, y); ctx.stroke(); }
  for (let x = 360; x < 950; x += 78) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 560); ctx.stroke(); }
  ctx.restore();
  if (bright > 0) {
    ctx.fillStyle = rad(VP.x, 250, 40, 620, [[0, 'rgba(255,214,120,' + 0.5 * bright + ')'], [1, 'rgba(255,214,120,0)']]);
    ctx.fillRect(0, 0, W, H);
  }
}
function roseWindow(cx, cy, radOuter, sunrise) {
  // halo
  ctx.fillStyle = rad(cx, cy, radOuter * 0.2, radOuter * 2.5,
    [[0, 'rgba(255,205,105,0.55)'], [0.5, 'rgba(255,170,70,0.18)'], [1, 'rgba(255,170,70,0)']]);
  ctx.fillRect(cx - radOuter * 2.5, cy - radOuter * 2.5, radOuter * 5, radOuter * 5);
  // stained glass petals
  const petalCols = sunrise
    ? ['#ffd166', '#ff9e4f', '#e0344f', '#f2c14e', '#ff7b54', '#ffe9a8']
    : ['#e0344f', '#f2c14e', '#1b7a86', '#c9971f', '#a3162e', '#3fd2c0'];
  for (let ring = 0; ring < 2; ring++) {
    const n = ring === 0 ? 12 : 8;
    const rOut = radOuter * (ring === 0 ? 0.97 : 0.58);
    const rIn = radOuter * (ring === 0 ? 0.60 : 0.24);
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2 + ring * 0.26;
      const a1 = ((i + 1) / n) * Math.PI * 2 + ring * 0.26;
      ctx.beginPath();
      ctx.arc(cx, cy, rOut, a0, a1);
      ctx.arc(cx, cy, rIn, a1, a0, true);
      ctx.closePath();
      const mid = (a0 + a1) / 2;
      const gx = cx + Math.cos(mid) * rOut, gy = cy + Math.sin(mid) * rOut;
      ctx.fillStyle = lin(cx, cy, gx, gy, [[0, '#fff3c4'], [0.45, petalCols[(i + ring * 3) % petalCols.length]], [1, petalCols[(i + ring * 3 + 2) % petalCols.length]]]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20,10,4,0.85)'; ctx.lineWidth = 4; ctx.stroke();
    }
  }
  circle(cx, cy, radOuter * 0.23, rad(cx - 8, cy - 10, 4, radOuter * 0.24,
    [[0, '#fffbe8'], [0.55, '#ffd166'], [1, '#e07b2a']]));
  ctx.strokeStyle = '#1a0e04'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(cx, cy, radOuter * 0.23, 0, Math.PI * 2); ctx.stroke();
  // tracery rings + spokes
  ctx.strokeStyle = '#241305';
  for (const f of [0.99, 0.59, 0.24]) {
    ctx.lineWidth = f > 0.9 ? 12 : 7;
    ctx.beginPath(); ctx.arc(cx, cy, radOuter * f, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.lineWidth = 5;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * radOuter * 0.23, cy + Math.sin(a) * radOuter * 0.23);
    ctx.lineTo(cx + Math.cos(a) * radOuter * 0.99, cy + Math.sin(a) * radOuter * 0.99);
    ctx.stroke();
  }
  // brass rim highlight
  ctx.strokeStyle = 'rgba(242,193,78,0.75)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, radOuter * 1.03, Math.PI * 0.9, Math.PI * 1.85); ctx.stroke();
}
function godRays(cx, cy, spread, alpha, t) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * (0.18 + i * 0.13) + Math.sin(t * 0.3 + i) * 0.012;
    const len = 780;
    const wdt = spread * (0.5 + (i % 3) * 0.35);
    const ex = cx + Math.cos(a) * len, ey = cy + Math.sin(a) * len;
    const px = Math.cos(a + Math.PI / 2) * wdt, py = Math.sin(a + Math.PI / 2) * wdt;
    const g = lin(cx, cy, ex, ey, [[0, 'rgba(255,220,140,' + alpha + ')'], [1, 'rgba(255,220,140,0)']]);
    poly([[cx - px * 0.15, cy - py * 0.15], [cx + px * 0.15, cy + py * 0.15],
          [ex + px, ey + py], [ex - px, ey - py]], g);
  }
  ctx.restore();
}
function bookRow(x, y, w, h, lean) {
  // a shelf of saturated, textured book spines filling [x..x+w] standing on y
  let bx = x;
  while (bx < x + w - 8) {
    const bw = Math.min(R(11, 26), x + w - bx);
    const bh = h * R(0.78, 1.0);
    const col = pick(BOOK_COLS);
    const tilt = lean && rng() < 0.06 ? R(-0.1, 0.1) : 0;
    ctx.save();
    ctx.translate(bx + bw / 2, y); ctx.rotate(tilt);
    ctx.fillStyle = lin(-bw / 2, 0, bw / 2, 0, [[0, 'rgba(0,0,0,0.55)'], [0.25, col], [0.75, col], [1, 'rgba(0,0,0,0.6)']]);
    ctx.fillRect(-bw / 2, -bh, bw, bh);
    // gilt bands + title plate
    ctx.fillStyle = 'rgba(242,193,78,0.9)';
    ctx.fillRect(-bw / 2 + 2, -bh + 7, bw - 4, 2.4);
    ctx.fillRect(-bw / 2 + 2, -bh + 13, bw - 4, 1.6);
    ctx.fillRect(-bw / 2 + 2, -12, bw - 4, 2.4);
    if (bw > 16) {
      ctx.fillStyle = 'rgba(247,234,208,0.85)';
      ctx.fillRect(-bw / 2 + 3.5, -bh + bh * 0.34, bw - 7, bh * 0.2);
      ctx.fillStyle = 'rgba(60,30,10,0.8)';
      for (let ly = 0; ly < 3; ly++) ctx.fillRect(-bw / 2 + 5, -bh + bh * 0.38 + ly * 5, bw - 10, 1.8);
    }
    ctx.restore();
    bx += bw + R(0.5, 2.5);
  }
}
function bookcaseSide(side, t) {
  // perspective bookcase wall: side = -1 left, +1 right
  const xEdge = side < 0 ? -30 : W + 30;
  const xIn = side < 0 ? 348 : W - 348;
  const topEdge = -40, topIn = 58, botEdge = 600, botIn = 548;
  poly([[xEdge, topEdge], [xIn, topIn], [xIn, botIn], [xEdge, botEdge]],
    lin(xEdge, 0, xIn, 0, side < 0
      ? [[0, '#3a2110'], [0.7, '#5c3a1c'], [1, '#7d5026']]
      : [[0, '#7d5026'], [0.3, '#5c3a1c'], [1, '#3a2110']]));
  const shelves = 5;
  for (let s = 0; s < shelves; s++) {
    const f0 = s / shelves, f1 = (s + 1) / shelves;
    const yEdge = topEdge + (botEdge - topEdge) * f1;
    const yIn = topIn + (botIn - topIn) * f1;
    const yEdgeT = topEdge + (botEdge - topEdge) * f0;
    const yInT = topIn + (botIn - topIn) * f0;
    // books clipped to the shelf band, drawn upright, scaled by depth
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(xEdge, yEdgeT + 6); ctx.lineTo(xIn, yInT + 6);
    ctx.lineTo(xIn, yIn); ctx.lineTo(xEdge, yEdge);
    ctx.closePath(); ctx.clip();
    const cols = 9;
    for (let c = 0; c < cols; c++) {
      const cf = c / cols;
      const bx = xEdge + (xIn - xEdge) * cf;
      const bw = Math.abs(xIn - xEdge) / cols;
      const baseY = yEdge + (yIn - yEdge) * (cf + 1 / cols);
      const shelfH = (yEdge - yEdgeT) * (1 - cf * 0.32);
      rng = mulberry(SEED * 131 + s * 17 + c * 7 + (side < 0 ? 3 : 900));
      bookRow(side < 0 ? bx : bx, baseY, bw, shelfH * 0.92, true);
    }
    // depth shading toward the far end + warm bounce near camera
    ctx.fillStyle = lin(xEdge, 0, xIn, 0, side < 0
      ? [[0, 'rgba(255,190,90,0.16)'], [1, 'rgba(0,10,16,0.26)']]
      : [[0, 'rgba(0,10,16,0.26)'], [1, 'rgba(255,190,90,0.16)']]);
    ctx.fillRect(Math.min(xEdge, xIn), 0, Math.abs(xIn - xEdge), H);
    ctx.restore();
    // shelf board with wood grain highlight
    ctx.strokeStyle = '#120801'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(xEdge, yEdge); ctx.lineTo(xIn, yIn); ctx.stroke();
    ctx.strokeStyle = 'rgba(200,140,70,0.55)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(xEdge, yEdge - 5); ctx.lineTo(xIn, yIn - 5); ctx.stroke();
  }
  // vertical uprights
  for (const cf of [0.02, 0.36, 0.68, 0.985]) {
    const bx = xEdge + (xIn - xEdge) * cf;
    const yT = topEdge + (topIn - topEdge) * cf;
    const yB = botEdge + (botIn - botEdge) * cf;
    ctx.strokeStyle = '#160b03'; ctx.lineWidth = 13 - cf * 6;
    ctx.beginPath(); ctx.moveTo(bx, yT); ctx.lineTo(bx, yB); ctx.stroke();
    ctx.strokeStyle = 'rgba(220,160,80,0.4)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(bx + (side < 0 ? 5 : -5), yT); ctx.lineTo(bx + (side < 0 ? 5 : -5), yB); ctx.stroke();
  }
  rng = mulberry(SEED * 7919 + 13 + Math.floor(t));
}

function floodFloor(level, t, reflect) {
  // level: 0 dry .. 1 brimming. Water plane from horizon to bottom.
  const horizon = 548 - level * 46;
  ctx.fillStyle = lin(0, 500, 0, H, [[0, '#175263'], [0.4, '#1b6a7a'], [1, '#0d3d4a']]);
  poly([[0, 600], [348, 548], [932, 548], [W, 600], [W, H], [0, H]], ctx.fillStyle);
  // stone floor seams converging to vanishing point
  ctx.strokeStyle = 'rgba(140,210,215,0.13)'; ctx.lineWidth = 2;
  for (let i = -5; i <= 5; i++) {
    ctx.beginPath(); ctx.moveTo(VP.x + i * 46, 548); ctx.lineTo(VP.x + i * 230, H); ctx.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const y = 562 + i * i * 9 + i * 14;
    ctx.beginPath(); ctx.moveTo(0, y + 26); ctx.lineTo(348, y); ctx.lineTo(932, y); ctx.lineTo(W, y + 26); ctx.stroke();
  }
  // water body
  const wg = lin(0, horizon, 0, H, [[0, 'rgba(63,178,190,0.5)'], [0.35, 'rgba(27,122,134,0.72)'], [1, 'rgba(13,61,74,0.92)']]);
  poly([[0, horizon + 52], [348, horizon], [932, horizon], [W, horizon + 52], [W, H], [0, H]], wg);
  // golden reflection column under the rose window
  if (reflect > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 46; i++) {
      const f = i / 46;
      const y = horizon + 8 + f * (H - horizon - 14);
      const wdt = 60 + f * 330;
      const wob = Math.sin(t * 2.1 + i * 1.7) * (4 + f * 16);
      const a = reflect * (0.34 - f * 0.2) * (0.55 + 0.45 * Math.sin(t * 3 + i * 2.3));
      ctx.fillStyle = 'rgba(255,196,86,' + Math.max(0, a).toFixed(3) + ')';
      const segW = wdt * (0.35 + 0.4 * Math.abs(Math.sin(i * 12.9898)));
      rr(VP.x - segW / 2 + wob, y, segW, 3.2 + f * 4, 3); ctx.fill();
    }
    // teal sparkle flecks
    rng = mulberry(SEED * 31 + 7);
    for (let i = 0; i < 90; i++) {
      const x = R(30, W - 30), y = R(horizon + 16, H - 8);
      const tw = 0.25 + 0.55 * Math.abs(Math.sin(t * 2.6 + i * 1.31));
      ctx.fillStyle = 'rgba(140,240,225,' + (tw * 0.5).toFixed(3) + ')';
      rr(x, y, R(6, 26), 2.2, 1.5); ctx.fill();
    }
    ctx.restore();
  }
  // foam edge at the waterline
  ctx.strokeStyle = 'rgba(190,245,240,0.5)'; ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let x = 348; x <= 932; x += 16) {
    const y = horizon + Math.sin(t * 2.4 + x * 0.045) * 2.2;
    if (x === 348) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
}
function ironDoor(cx, baseY, w, h, openF, glow) {
  const x = cx - w / 2, y = baseY - h;
  // stone arch
  ctx.fillStyle = lin(x, y, x + w, y, [[0, '#1d3942'], [0.5, '#3a5a63'], [1, '#162e36']]);
  rr(x - 26, y - 30, w + 52, h + 30, 90); ctx.fill();
  ctx.strokeStyle = 'rgba(160,220,225,0.25)'; ctx.lineWidth = 3;
  rr(x - 26, y - 30, w + 52, h + 30, 90); ctx.stroke();
  // light spilling from the opening
  if (openF > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lg = lin(cx, y, cx, baseY, [[0, 'rgba(255,232,170,' + 0.95 * glow + ')'], [1, 'rgba(255,170,70,' + 0.55 * glow + ')']]);
    rr(x + 6, y + 4, w - 12, h - 4, 70); ctx.fillStyle = lg; ctx.fill();
    // sunrise disc + horizon inside
    circle(cx, baseY - h * 0.34, w * 0.21, rad(cx, baseY - h * 0.34, 4, w * 0.22,
      [[0, '#fffbe8'], [0.7, '#ffd166'], [1, 'rgba(255,150,60,0)']]));
    ctx.fillStyle = 'rgba(224,90,40,0.4)';
    ctx.fillRect(x + 6, baseY - h * 0.52, w - 12, h * 0.1);
    ctx.fillStyle = 'rgba(120,50,20,0.5)';
    ctx.beginPath();
    ctx.moveTo(x + 6, baseY);
    ctx.quadraticCurveTo(cx - w * 0.22, baseY - h * 0.3, cx, baseY - h * 0.17);
    ctx.quadraticCurveTo(cx + w * 0.24, baseY - h * 0.28, x + w - 6, baseY);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // two iron leaves, swinging by openF
  for (const side of [-1, 1]) {
    const leafW = (w / 2) * (1 - openF * 0.92);
    const lx = side < 0 ? x : cx + (w / 2 - leafW);
    const skew = openF * 26 * side;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(lx, y + 26); ctx.lineTo(lx + leafW, y + 26 + skew * 0.4);
    ctx.lineTo(lx + leafW, baseY); ctx.lineTo(lx, baseY);
    ctx.closePath(); ctx.clip();
    ctx.fillStyle = lin(lx, 0, lx + leafW, 0, [[0, '#12242c'], [0.5, '#274b57'], [1, '#0d1e26']]);
    ctx.fillRect(lx - 4, y, leafW + 8, h);
    // riveted panels
    ctx.strokeStyle = 'rgba(242,193,78,0.5)'; ctx.lineWidth = 2.5;
    for (let p = 0; p < 3; p++) {
      rr(lx + 14, y + 52 + p * (h - 90) / 3, Math.max(10, leafW - 28), (h - 130) / 3, 10); ctx.stroke();
    }
    ctx.fillStyle = '#d9a83c';
    for (let ry = y + 40; ry < baseY - 16; ry += 44) {
      circle(lx + 10, ry, 4, '#d9a83c');
      circle(lx + leafW - 10, ry, 4, '#d9a83c');
    }
    ctx.restore();
    // ring handle
    if (openF < 0.25) {
      const hx = side < 0 ? cx - 26 : cx + 26;
      ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(hx, baseY - h * 0.44, 17, 0, Math.PI * 2); ctx.stroke();
      circle(hx, baseY - h * 0.44 - 20, 7, '#c9971f');
    }
  }
  if (openF < 0.25) {
    // great brass lock
    const ly = baseY - h * 0.52;
    ctx.fillStyle = rad(cx - 10, ly - 14, 6, 62, [[0, '#ffe9a8'], [0.55, '#c9971f'], [1, '#7a5210']]);
    rr(cx - 34, ly - 30, 68, 78, 14); ctx.fill();
    ctx.strokeStyle = '#4a2f05'; ctx.lineWidth = 3; rr(cx - 34, ly - 30, 68, 78, 14); ctx.stroke();
    circle(cx, ly + 2, 11, '#241305');
    poly([[cx - 6, ly + 6], [cx + 6, ly + 6], [cx + 10, ly + 30], [cx - 10, ly + 30]], '#241305');
    ctx.strokeStyle = '#8a6414'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.arc(cx, ly - 30, 24, Math.PI, 0); ctx.stroke();
  }
}
function candle(x, y, s, t, phase) {
  const fl = Math.sin(t * 9 + phase) * 2.2;
  ctx.fillStyle = rad(x, y - 26 * s, 2, 66 * s, [[0, 'rgba(255,205,105,0.55)'], [1, 'rgba(255,160,60,0)']]);
  ctx.fillRect(x - 66 * s, y - 92 * s, 132 * s, 132 * s);
  ctx.fillStyle = lin(x - 7 * s, 0, x + 7 * s, 0, [[0, '#c9b083'], [0.5, '#f7ead0'], [1, '#a98f5f']]);
  rr(x - 7 * s, y - 34 * s, 14 * s, 36 * s, 4 * s); ctx.fill();
  ctx.fillStyle = rad(x + fl * s, y - 46 * s, 1, 15 * s, [[0, '#fffbe8'], [0.45, '#ffd166'], [1, 'rgba(224,90,20,0)']]);
  ctx.beginPath();
  ctx.ellipse(x + fl * s, y - 46 * s, 6.5 * s, 14 * s, fl * 0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2410';
  rr(x - 16 * s, y + 1 * s, 32 * s, 6 * s, 3 * s); ctx.fill();
}
function brassGlobe(x, y, r, t) {
  ctx.strokeStyle = '#7a5210'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(x, y + r); ctx.lineTo(x, y + r + 44); ctx.stroke();
  poly([[x - 42, y + r + 62], [x + 42, y + r + 62], [x + 20, y + r + 42], [x - 20, y + r + 42]], '#4a2a12');
  circle(x, y, r, rad(x - r * 0.35, y - r * 0.4, r * 0.1, r * 1.25,
    [[0, '#ffe9a8'], [0.45, '#c9971f'], [0.8, '#8a6414'], [1, '#4a2f05']]));
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.strokeStyle = 'rgba(74,47,5,0.65)'; ctx.lineWidth = 2.5;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath(); ctx.ellipse(x, y, Math.abs(Math.cos(i * 0.62 + t * 0.05)) * r, r, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, y + i * r * 0.38, r, r * 0.24, 0, 0, Math.PI); ctx.stroke();
  }
  // teal continents
  ctx.fillStyle = 'rgba(17,80,95,0.85)';
  for (const [dx, dy, s] of [[-0.42, -0.3, 0.34], [0.3, -0.05, 0.4], [-0.1, 0.45, 0.3], [0.55, 0.42, 0.22]]) {
    ctx.beginPath();
    ctx.ellipse(x + dx * r, y + dy * r, s * r, s * r * 0.66, dx * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(x, y, r + 7, Math.PI * 0.65, Math.PI * 1.75); ctx.stroke();
}
function spiralStair(x, baseY, scale, t) {
  ctx.strokeStyle = '#0d1e26'; ctx.lineWidth = 10 * scale;
  ctx.beginPath(); ctx.moveTo(x, baseY); ctx.lineTo(x, baseY - 330 * scale); ctx.stroke();
  for (let i = 0; i < 13; i++) {
    const f = i / 12;
    const y = baseY - f * 315 * scale;
    const dir = Math.sin(f * Math.PI * 2.2 + 0.6);
    const len = (86 - f * 26) * scale;
    const ex = x + dir * len;
    poly([[x, y], [ex, y - 7 * scale], [ex, y + 3 * scale], [x, y + 9 * scale]],
      lin(x, y, ex, y, [[0, '#274b57'], [1, '#12242c']]));
    ctx.strokeStyle = 'rgba(242,193,78,0.65)'; ctx.lineWidth = 2.4 * scale;
    ctx.beginPath(); ctx.moveTo(x, y - 34 * scale); ctx.lineTo(ex, y - 40 * scale); ctx.stroke();
    ctx.lineWidth = 2 * scale;
    ctx.beginPath(); ctx.moveTo(ex, y - 4 * scale); ctx.lineTo(ex, y - 40 * scale); ctx.stroke();
  }
}
function towerClock(x, y, r, minutes) {
  circle(x, y, r + 9, rad(x - 8, y - 10, 6, r + 12, [[0, '#ffe9a8'], [0.6, '#c9971f'], [1, '#7a5210']]));
  circle(x, y, r, rad(x - r * 0.3, y - r * 0.35, 4, r * 1.2, [[0, '#fdf6e0'], [1, '#d9c48f']]));
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    ctx.strokeStyle = '#4a2f05'; ctx.lineWidth = i % 3 === 0 ? 4.5 : 2.2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
    ctx.lineTo(x + Math.cos(a) * r * 0.93, y + Math.sin(a) * r * 0.93);
    ctx.stroke();
  }
  const ma = -Math.PI / 2 + (minutes % 60) / 60 * Math.PI * 2;
  const ha = -Math.PI / 2 + ((minutes / 60) % 12) / 12 * Math.PI * 2;
  ctx.strokeStyle = '#241305'; ctx.lineCap = 'round';
  ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(ha) * r * 0.52, y + Math.sin(ha) * r * 0.52); ctx.stroke();
  ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(ma) * r * 0.78, y + Math.sin(ma) * r * 0.78); ctx.stroke();
  circle(x, y, 6, '#a3162e');
}
function dustMotes(t, n, gold) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  rng = mulberry(SEED * 97 + 5);
  for (let i = 0; i < n; i++) {
    const bx = R(60, W - 60), by = R(40, 600), s = R(1, 3.4);
    const x = bx + Math.sin(t * 0.35 + i * 1.7) * 22;
    const y = by + Math.cos(t * 0.22 + i * 2.3) * 14 - (t * 4 + i * 13) % 40;
    const a = 0.16 + 0.5 * Math.abs(Math.sin(t * 1.4 + i));
    ctx.fillStyle = gold ? 'rgba(255,214,120,' + a.toFixed(3) + ')' : 'rgba(190,240,235,' + (a * 0.7).toFixed(3) + ')';
    circle(x, y, s, ctx.fillStyle);
  }
  ctx.restore();
}

/* ---------- HUD: one clean top bar, nothing overlaps ---------- */
function panel(x, y, w, h, r, alpha) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 5;
  ctx.fillStyle = 'rgba(4,26,34,' + (alpha == null ? 0.88 : alpha) + ')';
  rr(x, y, w, h, r); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(242,193,78,0.75)'; ctx.lineWidth = 2;
  rr(x, y, w, h, r); ctx.stroke();
  ctx.strokeStyle = 'rgba(242,193,78,0.28)'; ctx.lineWidth = 1;
  rr(x + 5, y + 5, w - 10, h - 10, Math.max(2, r - 4)); ctx.stroke();
}
function fmtTime(sec) {
  sec = Math.max(0, Math.ceil(sec));
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
}
function hud(state) {
  panel(28, 22, 1224, 62, 16, 0.86);
  text('THE DROWNING ARCHIVE', 52, 54, 25, PAL.gold3, 'left', 700, undefined, 2);
  const stages = ['I · COMBINATION', 'II · LASER MIRROR', 'III · FOUR LEVERS'];
  for (let i = 0; i < 3; i++) {
    const x = 440 + i * 174;
    const done = state.stage > i || state.won;
    const active = state.stage === i && !state.won;
    ctx.fillStyle = done ? 'rgba(63,210,192,0.22)' : active ? 'rgba(242,193,78,0.24)' : 'rgba(255,255,255,0.06)';
    rr(x, 34, 168, 38, 19); ctx.fill();
    ctx.strokeStyle = done ? PAL.aqua : active ? PAL.gold2 : 'rgba(247,234,208,0.35)';
    ctx.lineWidth = 2; rr(x, 34, 168, 38, 19); ctx.stroke();
    text((done ? '✓ ' : '') + stages[i], x + 84, 54, 14, done ? '#b8fff2' : active ? PAL.gold3 : 'rgba(247,234,208,0.65)', 'center', 700, undefined, 0.5);
  }
  const urgent = state.timeLeft <= 30 && !state.won;
  text('⏱ ' + fmtTime(state.timeLeft), 1062, 54, 27, urgent ? '#ff8fa3' : PAL.cream, 'center', 700, 'Georgia, serif');
  text('SCORE ' + state.score, 1188, 54, 19, PAL.gold2, 'center', 700, undefined, 1);
  // water gauge, bottom-left, clear of the action
  panel(28, 646, 252, 52, 14, 0.82);
  text('WATER', 48, 673, 15, PAL.aqua, 'left', 700, undefined, 2);
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; rr(118, 660, 140, 24, 12); ctx.fill();
  const wf = Math.min(1, state.water);
  ctx.fillStyle = lin(118, 0, 258, 0, [[0, PAL.teal3], [1, wf > 0.75 ? PAL.crim2 : PAL.aqua]]);
  if (wf > 0.02) { rr(118, 660, 140 * wf, 24, 12); ctx.fill(); }
}
function roomScene(t, opt) {
  // opt: {water, doorOpen, sunrise, reflect, bright}
  rng = mulberry(SEED * 7919 + 13);
  backWall(opt.bright);
  roseWindow(640, 218, 148, opt.sunrise);
  godRays(640, 218, 46, opt.sunrise ? 0.16 : 0.11, t);
  bookcaseSide(-1, t);
  bookcaseSide(1, t);
  // ceiling beams converging
  ctx.strokeStyle = 'rgba(16,8,2,0.85)'; ctx.lineWidth = 16;
  for (const fx of [120, 420, 860, 1160]) {
    ctx.beginPath(); ctx.moveTo(fx, -10); ctx.lineTo(640 + (fx - 640) * 0.24, 66); ctx.stroke();
  }
  ironDoor(640, 552, 252, 268, opt.doorOpen, opt.sunrise ? 1 : 0.75);
  floodFloor(opt.water, t, opt.reflect);
  // foreground props anchor the depth: globe right, spiral left, clock
  spiralStair(196, 618, 0.92, t);
  brassGlobe(1086, 452, 84, t);
  towerClock(1016, 186, 46, 11 * 60 + 47);
  candle(330, 596, 1.15, t, 1.3);
  candle(366, 612, 0.85, t, 4.1);
  candle(946, 604, 1.0, t, 2.6);
  // floating books on the flood
  rng = mulberry(SEED * 53 + 9);
  for (let i = 0; i < 7; i++) {
    const x = R(180, 1100), y = R(586, 688), s = R(0.7, 1.5);
    if (Math.abs(x - 640) < 120 && y < 640) continue;
    ctx.save();
    ctx.translate(x, y + Math.sin(t * 1.8 + i * 2.1) * 3); ctx.rotate(R(-0.24, 0.24));
    ctx.fillStyle = pick(BOOK_COLS);
    rr(-26 * s, -7 * s, 52 * s, 14 * s, 3 * s); ctx.fill();
    ctx.fillStyle = 'rgba(247,234,208,0.92)';
    rr(-23 * s, -5 * s, 46 * s, 10 * s, 2 * s); ctx.fill();
    ctx.strokeStyle = 'rgba(90,60,30,0.6)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(0, -5 * s); ctx.lineTo(0, 5 * s); ctx.stroke();
    ctx.restore();
  }
  dustMotes(t, 70, opt.sunrise);
}
function drawCover(state, t) {
  roomScene(t, { water: 0.72, doorOpen: 0, sunrise: false, reflect: 1, bright: 0.8 });
  // title block on a dark scrim so letters never fight the glass
  const scrim = lin(0, 84, 0, 300, [[0, 'rgba(3,19,26,0)'], [0.35, 'rgba(3,19,26,0.62)'], [0.8, 'rgba(3,19,26,0.55)'], [1, 'rgba(3,19,26,0)']]);
  ctx.fillStyle = scrim; ctx.fillRect(190, 84, 900, 216);
  text('· AN ESCAPE ROOM IN A FLOODED CATHEDRAL LIBRARY ·', 640, 122, 17, PAL.aqua, 'center', 700, undefined, 3);
  glowText('THE DROWNING', 640, 176, 76, PAL.gold3, 'rgba(242,193,78,0.85)', 'center', 4);
  glowText('ARCHIVE', 640, 248, 76, '#ffffff', 'rgba(63,210,192,0.8)', 'center', 14);
  // warning ribbon
  panel(408, 596, 464, 58, 29, 0.9);
  ctx.fillStyle = PAL.crim2; circle(452, 625, 13, PAL.crim2);
  text('!', 452, 626, 19, '#ffffff', 'center', 900, 'Arial, sans-serif');
  glowText('THE WATER IS RISING', 648, 618, 27, '#ffd9de', 'rgba(224,52,79,0.8)', 'center', 3);
  text('3 mechanisms · 180 seconds · one iron door', 648, 642, 16.5, PAL.parchment, 'center', 400, 'Georgia, serif');
  panel(1096, 92, 144, 52, 26, 0.85);
  text('⏱ 3:00', 1168, 119, 28, PAL.cream, 'center', 700);
  lightLift();
  vignette(0.5);
}

/* ---------- mechanism I: the great brass combination wheel ---------- */
const CODE = [7, 3, 9];
function brassWheel(cx, cy, r, digits, t, solved) {
  ctx.fillStyle = rad(cx, cy, r * 0.4, r * 1.45, [[0, 'rgba(255,205,105,0.34)'], [1, 'rgba(255,205,105,0)']]);
  ctx.fillRect(cx - r * 1.45, cy - r * 1.45, r * 2.9, r * 2.9);
  // toothed outer ring
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.sin(t * 0.4) * 0.02);
  for (let i = 0; i < 36; i++) {
    const a = i / 36 * Math.PI * 2;
    ctx.save(); ctx.rotate(a);
    ctx.fillStyle = i % 2 ? '#8a6414' : '#c9971f';
    rr(r * 0.94, -r * 0.045, r * 0.13, r * 0.09, 4); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  circle(cx, cy, r, rad(cx - r * 0.35, cy - r * 0.4, r * 0.1, r * 1.3,
    [[0, '#ffe9a8'], [0.4, '#e0aa34'], [0.75, '#9a6d16'], [1, '#5c3d08']]));
  // engraved rings + numerals
  ctx.strokeStyle = 'rgba(74,47,5,0.8)';
  for (const f of [0.97, 0.8, 0.52]) { ctx.lineWidth = f > 0.9 ? 5 : 3; ctx.beginPath(); ctx.arc(cx, cy, r * f, 0, Math.PI * 2); ctx.stroke(); }
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i / 10 * Math.PI * 2;
    text(String(i), cx + Math.cos(a) * r * 0.885, cy + Math.sin(a) * r * 0.885, r * 0.115, '#3a2504', 'center', 700);
    ctx.strokeStyle = 'rgba(74,47,5,0.75)'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.79, cy + Math.sin(a) * r * 0.79);
    ctx.lineTo(cx + Math.cos(a) * r * 0.83, cy + Math.sin(a) * r * 0.83);
    ctx.stroke();
  }
  // spokes
  ctx.strokeStyle = 'rgba(92,61,8,0.85)'; ctx.lineWidth = r * 0.055; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + 0.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.2, cy + Math.sin(a) * r * 0.2);
    ctx.lineTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78);
    ctx.stroke();
  }
  // three digit drums in the hub
  circle(cx, cy, r * 0.5, rad(cx - 20, cy - 26, 8, r * 0.55, [[0, '#17434f'], [1, '#041a22']]));
  ctx.strokeStyle = solved ? PAL.aqua : PAL.gold2; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const dx = cx + (i - 1) * r * 0.3;
    ctx.fillStyle = lin(dx, cy - r * 0.2, dx, cy + r * 0.2, [[0, '#5c3d08'], [0.28, '#f2c14e'], [0.72, '#c9971f'], [1, '#5c3d08']]);
    rr(dx - r * 0.125, cy - r * 0.21, r * 0.25, r * 0.42, 12); ctx.fill();
    ctx.strokeStyle = '#2a1a03'; ctx.lineWidth = 3; rr(dx - r * 0.125, cy - r * 0.21, r * 0.25, r * 0.42, 12); ctx.stroke();
    text(String((digits[i] + 9) % 10), dx, cy - r * 0.145, r * 0.13, 'rgba(58,37,4,0.55)', 'center', 700);
    glowText(String(digits[i]), dx, cy, r * 0.27, '#241305', 'rgba(255,233,168,0.9)', 'center');
    text(String((digits[i] + 1) % 10), dx, cy + r * 0.145, r * 0.13, 'rgba(58,37,4,0.55)', 'center', 700);
    // chevrons above/below each drum (click targets)
    ctx.fillStyle = PAL.gold3;
    poly([[dx - 15, cy - r * 0.3], [dx + 15, cy - r * 0.3], [dx, cy - r * 0.385]], PAL.gold3);
    poly([[dx - 15, cy + r * 0.3], [dx + 15, cy + r * 0.3], [dx, cy + r * 0.385]], PAL.gold3);
  }
  if (solved) glowText('UNLOCKED ✓', cx, cy + r * 0.68, 30, '#b8fff2', 'rgba(63,210,192,0.9)', 'center', 3);
}
function drawPlay(state, t) {
  rng = mulberry(SEED * 7919 + 13);
  backWall(0.45);
  roseWindow(1064, 238, 104, false);
  bookcaseSide(-1, t);
  // dark right wall panel behind the clue plaque
  ctx.fillStyle = lin(880, 0, W, 0, [[0, 'rgba(4,22,29,0.25)'], [1, 'rgba(4,22,29,0.88)']]);
  ctx.fillRect(880, 0, W - 880, H);
  floodFloor(0.62, t, 0.55);
  brassWheel(468, 404, 238, state.digits, t, state.stage > 0);
  candle(150, 622, 1.2, t, 0.7);
  candle(796, 632, 1.0, t, 3.2);
  // clue plaque — every line inside the frame
  panel(876, 372, 356, 252, 20, 0.92);
  text('✦ THE ARCHIVIST’S CLUE ✦', 1054, 408, 19, PAL.gold2, 'center', 700, undefined, 1);
  ctx.strokeStyle = 'rgba(242,193,78,0.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(916, 432); ctx.lineTo(1192, 432); ctx.stroke();
  text('“Seven candles guard the stair,', 1054, 464, 21, PAL.cream, 'center', 400, 'Georgia, serif');
  text('three bells toll beneath the rose,', 1054, 496, 21, PAL.cream, 'center', 400, 'Georgia, serif');
  text('nine drowned saints watch the door.”', 1054, 528, 21, PAL.cream, 'center', 400, 'Georgia, serif');
  text('Click ▲▼ on each drum · ENTER to try', 1054, 574, 16.5, PAL.aqua, 'center', 700, 'Arial, sans-serif');
  text(state.msg, 1054, 602, 16.5, state.msgBad ? '#ff8fa3' : '#b8fff2', 'center', 700, 'Arial, sans-serif');
  hud(state);
  lightLift();
  vignette(0.42);
}
/* ---------- mechanisms II + III: laser mirror, crystal, levers ---------- */
const LEVER_COLS = ['#e0344f', '#f2c14e', '#1b9aaa', '#8b5cf6'];
const LEVER_NAMES = ['CRIMSON', 'GOLD', 'TEAL', 'VIOLET'];
const LEVER_ORDER = [1, 0, 2, 3]; // gold, crimson, teal, violet
function crystal(x, y, s, lit, t) {
  ctx.fillStyle = rad(x, y, 4, 120 * s, [[0, lit ? 'rgba(140,255,240,0.75)' : 'rgba(63,210,192,0.28)'], [1, 'rgba(63,210,192,0)']]);
  ctx.fillRect(x - 120 * s, y - 120 * s, 240 * s, 240 * s);
  const pts = [[x, y - 92 * s], [x + 44 * s, y - 18 * s], [x + 26 * s, y + 78 * s], [x - 26 * s, y + 78 * s], [x - 44 * s, y - 18 * s]];
  poly(pts, lin(x - 44 * s, y, x + 44 * s, y, [[0, '#0e5a66'], [0.42, lit ? '#b8fff2' : '#3fd2c0'], [0.62, '#1b9aaa'], [1, '#07333d']]));
  poly([[x, y - 92 * s], [x + 44 * s, y - 18 * s], [x, y + 30 * s]], 'rgba(255,255,255,0.4)');
  poly([[x, y - 92 * s], [x - 44 * s, y - 18 * s], [x, y + 30 * s]], 'rgba(255,255,255,0.16)');
  ctx.strokeStyle = lit ? '#eafffb' : 'rgba(184,255,242,0.8)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath(); ctx.stroke();
  if (lit) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + t * 0.7;
      ctx.strokeStyle = 'rgba(184,255,242,0.75)'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * 58 * s, y + Math.sin(a) * 58 * s);
      ctx.lineTo(x + Math.cos(a) * 92 * s, y + Math.sin(a) * 92 * s);
      ctx.stroke();
    }
    ctx.restore();
  }
  // brass claw stand
  ctx.strokeStyle = '#c9971f'; ctx.lineWidth = 7 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 34 * s, y + 104 * s); ctx.quadraticCurveTo(x, y + 66 * s, x + 34 * s, y + 104 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y + 92 * s); ctx.lineTo(x, y + 140 * s); ctx.stroke();
  poly([[x - 46 * s, y + 156 * s], [x + 46 * s, y + 156 * s], [x + 26 * s, y + 138 * s], [x - 26 * s, y + 138 * s]], '#4a2a12');
}
function lever(x, baseY, col, pulled, label, t) {
  ctx.fillStyle = lin(x - 34, baseY - 118, x + 34, baseY, [[0, '#274b57'], [1, '#0d1e26']]);
  rr(x - 34, baseY - 96, 68, 96, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(242,193,78,0.6)'; ctx.lineWidth = 2.5; rr(x - 34, baseY - 96, 68, 96, 12); ctx.stroke();
  ctx.strokeStyle = '#04141a'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, baseY - 14); ctx.lineTo(x, baseY - 82); ctx.stroke();
  const ang = pulled ? 0.62 : -0.62;
  const hx = x + Math.sin(ang) * 66, hy = baseY - 44 - Math.cos(ang) * 50;
  ctx.strokeStyle = '#d9a83c'; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(x, baseY - 44); ctx.lineTo(hx, hy); ctx.stroke();
  circle(x, baseY - 44, 13, rad(x - 4, baseY - 48, 2, 15, [[0, '#ffe9a8'], [1, '#7a5210']]));
  circle(hx, hy, 24, rad(hx - 8, hy - 9, 3, 27, [[0, '#ffffff'], [0.35, col], [1, 'rgba(0,0,0,0.55)']]));
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(hx, hy, 24, 0, Math.PI * 2); ctx.stroke();
  if (pulled) {
    ctx.fillStyle = rad(hx, hy, 4, 62, [[0, col + 'aa'], [1, 'rgba(0,0,0,0)']]);
    ctx.fillRect(hx - 62, hy - 62, 124, 124);
  }
  text(label, x, baseY + 24, 15, PAL.parchment, 'center', 700, 'Arial, sans-serif', 1.5);
}
function drawMech(state, t) {
  roomScene(t, { water: 0.34, doorOpen: 0.42, sunrise: false, reflect: 0.9, bright: 0.9 });
  // laser: emitter (left) -> mirror (centre-left) -> crystal (right of door)
  const emit = { x: 118, y: 272 }, mir = { x: 430, y: 338 }, cry = { x: 900, y: 300 };
  const hit = Math.abs(state.mirror - 42) <= 4;
  const missY = cry.y + (state.mirror - 42) * 9;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (const [wdt, col] of [[13, 'rgba(224,52,79,0.22)'], [6, 'rgba(255,90,115,0.55)'], [2.6, '#ffe3e8']]) {
    ctx.strokeStyle = col; ctx.lineWidth = wdt;
    ctx.beginPath(); ctx.moveTo(emit.x, emit.y); ctx.lineTo(mir.x, mir.y);
    ctx.lineTo(cry.x, hit ? cry.y - 6 : missY); ctx.stroke();
  }
  ctx.restore();
  // emitter turret
  circle(emit.x, emit.y, 34, rad(emit.x - 10, emit.y - 12, 4, 38, [[0, '#5a7d87'], [1, '#12242c']]));
  circle(emit.x, emit.y, 15, rad(emit.x, emit.y, 1, 16, [[0, '#fff'], [0.5, '#ff5a73'], [1, '#a3162e']]));
  ctx.strokeStyle = '#c9971f'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(emit.x, emit.y, 34, 0, Math.PI * 2); ctx.stroke();
  text('BEAM', emit.x, emit.y + 58, 15, PAL.parchment, 'center', 700, 'Arial, sans-serif', 2);
  // tilting mirror on a brass stand
  const ma = (state.mirror - 90) * Math.PI / 180;
  ctx.strokeStyle = '#7a5210'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(mir.x, mir.y + 26); ctx.lineTo(mir.x, mir.y + 128); ctx.stroke();
  poly([[mir.x - 44, mir.y + 146], [mir.x + 44, mir.y + 146], [mir.x + 24, mir.y + 126], [mir.x - 24, mir.y + 126]], '#4a2a12');
  ctx.save(); ctx.translate(mir.x, mir.y); ctx.rotate(ma + Math.PI / 4);
  ctx.fillStyle = lin(-58, 0, 58, 0, [[0, '#8fb8c4'], [0.45, '#eafcff'], [0.6, '#b8e6f2'], [1, '#5a7d87']]);
  rr(-58, -11, 116, 22, 10); ctx.fill();
  ctx.strokeStyle = '#c9971f'; ctx.lineWidth = 5; rr(-58, -11, 116, 22, 10); ctx.stroke();
  ctx.restore();
  text('MIRROR ' + Math.round(state.mirror) + '°', mir.x, mir.y + 168, 16, PAL.gold3, 'center', 700, 'Arial, sans-serif', 1);
  crystal(cry.x, cry.y, 1.05, hit || state.stage > 1, t);
  text(hit || state.stage > 1 ? 'CRYSTAL LIT ✓' : 'AIM AT THE CRYSTAL', cry.x, cry.y + 192, 16,
    hit || state.stage > 1 ? '#b8fff2' : PAL.parchment, 'center', 700, 'Arial, sans-serif', 1);
  // four levers along the bottom, clear of the water gauge
  panel(372, 514, 640, 188, 20, 0.8);
  text(state.stage >= 2 ? 'ORDER OF THE ROSE:  GOLD → CRIMSON → TEAL → VIOLET'
                        : 'THE LEVERS WAKE WHEN THE CRYSTAL BURNS',
    692, 533, 15.5, PAL.gold3, 'center', 700, 'Arial, sans-serif', 0.5);
  for (let i = 0; i < 4; i++) {
    lever(472 + i * 148, 654, LEVER_COLS[i], state.levers[i], LEVER_NAMES[i], t);
  }
  hud(state);
  lightLift();
  vignette(0.4);
}
function drawVictory(state, t) {
  roomScene(t, { water: 0.12, doorOpen: 1, sunrise: true, reflect: 1.25, bright: 1.25 });
  // gold confetti rain
  ctx.save();
  rng = mulberry(SEED * 71 + 3);
  for (let i = 0; i < 130; i++) {
    const x = R(30, W - 30);
    const y = (R(0, H) + t * R(36, 84)) % H;
    ctx.save(); ctx.translate(x, y); ctx.rotate(t * R(1, 3) + i);
    ctx.fillStyle = pick(['#f2c14e', '#ffe9a8', '#e0344f', '#3fd2c0', '#ffffff']);
    ctx.fillRect(-5, -2.5, 10, 5);
    ctx.restore();
  }
  ctx.restore();
  const scrim = lin(0, 96, 0, 330, [[0, 'rgba(3,19,26,0)'], [0.4, 'rgba(3,19,26,0.58)'], [1, 'rgba(3,19,26,0)']]);
  ctx.fillStyle = scrim; ctx.fillRect(240, 96, 800, 234);
  text('· THE ARCHIVE RELEASES YOU ·', 640, 140, 18, PAL.aqua, 'center', 700, undefined, 3);
  glowText('ESCAPED!', 640, 216, 104, '#ffffff', 'rgba(242,193,78,0.95)', 'center', 6);
  panel(388, 580, 504, 96, 24, 0.92);
  text('TIME LEFT  ' + fmtTime(state.timeLeft) + '      SCORE  ' + state.score, 640, 612, 27, PAL.gold3, 'center', 700, undefined, 1);
  text('★★★  Master of the Drowning Archive  ★★★', 640, 648, 19, PAL.parchment, 'center', 400, 'Georgia, serif');
  lightLift();
  vignette(0.38);
}

/* ---------- game state, audio, input ---------- */
function freshState() {
  return {
    stage: 0, digits: [0, 0, 0], mirror: 18, levers: [false, false, false, false],
    leverStep: 0, timeLeft: 180, score: 0, water: 0.18, won: false, lost: false,
    paused: false, muted: false, msg: 'The wheel awaits its numbers…', msgBad: false,
    started: false
  };
}
let S = freshState();
if (SHOT === 'cover') { S.water = 0.72; }
if (SHOT === 'play') { S.digits = [7, 3, 9]; S.timeLeft = 164; S.score = 250; S.water = 0.42; S.msg = 'Seven… three… nine. Try the wheel!'; }
if (SHOT === 'mech') {
  S.stage = 2; S.digits = [7, 3, 9]; S.mirror = 42; S.timeLeft = 96; S.score = 1450;
  S.water = 0.55; S.levers = [false, true, false, false]; S.leverStep = 1;
}
if (SHOT === 'victory') {
  S.stage = 3; S.won = true; S.digits = [7, 3, 9]; S.mirror = 42;
  S.levers = [true, true, true, true]; S.timeLeft = 73; S.score = 3280; S.water = 0.12;
}
let AC = null;
function beep(freq, dur, type, vol, slide) {
  if (S.muted) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, AC.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.12, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
    o.connect(g); g.connect(AC.destination);
    o.start(); o.stop(AC.currentTime + dur);
  } catch (e) { /* audio is decoration */ }
}
const sfx = {
  click: () => beep(880, 0.07, 'triangle', 0.1),
  turn: () => beep(320, 0.09, 'square', 0.05, 210),
  bad: () => beep(140, 0.28, 'sawtooth', 0.1, 90),
  good: () => { beep(660, 0.16, 'triangle', 0.14); setTimeout(() => beep(990, 0.22, 'triangle', 0.14), 110); },
  lever: () => beep(190, 0.18, 'square', 0.09, 420),
  win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.4, 'triangle', 0.15), i * 150))
};
function tryCode() {
  if (S.stage !== 0) return;
  if (S.digits.every((d, i) => d === CODE[i])) {
    S.stage = 1; S.score += 600; S.msgBad = false;
    S.msg = 'The wheel groans open — aim the beam!';
    sfx.good();
  } else {
    S.timeLeft = Math.max(0, S.timeLeft - 5); S.msgBad = true;
    S.msg = 'Wrong numbers. The water rises… (−5s)';
    sfx.bad();
  }
}
function pullLever(i) {
  if (S.stage !== 2 || S.levers[i]) return;
  if (LEVER_ORDER[S.leverStep] === i) {
    S.levers[i] = true; S.leverStep++; S.score += 400; sfx.lever();
    if (S.leverStep === 4) {
      S.stage = 3; S.won = true;
      S.score += Math.ceil(S.timeLeft) * 10;
      sfx.win();
    }
  } else {
    S.levers = [false, false, false, false]; S.leverStep = 0;
    S.timeLeft = Math.max(0, S.timeLeft - 8); sfx.bad();
  }
}
function canvasPos(ev) {
  const r = cv.getBoundingClientRect();
  return { x: (ev.clientX - r.left) / r.width * W, y: (ev.clientY - r.top) / r.height * H };
}
cv.addEventListener('pointerdown', ev => {
  if (SHOT || S.paused || S.won || S.lost) return;
  S.started = true;
  const p = canvasPos(ev);
  if (S.stage === 0) {
    for (let i = 0; i < 3; i++) {
      const dx = 468 + (i - 1) * 71.4;
      if (Math.abs(p.x - dx) < 46 && p.y > 404 - 238 * 0.46 && p.y < 404 - 238 * 0.2) {
        S.digits[i] = (S.digits[i] + 1) % 10; sfx.turn(); return;
      }
      if (Math.abs(p.x - dx) < 46 && p.y > 404 + 238 * 0.2 && p.y < 404 + 238 * 0.46) {
        S.digits[i] = (S.digits[i] + 9) % 10; sfx.turn(); return;
      }
    }
    if (Math.hypot(p.x - 468, p.y - 404) < 120) tryCode();
  } else if (S.stage === 1) {
    S.mirror = Math.max(0, Math.min(84, S.mirror + (p.x > 430 ? 3 : -3)));
    sfx.click();
    if (Math.abs(S.mirror - 42) <= 4) { S.stage = 2; S.score += 700; sfx.good(); }
  } else if (S.stage === 2) {
    for (let i = 0; i < 4; i++) {
      if (Math.abs(p.x - (472 + i * 148)) < 62 && p.y > 470 && p.y < 690) { pullLever(i); return; }
    }
  }
});
window.addEventListener('keydown', ev => {
  if (SHOT) return;
  const k = ev.key.toLowerCase();
  if (k === 'p') { S.paused = !S.paused; return; }
  if (k === 'm') { S.muted = !S.muted; return; }
  if (k === 'r') { const m = S.muted; S = freshState(); S.muted = m; return; }
  if (S.paused || S.won || S.lost) return;
  S.started = true;
  if (S.stage === 0) {
    if (k >= '1' && k <= '3') { const i = +k - 1; S.digits[i] = (S.digits[i] + 1) % 10; sfx.turn(); }
    if (k === 'enter') tryCode();
  } else if (S.stage === 1) {
    if (k === 'arrowleft' || k === 'arrowright') {
      S.mirror = Math.max(0, Math.min(84, S.mirror + (k === 'arrowright' ? 2 : -2)));
      sfx.click();
      if (Math.abs(S.mirror - 42) <= 4) { S.stage = 2; S.score += 700; sfx.good(); }
    }
  } else if (S.stage === 2) {
    if (k >= '1' && k <= '4') pullLever(+k - 1);
  }
});
function drawOverlay() {
  if (S.paused) {
    ctx.fillStyle = 'rgba(3,19,26,0.66)'; ctx.fillRect(0, 0, W, H);
    glowText('PAUSED', 640, 330, 64, PAL.gold3, 'rgba(242,193,78,0.8)', 'center', 8);
    text('P resume · M mute · R restart', 640, 396, 21, PAL.cream, 'center', 400, 'Georgia, serif');
  } else if (S.lost) {
    ctx.fillStyle = 'rgba(3,19,26,0.6)'; ctx.fillRect(0, 0, W, H);
    glowText('THE ARCHIVE CLAIMS YOU', 640, 320, 58, '#ffd9de', 'rgba(224,52,79,0.85)', 'center', 3);
    text('The water closed over the last page. Press R to try again.', 640, 388, 22, PAL.cream, 'center', 400, 'Georgia, serif');
  } else if (!S.started && !SHOT) {
    panel(340, 656, 600, 46, 23, 0.85);
    text('Click / keys 1-4 · ENTER try code · P pause · M mute · R restart', 640, 680, 16.5, PAL.parchment, 'center', 700, 'Arial, sans-serif');
  }
}
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const t = SHOT ? 2.35 : now / 1000;
  if (!SHOT && S.started && !S.paused && !S.won && !S.lost) {
    S.timeLeft -= dt;
    S.water = Math.min(1, 0.18 + (180 - S.timeLeft) / 180 * 0.82);
    if (S.timeLeft <= 0) { S.timeLeft = 0; S.lost = true; sfx.bad(); }
  }
  if (SHOT === 'cover') drawCover(S, t);
  else if (SHOT === 'play') drawPlay(S, t);
  else if (SHOT === 'mech') drawMech(S, t);
  else if (SHOT === 'victory') drawVictory(S, t);
  else if (S.won) drawVictory(S, t);
  else if (S.stage === 0) drawPlay(S, t);
  else drawMech(S, t);
  if (!SHOT) drawOverlay();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
