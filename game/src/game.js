"use strict";
/* CLOCKWORK OBSERVATORY — a first-person escape room painted entirely on canvas.
   Three real mechanisms stand between you and the dawn portal:
   1) align the three constellation rings, 2) catch the great gear's golden tooth,
   3) strike the five star-runes in the order the dome remembers.
   No external assets: every stone, gear and god-ray is drawn in code. */

const W = 1280, H = 720;
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const SHOT = params.get("shot") || "";
const SEED = parseInt(params.get("seed") || "7", 10) || 7;

/* deterministic rng so screenshots are identical on every run */
let _s = SEED * 2654435761 >>> 0;
function rnd() { _s ^= _s << 13; _s ^= _s >>> 17; _s ^= _s << 5; _s >>>= 0; return _s / 4294967296; }
function rr(a, b) { return a + rnd() * (b - a); }
function pick(arr) { return arr[Math.floor(rnd() * arr.length) % arr.length]; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
const TAU = Math.PI * 2;

/* ---------- game state ---------- */
const TIME_LIMIT = 180;
const state = {
  mode: "cover",            // cover | play | victory | defeat
  stage: 0,                 // 0 rings, 1 gear, 2 runes, 3 done
  timeLeft: TIME_LIMIT,
  score: 0,
  startedAt: 0,
  rings: [2, 5, 1],         // current notch of each constellation ring
  ringTarget: [0, 0, 0],    // golden notch must reach the top marker
  gearAngle: 0,
  gearSpeed: 1.15,          // rad/s, rises after every miss
  gearHits: 0,
  gearFlash: 0,
  runeOrder: [2, 0, 4, 1, 3],
  runeStep: 0,
  runeLit: -1,
  message: "",
  messageT: 0,
  shake: 0,
  paused: false,
  muted: false,
  portalOpen: 0,            // 0 shut .. 1 wide open
  t: 0,
};

function resetGame() {
  state.mode = "play"; state.stage = 0; state.timeLeft = TIME_LIMIT;
  state.score = 0; state.rings = [2, 5, 1]; state.gearAngle = 0.6;
  state.gearSpeed = 1.15; state.gearHits = 0; state.runeStep = 0;
  state.portalOpen = 0; state.message = "Align the constellation rings";
  state.messageT = 4; state.paused = false;
}

/* ---------- tiny synth audio (no assets) ---------- */
let AC = null;
function beep(freq, dur, type, gain) {
  if (state.muted) return;
  try {
    if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type || "sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(gain || 0.08, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + (dur || 0.18));
    o.connect(g); g.connect(AC.destination); o.start(); o.stop(AC.currentTime + (dur || 0.18));
  } catch (e) { /* audio is decoration only */ }
}
function chime(base) { [0, 4, 7, 12].forEach((n, i) => setTimeout(() => beep(base * Math.pow(2, n / 12), 0.5, "triangle", 0.09), i * 90)); }

/* ---------- drawing helpers ---------- */
function grad(x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}
function rgrad(x, y, r0, r1, stops) {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}
function poly(pts, fill) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
function circle(x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = fill; ctx.fill(); }
function ringStroke(x, y, r, wdt, stroke) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  ctx.lineWidth = wdt; ctx.strokeStyle = stroke; ctx.stroke();
}
function rrPath(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(str, x, y, size, color, align, weight, spacing) {
  ctx.save();
  ctx.font = (weight || 700) + " " + size + "px Georgia, 'Times New Roman', serif";
  ctx.textAlign = align || "center"; ctx.textBaseline = "middle";
  if (spacing) { try { ctx.letterSpacing = spacing + "px"; } catch (e) {} }
  ctx.fillStyle = color; ctx.fillText(str, x, y);
  ctx.restore();
}
function shadowText(str, x, y, size, color, align, weight, spacing) {
  text(str, x + 3, y + 4, size, "rgba(20,10,0,0.55)", align, weight, spacing);
  text(str, x, y, size, color, align, weight, spacing);
}
function star(x, y, r, rot, fill) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r * 0.45 : r, a = rot + i * Math.PI / 5 - Math.PI / 2;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}

/* ---------- the observatory hall ---------- */
function drawSky() {
  ctx.fillStyle = grad(0, 0, 0, H, [[0, "#45a8c4"], [0.35, "#63c6d4"], [0.62, "#9fdcc4"], [0.85, "#f7cd76"], [1, "#fbb35c"]]);
  ctx.fillRect(0, 0, W, H);
  /* dawn clouds banded across the dome glass */
  _s = SEED * 97 + 13;
  for (let i = 0; i < 26; i++) {
    const cx = rr(-60, W + 60), cy = rr(10, 330), cw = rr(90, 300);
    ctx.fillStyle = "rgba(255,214,150," + rr(0.10, 0.30).toFixed(2) + ")";
    ctx.beginPath(); ctx.ellipse(cx, cy, cw, cw * 0.16, 0, 0, TAU); ctx.fill();
  }
  /* early stars fading in the teal */
  for (let i = 0; i < 130; i++) {
    const sx = rr(0, W), sy = rr(0, 300);
    circle(sx, sy, rr(0.8, 2.4), "rgba(255,250,220," + rr(0.25, 0.9).toFixed(2) + ")");
  }
  /* low sun disc, left of the portal, huge and warm */
  circle(238, 300, 120, rgrad(238, 300, 10, 130, [[0, "rgba(255,246,200,0.95)"], [0.55, "rgba(255,205,110,0.75)"], [1, "rgba(255,170,80,0)"]]));
  circle(238, 300, 58, "#fff3c4");
  /* distant airship silhouette crossing the dawn */
  ctx.save(); ctx.translate(1010, 150); ctx.rotate(-0.04);
  ctx.fillStyle = "rgba(24,52,72,0.85)";
  ctx.beginPath(); ctx.ellipse(0, 0, 86, 26, 0, 0, TAU); ctx.fill();
  poly([[-86, 0], [-118, -22], [-112, 4], [-118, 24]], "rgba(24,52,72,0.85)");
  rrPath(-34, 22, 68, 16, 7); ctx.fill();
  ctx.fillStyle = "#ffd977";
  for (let i = -2; i <= 2; i++) circle(i * 14, 30, 3, "#ffd977");
  ctx.restore();
}

function drawDomeRibs() {
  /* brass ribs of the glass dome converging on the oculus */
  ctx.save();
  ctx.strokeStyle = "rgba(92,58,20,0.85)"; ctx.lineWidth = 9;
  for (let i = -4; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(640 + i * 165, 118);
    ctx.quadraticCurveTo(640 + i * 105, -60, 640, -40);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(255,205,120,0.5)"; ctx.lineWidth = 2.5;
  for (let i = -4; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(640 + i * 165 - 4, 118);
    ctx.quadraticCurveTo(640 + i * 105 - 4, -60, 636, -40);
    ctx.stroke();
  }
  /* horizontal dome bands */
  ctx.strokeStyle = "rgba(92,58,20,0.7)"; ctx.lineWidth = 7;
  for (const [y, sag] of [[38, 26], [86, 34]]) {
    ctx.beginPath(); ctx.moveTo(-20, y + sag);
    ctx.quadraticCurveTo(640, y - sag, W + 20, y + sag); ctx.stroke();
  }
  ctx.restore();
}

function drawSideWall(side) { /* side: -1 left, +1 right */
  const s = side, cx = 640;
  /* warm sandstone wall in one-point perspective */
  poly([[cx + s * 640, 96], [cx + s * 300, 150], [cx + s * 300, 560], [cx + s * 640, 720]],
    grad(cx + s * 640, 0, cx + s * 300, 0, [[0, "#a97c48"], [0.55, "#cfa05e"], [1, "#ecc07e"]]));
  /* stone block courses following the perspective */
  ctx.save(); ctx.strokeStyle = "rgba(70,40,16,0.35)"; ctx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const t = i / 9, yOut = 130 + t * 560, yIn = 175 + t * 360;
    ctx.beginPath(); ctx.moveTo(cx + s * 640, yOut); ctx.lineTo(cx + s * 300, yIn); ctx.stroke();
  }
  for (let i = 1; i < 6; i++) {
    const t = i / 6, x = cx + s * (640 - t * 340);
    ctx.beginPath(); ctx.moveTo(x, 96 + t * 54); ctx.lineTo(x, 720 - t * 160); ctx.stroke();
  }
  ctx.restore();
  /* tall arched window glowing with dawn */
  const wx = cx + s * 520;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(wx - 62, 470); ctx.lineTo(wx - 62, 250);
  ctx.quadraticCurveTo(wx, 150, wx + 62, 250); ctx.lineTo(wx + 62, 470);
  ctx.closePath(); ctx.clip();
  ctx.fillStyle = grad(0, 160, 0, 480, [[0, "#9fe0d8"], [0.5, "#ffe3a1"], [1, "#ffb35c"]]);
  ctx.fillRect(wx - 70, 140, 140, 340);
  _s = SEED * 31 + (s > 0 ? 7 : 3);
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = "rgba(255,255,240," + rr(0.15, 0.4).toFixed(2) + ")";
    ctx.beginPath(); ctx.ellipse(rr(wx - 60, wx + 60), rr(190, 450), rr(24, 60), rr(6, 13), 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = "#5e3c17"; ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(wx - 62, 470); ctx.lineTo(wx - 62, 250);
  ctx.quadraticCurveTo(wx, 150, wx + 62, 250); ctx.lineTo(wx + 62, 470);
  ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = "rgba(94,60,23,0.9)";
  ctx.beginPath(); ctx.moveTo(wx, 178); ctx.lineTo(wx, 470); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(wx - 62, 330); ctx.lineTo(wx + 62, 330); ctx.stroke();
  /* crimson banner with a gold star, hanging beside the window */
  const bx = cx + s * 392;
  poly([[bx - 34, 168], [bx + 34, 168], [bx + 34, 400], [bx, 356], [bx - 34, 400]],
    grad(bx - 34, 0, bx + 34, 0, [[0, "#7e1428"], [0.5, "#b01e3c"], [1, "#7e1428"]]));
  ctx.strokeStyle = "#e9b84f"; ctx.lineWidth = 3;
  ctx.strokeRect(bx - 27, 176, 54, 196);
  star(bx, 252, 26, 0, "#f4c95d");
  circle(bx, 322, 13, "none"); ringStroke(bx, 322, 13, 3.5, "#f4c95d");
  ctx.fillStyle = "#4a2c10"; ctx.fillRect(bx - 44, 158, 88, 9);
  circle(bx - 46, 162, 7, "#c99635"); circle(bx + 46, 162, 7, "#c99635");
}

function drawColumn(x, topY, botY, wdt) {
  ctx.fillStyle = grad(x - wdt / 2, 0, x + wdt / 2, 0,
    [[0, "#a97c48"], [0.3, "#e0aa5e"], [0.52, "#f7dc9e"], [0.75, "#cfa05e"], [1, "#8a5f2e"]]);
  ctx.fillRect(x - wdt / 2, topY, wdt, botY - topY);
  ctx.fillStyle = "rgba(70,40,16,0.28)";
  for (let i = -2; i <= 2; i++) ctx.fillRect(x + i * wdt / 5 - 2, topY + 16, 4, botY - topY - 32);
  /* capital + base */
  ctx.fillStyle = "#8a5a2b";
  ctx.fillRect(x - wdt * 0.72, topY - 4, wdt * 1.44, 20);
  ctx.fillRect(x - wdt * 0.72, botY - 18, wdt * 1.44, 20);
  ctx.fillStyle = "#e9b84f";
  ctx.fillRect(x - wdt * 0.72, topY + 14, wdt * 1.44, 5);
  ctx.fillRect(x - wdt * 0.72, botY - 24, wdt * 1.44, 5);
  star(x, topY + 44, wdt * 0.26, 0, "rgba(244,201,93,0.9)");
}

function drawFloor() {
  /* polished marble floor, teal and cream checks racing to the portal */
  poly([[0, 720], [340, 556], [940, 556], [1280, 720]],
    grad(0, 556, 0, 720, [[0, "#e0bc82"], [0.4, "#f2d49c"], [1, "#cfa05e"]]));
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 720); ctx.lineTo(340, 556); ctx.lineTo(940, 556); ctx.lineTo(1280, 720);
  ctx.closePath(); ctx.clip();
  const vx = 640, vy = 470;
  for (let i = -10; i <= 10; i++) {
    ctx.strokeStyle = i % 2 ? "rgba(24,90,96,0.5)" : "rgba(255,240,200,0.45)";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(vx + i * 26, vy); ctx.lineTo(vx + i * 150, 730); ctx.stroke();
  }
  for (let i = 0; i < 7; i++) {
    const t = i / 7, y = 556 + Math.pow(t, 1.6) * 170;
    ctx.strokeStyle = "rgba(90,58,24,0.45)"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  /* dawn light pooling and reflecting on the marble */
  ctx.fillStyle = rgrad(640, 640, 30, 460, [[0, "rgba(255,220,150,0.55)"], [1, "rgba(255,220,150,0)"]]);
  ctx.fillRect(120, 540, 1040, 190);
  ctx.fillStyle = rgrad(240, 660, 10, 300, [[0, "rgba(255,190,100,0.4)"], [1, "rgba(255,190,100,0)"]]);
  ctx.fillRect(0, 540, 560, 190);
  ctx.restore();
  /* crimson runner carpet with gold border, straight to the door */
  poly([[520, 720], [606, 560], [674, 560], [760, 720]],
    grad(0, 560, 0, 720, [[0, "#a31d38"], [1, "#7e1428"]]));
  ctx.strokeStyle = "#e9b84f"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(540, 720); ctx.lineTo(614, 562); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(740, 720); ctx.lineTo(666, 562); ctx.stroke();
  star(640, 668, 26, 0, "rgba(244,201,93,0.85)");
  star(640, 606, 14, 0, "rgba(244,201,93,0.7)");
}

function drawGear(x, y, r, teeth, angle, body, edge, hub) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  ctx.beginPath();
  const inner = r * 0.82;
  for (let i = 0; i < teeth; i++) {
    const a = i / teeth * TAU, step = TAU / teeth;
    const pts = [[a, inner], [a + step * 0.28, inner], [a + step * 0.38, r],
                 [a + step * 0.62, r], [a + step * 0.72, inner]];
    for (const [ang, rad] of pts) {
      const px = Math.cos(ang) * rad, py = Math.sin(ang) * rad;
      (i === 0 && ang === a) ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
  ctx.fillStyle = body; ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.045); ctx.strokeStyle = edge; ctx.stroke();
  /* spokes and hub */
  ctx.strokeStyle = edge; ctx.lineWidth = Math.max(3, r * 0.11);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU;
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * inner * 0.92, Math.sin(a) * inner * 0.92); ctx.stroke();
  }
  circle(0, 0, r * 0.30, hub);
  ringStroke(0, 0, r * 0.30, Math.max(2, r * 0.05), edge);
  circle(0, 0, r * 0.12, edge);
  /* rivets */
  for (let i = 0; i < teeth; i += 2) {
    const a = i / teeth * TAU;
    circle(Math.cos(a) * inner * 0.9, Math.sin(a) * inner * 0.9, Math.max(1.6, r * 0.035), edge);
  }
  ctx.restore();
}

function drawTelescope(x, y, s, flip) {
  ctx.save(); ctx.translate(x, y); ctx.scale(flip * s, s);
  /* tripod */
  ctx.strokeStyle = "#4a2c10"; ctx.lineWidth = 11; ctx.lineCap = "round";
  for (const dx of [-86, 6, 92]) {
    ctx.beginPath(); ctx.moveTo(0, -96); ctx.lineTo(dx, 118); ctx.stroke();
  }
  ctx.strokeStyle = "#7c4f27"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-60, 40); ctx.lineTo(66, 40); ctx.stroke();
  /* great brass tube aimed at the dome */
  ctx.save(); ctx.translate(0, -104); ctx.rotate(-0.62);
  ctx.fillStyle = grad(0, -34, 0, 34, [[0, "#f0cd7e"], [0.45, "#c99635"], [1, "#7c5416"]]);
  rrPath(-150, -30, 320, 60, 26); ctx.fill();
  ctx.fillStyle = "#8a5a2b";
  for (const bx of [-118, -30, 62, 138]) ctx.fillRect(bx, -33, 16, 66);
  ctx.fillStyle = "#5e3c17"; rrPath(158, -40, 34, 80, 10); ctx.fill();
  circle(192, 0, 30, rgrad(192, 0, 2, 30, [[0, "#dffcf4"], [0.6, "#57b8c9"], [1, "#1d6f8e"]]));
  ctx.fillStyle = "#3c2410"; rrPath(-196, -13, 50, 26, 9); ctx.fill();
  circle(-200, 0, 13, "#2c1a08");
  /* finder scope + counterweight */
  ctx.fillStyle = "#a87c2e"; rrPath(-40, -58, 150, 17, 8); ctx.fill();
  ctx.restore();
  circle(0, -100, 24, "#8a5a2b"); ringStroke(0, -100, 24, 5, "#5e3c17");
  circle(0, -100, 8, "#f4c95d");
  ctx.restore();
}

function drawOrrery(x, y, s, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  /* pedestal table */
  poly([[-96, 118], [-70, 30], [70, 30], [96, 118]], grad(-96, 0, 96, 0, [[0, "#5e3a1c"], [0.5, "#8a5a2b"], [1, "#4a2c10"]]));
  ctx.fillStyle = "#c99635"; ctx.fillRect(-104, 16, 208, 16);
  ctx.fillStyle = "#3c2410"; ctx.fillRect(-104, 30, 208, 5);
  /* brass orbit rings with jewel planets */
  ctx.strokeStyle = "rgba(233,184,79,0.9)";
  const orbits = [[128, 34, 0.16, "#e2483d", 15], [96, 58, -0.3, "#2f9db4", 12], [62, 80, 0.5, "#7e5fc0", 10]];
  for (const [rx, ry, rot, col, pr] of orbits) {
    ctx.save(); ctx.rotate(rot); ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(0, -52, rx, ry, 0, 0, TAU); ctx.stroke();
    const a = t * 0.25 + rx;
    const px = Math.cos(a) * rx, py = -52 + Math.sin(a) * ry;
    circle(px, py, pr, rgrad(px - pr * 0.4, py - pr * 0.4, 1, pr, [[0, "#ffffff"], [0.35, col], [1, "#1c2430"]]));
    ctx.restore();
  }
  /* central sun */
  circle(0, -52, 44, rgrad(0, -52, 4, 62, [[0, "rgba(255,246,200,0.95)"], [0.6, "rgba(255,190,80,0.55)"], [1, "rgba(255,170,60,0)"]]));
  circle(0, -52, 27, rgrad(-8, -62, 2, 30, [[0, "#fff6c8"], [0.6, "#ffc94d"], [1, "#e07f1f"]]));
  ctx.strokeStyle = "#8a5a2b"; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(0, 18); ctx.stroke();
  ctx.restore();
}

function drawShelf(x, y, wdt, hgt, flip) {
  /* instrument cabinet: star charts, globes, bottled light, old books */
  ctx.save(); ctx.translate(x, y); ctx.scale(flip, 1);
  ctx.fillStyle = grad(0, 0, wdt, 0, [[0, "#7c4f27"], [0.5, "#a97c48"], [1, "#6e451f"]]);
  ctx.fillRect(0, 0, wdt, hgt);
  ctx.strokeStyle = "#c99635"; ctx.lineWidth = 4; ctx.strokeRect(4, 4, wdt - 8, hgt - 8);
  _s = SEED * 53 + Math.floor(x);
  const bookCols = ["#b01e3c", "#1d7a8c", "#e07f1f", "#3d7a3a", "#7e5fc0", "#c99635", "#274b8f", "#a31d38"];
  for (let shelf = 0; shelf < 3; shelf++) {
    const sy = 26 + shelf * (hgt - 40) / 3, sh = (hgt - 40) / 3 - 14;
    let bx = 14;
    while (bx < wdt - 30) {
      const bw = rr(11, 22), bh = sh * rr(0.72, 0.98);
      ctx.fillStyle = pick(bookCols);
      ctx.fillRect(bx, sy + sh - bh, bw, bh);
      ctx.fillStyle = "rgba(255,225,160,0.85)";
      ctx.fillRect(bx + 2, sy + sh - bh + 6, bw - 4, 3);
      ctx.fillRect(bx + 2, sy + sh - 12, bw - 4, 3);
      bx += bw + rr(1.5, 5);
      if (rnd() < 0.14) { /* glowing potion bottle between books */
        circle(bx + 9, sy + sh - 15, 10, rgrad(bx + 9, sy + sh - 15, 1, 12, [[0, "#d8fff2"], [1, "#1d9e8c"]]));
        ctx.fillStyle = "#8a5a2b"; ctx.fillRect(bx + 6, sy + sh - 32, 6, 9);
        bx += 24;
      }
    }
    ctx.fillStyle = "#8a5a2b"; ctx.fillRect(8, sy + sh, wdt - 16, 7);
  }
  ctx.restore();
}

function drawLantern(x, y, s, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.strokeStyle = "rgba(60,36,16,0.9)"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(0, -190); ctx.lineTo(0, -34); ctx.stroke();
  circle(0, 0, 62, rgrad(0, 0, 4, 66, [[0, "rgba(255,230,160,0.75)"], [1, "rgba(255,190,90,0)"]]));
  poly([[-30, -34], [30, -34], [20, -56], [-20, -56]], "#5e3c17");
  ctx.fillStyle = grad(-26, 0, 26, 0, [[0, "#ffb35c"], [0.5, "#fff0bc"], [1, "#ff9a3d"]]);
  rrPath(-26, -34, 52, 66, 12); ctx.fill();
  ctx.strokeStyle = "#5e3c17"; ctx.lineWidth = 5;
  rrPath(-26, -34, 52, 66, 12); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(0, 32); ctx.stroke();
  const fl = Math.sin(t * 7 + x) * 3;
  ctx.fillStyle = "#fff6c8";
  ctx.beginPath(); ctx.ellipse(fl, 2, 9, 19, 0, 0, TAU); ctx.fill();
  poly([[-16, 32], [16, 32], [8, 48], [-8, 48]], "#5e3c17");
  ctx.restore();
}

/* ---------- the dawn portal: a clock-door three storeys tall ---------- */
function drawPortal(cx, cy, R, open, t, glowBoost) {
  /* halo of dawn light spilling from the door */
  const halo = 0.35 + open * 0.55 + (glowBoost || 0);
  circle(cx, cy, R * 1.85, rgrad(cx, cy, R * 0.3, R * 1.85,
    [[0, "rgba(255,232,170," + halo.toFixed(2) + ")"], [0.55, "rgba(255,196,100," + (halo * 0.45).toFixed(2) + ")"], [1, "rgba(255,180,80,0)"]]));
  /* stone architrave ring */
  ringStroke(cx, cy, R * 1.10, R * 0.16, "#8a5a33");
  ringStroke(cx, cy, R * 1.10, R * 0.16, "rgba(0,0,0,0)");
  ctx.save();
  for (let i = 0; i < 24; i++) { /* voussoir stones */
    const a = i / 24 * TAU;
    ctx.save(); ctx.translate(cx + Math.cos(a) * R * 1.10, cy + Math.sin(a) * R * 1.10);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = i % 2 ? "#c98f4e" : "#a97c48";
    ctx.fillRect(-R * 0.085, -R * 0.085, R * 0.17, R * 0.17);
    ctx.strokeStyle = "rgba(70,40,16,0.6)"; ctx.lineWidth = 2;
    ctx.strokeRect(-R * 0.085, -R * 0.085, R * 0.17, R * 0.17);
    ctx.restore();
  }
  ctx.restore();
  /* great brass clock ring with roman hours */
  ringStroke(cx, cy, R * 0.99, R * 0.075, grad(cx - R, cy - R, cx + R, cy + R,
    [[0, "#f0cd7e"], [0.5, "#c99635"], [1, "#8a5f1a"]]));
  const roman = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * TAU - Math.PI / 2;
    const nx = cx + Math.cos(a) * R * 0.99, ny = cy + Math.sin(a) * R * 0.99;
    circle(nx, ny, R * 0.062, "#3c2a10");
    ringStroke(nx, ny, R * 0.062, 2.5, "#f4c95d");
    text(roman[i], nx, ny + 1, R * 0.062, "#ffe9b0", "center", 800);
  }
  /* the door itself: two leaves that swing into dawn */
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.94, 0, TAU); ctx.clip();
  /* dawn sky beyond */
  ctx.fillStyle = grad(0, cy - R, 0, cy + R,
    [[0, "#57c4cf"], [0.42, "#bfe8c9"], [0.68, "#ffe9a8"], [1, "#ffb35c"]]);
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  circle(cx, cy + R * 0.28, R * 0.34, rgrad(cx, cy + R * 0.28, 4, R * 0.4,
    [[0, "#fffbe8"], [0.55, "#ffe9a8"], [1, "rgba(255,200,100,0)"]]));
  circle(cx, cy + R * 0.28, R * 0.17, "#fff6c8");
  /* far hills + a tiny tower on the horizon */
  poly([[cx - R, cy + R * 0.62], [cx - R * 0.45, cy + R * 0.40], [cx - R * 0.05, cy + R * 0.58],
        [cx + R * 0.4, cy + R * 0.42], [cx + R, cy + R * 0.60], [cx + R, cy + R], [cx - R, cy + R]],
       "rgba(38,110,104,0.85)");
  poly([[cx - R, cy + R * 0.80], [cx - R * 0.3, cy + R * 0.64], [cx + R * 0.35, cy + R * 0.72],
        [cx + R, cy + R * 0.78], [cx + R, cy + R], [cx - R, cy + R]], "rgba(24,84,84,0.95)");
  ctx.fillStyle = "rgba(20,60,72,0.9)";
  ctx.fillRect(cx + R * 0.52, cy + R * 0.30, R * 0.07, R * 0.30);
  poly([[cx + R * 0.50, cy + R * 0.30], [cx + R * 0.555, cy + R * 0.16], [cx + R * 0.61, cy + R * 0.30]], "rgba(20,60,72,0.9)");
  /* birds escaping into the light */
  ctx.strokeStyle = "rgba(24,52,72,0.85)"; ctx.lineWidth = Math.max(2, R * 0.012); ctx.lineCap = "round";
  _s = SEED * 71 + 5;
  for (let i = 0; i < 7; i++) {
    const bx = cx + rr(-R * 0.7, R * 0.7), by = cy + rr(-R * 0.72, -R * 0.1), bw = rr(R * 0.05, R * 0.1);
    ctx.beginPath();
    ctx.moveTo(bx - bw, by); ctx.quadraticCurveTo(bx - bw * 0.4, by - bw * 0.55, bx, by);
    ctx.quadraticCurveTo(bx + bw * 0.4, by - bw * 0.55, bx + bw, by);
    ctx.stroke();
  }
  /* door leaves: dark teal bronze with brass ribs, sliding apart with `open` */
  const slide = open * R * 0.96;
  for (const s of [-1, 1]) {
    const dx = cx + s * slide;
    ctx.save();
    ctx.beginPath();
    if (s < 0) ctx.rect(cx - R, cy - R, R, R * 2); else ctx.rect(cx, cy - R, R, R * 2);
    ctx.clip();
    ctx.translate(s * slide, 0);
    ctx.fillStyle = grad(cx - R, 0, cx + R, 0,
      s < 0 ? [[0, "#1d7a8c"], [0.8, "#2f9db4"], [1, "#57c4cf"]]
            : [[0, "#57c4cf"], [0.2, "#2f9db4"], [1, "#1d7a8c"]]);
    ctx.fillRect(s < 0 ? cx - R : cx, cy - R, R, R * 2);
    /* concentric engraved arcs + radial ribs */
    for (const fr of [0.86, 0.68, 0.48]) ringStroke(cx, cy, R * fr, R * 0.022, "rgba(233,184,79,0.75)");
    ctx.strokeStyle = "rgba(10,40,48,0.55)"; ctx.lineWidth = R * 0.03;
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R * 0.2, cy + Math.sin(a) * R * 0.2);
      ctx.lineTo(cx + Math.cos(a) * R * 0.94, cy + Math.sin(a) * R * 0.94); ctx.stroke();
    }
    /* rivet rows */
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * TAU;
      circle(cx + Math.cos(a) * R * 0.77, cy + Math.sin(a) * R * 0.77, R * 0.02, "#f4c95d");
    }
    /* giant star emblem on each leaf */
    star(cx + s * R * 0.46, cy - R * 0.34, R * 0.17, 0, "rgba(244,201,93,0.95)");
    star(cx + s * R * 0.46, cy - R * 0.34, R * 0.10, 0.3, "#b01e3c");
    ctx.restore();
  }
  /* centre seam of light while shut */
  if (open < 0.98) {
    const seamW = 3 + open * R * 0.5;
    ctx.fillStyle = grad(cx - seamW, 0, cx + seamW, 0,
      [[0, "rgba(255,220,140,0)"], [0.5, "rgba(255,244,200," + (0.55 + open * 0.45).toFixed(2) + ")"], [1, "rgba(255,220,140,0)"]]);
    ctx.fillRect(cx - seamW, cy - R, seamW * 2, R * 2);
  }
  ctx.restore();
  /* keyhole escutcheon at the heart of the door (fades as it opens) */
  if (open < 0.6) {
    ctx.save(); ctx.globalAlpha = 1 - open / 0.6;
    circle(cx, cy, R * 0.20, rgrad(cx - R * 0.05, cy - R * 0.06, 2, R * 0.22,
      [[0, "#f7dc96"], [0.6, "#c99635"], [1, "#7c5416"]]));
    ringStroke(cx, cy, R * 0.20, R * 0.025, "#5e3c17");
    star(cx, cy, R * 0.155, t * 0.15, "#8a5f1a");
    circle(cx, cy - R * 0.035, R * 0.052, "#241503");
    poly([[cx - R * 0.038, cy], [cx + R * 0.038, cy], [cx + R * 0.062, cy + R * 0.13], [cx - R * 0.062, cy + R * 0.13]], "#241503");
    ctx.restore();
  }
  /* clock hands frozen five minutes to dawn */
  ctx.save(); ctx.translate(cx, cy);
  ctx.strokeStyle = "#3c2a10"; ctx.lineCap = "round";
  ctx.lineWidth = R * 0.035;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(-2.25) * R * 0.52, Math.sin(-2.25) * R * 0.52); ctx.stroke();
  ctx.lineWidth = R * 0.022;
  const ma = -Math.PI / 2 + 0.52 + Math.sin(t * 0.8) * 0.01;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(ma) * R * 0.80, Math.sin(ma) * R * 0.80); ctx.stroke();
  ctx.restore();
}

function drawGodRays(t) {
  ctx.save(); ctx.globalCompositeOperation = "screen";
  const ox = 640, oy = -30;
  for (let i = 0; i < 7; i++) {
    const spread = (i - 3) * 0.16 + Math.sin(t * 0.13 + i) * 0.012;
    const x2 = ox + Math.sin(spread) * 980, wdt = 46 + (i % 3) * 34;
    const g = grad(ox, oy, x2, 720, [[0, "rgba(255,236,180,0.30)"], [1, "rgba(255,210,130,0)"]]);
    poly([[ox - 26, oy], [ox + 26, oy], [x2 + wdt, 720], [x2 - wdt, 720]], g);
  }
  ctx.restore();
}

function drawDust(t, n) {
  _s = SEED * 131 + 17;
  for (let i = 0; i < (n || 90); i++) {
    const bx = rr(60, W - 60), by = rr(40, H - 60);
    const dx = Math.sin(t * 0.35 + i * 1.7) * 14, dy = Math.cos(t * 0.27 + i * 2.3) * 10;
    circle(bx + dx, by + dy, rr(1, 3.2), "rgba(255,240,200," + rr(0.25, 0.8).toFixed(2) + ")");
  }
}

/* first-person hand gripping the glowing star-key, bottom-right foreground */
function drawHandKey(t) {
  ctx.save(); ctx.translate(1096, 648); ctx.rotate(-0.30 + Math.sin(t * 1.4) * 0.015); ctx.scale(1.12, 1.12);
  /* glow of the key */
  circle(-150, -118, 150, rgrad(-150, -118, 6, 155, [[0, "rgba(255,240,180,0.85)"], [0.5, "rgba(255,205,100,0.35)"], [1, "rgba(255,190,80,0)"]]));
  /* sleeve cuff, crimson velvet with gold braid */
  poly([[120, 150], [210, 60], [300, 150], [300, 260], [120, 260]],
    grad(120, 60, 300, 260, [[0, "#b01e3c"], [1, "#6e0f24"]]));
  ctx.strokeStyle = "#e9b84f"; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(150, 138); ctx.lineTo(228, 66); ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(172, 156); ctx.lineTo(248, 84); ctx.stroke();
  /* the great star-key, shaft pointing at the portal */
  ctx.save(); ctx.translate(-6, -6); ctx.rotate(-0.72); ctx.scale(1.35, 1.35);
  ctx.fillStyle = grad(0, -13, 0, 13, [[0, "#f7dc96"], [0.5, "#e0aa3e"], [1, "#8a5f1a"]]);
  rrPath(-238, -12, 252, 24, 11); ctx.fill();
  ctx.fillStyle = "#c99635";
  ctx.fillRect(-238, 8, 26, 34); ctx.fillRect(-196, 8, 20, 26);
  ctx.fillStyle = "#8a5f1a";
  ctx.fillRect(-238, 34, 26, 8); ctx.fillRect(-196, 26, 20, 8);
  ringStroke(38, 0, 44, 17, "#e0aa3e");
  ringStroke(38, 0, 44, 17, "rgba(0,0,0,0)");
  star(38, 0, 34, 0.2, "#f4c95d");
  circle(38, 0, 11, "#b01e3c"); ringStroke(38, 0, 11, 3, "#f7dc96");
  ctx.restore();
  /* hand wrapped around the bow: palm + curled fingers, warm skin shading */
  const skin = grad(-40, -80, 150, 130, [[0, "#f2c49b"], [0.55, "#dfa06f"], [1, "#b97a4a"]]);
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.ellipse(96, 52, 96, 76, -0.5, 0, TAU); ctx.fill();
  for (let i = 0; i < 4; i++) {
    const fx = 6 + i * 34, fy = -38 + i * 15;
    ctx.save(); ctx.translate(fx, fy); ctx.rotate(0.85 - i * 0.10);
    ctx.fillStyle = grad(-16, 0, 16, 0, [[0, "#eeb98c"], [1, "#c98a56"]]);
    rrPath(-16, -58, 32, 104, 16); ctx.fill();
    ctx.strokeStyle = "rgba(120,70,35,0.45)"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-14, -18); ctx.lineTo(14, -18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-14, 14); ctx.lineTo(14, 14); ctx.stroke();
    ctx.fillStyle = "rgba(255,235,215,0.9)";
    ctx.beginPath(); ctx.ellipse(0, -50, 6, 8, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
  /* thumb across the front */
  ctx.save(); ctx.translate(58, 66); ctx.rotate(1.05);
  ctx.fillStyle = grad(-18, 0, 18, 0, [[0, "#f2c49b"], [1, "#c98a56"]]);
  rrPath(-18, -66, 36, 118, 18); ctx.fill();
  ctx.fillStyle = "rgba(255,235,215,0.9)";
  ctx.beginPath(); ctx.ellipse(0, -56, 7, 9, 0, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.restore();
}

function drawRoom(t, open) {
  drawSky();
  drawDomeRibs();
  drawSideWall(-1); drawSideWall(1);
  /* back wall around the portal */
  poly([[340, 150], [940, 150], [940, 560], [340, 560]],
    grad(340, 150, 940, 560, [[0, "#ecc07e"], [0.5, "#f7dc9e"], [1, "#dda95e"]]));
  ctx.save(); ctx.strokeStyle = "rgba(90,58,24,0.30)"; ctx.lineWidth = 2;
  for (let y = 190; y < 560; y += 42) { ctx.beginPath(); ctx.moveTo(340, y); ctx.lineTo(940, y); ctx.stroke(); }
  for (let x = 382; x < 940; x += 62) { ctx.beginPath(); ctx.moveTo(x, 150); ctx.lineTo(x, 560); ctx.stroke(); }
  ctx.restore();
  /* arched niches with statues of astronomers flanking the door */
  for (const s of [-1, 1]) {
    const nx = 640 + s * 276;
    ctx.fillStyle = grad(nx - 44, 0, nx + 44, 0, [[0, "#b57e46"], [0.5, "#dda95e"], [1, "#b57e46"]]);
    ctx.beginPath();
    ctx.moveTo(nx - 44, 520); ctx.lineTo(nx - 44, 300);
    ctx.quadraticCurveTo(nx, 228, nx + 44, 300); ctx.lineTo(nx + 44, 520);
    ctx.closePath(); ctx.fill();
    /* robed statue silhouette holding a star */
    ctx.fillStyle = "#4a3a28";
    circle(nx, 330, 19, "#4a3a28");
    poly([[nx - 30, 520], [nx - 18, 356], [nx + 18, 356], [nx + 30, 520]], "#54402c");
    ctx.strokeStyle = "#54402c"; ctx.lineWidth = 13; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(nx + s * 12, 386); ctx.lineTo(nx + s * 38, 330); ctx.stroke();
    star(nx + s * 42, 318, 15, 0, "#f4c95d");
    circle(nx + s * 42, 318, 30, rgrad(nx + s * 42, 318, 2, 32, [[0, "rgba(255,240,180,0.7)"], [1, "rgba(255,210,120,0)"]]));
    ctx.fillStyle = "#6e451f"; ctx.fillRect(nx - 48, 518, 96, 14);
  }
  drawFloor();
  /* wall gears turning behind the columns */
  drawGear(150, 150, 86, 12, t * 0.10, "#a87c2e", "#5e3c17", "#c99635");
  drawGear(262, 96, 52, 10, -t * 0.16, "#8a6a30", "#4a2c10", "#a87c2e");
  drawGear(1132, 146, 92, 12, -t * 0.09, "#a87c2e", "#5e3c17", "#c99635");
  drawGear(1018, 88, 48, 10, t * 0.18, "#8a6a30", "#4a2c10", "#a87c2e");
  drawShelf(28, 330, 168, 250, 1);
  drawShelf(1252, 330, 168, 250, -1);
  drawColumn(268, 128, 640, 54);
  drawColumn(1012, 128, 640, 54);
  drawPortal(640, 384, 214, open, t, 0);
  drawTelescope(196, 566, 0.92, 1);
  drawOrrery(1096, 560, 0.95, t);
  drawLantern(360, 210, 0.9, t);
  drawLantern(920, 210, 0.9, t + 2);
  drawGodRays(t);
  drawDust(t, 80);
  /* warm vignette, gentle so the sheet stays bright */
  ctx.fillStyle = rgrad(640, 360, 420, 900, [[0, "rgba(0,0,0,0)"], [1, "rgba(43,22,6,0.16)"]]);
  ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalCompositeOperation = "screen";
  ctx.fillStyle = "rgba(255,224,170,0.25)"; ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/* ---------- mechanism close-ups ---------- */
const RING_C = { x: 640, y: 392 };
const RING_R = [252, 192, 132];
const GEM_COLS = ["#e2483d", "#2f9db4", "#7e5fc0", "#3d9e5f", "#e07f1f", "#d84f8f", "#274b8f", "#1d9e8c"];

function drawRings(t) {
  drawRoom(t, 0.04);
  /* soft dark scrim so the brass rings leap forward */
  ctx.fillStyle = "rgba(24,34,44,0.13)"; ctx.fillRect(0, 0, W, H);
  circle(RING_C.x, RING_C.y, 330, rgrad(RING_C.x, RING_C.y, 40, 335,
    [[0, "rgba(255,240,200,0.55)"], [0.7, "rgba(255,220,160,0.28)"], [1, "rgba(255,220,160,0)"]]));
  /* pedestal */
  poly([[470, 720], [560, 600], [720, 600], [810, 720]],
    grad(470, 600, 810, 720, [[0, "#5e3a1c"], [0.5, "#8a5a2b"], [1, "#4a2c10"]]));
  ctx.fillStyle = "#c99635"; ctx.fillRect(548, 588, 184, 16);
  /* target marker: a fixed golden arrow at the top */
  poly([[640, 96], [614, 52], [666, 52]], "#f4c95d");
  ctx.strokeStyle = "#8a5f1a"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(640, 96); ctx.lineTo(614, 52); ctx.lineTo(666, 52); ctx.closePath(); ctx.stroke();
  star(640, 66, 11, 0, "#b01e3c");
  for (let i = 0; i < 3; i++) {
    const R = RING_R[i];
    /* brass torus with light from upper-left */
    ringStroke(RING_C.x, RING_C.y, R, 34, grad(RING_C.x - R, RING_C.y - R, RING_C.x + R, RING_C.y + R,
      [[0, "#f7dc96"], [0.45, "#d8a844"], [0.75, "#a87c2e"], [1, "#7c5416"]]));
    ringStroke(RING_C.x, RING_C.y, R - 17, 3, "rgba(70,44,10,0.8)");
    ringStroke(RING_C.x, RING_C.y, R + 17, 3, "rgba(70,44,10,0.8)");
    /* engraved ticks */
    ctx.strokeStyle = "rgba(70,44,10,0.55)"; ctx.lineWidth = 3;
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * TAU;
      ctx.beginPath();
      ctx.moveTo(RING_C.x + Math.cos(a) * (R - 13), RING_C.y + Math.sin(a) * (R - 13));
      ctx.lineTo(RING_C.x + Math.cos(a) * (R + 13), RING_C.y + Math.sin(a) * (R + 13));
      ctx.stroke();
    }
    /* eight jewel notches; the golden star is the one to bring to the top */
    for (let k = 0; k < 8; k++) {
      const a = -Math.PI / 2 + ((state.rings[i] + k) % 8) * Math.PI / 4;
      const gx = RING_C.x + Math.cos(a) * R, gy = RING_C.y + Math.sin(a) * R;
      if (k === 0) {
        circle(gx, gy, 34, rgrad(gx, gy, 2, 36, [[0, "rgba(255,246,200,0.95)"], [1, "rgba(255,205,100,0)"]]));
        star(gx, gy, 25, t * 0.4, "#ffd94d");
        star(gx, gy, 14, -t * 0.4, "#fff3c4");
        ringStroke(gx, gy, 27, 3.5, "#8a5f1a");
      } else {
        circle(gx, gy, 15, rgrad(gx - 5, gy - 5, 1, 16, [[0, "#ffffff"], [0.35, GEM_COLS[(k + i * 3) % 8]], [1, "#16202c"]]));
        ringStroke(gx, gy, 15, 3, "#5e3c17");
      }
    }
  }
  /* heart of the rings: a small sun that brightens as rings align */
  const aligned = state.rings.filter(v => v % 8 === 0).length;
  circle(RING_C.x, RING_C.y, 86, rgrad(RING_C.x, RING_C.y, 4, 90,
    [[0, "rgba(255,246,200," + (0.55 + aligned * 0.15).toFixed(2) + ")"], [1, "rgba(255,205,100,0)"]]));
  circle(RING_C.x, RING_C.y, 46, rgrad(RING_C.x - 14, RING_C.y - 16, 2, 50,
    [[0, "#fff6c8"], [0.6, "#ffc94d"], [1, "#e07f1f"]]));
  star(RING_C.x, RING_C.y, 30, t * 0.2, "#b01e3c");
  drawDust(t, 40);
}

const GEAR_C = { x: 452, y: 388 };
const RUNE_POS = [[872, 238], [1018, 322], [1046, 486], [922, 584], [782, 520]];
const RUNE_COLS = ["#e2483d", "#2f9db4", "#ffc94d", "#7e5fc0", "#3d9e5f"];
const RUNE_GLYPH = ["☀", "☾", "★", "♆", "♄"];

function drawGearRunes(t) {
  drawRoom(t, state.stage >= 2 ? 0.30 : 0.10);
  ctx.fillStyle = "rgba(24,34,44,0.11)"; ctx.fillRect(0, 0, W, H);
  /* the great gear, golden tooth flashing past the marker */
  circle(GEAR_C.x, GEAR_C.y, 300, rgrad(GEAR_C.x, GEAR_C.y, 60, 305,
    [[0, "rgba(255,232,170,0.5)"], [1, "rgba(255,205,100,0)"]]));
  drawGear(GEAR_C.x, GEAR_C.y, 238, 16, state.gearAngle, "#e0aa3e", "#5e3c17", "#f4c95d");
  drawGear(GEAR_C.x, GEAR_C.y, 150, 12, -state.gearAngle * 1.6 + 0.4, "#c99635", "#4a2c10", "#e9b84f");
  /* golden tooth at angle 0 of the gear */
  const ga = state.gearAngle;
  const tx = GEAR_C.x + Math.cos(ga) * 238, ty = GEAR_C.y + Math.sin(ga) * 238;
  circle(tx, ty, 40, rgrad(tx, ty, 2, 42, [[0, "rgba(255,250,210,0.95)"], [1, "rgba(255,205,100,0)"]]));
  star(tx, ty, 27, ga, "#ffd94d");
  ringStroke(tx, ty, 29, 3.5, "#8a5f1a");
  /* catch marker at the top */
  poly([[GEAR_C.x, 118], [GEAR_C.x - 28, 70], [GEAR_C.x + 28, 70]], "#f4c95d");
  ctx.strokeStyle = "#8a5f1a"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(GEAR_C.x, 118); ctx.lineTo(GEAR_C.x - 28, 70);
  ctx.lineTo(GEAR_C.x + 28, 70); ctx.closePath(); ctx.stroke();
  /* progress rivets under the gear */
  for (let i = 0; i < 3; i++) {
    const px = GEAR_C.x - 56 + i * 56, py = 668;
    circle(px, py, 17, i < state.gearHits ? "#ffd94d" : "rgba(40,30,18,0.75)");
    ringStroke(px, py, 17, 3.5, "#e9b84f");
    if (i < state.gearHits) star(px, py, 10, 0, "#b01e3c");
  }
  if (state.gearFlash > 0) {
    ctx.fillStyle = "rgba(255,240,190," + (state.gearFlash * 0.35).toFixed(2) + ")";
    ctx.fillRect(0, 0, W, H);
  }
  circle(920, 400, 300, rgrad(920, 400, 40, 305,
    [[0, "rgba(255,240,200,0.42)"], [1, "rgba(255,220,160,0)"]]));
  /* five star-rune stones in an arc, right side */
  /* connecting constellation lines */
  ctx.strokeStyle = "rgba(255,233,176,0.55)"; ctx.lineWidth = 2.5; ctx.setLineDash([7, 7]);
  ctx.beginPath();
  RUNE_POS.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.stroke(); ctx.setLineDash([]);
  RUNE_POS.forEach(([x, y], i) => {
    const lit = state.stage > 2 || (state.stage === 2 && state.runeOrder.indexOf(i) < state.runeStep);
    const next = state.stage === 2 && state.runeOrder[state.runeStep] === i;
    const pulse = next ? 1 + Math.sin(t * 5) * 0.07 : 1;
    if (lit || next) circle(x, y, 74 * pulse, rgrad(x, y, 4, 76 * pulse,
      [[0, "rgba(255,246,200,0.9)"], [1, "rgba(255,205,100,0)"]]));
    /* carved stone disc */
    circle(x, y, 52 * pulse, rgrad(x - 16, y - 18, 4, 56 * pulse,
      lit ? [[0, "#ffe9a8"], [0.6, RUNE_COLS[i]], [1, "#5e3c17"]]
          : [[0, "#9db8c4"], [0.55, "#4a6a7c"], [1, "#22384a"]]));
    ringStroke(x, y, 52 * pulse, 6, lit ? "#f4c95d" : "#c99635");
    ringStroke(x, y, 40 * pulse, 2.5, "rgba(255,240,200,0.7)");
    text(RUNE_GLYPH[i], x, y + 2, 46 * pulse, lit ? "#fffbe8" : "#d8ecf4", "center", 800);
    star(x, y - 52 * pulse, 10, 0, lit ? "#ffd94d" : "rgba(233,184,79,0.65)");
  });
  drawDust(t, 40);
}

/* ---------- HUD + overlays ---------- */
function fmtTime(sec) {
  sec = Math.max(0, Math.ceil(sec));
  return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
}
function chip(x, y, w, label, value, accent) {
  ctx.fillStyle = "rgba(18,30,42,0.82)"; rrPath(x, y, w, 52, 14); ctx.fill();
  ctx.strokeStyle = accent || "rgba(233,184,79,0.9)"; ctx.lineWidth = 2.5;
  rrPath(x, y, w, 52, 14); ctx.stroke();
  text(label, x + 16, y + 27, 17, "#ffd977", "left", 800, 2);
  text(value, x + w - 16, y + 27, 27, "#fffbe8", "right", 800);
}
function drawHUD() {
  chip(28, 24, 218, "TIME", fmtTime(state.timeLeft), state.timeLeft < 30 ? "#e2483d" : "rgba(233,184,79,0.9)");
  chip(1034, 24, 218, "SCORE", String(state.score));
  /* three mechanism pips, top centre */
  const labels = ["RINGS", "GEAR", "RUNES"];
  for (let i = 0; i < 3; i++) {
    const x = 640 + (i - 1) * 132, y = 50;
    const done = state.stage > i, cur = state.stage === i;
    ctx.fillStyle = done ? "#e9b84f" : cur ? "rgba(255,233,176,0.95)" : "rgba(18,30,42,0.82)";
    rrPath(x - 58, y - 26, 116, 52, 14); ctx.fill();
    ctx.strokeStyle = "#8a5f1a"; ctx.lineWidth = 2.5; rrPath(x - 58, y - 26, 116, 52, 14); ctx.stroke();
    text((done ? "✓ " : "") + labels[i], x, y + 1, 19, done || cur ? "#4a2c10" : "#cfe4ee", "center", 800, 1);
  }
  if (state.messageT > 0 && state.message) {
    ctx.save(); ctx.globalAlpha = clamp(state.messageT, 0, 1);
    ctx.font = "800 30px Georgia, serif";
    const wdt = ctx.measureText(state.message).width + 64;
    ctx.fillStyle = "rgba(18,30,42,0.85)"; rrPath(640 - wdt / 2, 636, wdt, 56, 16); ctx.fill();
    ctx.strokeStyle = "rgba(233,184,79,0.95)"; ctx.lineWidth = 2.5;
    rrPath(640 - wdt / 2, 636, wdt, 56, 16); ctx.stroke();
    text(state.message, 640, 665, 30, "#ffe9b0", "center", 800);
    ctx.restore();
  }
}

function drawCover(t) {
  drawRoom(t, 0.06);
  drawHandKey(t);
  /* title block, huge and readable at thumbnail size */
  ctx.fillStyle = grad(0, 0, 0, 210, [[0, "rgba(14,34,48,0.55)"], [1, "rgba(14,34,48,0)"]]);
  ctx.fillRect(0, 0, W, 210);
  shadowText("CLOCKWORK", 640, 62, 84, "#ffe9a8", "center", 900, 6);
  shadowText("OBSERVATORY", 640, 140, 84, "#fff6c8", "center", 900, 6);
  /* dawn deadline ribbon */
  ctx.fillStyle = "#b01e3c"; rrPath(430, 186, 420, 44, 12); ctx.fill();
  ctx.strokeStyle = "#f4c95d"; ctx.lineWidth = 3; rrPath(430, 186, 420, 44, 12); ctx.stroke();
  text("ESCAPE BEFORE DAWN  •  3:00", 640, 209, 25, "#fffbe8", "center", 800, 2);
  /* start button on the carpet */
  const pulse = 1 + Math.sin(t * 3.2) * 0.02;
  ctx.save(); ctx.translate(640, 648); ctx.scale(pulse, pulse);
  ctx.fillStyle = grad(0, -36, 0, 36, [[0, "#ffc94d"], [1, "#e07f1f"]]);
  rrPath(-170, -36, 340, 72, 20); ctx.fill();
  ctx.strokeStyle = "#7c4a10"; ctx.lineWidth = 4; rrPath(-170, -36, 340, 72, 20); ctx.stroke();
  text("▶  TURN THE KEY", 0, 2, 34, "#4a2c10", "center", 900, 1);
  ctx.restore();
  ctx.fillStyle = "rgba(18,30,42,0.82)"; rrPath(322, 578, 636, 40, 14); ctx.fill();
  ctx.strokeStyle = "rgba(233,184,79,0.9)"; ctx.lineWidth = 2.5; rrPath(322, 578, 636, 40, 14); ctx.stroke();
  text("Click the rings  •  Catch the golden tooth  •  Strike the star-runes",
       640, 599, 21, "#ffe9b0", "center", 700);
}

function drawVictory(t) {
  drawRoom(t, 1);
  /* burst of dawn sparks */
  _s = SEED * 211 + 9;
  for (let i = 0; i < 150; i++) {
    const a = rr(0, TAU), d = Math.pow(rnd(), 0.6) * 560;
    const x = 640 + Math.cos(a) * d, y = 372 + Math.sin(a) * d * 0.72;
    const cols = ["#ffd94d", "#fff3c4", "#ff9a3d", "#57c4cf", "#e2483d"];
    if (rnd() < 0.4) star(x, y, rr(5, 13), rr(0, 3), pick(cols));
    else circle(x, y, rr(2, 5.5), pick(cols));
  }
  ctx.fillStyle = grad(0, 0, 0, 230, [[0, "rgba(14,34,48,0.66)"], [1, "rgba(14,34,48,0)"]]);
  ctx.fillRect(0, 0, W, 230);
  shadowText("ESCAPED!", 640, 104, 118, "#fff6c8", "center", 900, 4);
  ctx.fillStyle = "rgba(18,30,42,0.82)"; rrPath(392, 160, 496, 48, 14); ctx.fill();
  ctx.strokeStyle = "rgba(233,184,79,0.95)"; ctx.lineWidth = 2.5; rrPath(392, 160, 496, 48, 14); ctx.stroke();
  text("THE DAWN PORTAL IS OPEN", 640, 185, 30, "#ffe9a8", "center", 800, 4);
  /* score panel */
  ctx.fillStyle = "rgba(18,30,42,0.88)"; rrPath(440, 560, 400, 118, 20); ctx.fill();
  ctx.strokeStyle = "#e9b84f"; ctx.lineWidth = 3.5; rrPath(440, 560, 400, 118, 20); ctx.stroke();
  text("SCORE  " + state.score, 640, 600, 42, "#ffd94d", "center", 900, 1);
  text("Time to spare  " + fmtTime(state.timeLeft) + "   •   Press R to play again",
       640, 648, 21, "#eaf6fb", "center", 700);
}

function drawDefeat(t) {
  drawRoom(t, 0.02);
  ctx.fillStyle = "rgba(10,22,36,0.45)"; ctx.fillRect(0, 0, W, H);
  shadowText("DAWN HAS COME", 640, 250, 92, "#ffe9a8", "center", 900, 3);
  text("The clock-door seals for another hundred years.", 640, 330, 30, "#eaf6fb", "center", 700);
  ctx.fillStyle = grad(0, 0, 0, 72, [[0, "#ffc94d"], [1, "#e07f1f"]]);
  ctx.save(); ctx.translate(640, 440);
  ctx.fillStyle = grad(0, -36, 0, 36, [[0, "#ffc94d"], [1, "#e07f1f"]]);
  rrPath(-170, -36, 340, 72, 20); ctx.fill();
  ctx.strokeStyle = "#7c4a10"; ctx.lineWidth = 4; rrPath(-170, -36, 340, 72, 20); ctx.stroke();
  text("↻  TRY AGAIN", 0, 2, 34, "#4a2c10", "center", 900, 1);
  ctx.restore();
}

/* ---------- gameplay ---------- */
function say(msg) { state.message = msg; state.messageT = 3.6; }
function addScore(n) { state.score += n; }

function stageDone(nextMsg) {
  state.stage++;
  chime(523);
  if (state.stage >= 3) {
    state.mode = "victory";
    addScore(500 + Math.round(state.timeLeft) * 10);
    state.portalOpen = 1;
  } else {
    say(nextMsg);
  }
}

function clickRings(x, y) {
  const d = Math.hypot(x - RING_C.x, y - RING_C.y);
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d - RING_R[i]) < 42) {
      state.rings[i] = (state.rings[i] + 1) % 8;
      beep(392 + i * 130, 0.22, "triangle", 0.09);
      addScore(15);
      const aligned = state.rings.filter(v => v % 8 === 0).length;
      if (aligned === 3) { addScore(300); stageDone("Rings aligned! Catch the golden tooth"); }
      else say(aligned + " of 3 golden stars at the top");
      return;
    }
  }
}

function clickGear() {
  /* golden tooth must be inside the marker window at the top (-90 degrees) */
  let a = ((state.gearAngle % TAU) + TAU) % TAU;
  let diff = Math.abs(a - Math.PI * 1.5);
  diff = Math.min(diff, TAU - diff);
  if (diff < 0.30) {
    state.gearHits++; state.gearFlash = 1;
    addScore(200); chime(659);
    if (state.gearHits >= 3) { addScore(200); stageDone("Gear caught! Strike the star-runes in order"); }
    else say("Caught! " + state.gearHits + " of 3 — it spins faster…");
    state.gearSpeed += 0.55;
  } else {
    state.gearSpeed += 0.18; state.shake = 6;
    beep(140, 0.3, "sawtooth", 0.06);
    say("Missed the tooth — wait for the golden star");
  }
}

function clickRunes(x, y) {
  for (let i = 0; i < RUNE_POS.length; i++) {
    const [rx, ry] = RUNE_POS[i];
    if (Math.hypot(x - rx, y - ry) < 62) {
      state.runeLit = i;
      if (state.runeOrder[state.runeStep] === i) {
        state.runeStep++; addScore(150);
        beep(523 * Math.pow(2, state.runeStep * 2 / 12), 0.4, "triangle", 0.1);
        if (state.runeStep >= 5) { addScore(350); stageDone(""); }
        else say("Rune " + state.runeStep + " of 5 sings true");
      } else {
        state.runeStep = 0; state.shake = 6;
        beep(160, 0.35, "sawtooth", 0.06);
        say("Wrong rune — the dome forgets. Begin again");
      }
      return;
    }
  }
}

function onTap(x, y) {
  if (state.mode === "cover") { resetGame(); beep(523, 0.3, "triangle", 0.09); return; }
  if (state.mode === "victory" || state.mode === "defeat") { resetGame(); return; }
  if (state.paused) { state.paused = false; return; }
  if (state.stage === 0) clickRings(x, y);
  else if (state.stage === 1) clickGear();
  else if (state.stage === 2) clickRunes(x, y);
}

canvas.addEventListener("pointerdown", (e) => {
  const r = canvas.getBoundingClientRect();
  onTap((e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height);
});
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k === "r") resetGame();
  else if (k === "m") state.muted = !state.muted;
  else if (k === "p" && state.mode === "play") state.paused = !state.paused;
  else if (k === " " || k === "enter") {
    e.preventDefault();
    if (state.mode !== "play") resetGame();
    else if (state.stage === 1) clickGear();
  } else if (state.mode === "play" && state.stage === 0 && ["1", "2", "3"].includes(k)) {
    const i = Number(k) - 1;
    clickRings(RING_C.x + RING_R[i], RING_C.y);
  } else if (state.mode === "play" && state.stage === 2 && ["1", "2", "3", "4", "5"].includes(k)) {
    const [x, y] = RUNE_POS[Number(k) - 1];
    clickRunes(x, y);
  }
});

/* ---------- frame loop + deterministic screenshot poses ---------- */
function setupShot() {
  state.t = 2.35;
  if (SHOT === "cover") {
    state.mode = "cover"; state.timeLeft = TIME_LIMIT; state.score = 0;
  } else if (SHOT === "play") {
    state.mode = "play"; state.stage = 0; state.timeLeft = 147; state.score = 240;
    state.rings = [0, 3, 6];               /* one star already home, two to turn */
    state.message = "Turn each ring — bring its golden star to the top";
    state.messageT = 99;
  } else if (SHOT === "mech") {
    state.mode = "play"; state.stage = 2; state.timeLeft = 96; state.score = 1180;
    state.gearHits = 3; state.gearAngle = Math.PI * 1.5 + 0.55;
    state.runeStep = 3; state.portalOpen = 0.30;
    state.message = "Strike the star-runes in the dome's order";
    state.messageT = 99;
  } else if (SHOT === "victory") {
    state.mode = "victory"; state.stage = 3; state.timeLeft = 74;
    state.score = 2840; state.portalOpen = 1;
  }
}

let lastTs = 0;
function frame(ts) {
  const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
  lastTs = ts;
  if (!SHOT) {
    state.t += dt;
    if (state.mode === "play" && !state.paused) {
      state.timeLeft -= dt;
      if (state.stage === 1) state.gearAngle += state.gearSpeed * dt;
      else if (state.stage === 2) state.gearAngle += 0.35 * dt;
      if (state.messageT > 0) state.messageT -= dt;
      if (state.gearFlash > 0) state.gearFlash = Math.max(0, state.gearFlash - dt * 2.2);
      if (state.timeLeft <= 0) { state.timeLeft = 0; state.mode = "defeat"; beep(110, 0.8, "sawtooth", 0.07); }
    }
    if (state.mode === "victory") state.portalOpen = Math.min(1, state.portalOpen + dt * 0.8);
  }
  ctx.save();
  if (state.shake > 0) {
    ctx.translate(rr(-state.shake, state.shake), rr(-state.shake, state.shake));
    state.shake = Math.max(0, state.shake - dt * 26);
  }
  const t = state.t;
  if (state.mode === "cover") drawCover(t);
  else if (state.mode === "victory") drawVictory(t);
  else if (state.mode === "defeat") drawDefeat(t);
  else if (state.stage === 0) drawRings(t);
  else drawGearRunes(t);
  if (state.mode === "play") drawHUD();
  if (state.paused) {
    ctx.fillStyle = "rgba(10,22,36,0.55)"; ctx.fillRect(0, 0, W, H);
    shadowText("PAUSED", 640, 340, 84, "#ffe9a8", "center", 900, 4);
    text("Press P or tap to continue", 640, 410, 26, "#eaf6fb", "center", 700);
  }
  ctx.restore();
  requestAnimationFrame(frame);
}

if (SHOT) setupShot();
requestAnimationFrame(frame);
