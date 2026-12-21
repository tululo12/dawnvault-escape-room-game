'use strict';
/* DAWN VAULT — a bright escape-room game.
   Crack the combination wheel, bend the laser onto the crystal,
   pull the colour levers in clue order, and walk out into sunrise.
   Pure canvas, no assets. Deterministic ?shot= scenes for judging. */

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1280, H = 720;

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';
const SEED = parseInt(params.get('seed') || '7', 10) || 7;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(SEED);

/* Palette: cream walls, saturated teal / crimson / gold, navy outlines.
   Bright by design so every mechanism reads at thumbnail scale. */
const INK = '#2b3a5e';
const CREAM = '#fffbeb', PEACH = '#fffaf0', SAND = '#ffedb8';
const TEAL = '#45e6d2', TEAL_LT = '#6ff0de';
const CRIM = '#ff6b7a', CORAL = '#ff9e6b';
const GOLD = '#ffd23c', GOLD_LT = '#ffecb3', GOLD_DK = '#f5a623';
const SKY = '#d6f4ff', SKIN = '#ffd3a8', WHITE = '#ffffff';
const LEVER_COLS = ['#ff6b7a', '#ffd23c', '#45e6d2', '#b79bff'];
const LEVER_NAMES = ['RED', 'GOLD', 'TEAL', 'VIOLET'];

const S = {
  view: 'cover',          // cover | room | close | victory | lose
  stage: 0,               // 0 wheel, 1 mirror, 2 levers, 3 escaped
  timeLeft: 180,
  score: 0,
  mistakes: 0,
  paused: false,
  muted: false,
  t: 0,
  heroX: 640,
  msg: '',
  msgT: 0,
  shake: 0,
  doorOpen: 0,            // 0 shut .. 1 wide open
  confetti: [],
};

/* Stage 1: three-digit combination, clue carved above the wheel. */
const combo = [0, 0, 0].map(() => Math.floor(rng() * 10));
let dial = 0, dialPos = 0;
const dialLocked = [null, null, null];

/* Stage 2: mirror angle steps -3..3, one step bends the beam home. */
const mirrorTarget = Math.floor(rng() * 5) - 2 || 2;
let mirrorAngle = mirrorTarget > 0 ? mirrorTarget - 3 : mirrorTarget + 3;
let laserCharge = 0;

/* Stage 3: lever order clue, four pulls. */
const leverOrder = [0, 1, 2, 3].sort(() => rng() - 0.5);
let leverPos = 0;
const leverPulled = [0, 0, 0, 0]; // pull animation timers

/* Tiny WebAudio synth: clicks, chimes, fanfare. No audio files. */
let AC = null;
function beep(freq, dur, type, gain, when) {
  if (S.muted) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = AC.currentTime + (when || 0);
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(gain || 0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(AC.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  } catch (e) { /* audio is decoration, never fatal */ }
}
const sClick = () => beep(660, 0.07, 'square', 0.05);
const sGood = () => { beep(880, 0.14, 'sine', 0.12); beep(1318, 0.2, 'sine', 0.12, 0.09); };
const sBad = () => beep(160, 0.22, 'sawtooth', 0.08);
const sFanfare = () => [523, 659, 784, 1046].forEach((f, i) => beep(f, 0.32, 'triangle', 0.14, i * 0.13));

/* ---------- drawing helpers ---------- */
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function circ(x, y, r, fill, lw) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke(); }
}
function box(x, y, w, h, r, fill, lw) {
  rr(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke(); }
}
function line(x1, y1, x2, y2, col, lw) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.stroke();
}
function text(str, x, y, size, fill, align, strokeW) {
  ctx.font = '900 ' + size + 'px "Arial Black", Arial, sans-serif';
  ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
  if (strokeW) {
    ctx.lineWidth = strokeW; ctx.strokeStyle = INK;
    ctx.lineJoin = 'round'; ctx.strokeText(str, x, y);
  }
  ctx.fillStyle = fill; ctx.fillText(str, x, y);
}
function star(x, y, r, fill) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rad = i % 2 ? r * 0.45 : r;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
}

/* Sun rays fanning from a point: the dawn waiting outside. */
function rays(cx, cy, r, n, col, alpha) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + S.t * 0.05;
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, a, a + Math.PI / n);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

/* The room: cream vault walls, teal pillars, sand floor, banners. */
function drawRoom() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, CREAM); g.addColorStop(0.72, PEACH); g.addColorStop(1, SAND);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  /* wall bricks, faint and warm */
  ctx.strokeStyle = 'rgba(224,138,0,0.25)'; ctx.lineWidth = 3;
  for (let y = 60; y < 540; y += 60) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  for (let x = 80; x < W; x += 160) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 540); ctx.stroke(); }
  /* floor */
  ctx.fillStyle = SAND; ctx.fillRect(0, 540, W, 180);
  line(0, 540, W, 540, INK, 6);
  ctx.strokeStyle = 'rgba(34,48,77,0.18)'; ctx.lineWidth = 4;
  for (let x = -200; x < W + 200; x += 170) {
    ctx.beginPath(); ctx.moveTo(x, 720); ctx.lineTo(x + 90, 540); ctx.stroke();
  }
  /* teal pillars with gold capitals */
  [36, W - 116].forEach((x) => {
    box(x, 70, 80, 470, 14, TEAL_LT, 7);
    box(x - 8, 44, 96, 44, 10, GOLD, 7);
    box(x - 8, 500, 96, 44, 10, GOLD, 7);
    circ(x + 40, 250, 17, GOLD_LT, 5);
    star(x + 40, 250, 12, CRIM);
  });
  /* crimson banners with gold suns */
  [190, W - 290].forEach((x) => {
    box(x, 0, 100, 190, 8, GOLD_LT, 6);
    ctx.beginPath();
    ctx.moveTo(x, 190); ctx.lineTo(x + 50, 140); ctx.lineTo(x + 100, 190);
    ctx.closePath(); ctx.fillStyle = PEACH; ctx.fill();
    circ(x + 50, 78, 34, GOLD_LT, 6);
    star(x + 50, 78, 24, GOLD);
  });
}

/* The giant golden vault door. open01 slides it up into the wall. */
function drawDoor(cx, baseY, w, h, open01) {
  const x = cx - w / 2, y = baseY - h;
  /* arch frame */
  box(x - 26, y - 26, w + 52, h + 26, 60, TEAL_LT, 8);
  /* sunrise behind the opening */
  const sg = ctx.createLinearGradient(0, y, 0, baseY);
  sg.addColorStop(0, SKY); sg.addColorStop(0.55, '#fff3b0'); sg.addColorStop(1, GOLD_LT);
  rr(x, y, w, h, 46); ctx.fillStyle = sg; ctx.fill();
  ctx.save(); rr(x, y, w, h, 46); ctx.clip();
  rays(cx, baseY - h * 0.34, w * 0.95, 12, '#ffffff', 0.35);
  circ(cx, baseY - h * 0.34, w * 0.21, '#fff7ae', 6);
  /* rolling hills outside */
  ctx.beginPath(); ctx.ellipse(cx - w * 0.3, baseY + 30, w * 0.55, h * 0.24, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#a7e85c'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + w * 0.34, baseY + 44, w * 0.55, h * 0.26, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#6fd94f'; ctx.fill();
  /* the door slab itself, rising */
  const dy = y - open01 * (h + 40);
  const dg = ctx.createLinearGradient(x, dy, x + w, dy);
  dg.addColorStop(0, '#fff0b8'); dg.addColorStop(0.5, GOLD_LT); dg.addColorStop(1, GOLD);
  rr(x, dy, w, h, 46); ctx.fillStyle = dg; ctx.fill();
  ctx.lineWidth = 9; ctx.strokeStyle = INK; ctx.stroke();
  /* rivets + inner ring + keyhole */
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    circ(cx + Math.cos(a) * w * 0.40, dy + h * 0.46 + Math.sin(a) * h * 0.38, 13, GOLD_LT, 5);
  }
  circ(cx, dy + h * 0.46, w * 0.30, null, 10);
  circ(cx, dy + h * 0.46, w * 0.24, GOLD_LT, 7);
  circ(cx, dy + h * 0.42, w * 0.055, INK, 0);
  box(cx - w * 0.035, dy + h * 0.42, w * 0.07, h * 0.13, 12, INK, 0);
  ctx.restore();
  rr(x, y, w, h, 46); ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.stroke();
}

/* Hero: big teal coat, flowing crimson scarf, poses key|point|cheer. */
function drawHero(x, y, s, pose) {
  const bob = Math.sin(S.t * 3) * 4 * s;
  ctx.save(); ctx.translate(x, y + bob); ctx.scale(s, s);
  /* scarf tail streaming behind */
  ctx.beginPath();
  ctx.moveTo(-6, -168);
  ctx.quadraticCurveTo(-96, -150 + Math.sin(S.t * 5) * 10, -128, -96);
  ctx.quadraticCurveTo(-70, -104, -16, -128);
  ctx.closePath(); ctx.fillStyle = CRIM; ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
  /* legs + boots */
  box(-34, -64, 26, 58, 10, CORAL, 6);
  box(10, -64, 26, 58, 10, CORAL, 6);
  box(-42, -14, 40, 16, 7, INK, 0);
  box(4, -14, 40, 16, 7, INK, 0);
  /* coat body */
  ctx.beginPath();
  ctx.moveTo(-52, -172); ctx.lineTo(52, -172);
  ctx.lineTo(64, -52); ctx.lineTo(-64, -52);
  ctx.closePath(); ctx.fillStyle = TEAL; ctx.fill();
  ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.stroke();
  box(-64, -84, 128, 20, 8, GOLD, 5);            /* belt */
  circ(0, -74, 13, GOLD_LT, 5);                  /* buckle */
  line(0, -172, 0, -84, INK, 5);
  circ(-16, -140, 6, GOLD_LT, 3); circ(16, -140, 6, GOLD_LT, 3);
  /* arms by pose */
  ctx.lineCap = 'round';
  if (pose === 'cheer') {
    line(-46, -158, -96, -238, TEAL, 30); line(46, -158, 96, -238, TEAL, 30);
    circ(-100, -246, 17, SKIN, 6); circ(100, -246, 17, SKIN, 6);
  } else if (pose === 'point') {
    line(-46, -158, -84, -96, TEAL, 30); circ(-88, -90, 16, SKIN, 6);
    line(46, -158, 116, -196, TEAL, 30); circ(122, -198, 16, SKIN, 6);
  } else { /* key: both hands up holding the giant key */
    line(-46, -158, -30, -226, TEAL, 30); line(46, -158, 34, -226, TEAL, 30);
    circ(-30, -232, 16, SKIN, 6); circ(34, -232, 16, SKIN, 6);
  }
  /* head */
  circ(0, -214, 46, SKIN, 7);
  ctx.beginPath(); ctx.arc(0, -226, 47, Math.PI * 1.02, Math.PI * 1.98);
  ctx.lineTo(47, -226); ctx.closePath();
  ctx.fillStyle = INK; ctx.fill();               /* hair cap */
  circ(-17, -212, 6, INK, 0); circ(17, -212, 6, INK, 0);
  ctx.beginPath(); ctx.arc(0, -196, 17, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
  circ(-32, -196, 9, CORAL, 0); circ(32, -196, 9, CORAL, 0);
  /* scarf wrap */
  box(-40, -178, 80, 24, 12, CRIM, 6);
  ctx.restore();
}

/* The giant golden key, held overhead or floating as a prize. */
function drawKey(x, y, s, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0); ctx.scale(s, s);
  circ(-58, 0, 34, null, 17);
  ctx.strokeStyle = GOLD_DK; ctx.lineWidth = 17;
  ctx.beginPath(); ctx.arc(-58, 0, 34, 0, Math.PI * 2); ctx.stroke();
  line(-26, 0, 86, 0, GOLD, 20);
  line(58, 0, 58, 34, GOLD, 17);
  line(86, 0, 86, 44, GOLD, 17);
  ctx.restore();
}

/* ---------- the three mechanisms ---------- */
/* 1) Combination wheel: giant gold dial, clue digits carved above. */
function drawWheel(cx, cy, r, active) {
  box(cx - r - 34, cy - r - 118, (r + 34) * 2, 74, 18, active ? GOLD_LT : WHITE, 7);
  text('1  COMBINATION', cx, cy - r - 96, 30, INK, 'center', 0);
  combo.forEach((d, i) => {
    const bx = cx + (i - 1) * 64;
    const done = dialLocked[i] !== null;
    box(bx - 26, cy - r - 78, 52, 40, 10, done ? '#57cc5e' : CREAM, 5);
    text(String(d), bx, cy - r - 57, 32, done ? WHITE : INK);
  });
  /* pedestal */
  box(cx - 26, cy + r - 6, 52, 96, 10, TEAL, 6);
  /* dial body */
  circ(cx, cy, r, GOLD_LT, 9);
  circ(cx, cy, r * 0.78, GOLD, 7);
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i - dial) * Math.PI / 5;
    const nx = cx + Math.cos(a) * r * 0.62, ny = cy + Math.sin(a) * r * 0.62;
    if (i === dial) circ(nx, ny, r * 0.21, CRIM, 6);
    text(String(i), nx, ny, r * 0.30, i === dial ? WHITE : INK);
  }
  /* pointer at top */
  ctx.beginPath();
  ctx.moveTo(cx - 20, cy - r - 6); ctx.lineTo(cx + 20, cy - r - 6); ctx.lineTo(cx, cy - r + 30);
  ctx.closePath(); ctx.fillStyle = CRIM; ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
  circ(cx, cy, r * 0.30, TEAL, 7);
  text(dialPos >= 3 ? '✓' : String(dial), cx, cy, r * 0.36, WHITE);
}

/* 2) Laser + mirror + crystal: beam bends home at the right angle. */
function drawMirror(cx, cy, s, active) {
  box(cx - 190 * s, cy - 250 * s, 380 * s, 62 * s, 16, active ? GOLD_LT : WHITE, 7);
  text('2  LASER MIRROR', cx, cy - 218 * s, 30 * s, INK);
  const emitX = cx - 210 * s, emitY = cy - 120 * s;
  const mirX = cx, mirY = cy + 40 * s;
  const cryX = cx + 205 * s, cryY = cy - 130 * s;
  /* emitter cannon */
  box(emitX - 44 * s, emitY - 34 * s, 76 * s, 68 * s, 14, CRIM, 7);
  circ(emitX + 34 * s, emitY, 17 * s, GOLD_LT, 6);
  box(emitX - 16 * s, emitY + 34 * s, 32 * s, 150 * s, 8, TEAL, 6);
  /* crystal on its pillar */
  box(cryX - 17 * s, cryY + 52 * s, 34 * s, 190 * s, 8, TEAL, 6);
  const glow = S.stage > 1 || laserCharge > 0;
  if (glow) rays(cryX, cryY, 110 * s, 8, GOLD_LT, 0.55);
  ctx.beginPath();
  ctx.moveTo(cryX, cryY - 62 * s); ctx.lineTo(cryX + 42 * s, cryY);
  ctx.lineTo(cryX, cryY + 62 * s); ctx.lineTo(cryX - 42 * s, cryY);
  ctx.closePath(); ctx.fillStyle = glow ? GOLD_LT : TEAL_LT; ctx.fill();
  ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.stroke();
  star(cryX, cryY, 20 * s, glow ? CRIM : WHITE);
  /* mirror disc on a stand, tilting with the angle step */
  box(mirX - 16 * s, mirY + 60 * s, 32 * s, 110 * s, 8, TEAL, 6);
  ctx.save(); ctx.translate(mirX, mirY); ctx.rotate(mirrorAngle * 0.16);
  circ(0, 0, 74 * s, SKY, 9);
  ctx.beginPath(); ctx.ellipse(-20 * s, -24 * s, 34 * s, 16 * s, -0.7, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
  line(-74 * s, 0, 74 * s, 0, INK, 5);
  ctx.restore();
  /* the beam: emitter -> mirror -> wherever the angle sends it */
  const hit = mirrorAngle === mirrorTarget;
  const endX = hit ? cryX : mirX + (120 + mirrorAngle * 46) * s;
  const endY = hit ? cryY : mirY - (210 - Math.abs(mirrorAngle) * 26) * s;
  const pulse = 0.75 + Math.sin(S.t * 9) * 0.25;
  ctx.save(); ctx.globalAlpha = pulse;
  line(emitX + 40 * s, emitY, mirX - 30 * s, mirY - 34 * s, CRIM, 13 * s);
  line(mirX + 26 * s, mirY - 40 * s, endX, endY, hit ? GOLD : CRIM, 13 * s);
  line(emitX + 40 * s, emitY, mirX - 30 * s, mirY - 34 * s, WHITE, 4 * s);
  line(mirX + 26 * s, mirY - 40 * s, endX, endY, WHITE, 4 * s);
  ctx.restore();
  circ(endX, endY, (hit ? 26 : 15) * s, hit ? GOLD_LT : CORAL, 5);
}

/* 3) Colour levers: pull in the clue order shown on the banner. */
function drawLevers(cx, cy, s, active) {
  box(cx - 215 * s, cy - 252 * s, 430 * s, 96 * s, 16, active ? GOLD_LT : WHITE, 7);
  text('3  COLOUR LEVERS', cx, cy - 228 * s, 30 * s, INK);
  leverOrder.forEach((c, i) => {
    const bx = cx + (i - 1.5) * 58 * s;
    circ(bx, cy - 182 * s, 21 * s, LEVER_COLS[c], 5);
    if (i < leverPos) text('✓', bx, cy - 181 * s, 26 * s, WHITE);
  });
  /* machine body */
  box(cx - 205 * s, cy - 120 * s, 410 * s, 250 * s, 26, GOLD_LT, 8);
  box(cx - 205 * s, cy - 120 * s, 410 * s, 52 * s, 26, GOLD, 0);
  for (let i = 0; i < 4; i++) {
    const lx = cx + (i - 1.5) * 96 * s;
    const pull = leverPulled[i] > 0 ? Math.sin(Math.min(1, leverPulled[i]) * Math.PI) : 0;
    box(lx - 30 * s, cy - 34 * s, 60 * s, 128 * s, 26, CREAM, 6);   /* slot */
    const hy = cy - 6 * s + pull * 74 * s;
    line(lx, cy + 92 * s, lx, hy, INK, 15 * s);
    circ(lx, hy, 34 * s, LEVER_COLS[i], 7);
    circ(lx - 10 * s, hy - 11 * s, 10 * s, 'rgba(255,255,255,0.8)', 0);
    text(String(i + 1), lx, cy + 116 * s, 26 * s, INK);
  }
}

/* Top HUD: timer pill, score pill, stage pips, pause/mute hints. */
function drawHud() {
  box(24, 18, 252, 62, 31, WHITE, 6);
  circ(62, 49, 21, S.timeLeft < 30 ? CRIM : TEAL, 5);
  line(62, 49, 62, 34, WHITE, 6);
  line(62, 49, 74, 55, WHITE, 6);
  const mm = Math.floor(Math.max(0, S.timeLeft) / 60);
  const ss = String(Math.floor(Math.max(0, S.timeLeft) % 60)).padStart(2, '0');
  text(mm + ':' + ss, 168, 50, 40, S.timeLeft < 30 ? CRIM : INK);
  box(W - 330, 18, 306, 62, 31, WHITE, 6);
  star(W - 288, 49, 21, GOLD);
  text('SCORE ' + S.score, W - 150, 50, 34, INK);
  /* three stage pips, centre top */
  for (let i = 0; i < 3; i++) {
    const px = W / 2 + (i - 1) * 74;
    circ(px, 49, 27, S.stage > i ? '#57cc5e' : (S.stage === i ? GOLD : WHITE), 6);
    text(S.stage > i ? '✓' : String(i + 1), px, 50, 30, S.stage >= i ? WHITE : INK);
  }
  text('P pause · M mute · R restart', W / 2, H - 26, 22, 'rgba(43,58,94,0.75)');
  if (S.msg && S.msgT > 0) {
    box(W / 2 - 380, 596, 760, 58, 29, WHITE, 6);
    text(S.msg, W / 2, 626, 27, CRIM);
  } else if (S.view === 'room') {
    const hints = ['◀ ▶ turn the wheel · ENTER locks the digit',
      '▲ ▼ tilt the mirror until the laser hits the crystal',
      'click a lever · keys 1-4 · follow the clue dots', ''];
    if (hints[S.stage]) {
      box(W / 2 - 380, 596, 760, 58, 29, WHITE, 6);
      text(hints[S.stage], W / 2, 626, 29, INK);
    }
  }
  if (S.paused) {
    ctx.fillStyle = 'rgba(255,247,220,0.82)'; ctx.fillRect(0, 0, W, H);
    text('PAUSED', W / 2, H / 2 - 30, 92, TEAL, 'center', 12);
    text('press P to keep escaping', W / 2, H / 2 + 44, 34, INK);
  }
}

/* ---------- scenes ---------- */
function titleBanner(main, sub, col) {
  box(W / 2 - 470, 26, 940, 118, 34, WHITE, 8);
  text(main, W / 2, 76, 76, col || CRIM, 'center', 0);
  text(sub, W / 2, 126, 29, INK);
}

function sceneCover() {
  drawRoom();
  rays(880, 330, 560, 12, '#ffffff', 0.30);
  drawDoor(880, 612, 430, 470, 0);
  /* LOCKED tag swinging on the door */
  ctx.save(); ctx.translate(880, 268); ctx.rotate(Math.sin(S.t * 2.2) * 0.06);
  box(-138, -40, 276, 80, 20, CRIM, 7);
  text('🔒 LOCKED!', 0, 2, 46, WHITE);
  ctx.restore();
  drawHero(330, 640, 1.55, 'key');
  drawKey(330, 640 - 262 * 1.55, 1.5, Math.sin(S.t * 2) * 0.08);
  titleBanner('DAWN VAULT', 'ESCAPE ROOM · crack 3 mechanisms before sunrise');
  /* how-to strip */
  box(120, 648, 1040, 56, 28, WHITE, 6);
  text('1 combination wheel   ·   2 laser mirror   ·   3 colour levers      CLICK OR PRESS ENTER',
    W / 2, 677, 27, CRIM);
}

function sceneRoom() {
  drawRoom();
  drawDoor(1186, 560, 150, 290, S.doorOpen);
  if (S.stage >= 3) text('OPEN!', 1186, 240, 36, '#57cc5e', 'center', 8);
  drawWheel(268, 356, 118, S.stage === 0);
  drawMirror(618, 392, 0.92, S.stage === 1);
  drawLevers(928, 400, 0.82, S.stage === 2);
  /* hero stands at the active station, pointing at the puzzle */
  const spots = [268, 618, 928, 1186];
  const target = spots[Math.min(3, S.stage)];
  S.heroX += (target - S.heroX) * 0.06;
  drawHero(S.heroX, 668, 0.92, S.stage >= 3 ? 'cheer' : 'point');
  drawHud();
}

/* Close-up: wheel solved, laser home, door cracking open with light. */
function sceneClose() {
  drawRoom();
  rays(1010, 360, 520, 12, '#ffffff', 0.35);
  drawDoor(1032, 624, 360, 460, Math.max(S.doorOpen, 0.52));
  text('IT OPENS…', 1032, 128, 52, CRIM, 'center', 9);
  drawWheel(300, 380, 150, false);
  drawMirror(596, 430, 0.78, true);
  drawHero(120, 676, 1.05, 'point');
  drawHud();
}

function spawnConfetti() {
  const cols = [CRIM, GOLD, TEAL_LT, CORAL, '#7b5cff', '#57cc5e'];
  for (let i = 0; i < 170; i++) {
    S.confetti.push({
      x: rng() * W, y: -30 - rng() * 420,
      vx: (rng() - 0.5) * 70, vy: 90 + rng() * 150,
      w: 10 + rng() * 12, h: 6 + rng() * 9,
      rot: rng() * Math.PI, vr: (rng() - 0.5) * 7,
      col: cols[i % cols.length],
    });
  }
}
function drawConfetti(dt) {
  for (const p of S.confetti) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    if (p.y > H + 30) { p.y = -30; p.x = rng() * W; }
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
    ctx.fillStyle = p.col; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    ctx.restore();
  }
}

function sceneVictory(dt) {
  /* full sunrise outside the vault */
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#e8faff'); g.addColorStop(0.5, '#fff8c8'); g.addColorStop(1, GOLD_LT);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  rays(W / 2, 430, 900, 16, '#ffffff', 0.38);
  circ(W / 2, 430, 150, '#fff7ae', 8);
  ctx.beginPath(); ctx.ellipse(240, 760, 620, 210, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#b8f07a'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(1060, 780, 640, 230, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#8fe35f'; ctx.fill();
  line(0, 640, W, 640, 'rgba(34,48,77,0.25)', 5);
  /* the open door behind, hero free in front */
  drawDoor(196, 640, 250, 420, 1);
  drawDoor(1084, 640, 250, 420, 1);
  drawHero(W / 2, 656, 1.5, 'cheer');
  drawKey(W / 2 + 190, 300, 1.25, 0.5);
  titleBanner('ESCAPED!', 'the vault is open and dawn is yours', '#57cc5e');
  box(W / 2 - 300, 560, 600, 72, 36, WHITE, 7);
  star(W / 2 - 262, 596, 22, GOLD);
  text('SCORE ' + S.score + '   ·   TIME LEFT ' + Math.max(0, Math.ceil(S.timeLeft)) + 's',
    W / 2 + 26, 597, 35, INK);
  drawConfetti(dt);
}

function sceneLose() {
  drawRoom();
  drawDoor(880, 612, 430, 470, 0);
  ctx.save(); ctx.translate(880, 268); ctx.rotate(-0.05);
  box(-170, -42, 340, 84, 20, INK, 7);
  text('STILL LOCKED', 0, 2, 44, GOLD_LT);
  ctx.restore();
  drawHero(330, 640, 1.4, 'point');
  titleBanner('DAWN BROKE…', 'the vault keeps its secret — press R and try again', TEAL);
  box(W / 2 - 260, 648, 520, 56, 28, CRIM, 6);
  text('SCORE ' + S.score + '   ·   PRESS R TO RETRY', W / 2, 677, 30, WHITE);
}

/* ---------- game logic ---------- */
function say(msg) { S.msg = msg; S.msgT = 2.4; }

function solveStage(next, msg) {
  S.stage = next;
  S.score += 1000;
  sGood();
  say(msg);
  if (next === 3) {
    S.score += Math.max(0, Math.ceil(S.timeLeft)) * 10;
    S.view = 'victory';
    spawnConfetti();
    sFanfare();
  }
}

function turnDial(d) {
  if (S.stage !== 0) return;
  dial = (dial + d + 10) % 10;
  sClick();
}
function lockDial() {
  if (S.stage !== 0) return;
  if (dial === combo[dialPos]) {
    dialLocked[dialPos] = dial;
    dialPos++;
    S.score += 150;
    sGood();
    if (dialPos >= 3) solveStage(1, 'WHEEL CRACKED! Now bend the laser.');
    else say('Click! Digit ' + dialPos + ' of 3 locked.');
  } else {
    S.mistakes++; S.score = Math.max(0, S.score - 50);
    S.shake = 0.35; sBad();
    say('Clunk… wrong digit. Read the clue above the wheel.');
  }
}
function tiltMirror(d) {
  if (S.stage !== 1) return;
  mirrorAngle = Math.max(-3, Math.min(3, mirrorAngle + d));
  sClick();
  if (mirrorAngle !== mirrorTarget) laserCharge = 0;
}
function pullLever(i) {
  if (S.stage !== 2) return;
  leverPulled[i] = 0.001;
  if (i === leverOrder[leverPos]) {
    leverPos++;
    S.score += 150;
    sGood();
    if (leverPos >= 4) solveStage(3, 'THE VAULT DOOR SWINGS OPEN!');
    else say(LEVER_NAMES[i] + ' lever clunks home. ' + (4 - leverPos) + ' to go.');
  } else {
    leverPos = 0;
    S.mistakes++; S.score = Math.max(0, S.score - 50);
    S.shake = 0.35; sBad();
    say('Buzz! Wrong order — the levers reset. Follow the clue dots.');
  }
}

function startGame() {
  if (S.view === 'cover' || S.view === 'lose' || S.view === 'victory') {
    S.view = 'room';
    say('Crack the combination: turn with ◀ ▶, lock with ENTER.');
    sClick();
  }
}
function restart() { location.search = SHOT ? '?shot=' + SHOT + '&seed=' + SEED : ''; }

addEventListener('keydown', (e) => {
  const k = e.key;
  if (k === 'p' || k === 'P') { S.paused = !S.paused; return; }
  if (k === 'm' || k === 'M') { S.muted = !S.muted; say(S.muted ? 'Sound off' : 'Sound on'); return; }
  if (k === 'r' || k === 'R') { restart(); return; }
  if (S.paused) return;
  if (S.view !== 'room') {
    if (k === 'Enter' || k === ' ') startGame();
    return;
  }
  if (S.stage === 0) {
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') turnDial(-1);
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') turnDial(1);
    else if (k === 'Enter' || k === ' ') lockDial();
  } else if (S.stage === 1) {
    if (k === 'ArrowUp' || k === 'w' || k === 'W') tiltMirror(1);
    else if (k === 'ArrowDown' || k === 's' || k === 'S') tiltMirror(-1);
    else if (k === 'ArrowLeft' || k === 'a' || k === 'A') tiltMirror(-1);
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') tiltMirror(1);
  } else if (S.stage === 2) {
    const n = parseInt(k, 10);
    if (n >= 1 && n <= 4) pullLever(n - 1);
  }
  if (k.startsWith('Arrow') || k === ' ') e.preventDefault();
});

cv.addEventListener('pointerdown', (e) => {
  const r = cv.getBoundingClientRect();
  const x = (e.clientX - r.left) * W / r.width;
  const y = (e.clientY - r.top) * H / r.height;
  if (S.view !== 'room') { startGame(); return; }
  if (S.paused) return;
  if (S.stage === 0) {
    if (Math.hypot(x - 268, y - 356) < 70) lockDial();
    else if (x < 268) turnDial(-1);
    else if (x < 470) turnDial(1);
  } else if (S.stage === 1) {
    if (Math.hypot(x - 618, y - 432) < 150) tiltMirror(y < 432 ? 1 : -1);
  } else if (S.stage === 2) {
    for (let i = 0; i < 4; i++) {
      const lx = 928 + (i - 1.5) * 96 * 0.82;
      if (Math.abs(x - lx) < 46 && y > 300 && y < 560) pullLever(i);
    }
  }
});

/* ---------- deterministic screenshot presets ---------- */
function applyShot() {
  S.t = 1.2;
  if (SHOT === 'cover') {
    S.view = 'cover';
  } else if (SHOT === 'play') {
    S.view = 'room'; S.stage = 0;
    dial = combo[0]; dialLocked[0] = combo[0]; dialPos = 1;
    S.score = 1150; S.timeLeft = 164; S.heroX = 268;
    say('Click! Digit 1 of 3 locked.');
  } else if (SHOT === 'mech') {
    S.view = 'close'; S.stage = 1;
    dialLocked[0] = combo[0]; dialLocked[1] = combo[1]; dialLocked[2] = combo[2];
    dialPos = 3; dial = combo[2];
    mirrorAngle = mirrorTarget; laserCharge = 1;
    S.doorOpen = 0.52; S.score = 2450; S.timeLeft = 121;
    say('LASER HOME! The crystal blazes — the door moves!');
  } else if (SHOT === 'victory') {
    S.view = 'victory'; S.stage = 3;
    S.score = 5210; S.timeLeft = 87; S.doorOpen = 1;
    spawnConfetti();
    for (const p of S.confetti) p.y = rng() * H; /* fill the frame at once */
  }
}
if (SHOT) applyShot();

/* ---------- main loop ---------- */
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!S.paused && !SHOT) {
    S.t += dt;
    if (S.msgT > 0) S.msgT -= dt;
    if (S.shake > 0) S.shake -= dt;
    for (let i = 0; i < 4; i++) if (leverPulled[i] > 0) leverPulled[i] += dt * 2.2;
    if (S.view === 'room' && S.stage < 3) {
      S.timeLeft -= dt;
      if (S.timeLeft <= 0) { S.timeLeft = 0; S.view = 'lose'; sBad(); }
      if (S.stage === 1 && mirrorAngle === mirrorTarget) {
        laserCharge += dt;
        if (laserCharge > 0.7) solveStage(2, 'CRYSTAL LIT! Now the colour levers.');
      }
    }
    const doorGoal = S.stage >= 3 ? 1 : (S.stage >= 1 ? 0.16 : 0);
    S.doorOpen += (doorGoal - S.doorOpen) * Math.min(1, dt * 1.6);
  }
  ctx.save();
  if (S.shake > 0) ctx.translate((rng() - 0.5) * 14, (rng() - 0.5) * 10);
  if (S.view === 'cover') sceneCover();
  else if (S.view === 'room') sceneRoom();
  else if (S.view === 'close') sceneClose();
  else if (S.view === 'victory') sceneVictory(SHOT ? 0.016 : dt);
  else sceneLose();
  ctx.restore();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* Exposed for screenshot tooling and smoke tests. */
window.__game = {
  world: { bodies: [], joints: [] },
  paused: false,
  challenges: { score: 0 },
  state: S,
};
setInterval(() => {
  window.__game.paused = S.paused;
  window.__game.challenges.score = S.score;
}, 250);
