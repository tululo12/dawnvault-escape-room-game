'use strict';
/* ============================================================
   AURORA VAULT — Escape the Ice Palace
   A first-person cinematic escape-room game on a single canvas.
   Three chained locks guard the great ice-vault door:
     1. Wake the four aurora crystals in the order the sky shows.
     2. Turn the three aurora rings until every rune points home.
     3. Hold the crystal key in the door and charge the dawn.
   Beat the freezing timer, or the palace keeps you forever.
   No external assets: every pixel and sound is generated here.
   ============================================================ */

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';
const SEED = parseInt(params.get('seed') || '7', 10) || 7;

/* Deterministic RNG so screenshots are identical on every run. */
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(SEED * 2654435761 >>> 0);

/* ---------------- palette: saturated ice + warm amber ---------------- */
const C = {
  ink: '#0a1e3c',        // deep outline navy
  deep: '#123a6e',
  iceDark: '#1d5f9e',
  ice: '#2f8fd0',
  iceLight: '#6fc7ec',
  icePale: '#bfeaf7',
  snow: '#eaf9ff',
  auroraA: '#2effa8',
  auroraB: '#19d3ff',
  auroraC: '#b45cff',
  amber: '#ffb02e',
  amberHot: '#ff7a1a',
  crimson: '#d81f3e',
  crimsonDark: '#8f0f28',
  gold: '#ffd94d',
  fur: '#f4f8fb',
  furShade: '#c9dcea',
};

/* ---------------- game state ---------------- */
const CRYSTALS = [
  { name: 'EMBER', color: '#ff5a2e', glow: '#ffb02e', rune: '▲' },
  { name: 'AURORA', color: '#12d67a', glow: '#2effa8', rune: '◆' },
  { name: 'GLACIER', color: '#1899e8', glow: '#19d3ff', rune: '●' },
  { name: 'VIOLET', color: '#9333ea', glow: '#d18cff', rune: '★' },
];
const RING_RUNES = ['☀', '☾', '★', '◆', '▲', '●', '✦', '❄'];

const S = {
  mode: 'cover',          // cover | play | win | lose
  stage: 0,               // 0 crystals, 1 rings, 2 key-charge, 3 done
  timeLeft: 240,
  score: 0,
  paused: false,
  muted: false,
  t: 0,                   // animation clock (seconds)
  order: [],              // crystal order to repeat
  orderPos: 0,
  lit: [false, false, false, false],
  flash: -1, flashT: 0,
  rings: [2, 5, 1],       // rotation steps of 8; aligned at 0
  ringSpin: [0, 0, 0],
  charge: 0,
  holding: false,
  shake: 0,
  message: '',
  messageT: 0,
  bursts: [],
  snow: [],
  stars: [],
  finalTime: 0,
  finalScore: 0,
};

for (let i = 0; i < 150; i++) {
  S.snow.push({ x: rng() * W, y: rng() * H, r: 1 + rng() * 2.6, s: 12 + rng() * 30, ph: rng() * 6.28 });
}
for (let i = 0; i < 110; i++) {
  S.stars.push({ x: rng() * W, y: rng() * 330, r: 0.8 + rng() * 1.9, tw: rng() * 6.28 });
}

function resetGame() {
  S.mode = 'play';
  S.stage = 0;
  S.timeLeft = 240;
  S.score = 0;
  S.paused = false;
  S.order = [1, 0, 3, 2];
  S.orderPos = 0;
  S.lit = [false, false, false, false];
  S.rings = [3, 6, 2];
  S.ringSpin = [0, 0, 0];
  S.charge = 0;
  S.holding = false;
  S.bursts = [];
  say('Wake the crystals in the sky\'s order!', 4);
}

function say(msg, secs) { S.message = msg; S.messageT = secs || 3; }

/* ---------------- tiny synth audio ---------------- */
let AC = null;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(freq, dur, type, vol, slideTo) {
  if (S.muted) return;
  const ac = audio(); if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
  g.gain.setValueAtTime(vol || 0.16, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  o.connect(g).connect(ac.destination);
  o.start(); o.stop(ac.currentTime + dur + 0.02);
}
const sfx = {
  crystal: i => tone([523, 659, 784, 988][i], 0.5, 'sine', 0.2),
  wrong: () => tone(160, 0.35, 'sawtooth', 0.12, 90),
  ring: () => tone(340, 0.18, 'triangle', 0.16, 520),
  lock: () => { tone(392, 0.3, 'triangle', 0.2); setTimeout(() => tone(587, 0.45, 'triangle', 0.2), 110); },
  charge: p => tone(220 + p * 660, 0.12, 'sine', 0.07),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.7, 'triangle', 0.2), i * 130)),
  lose: () => tone(300, 1.1, 'sawtooth', 0.12, 70),
};

/* ---------------- drawing helpers ---------------- */
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function poly(pts, fill, stroke, lw) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 4; ctx.lineJoin = 'round'; ctx.stroke(); }
}
function circle(x, y, r, fill, stroke, lw) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 4; ctx.stroke(); }
}
function text(str, x, y, size, fill, align, stroke, lw) {
  ctx.font = '900 ' + size + 'px "Arial Black", Arial, sans-serif';
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  if (stroke) { ctx.lineWidth = lw || Math.max(4, size / 7); ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.strokeText(str, x, y); }
  ctx.fillStyle = fill;
  ctx.fillText(str, x, y);
}
function burst(x, y, color, n) {
  for (let i = 0; i < (n || 26); i++) {
    const a = rng() * 6.283, v = 60 + rng() * 260;
    S.bursts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.9 + rng() * 0.7, color, r: 2 + rng() * 4 });
  }
}

/* ---------------- the ice-palace hall ---------------- */
function drawAuroraSky(top, bottom, warm) {
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  if (warm) { g.addColorStop(0, '#5fb9e6'); g.addColorStop(0.45, '#9fe0f4'); g.addColorStop(0.8, '#ffd94d'); g.addColorStop(1, '#ffa02e'); }
  else { g.addColorStop(0, '#45b2e8'); g.addColorStop(0.5, '#8fd8f2'); g.addColorStop(1, '#dff6fe'); }
  ctx.fillStyle = g;
  ctx.fillRect(0, top, W, bottom - top);
  // stars
  for (const st of S.stars) {
    const a = 0.45 + 0.55 * Math.abs(Math.sin(S.t * 1.4 + st.tw));
    ctx.globalAlpha = a * (warm ? 0.35 : 0.95);
    circle(st.x, top + (st.y / 330) * (bottom - top) * 0.8, st.r, '#ffffff');
  }
  ctx.globalAlpha = 1;
  // aurora ribbons
  const ribbons = [
    { col: C.auroraA, y: 0.16, amp: 46, ph: 0.0, alpha: 0.72 },
    { col: C.auroraB, y: 0.30, amp: 58, ph: 1.7, alpha: 0.60 },
    { col: C.auroraC, y: 0.08, amp: 34, ph: 3.4, alpha: 0.52 },
  ];
  for (const rb of ribbons) {
    ctx.beginPath();
    for (let x = -40; x <= W + 40; x += 32) {
      const y = top + (bottom - top) * rb.y + Math.sin(x / 230 + S.t * 0.5 + rb.ph) * rb.amp;
      if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let x = W + 40; x >= -40; x -= 32) {
      const y = top + (bottom - top) * rb.y + 74 + Math.sin(x / 230 + S.t * 0.5 + rb.ph + 0.7) * rb.amp;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    const rg = ctx.createLinearGradient(0, top, 0, top + (bottom - top) * 0.55);
    rg.addColorStop(0, rb.col);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = rb.alpha;
    ctx.fillStyle = rg;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawHall(warm) {
  drawAuroraSky(0, 470, warm);
  // distant ice mountains through the great arch
  poly([[0, 470], [150, 300], [300, 470]], '#d8f6fd');
  poly([[210, 470], [390, 260], [560, 470]], '#d2f4fd');
  poly([[720, 470], [900, 250], [1080, 470]], '#d2f4fd');
  poly([[980, 470], [1140, 310], [1280, 470]], '#d8f6fd');
  poly([[150, 300], [118, 356], [182, 356]], '#ffffff');
  poly([[390, 260], [348, 330], [432, 330]], '#ffffff');
  poly([[900, 250], [856, 326], [944, 326]], '#ffffff');
  poly([[1140, 310], [1110, 362], [1170, 362]], '#ffffff');

  // ice floor with warm reflections
  const fg = ctx.createLinearGradient(0, 470, 0, H);
  fg.addColorStop(0, '#f2fcff');
  fg.addColorStop(0.35, '#b8ecfa');
  fg.addColorStop(1, '#8fd8f2');
  ctx.fillStyle = fg;
  ctx.fillRect(0, 470, W, H - 470);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const y = 486 + i * i * 3.4;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  for (let i = -6; i <= 6; i++) {
    ctx.beginPath();
    ctx.moveTo(640 + i * 46, 470);
    ctx.lineTo(640 + i * 190, H);
    ctx.stroke();
  }
  // amber light pool under the door
  const pool = ctx.createRadialGradient(640, 560, 40, 640, 560, 430);
  pool.addColorStop(0, 'rgba(255,205,80,0.85)');
  pool.addColorStop(1, 'rgba(255,140,30,0)');
  ctx.fillStyle = pool;
  ctx.fillRect(180, 450, 920, 270);

  // crimson carpet leading the eye to the door
  poly([[560, 478], [720, 478], [880, 720], [400, 720]], C.crimson, C.crimsonDark, 5);
  poly([[592, 478], [688, 478], [800, 720], [480, 720]], '#f04a63');
  ctx.strokeStyle = C.gold; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(566, 484); ctx.lineTo(412, 720); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(714, 484); ctx.lineTo(868, 720); ctx.stroke();

  drawColumns();
}

function drawColumn(x, w, top, bottom, flip) {
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  if (flip) { g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#b8ecfa'); g.addColorStop(1, '#5fb9e6'); }
  else { g.addColorStop(0, '#5fb9e6'); g.addColorStop(0.45, '#b8ecfa'); g.addColorStop(1, '#ffffff'); }
  ctx.fillStyle = g;
  ctx.fillRect(x, top, w, bottom - top);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 5;
  ctx.strokeRect(x, top, w, bottom - top);
  // fluting + ice facets
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo(x + (w / 4) * i, top + 8); ctx.lineTo(x + (w / 4) * i, bottom - 8); ctx.stroke();
  }
  // capital + base with gold trim
  ctx.fillStyle = '#c9f0fc';
  ctx.fillRect(x - 12, top, w + 24, 34);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 5;
  ctx.strokeRect(x - 12, top, w + 24, 34);
  ctx.fillStyle = C.amber;
  ctx.fillRect(x - 12, top + 34, w + 24, 12);
  ctx.fillStyle = '#c9f0fc';
  ctx.fillRect(x - 12, bottom - 40, w + 24, 40);
  ctx.strokeRect(x - 12, bottom - 40, w + 24, 40);
  ctx.fillStyle = C.amber;
  ctx.fillRect(x - 12, bottom - 52, w + 24, 12);
  // icicles
  ctx.fillStyle = '#e8fbff';
  for (let i = 0; i < 5; i++) {
    const ix = x + 6 + i * (w / 5);
    poly([[ix, top + 46], [ix + w / 6, top + 46], [ix + w / 12, top + 84 + (i % 3) * 18]], '#e8fbff');
  }
}

function drawBanner(x, y, w, h, emblem) {
  ctx.strokeStyle = C.ink; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x - 8, y); ctx.lineTo(x + w + 8, y); ctx.stroke();
  const sway = Math.sin(S.t * 1.2 + x) * 4;
  poly([[x, y], [x + w, y], [x + w + sway, y + h], [x + w / 2 + sway, y + h - 34], [x + sway, y + h]],
    C.crimson, C.crimsonDark, 5);
  poly([[x + 10, y + 10], [x + w - 10, y + 10], [x + w - 10 + sway, y + h - 16], [x + w / 2 + sway, y + h - 44], [x + 10 + sway, y + h - 16]],
    '#e8324f');
  text(emblem, x + w / 2 + sway / 2, y + h * 0.42, 54, C.gold, 'center', C.crimsonDark, 6);
}

function drawLantern(x, y, s) {
  const flick = 0.9 + 0.1 * Math.sin(S.t * 9 + x);
  const glow = ctx.createRadialGradient(x, y, 4, x, y, 90 * s);
  glow.addColorStop(0, 'rgba(255,200,80,0.85)');
  glow.addColorStop(1, 'rgba(255,140,30,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 95 * s, y - 95 * s, 190 * s, 190 * s);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x, y - 92 * s); ctx.lineTo(x, y - 34 * s); ctx.stroke();
  poly([[x - 30 * s, y - 34 * s], [x + 30 * s, y - 34 * s], [x + 20 * s, y + 38 * s], [x - 20 * s, y + 38 * s]],
    '#ffcf5e', C.ink, 5);
  circle(x, y, 15 * s * flick, '#fff3c4');
  ctx.fillStyle = C.amberHot;
  ctx.fillRect(x - 34 * s, y - 44 * s, 68 * s, 12 * s);
  ctx.strokeRect(x - 34 * s, y - 44 * s, 68 * s, 12 * s);
  ctx.fillStyle = C.amberHot;
  ctx.fillRect(x - 24 * s, y + 38 * s, 48 * s, 10 * s);
  ctx.strokeRect(x - 24 * s, y + 38 * s, 48 * s, 10 * s);
}

function drawColumns() {
  drawColumn(-30, 130, 60, 720, false);
  drawColumn(1180, 130, 60, 720, true);
  drawColumn(150, 74, 120, 640, false);
  drawColumn(1056, 74, 120, 640, true);
  drawBanner(248, 96, 92, 250, '❄');
  drawBanner(940, 96, 92, 250, '☀');
  drawLantern(300, 430, 1.05);
  drawLantern(980, 430, 1.05);
  drawLantern(112, 300, 0.8);
  drawLantern(1168, 300, 0.8);
}

/* ---------------- the great vault door (the focal) ---------------- */
function drawVaultDoor(cx, cy, r, open01, locksLit) {
  // halo of dawn light
  const halo = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.85);
  halo.addColorStop(0, 'rgba(255,205,80,' + (0.55 + open01 * 0.4) + ')');
  halo.addColorStop(0.6, 'rgba(255,150,40,0.28)');
  halo.addColorStop(1, 'rgba(255,140,30,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(cx - r * 1.9, cy - r * 1.9, r * 3.8, r * 3.8);
  // god rays
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(S.t * 0.05);
  ctx.fillStyle = 'rgba(255,220,120,' + (0.10 + open01 * 0.16) + ')';
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    poly([[0, 0], [r * 2.1, -r * 0.16], [r * 2.1, r * 0.16]], ctx.fillStyle);
  }
  ctx.restore();

  // stone-ice arch frame
  circle(cx, cy, r + 44, '#8fd8f2', C.ink, 7);
  circle(cx, cy, r + 22, '#c9f0fc', C.ink, 5);
  // arch rune stones
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
    const sx = cx + Math.cos(a) * (r + 33), sy = cy + Math.sin(a) * (r + 33);
    circle(sx, sy, 13, i % 2 ? '#5fb9e6' : '#a8e4f7', C.ink, 3.5);
    text(RING_RUNES[i % 8], sx, sy + 1, 15, C.deep);
  }

  if (open01 > 0.02) {
    // blazing dawn beyond the door
    const dg = ctx.createRadialGradient(cx, cy, 10, cx, cy, r);
    dg.addColorStop(0, '#fffbe8');
    dg.addColorStop(0.4, '#ffe27a');
    dg.addColorStop(0.75, '#ff9a2e');
    dg.addColorStop(1, '#ff5a2e');
    circle(cx, cy, r, dg);
    // sun + mountains silhouette inside
    circle(cx, cy - r * 0.18, r * 0.34, '#fff7d6');
    poly([[cx - r, cy + r * 0.72], [cx - r * 0.45, cy + r * 0.18], [cx - r * 0.05, cy + r * 0.72]], '#7a2a6e');
    poly([[cx - r * 0.1, cy + r * 0.72], [cx + r * 0.42, cy + r * 0.24], [cx + r, cy + r * 0.72]], '#5c1f5e');
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.2832); ctx.clip();
    ctx.fillStyle = '#8f2a7a';
    ctx.fillRect(cx - r, cy + r * 0.7, r * 2, r * 0.3);
    ctx.restore();
  }

  // the two door halves slide apart as open01 grows
  const slide = open01 * r * 1.25;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.2832); ctx.clip();
    const dx = cx + side * slide;
    const dg2 = ctx.createLinearGradient(dx - r, cy - r, dx + r, cy + r);
    dg2.addColorStop(0, '#dff6fe');
    dg2.addColorStop(0.45, '#8fd8f2');
    dg2.addColorStop(1, '#5fb9e6');
    ctx.fillStyle = dg2;
    if (side < 0) ctx.fillRect(dx - r, cy - r, r, r * 2);
    else ctx.fillRect(dx, cy - r, r, r * 2);
    // ice facets
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(dx + side * (20 + i * r * 0.18), cy - r);
      ctx.lineTo(dx + side * (60 + i * r * 0.18), cy + r);
      ctx.stroke();
    }
    // gold bands
    ctx.fillStyle = C.amber;
    for (const yy of [-0.62, 0, 0.62]) {
      if (side < 0) ctx.fillRect(dx - r, cy + yy * r - 13, r, 26);
      else ctx.fillRect(dx, cy + yy * r - 13, r, 26);
    }
    ctx.strokeStyle = C.ink; ctx.lineWidth = 4;
    for (const yy of [-0.62, 0, 0.62]) {
      ctx.beginPath(); ctx.moveTo(dx - r, cy + yy * r - 13); ctx.lineTo(dx + r, cy + yy * r - 13); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(dx - r, cy + yy * r + 13); ctx.lineTo(dx + r, cy + yy * r + 13); ctx.stroke();
    }
    // rivets
    for (let i = 0; i < 7; i++) {
      const rx = dx + side * (34 + i * r * 0.13);
      for (const yy of [-0.62, 0, 0.62]) circle(rx, cy + yy * r, 7, '#fff0b0', C.ink, 2.5);
    }
    ctx.restore();
  }
  circle(cx, cy, r, null, C.ink, 7);
  // centre seam
  if (open01 < 0.98) {
    ctx.strokeStyle = C.ink; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r); ctx.stroke();
  }

  // three lock rings around the core (gone once the door stands open)
  if (open01 < 0.55) {
  const lockCols = [C.auroraA, C.auroraB, C.amber];
  for (let i = 0; i < 3; i++) {
    const lr = r * (0.30 + i * 0.17);
    ctx.beginPath();
    ctx.arc(cx, cy, lr, S.t * (i % 2 ? -0.25 : 0.25) + i, S.t * (i % 2 ? -0.25 : 0.25) + i + Math.PI * 1.55);
    ctx.strokeStyle = locksLit > i ? lockCols[i] : 'rgba(190,230,250,0.55)';
    ctx.lineWidth = 15;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, lr, S.t * (i % 2 ? -0.25 : 0.25) + i, S.t * (i % 2 ? -0.25 : 0.25) + i + Math.PI * 1.55);
    ctx.strokeStyle = 'rgba(10,30,60,0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  }
  // glowing amber core + keyhole
  if (open01 < 0.55) {
  const pulse = 1 + 0.05 * Math.sin(S.t * 3.2);
  const core = ctx.createRadialGradient(cx, cy, 4, cx, cy, r * 0.30 * pulse);
  core.addColorStop(0, '#fffbe8');
  core.addColorStop(0.45, '#ffd94d');
  core.addColorStop(0.8, '#ff8a1a');
  core.addColorStop(1, '#e85d04');
  circle(cx, cy, r * 0.29 * pulse, core, C.ink, 6);
  circle(cx, cy - r * 0.055, r * 0.075, C.ink);
  poly([[cx - r * 0.045, cy], [cx + r * 0.045, cy], [cx + r * 0.085, cy + r * 0.17], [cx - r * 0.085, cy + r * 0.17]], C.ink);
  }
}

/* ---------------- arctic fox companion (living presence) ---------------- */
function drawFox(x, y, s, excited) {
  const bounce = excited ? Math.abs(Math.sin(S.t * 6)) * 26 : Math.sin(S.t * 2) * 3;
  ctx.save();
  ctx.translate(x, y - bounce);
  ctx.scale(s, s);
  // tail, big and fluffy, curled around the side
  ctx.save();
  ctx.rotate(-0.5 + Math.sin(S.t * 2.6) * 0.14);
  ctx.beginPath();
  ctx.ellipse(118, 66, 96, 44, -0.55, 0, 6.2832);
  ctx.fillStyle = C.fur; ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = C.ink; ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(168, 30, 46, 30, -0.55, 0, 6.2832);
  ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.restore();
  // body
  ctx.beginPath();
  ctx.ellipse(0, 40, 92, 84, 0, 0, 6.2832);
  ctx.fillStyle = C.fur; ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = C.ink; ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(6, 66, 56, 56, 0, 0, 6.2832);
  ctx.fillStyle = '#ffffff'; ctx.fill();
  // front legs + paws
  for (const lx of [-38, 34]) {
    rr(lx - 17, 78, 34, 56, 15);
    ctx.fillStyle = C.furShade; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = C.ink; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(lx, 136, 26, 13, 0, 0, 6.2832);
    ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.stroke();
  }
  // crimson scarf with gold trim
  poly([[-58, -34], [62, -34], [52, 2], [-48, 2]], C.crimson, C.crimsonDark, 5);
  poly([[30, -6], [66, -6], [80, 74], [44, 84]], C.crimson, C.crimsonDark, 5);
  ctx.strokeStyle = C.gold; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(46, 76); ctx.lineTo(78, 66); ctx.stroke();
  // head
  ctx.beginPath();
  ctx.ellipse(0, -78, 76, 66, 0, 0, 6.2832);
  ctx.fillStyle = C.fur; ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = C.ink; ctx.stroke();
  // cheek fluff
  poly([[-72, -70], [-102, -34], [-64, -26]], C.fur, C.ink, 5);
  poly([[72, -70], [102, -34], [64, -26]], C.fur, C.ink, 5);
  // ears with dark tips
  poly([[-58, -122], [-70, -196], [-14, -140]], C.fur, C.ink, 6);
  poly([[58, -122], [70, -196], [14, -140]], C.fur, C.ink, 6);
  poly([[-56, -150], [-64, -190], [-30, -146]], C.ink);
  poly([[56, -150], [64, -190], [30, -146]], C.ink);
  poly([[-46, -132], [-52, -168], [-24, -134]], '#ffb3c8');
  poly([[46, -132], [52, -168], [24, -134]], '#ffb3c8');
  // muzzle
  ctx.beginPath();
  ctx.ellipse(0, -46, 40, 30, 0, 0, 6.2832);
  ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -58, 13, 9, 0, 0, 6.2832);
  ctx.fillStyle = C.ink; ctx.fill();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(-11, -44, 11, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(11, -44, 11, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  if (excited) {
    ctx.beginPath(); ctx.ellipse(0, -30, 12, 15, 0, 0, 6.2832);
    ctx.fillStyle = '#ff7d9c'; ctx.fill();
    ctx.lineWidth = 3.5; ctx.stroke();
  }
  // big amber eyes
  for (const ex of [-32, 32]) {
    ctx.beginPath(); ctx.ellipse(ex, -92, 15, 18, 0, 0, 6.2832);
    ctx.fillStyle = '#ff9a1a'; ctx.fill();
    ctx.lineWidth = 4.5; ctx.strokeStyle = C.ink; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(ex, -92, 7, 12, 0, 0, 6.2832);
    ctx.fillStyle = C.ink; ctx.fill();
    circle(ex - 4, -100, 4.5, '#ffffff');
  }
  // blush
  ctx.globalAlpha = 0.55;
  ctx.beginPath(); ctx.ellipse(-54, -62, 13, 8, 0, 0, 6.2832); ctx.fillStyle = '#ff9db8'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(54, -62, 13, 8, 0, 0, 6.2832); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.restore();
}

/* ---------------- first-person hand + giant crystal key ---------------- */
function drawHandKey(x, y, s, angle, glowAmt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle || 0);
  ctx.scale(s, s);
  const glow = ctx.createRadialGradient(-60, -150, 6, -60, -150, 190);
  glow.addColorStop(0, 'rgba(255,215,90,' + (0.55 + glowAmt * 0.45) + ')');
  glow.addColorStop(1, 'rgba(255,150,30,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-260, -350, 400, 400);
  // the giant crystal key, pointing up-left toward the door
  ctx.save();
  ctx.translate(-34, -46);
  ctx.rotate(-0.62);
  // shaft
  const kg = ctx.createLinearGradient(-16, 0, 16, 0);
  kg.addColorStop(0, '#e85d04'); kg.addColorStop(0.5, '#ffd94d'); kg.addColorStop(1, '#ff8a1a');
  ctx.fillStyle = kg;
  rr(-15, -238, 30, 238, 13); ctx.fill();
  ctx.lineWidth = 5; ctx.strokeStyle = C.ink; ctx.stroke();
  // teeth
  ctx.fillStyle = '#ffb02e';
  rr(12, -108, 40, 24, 6); ctx.fill(); ctx.stroke();
  rr(12, -66, 30, 22, 6); ctx.fill(); ctx.stroke();
  // crystal bow (handle) — a blazing gem ring
  circle(0, 34, 56, null, C.ink, 22);
  circle(0, 34, 56, null, '#ffb02e', 14);
  poly([[0, -6], [34, 34], [0, 74], [-34, 34]], '#19d3ff', C.ink, 5);
  poly([[0, 8], [18, 34], [0, 60], [-18, 34]], '#bdf3ff');
  // tip crystal
  poly([[0, -318], [26, -238], [-26, -238]], '#2effa8', C.ink, 5);
  poly([[0, -318], [12, -238], [-4, -238]], '#c8ffe6');
  ctx.restore();
  // sleeve (crimson parka) coming from bottom-right
  poly([[60, 190], [230, 60], [300, 260], [120, 300]], C.crimson, C.crimsonDark, 6);
  poly([[96, 168], [216, 84], [252, 170], [140, 238]], '#e8324f');
  // fur cuff
  ctx.beginPath(); ctx.ellipse(58, 128, 74, 48, 0.7, 0, 6.2832);
  ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = C.ink; ctx.stroke();
  // mitten hand gripping the key bow
  ctx.beginPath(); ctx.ellipse(-6, 62, 62, 56, 0.4, 0, 6.2832);
  ctx.fillStyle = '#ff8a3d'; ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = C.ink; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-58, 26, 30, 20, -0.7, 0, 6.2832);
  ctx.fillStyle = '#ffa25e'; ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(10,30,60,0.45)'; ctx.lineWidth = 4;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.arc(-16 + i * 22, 44, 17, 0.3, 2.4); ctx.stroke();
  }
  ctx.restore();
}

/* ---------------- mechanism 1: aurora crystals ---------------- */
const CRYSTAL_POS = [
  { x: 322, y: 536 }, { x: 512, y: 570 }, { x: 768, y: 570 }, { x: 944, y: 536 },
];
function drawCrystal(i, x, y, s, lit, flash) {
  const cr = CRYSTALS[i];
  const bob = Math.sin(S.t * 2 + i * 1.6) * 6;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(s, s);
  if (lit || flash) {
    const glow = ctx.createRadialGradient(0, -70, 6, 0, -70, 150);
    glow.addColorStop(0, cr.glow);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = flash ? 0.95 : 0.65;
    ctx.fillStyle = glow;
    ctx.fillRect(-155, -225, 310, 310);
    ctx.globalAlpha = 1;
  }
  // ice pedestal
  poly([[-58, 88], [58, 88], [38, 6], [-38, 6]], '#7fd0f2', C.ink, 5);
  poly([[-58, 88], [0, 88], [0, 6], [-38, 6]], '#a8e4f7');
  ctx.fillStyle = C.amber;
  ctx.fillRect(-46, -4, 92, 14);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 4;
  ctx.strokeRect(-46, -4, 92, 14);
  // the crystal shard
  const body = lit || flash ? cr.glow : cr.color;
  poly([[0, -168], [40, -78], [26, -8], [-26, -8], [-40, -78]], body, C.ink, 6);
  poly([[0, -168], [16, -78], [6, -8], [-14, -8], [-16, -78]], lit || flash ? '#ffffff' : cr.glow);
  ctx.globalAlpha = lit || flash ? 0.95 : 0.75;
  poly([[0, -168], [40, -78], [10, -70]], '#ffffff');
  ctx.globalAlpha = 1;
  text(cr.rune, 0, -64, 40, '#ffffff', 'center', C.ink, 6);
  // name plate
  rr(-62, 96, 124, 34, 9);
  ctx.fillStyle = C.ink; ctx.fill();
  ctx.strokeStyle = C.gold; ctx.lineWidth = 3; ctx.stroke();
  text(cr.name, 0, 114, 21, lit ? cr.glow : '#ffffff');
  ctx.restore();
}

/* ---------------- mechanism 2: aurora rings ---------------- */
function drawRings(cx, cy, R, interactive) {
  const cols = [C.auroraA, C.auroraB, C.auroraC];
  // backing disc
  circle(cx, cy, R + 34, '#c9f0fc', C.ink, 7);
  circle(cx, cy, R + 14, '#5fb9e6', C.ink, 5);
  for (let ring = 0; ring < 3; ring++) {
    const rr2 = R - ring * (R * 0.30);
    const rot = (S.rings[ring] + S.ringSpin[ring]) * (Math.PI / 4);
    const aligned = S.rings[ring] % 8 === 0;
    ctx.beginPath();
    ctx.arc(cx, cy, rr2, 0, 6.2832);
    ctx.strokeStyle = aligned ? cols[ring] : '#4aa8dc';
    ctx.lineWidth = R * 0.24;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, rr2, 0, 6.2832);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 4;
    ctx.stroke();
    for (let k = 0; k < 8; k++) {
      const a = rot + k * Math.PI / 4 - Math.PI / 2;
      const gx = cx + Math.cos(a) * rr2, gy = cy + Math.sin(a) * rr2;
      const isSun = k === 0;
      circle(gx, gy, R * 0.105, isSun ? C.gold : '#eaf9ff', C.ink, 4);
      text(RING_RUNES[k], gx, gy + 2, R * 0.13, isSun ? '#b35400' : C.deep);
    }
  }
  // home marker at top: every sun must reach it
  poly([[cx - 26, cy - R - 62], [cx + 26, cy - R - 62], [cx, cy - R - 18]], C.crimson, C.crimsonDark, 5);
  text('☀', cx, cy - R - 86, 40, C.gold, 'center', C.ink, 6);
  // centre core
  const allHome = S.rings.every(v => v % 8 === 0);
  const core = ctx.createRadialGradient(cx, cy, 4, cx, cy, R * 0.24);
  core.addColorStop(0, '#fffbe8');
  core.addColorStop(0.6, allHome ? '#2effa8' : '#ffd94d');
  core.addColorStop(1, allHome ? '#0aa85e' : '#ff8a1a');
  circle(cx, cy, R * 0.23, core, C.ink, 6);
  text(allHome ? 'OPEN' : '☀', cx, cy + 2, allHome ? R * 0.13 : R * 0.2, '#ffffff', 'center', C.ink, 5);
  if (interactive) {
    text('Click a ring to turn it — bring every ☀ home', cx, cy + R + 62, 30, '#ffffff', 'center', C.ink, 7);
  }
}

/* ---------------- HUD + overlays ---------------- */
function fmtTime(sec) {
  sec = Math.max(0, Math.ceil(sec));
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
}
function drawHUD() {
  // top bar
  rr(18, 14, W - 36, 66, 16);
  ctx.fillStyle = 'rgba(23,90,150,0.92)'; ctx.fill();
  ctx.strokeStyle = C.gold; ctx.lineWidth = 3.5; ctx.stroke();
  text('AURORA VAULT', 44, 48, 32, C.gold, 'left');
  const urgent = S.timeLeft < 45;
  text('⏱ ' + fmtTime(S.timeLeft), 640, 48, 40, urgent ? '#ff5a5a' : '#ffffff', 'center', C.ink, 6);
  text('SCORE ' + S.score, 1010, 48, 30, '#bdf3ff', 'right');
  // three lock pips
  for (let i = 0; i < 3; i++) {
    const x = 1086 + i * 52;
    circle(x, 47, 20, S.stage > i ? [C.auroraA, C.auroraB, C.amber][i] : '#274a73', C.gold, 3.5);
    text(S.stage > i ? '✓' : '🔒', x, 48, S.stage > i ? 24 : 17, '#ffffff');
  }
  // stage banner
  const stageNames = [
    'LOCK 1 · WAKE THE CRYSTALS',
    'LOCK 2 · TURN THE AURORA RINGS',
    'LOCK 3 · CHARGE THE DAWN!',
  ];
  if (S.mode === 'play' && S.stage < 3) {
    rr(340, 92, 600, 48, 14);
    ctx.fillStyle = C.crimson; ctx.fill();
    ctx.strokeStyle = C.gold; ctx.lineWidth = 3.5; ctx.stroke();
    text(stageNames[S.stage], 640, 117, 27, '#ffffff');
  }
  if (S.messageT > 0 && S.message) {
    ctx.globalAlpha = Math.min(1, S.messageT);
    text(S.message, 640, 676, 30, '#ffffff', 'center', C.ink, 8);
    ctx.globalAlpha = 1;
  }
  text('[P]ause  [M]ute  [R]estart', 640, 704, 19, 'rgba(255,255,255,0.92)', 'center', 'rgba(10,30,60,0.85)', 4);
  if (S.paused) {
    ctx.fillStyle = 'rgba(8,24,52,0.72)';
    ctx.fillRect(0, 0, W, H);
    text('❄ PAUSED ❄', 640, 320, 84, '#ffffff', 'center', C.ink, 12);
    text('Press P to keep escaping', 640, 404, 34, C.gold, 'center', C.ink, 7);
  }
}

function drawSnowAndBursts(dt) {
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (const fl of S.snow) {
    const x = fl.x + Math.sin(S.t * 0.9 + fl.ph) * 22;
    circle(x, fl.y, fl.r, 'rgba(255,255,255,0.9)');
    if (dt > 0) {
      fl.y += fl.s * dt;
      if (fl.y > H + 6) { fl.y = -6; fl.x = rng() * W; }
    }
  }
  for (let i = S.bursts.length - 1; i >= 0; i--) {
    const b = S.bursts[i];
    circle(b.x, b.y, b.r, b.color);
    if (dt > 0) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 320 * dt; b.life -= dt;
      if (b.life <= 0) S.bursts.splice(i, 1);
    }
  }
  // soft vignette for cinema depth
  const vg = ctx.createRadialGradient(640, 360, 420, 640, 360, 860);
  vg.addColorStop(0, 'rgba(6,20,48,0)');
  vg.addColorStop(1, 'rgba(6,20,48,0.12)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
}

/* ---------------- scenes ---------------- */
function drawCover() {
  drawHall(false);
  drawVaultDoor(640, 372, 196, 0, 1);
  drawFox(212, 548, 1.06, false);
  drawHandKey(1058, 596, 1.02, 0, 0.4);
  // title block, huge and clean
  text('AURORA', 640, 92, 118, '#ffffff', 'center', C.ink, 16);
  text('VAULT', 640, 196, 118, C.gold, 'center', C.ink, 16);
  rr(392, 248, 496, 52, 26);
  ctx.fillStyle = C.crimson; ctx.fill();
  ctx.strokeStyle = C.gold; ctx.lineWidth = 4; ctx.stroke();
  text('ESCAPE THE ICE PALACE', 640, 275, 33, '#ffffff');
  // play button
  const pulse = 1 + 0.03 * Math.sin(S.t * 4);
  ctx.save();
  ctx.translate(640, 648);
  ctx.scale(pulse, pulse);
  rr(-190, -40, 380, 80, 40);
  ctx.fillStyle = '#12b76a'; ctx.fill();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 6; ctx.stroke();
  rr(-190, -40, 380, 38, 19);
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill();
  text('▶  START ESCAPING', 0, 3, 38, '#ffffff', 'center', 'rgba(6,60,36,0.9)', 6);
  ctx.restore();
  text('3 locks · 4 crystals · 1 dawn — click or press SPACE', 640, 706, 22, '#ffffff', 'center', C.ink, 5);
}

function drawPlay() {
  drawHall(false);
  const open01 = S.stage >= 3 ? 1 : S.stage === 2 ? S.charge * 0.35 : 0;
  drawVaultDoor(640, 330, 178, open01, S.stage);
  drawFox(196, 566, 0.92, false);
  if (S.stage === 0) {
    // clue: the sky's order, as glowing rune chips above the door
    rr(398, 150, 484, 62, 16);
    ctx.fillStyle = 'rgba(10,30,60,0.9)'; ctx.fill();
    ctx.strokeStyle = C.gold; ctx.lineWidth = 3.5; ctx.stroke();
    text('SKY ORDER:', 556, 182, 21, C.gold, 'right');
    S.order.forEach((ci, k) => {
      const x = 596 + k * 62;
      circle(x, 181, 25, S.orderPos > k ? CRYSTALS[ci].glow : CRYSTALS[ci].color, '#ffffff', 3.5);
      text(CRYSTALS[ci].rune, x, 183, 26, '#ffffff', 'center', C.ink, 5);
      if (k < 3) text('›', x + 31, 181, 26, C.gold);
    });
    CRYSTAL_POS.forEach((p, i) => drawCrystal(i, p.x, p.y, 0.88, S.lit[i], S.flash === i && S.flashT > 0));
  } else if (S.stage === 1) {
    drawRings(640, 392, 168, true);
  } else if (S.stage === 2) {
    // charge meter
    rr(390, 556, 500, 52, 26);
    ctx.fillStyle = 'rgba(10,30,60,0.9)'; ctx.fill();
    ctx.strokeStyle = C.gold; ctx.lineWidth = 4; ctx.stroke();
    if (S.charge > 0.01) {
      rr(398, 564, 484 * S.charge, 36, 18);
      const cg = ctx.createLinearGradient(398, 0, 882, 0);
      cg.addColorStop(0, '#ff7a1a'); cg.addColorStop(0.6, '#ffb02e'); cg.addColorStop(1, '#fff3c4');
      ctx.fillStyle = cg; ctx.fill();
    }
    text('DAWN ' + Math.round(S.charge * 100) + '%', 640, 583, 30, '#ffffff', 'center', C.ink, 6);
    text('HOLD mouse / SPACE on the key!', 640, 634, 29, '#ffffff', 'center', C.ink, 8);
  }
  const keyGlow = S.stage === 2 ? S.charge : 0.35;
  const keyShake = S.stage === 2 && S.holding ? Math.sin(S.t * 40) * 0.02 : 0;
  drawHandKey(1096, 632, 0.88, keyShake, keyGlow);
  drawHUD();
}

function drawMechShot() {
  drawHall(false);
  drawVaultDoor(640, 300, 150, 0, 2);
  drawFox(190, 570, 0.9, false);
  drawHandKey(1072, 610, 0.9, 0, 0.5);
  // the ring mechanism, huge in the foreground
  drawRings(640, 408, 196, false);
  rr(352, 92, 576, 54, 16);
  ctx.fillStyle = C.crimson; ctx.fill();
  ctx.strokeStyle = C.gold; ctx.lineWidth = 4; ctx.stroke();
  text('LOCK 2 · TURN THE AURORA RINGS', 640, 120, 30, '#ffffff');
  text('Bring every ☀ rune home to open the vault', 640, 672, 34, '#ffffff', 'center', C.ink, 8);
}

function drawVictory() {
  drawHall(true);
  drawVaultDoor(640, 356, 212, 1, 3);
  drawFox(216, 540, 1.12, true);
  drawHandKey(1058, 596, 1.0, -0.08, 1);
  text('YOU ESCAPED!', 640, 96, 104, '#ffffff', 'center', C.ink, 15);
  rr(430, 152, 420, 50, 25);
  ctx.fillStyle = C.crimson; ctx.fill();
  ctx.strokeStyle = C.gold; ctx.lineWidth = 4; ctx.stroke();
  text('☀ THE DAWN IS YOURS ☀', 640, 178, 30, '#ffffff');
  // stats panel
  rr(440, 576, 400, 104, 18);
  ctx.fillStyle = 'rgba(10,30,60,0.92)'; ctx.fill();
  ctx.strokeStyle = C.gold; ctx.lineWidth = 4; ctx.stroke();
  text('TIME LEFT  ' + fmtTime(S.finalTime), 640, 606, 30, '#bdf3ff');
  text('SCORE  ' + S.finalScore, 640, 648, 36, C.gold);
  text('Press R to escape again', 640, 706, 22, '#ffffff', 'center', C.ink, 5);
}

function drawLose() {
  drawHall(false);
  ctx.fillStyle = 'rgba(8,24,64,0.45)';
  ctx.fillRect(0, 0, W, H);
  drawVaultDoor(640, 356, 190, 0, S.stage);
  drawFox(216, 556, 1.0, false);
  text('FROZEN IN!', 640, 104, 100, '#bdf3ff', 'center', C.ink, 15);
  text('The palace keeps its secret… this time.', 640, 182, 34, '#ffffff', 'center', C.ink, 7);
  rr(450, 600, 380, 76, 38);
  ctx.fillStyle = '#12b76a'; ctx.fill();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 6; ctx.stroke();
  text('↻  TRY AGAIN', 640, 640, 36, '#ffffff', 'center', 'rgba(6,60,36,0.9)', 6);
}

/* ---------------- game logic ---------------- */
function winGame() {
  S.stage = 3;
  S.mode = 'win';
  S.finalTime = S.timeLeft;
  S.score += 500 + Math.round(S.timeLeft) * 5;
  S.finalScore = S.score;
  sfx.win();
  for (let i = 0; i < 5; i++) {
    burst(300 + i * 170, 220 + (i % 2) * 120, [C.auroraA, C.gold, C.auroraB, C.crimson, C.auroraC][i], 40);
  }
}
function loseGame() {
  S.mode = 'lose';
  sfx.lose();
}

function tapCrystal(i) {
  if (S.stage !== 0) return;
  S.flash = i; S.flashT = 0.45;
  if (S.order[S.orderPos] === i) {
    S.lit[i] = true;
    S.orderPos++;
    S.score += 100;
    sfx.crystal(i);
    burst(CRYSTAL_POS[i].x, CRYSTAL_POS[i].y - 90, CRYSTALS[i].glow, 30);
    if (S.orderPos >= S.order.length) {
      S.stage = 1;
      S.score += 250;
      sfx.lock();
      say('Lock 1 open! Now turn the aurora rings.', 4);
      burst(640, 330, C.auroraA, 60);
    } else {
      say(CRYSTALS[i].name + ' crystal awake! ' + (S.order.length - S.orderPos) + ' to go.', 2.2);
    }
  } else {
    S.score = Math.max(0, S.score - 50);
    S.timeLeft = Math.max(0, S.timeLeft - 5);
    S.shake = 0.35;
    sfx.wrong();
    say('Wrong crystal! The ice bites back (−5s).', 2.6);
  }
}

function tapRing(ring) {
  if (S.stage !== 1) return;
  S.rings[ring] = (S.rings[ring] + 1) % 8;
  S.ringSpin[ring] = -1;
  S.score += 10;
  sfx.ring();
  if (S.rings.every(v => v % 8 === 0)) {
    S.stage = 2;
    S.score += 300;
    sfx.lock();
    say('Lock 2 open! Hold the key — charge the dawn!', 4.5);
    burst(640, 392, C.auroraB, 70);
  } else if (S.rings[ring] % 8 === 0) {
    say('That ring is home! ☀', 1.8);
    burst(640, 392 - (168 - ring * 50), C.gold, 24);
  }
}

function update(dt) {
  S.t += dt;
  if (S.messageT > 0) S.messageT -= dt;
  if (S.flashT > 0) S.flashT -= dt;
  if (S.shake > 0) S.shake -= dt;
  for (let i = 0; i < 3; i++) {
    if (S.ringSpin[i] < 0) S.ringSpin[i] = Math.min(0, S.ringSpin[i] + dt * 3.2);
  }
  if (S.mode !== 'play' || S.paused) return;
  S.timeLeft -= dt;
  if (S.timeLeft <= 0) { S.timeLeft = 0; loseGame(); return; }
  if (S.stage === 2) {
    if (S.holding) {
      S.charge = Math.min(1, S.charge + dt * 0.30);
      if (Math.random() < 0.35) sfx.charge(S.charge);
      if (Math.random() < 0.5) burst(640 + (rng() - 0.5) * 120, 330 + (rng() - 0.5) * 120, C.gold, 3);
      if (S.charge >= 1) winGame();
    } else {
      S.charge = Math.max(0, S.charge - dt * 0.05);
    }
  }
}

function render(dt) {
  ctx.save();
  if (S.shake > 0) {
    ctx.translate((rng() - 0.5) * 14 * S.shake, (rng() - 0.5) * 10 * S.shake);
  }
  if (SHOT === 'mech') drawMechShot();
  else if (S.mode === 'cover') drawCover();
  else if (S.mode === 'play') drawPlay();
  else if (S.mode === 'win') drawVictory();
  else drawLose();
  ctx.restore();
  drawSnowAndBursts(dt);
}

/* ---------------- input ---------------- */
function canvasPos(ev) {
  const r = canvas.getBoundingClientRect();
  const cx = (ev.touches ? ev.touches[0].clientX : ev.clientX);
  const cy = (ev.touches ? ev.touches[0].clientY : ev.clientY);
  return { x: (cx - r.left) * W / r.width, y: (cy - r.top) * H / r.height };
}
function press(x, y) {
  audio();
  if (S.mode === 'cover') { resetGame(); return; }
  if (S.mode === 'lose') { resetGame(); return; }
  if (S.mode === 'win') return;
  if (S.paused) return;
  if (S.stage === 0) {
    for (let i = 0; i < 4; i++) {
      const p = CRYSTAL_POS[i];
      if (Math.hypot(x - p.x, y - (p.y - 60)) < 105) { tapCrystal(i); return; }
    }
  } else if (S.stage === 1) {
    const d = Math.hypot(x - 640, y - 392);
    if (d < 70) tapRing(2);
    else if (d < 132) tapRing(1);
    else if (d < 196) tapRing(0);
  } else if (S.stage === 2) {
    S.holding = true;
  }
}
canvas.addEventListener('mousedown', ev => { const p = canvasPos(ev); press(p.x, p.y); });
canvas.addEventListener('touchstart', ev => { ev.preventDefault(); const p = canvasPos(ev); press(p.x, p.y); }, { passive: false });
window.addEventListener('mouseup', () => { S.holding = false; });
window.addEventListener('touchend', () => { S.holding = false; });
window.addEventListener('keydown', ev => {
  const k = ev.key.toLowerCase();
  if (k === 'p') { if (S.mode === 'play') S.paused = !S.paused; return; }
  if (k === 'm') { S.muted = !S.muted; say(S.muted ? 'Muted' : 'Sound on', 1.4); return; }
  if (k === 'r') { resetGame(); return; }
  if (k === ' ' || k === 'enter') {
    ev.preventDefault();
    if (S.mode === 'cover' || S.mode === 'lose') { audio(); resetGame(); }
    else if (S.mode === 'play' && S.stage === 2 && !S.paused) S.holding = true;
    return;
  }
  if (S.mode !== 'play' || S.paused) return;
  if (S.stage === 0 && ['1', '2', '3', '4'].includes(k)) tapCrystal(parseInt(k, 10) - 1);
  if (S.stage === 1 && ['1', '2', '3'].includes(k)) tapRing(parseInt(k, 10) - 1);
});
window.addEventListener('keyup', ev => {
  if (ev.key === ' ') S.holding = false;
});

/* ---------------- deterministic screenshot states ---------------- */
if (SHOT === 'cover') {
  S.mode = 'cover'; S.t = 1.25;
} else if (SHOT === 'play') {
  resetGame();
  S.t = 2.4; S.timeLeft = 187; S.score = 200;
  S.lit = [false, true, false, false]; S.orderPos = 1;
  S.flash = 1; S.flashT = 0.4; S.message = ''; S.messageT = 0;
} else if (SHOT === 'mech') {
  resetGame();
  S.t = 2.4; S.stage = 1; S.rings = [0, 3, 6]; S.message = ''; S.messageT = 0;
} else if (SHOT === 'victory') {
  S.mode = 'win'; S.stage = 3; S.t = 3.1;
  S.finalTime = 96; S.finalScore = 2480; S.score = 2480;
  for (let i = 0; i < 5; i++) {
    burst(300 + i * 170, 230 + (i % 2) * 130, [C.auroraA, C.gold, C.auroraB, C.crimson, C.auroraC][i], 34);
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!SHOT) update(dt);
  else S.t += 0; // frozen clock: screenshots must be reproducible
  render(SHOT ? 0 : dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
