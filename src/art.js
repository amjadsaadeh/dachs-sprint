// Everything drawn on the canvas. All shapes are made here in code.
import { TUNE, OBSTACLES, camSpeed } from './sim.js';

const INK = '#241327';
const TAU = Math.PI * 2;
const hash = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => { const p = hex(a), q = hex(b); return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t)).join(',')})`; };

// Sky, sun and three rows of houses for each time of day.
const TIMES = [
  { top: '#e4523f', low: '#ffcd86', sun: '#fff0b8', rows: ['#e08763', '#b34f50', '#74304a'], glow: 0.25 },
  { top: '#0f2350', low: '#2f7391', sun: '#f3f0da', rows: ['#27597a', '#1a3f61', '#122a49'], glow: 1 },
  { top: '#3fa5b8', low: '#ffe9bd', sun: '#fff8d6', rows: ['#8dbdb6', '#5597a0', '#2f6c7e'], glow: 0.1 },
];
export function skyAt(cam) {
  const at = (cam / 20000) % TIMES.length;
  const a = TIMES[Math.floor(at)], b = TIMES[(Math.floor(at) + 1) % TIMES.length];
  const t = Math.max(0, (at % 1) * 3 - 2);
  return { top: mix(a.top, b.top, t), low: mix(a.low, b.low, t), sun: mix(a.sun, b.sun, t), rows: a.rows.map((c, i) => mix(c, b.rows[i], t)), glow: a.glow + (b.glow - a.glow) * t };
}

const ell = (g, x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); };
const paint = (g, fill, line = 4) => { g.fillStyle = fill; g.fill(); if (line) { g.lineWidth = line; g.strokeStyle = INK; g.stroke(); } };
const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };

// ---------- runners ----------
// Badger and dolphin share the body, limbs, scarf and movement; tail and head are their own.
const BADGER = {
  fur: '#8b8492', belly: '#4c4452', arm: '#4c4452', legs: ['#4c4452', '#5d5464'], scarf: ['#ffc02e', '#d99a10'],
  tail(g, swing) {
    g.beginPath(); g.moveTo(-20, -34); g.quadraticCurveTo(-46, -44 + swing * 5, -44, -26); g.quadraticCurveTo(-34, -18, -18, -22); g.closePath(); paint(g, '#a9a3ac');
  },
  head(g) {
    // white face, long snout, one dark stripe
    const face = () => { g.beginPath(); g.moveTo(-14, -62); g.bezierCurveTo(-17, -88, 13, -93, 24, -77); g.quadraticCurveTo(43, -72, 43, -62); g.quadraticCurveTo(38, -52, 16, -51); g.quadraticCurveTo(-11, -48, -14, -62); g.closePath(); };
    ell(g, -5, -84, 8, 8); paint(g, '#4c4452'); ell(g, -5, -84, 3.5, 3.5); paint(g, '#fbf3e6', 0);
    face(); paint(g, '#fbf3e6');
    g.save(); face(); g.clip(); poly(g, [[-20, -82], [14, -80], [34, -67], [30, -63], [12, -65], [-20, -63]]); paint(g, INK, 0); g.restore();
    face(); g.lineWidth = 4; g.strokeStyle = INK; g.stroke();
    ell(g, 13, -72, 4.4, 5); paint(g, '#fff', 0); ell(g, 14.5, -72, 2.4, 3.2); paint(g, INK, 0);
    ell(g, 42, -65, 5.5, 4.8); paint(g, INK, 0);
    g.beginPath(); g.moveTo(24, -57); g.quadraticCurveTo(30, -55, 34, -59); g.lineWidth = 2.5; g.stroke();
  },
};
const DOLPHIN = {
  fur: '#4fa3d9', belly: '#e9f6fb', arm: '#3787bd', legs: ['#2c6f9e', '#3787bd'], scarf: ['#ff5c4d', '#c23a3a'],
  tail(g, swing) {
    // tail stem ending in a fluke
    const y = swing * 5;
    g.beginPath(); g.moveTo(-14, -44); g.quadraticCurveTo(-32, -42, -42, -34 + y); g.quadraticCurveTo(-56, -48 + y, -62, -42 + y); g.quadraticCurveTo(-58, -32 + y, -50, -27 + y);
    g.quadraticCurveTo(-56, -18 + y, -50, -10 + y); g.quadraticCurveTo(-40, -12 + y, -37, -24 + y); g.quadraticCurveTo(-28, -20, -14, -20); g.closePath(); paint(g, '#4fa3d9');
  },
  head(g) {
    // fin on the crown, round forehead, slim beak with a pale underside
    g.beginPath(); g.moveTo(-10, -76); g.quadraticCurveTo(-16, -94, -30, -97); g.quadraticCurveTo(-8, -104, 6, -86); g.closePath(); paint(g, '#3787bd');
    const face = () => { g.beginPath(); g.moveTo(-14, -62); g.bezierCurveTo(-19, -90, 20, -98, 26, -73); g.quadraticCurveTo(38, -73, 47, -68); g.quadraticCurveTo(51, -63, 46, -60); g.quadraticCurveTo(32, -53, 16, -51); g.quadraticCurveTo(-11, -48, -14, -62); g.closePath(); };
    face(); paint(g, '#4fa3d9');
    g.save(); face(); g.clip(); g.beginPath(); g.moveTo(52, -64); g.lineTo(26, -64); g.quadraticCurveTo(6, -66, -16, -54); g.lineTo(-16, -40); g.lineTo(52, -40); g.closePath(); paint(g, '#e9f6fb', 0); g.restore();
    face(); g.lineWidth = 4; g.strokeStyle = INK; g.stroke();
    ell(g, 13, -74, 4.8, 5.6); paint(g, '#fff', 0); ell(g, 14.5, -74, 2.6, 3.5); paint(g, INK, 0);
    g.beginPath(); g.moveTo(46, -64.5); g.lineTo(27, -64); g.quadraticCurveTo(22, -64, 20, -67); g.lineWidth = 2.5; g.stroke();
  },
};
export const badger = (g, pose) => runner(g, BADGER, pose);
export const dolphin = (g, pose) => runner(g, DOLPHIN, pose);
export const CAST = [badger, dolphin]; // by player number

// Origin is between the feet, facing right, about 86 px tall.
function runner(g, look, { run = 0, air = false, spin = 0, fly = false, t = 0, wave = false } = {}) {
  g.save();
  g.lineJoin = g.lineCap = 'round';
  g.translate(0, -40); g.rotate(spin + (fly ? 0.35 : 0)); g.translate(0, 40);
  const swing = air || fly ? 0.9 : Math.sin(run) * 0.95;
  const bob = air || fly ? 0 : Math.abs(Math.cos(run)) * 4;
  const leg = (a, c) => {
    g.save(); g.translate(-3, -22 - bob); g.rotate(-a);
    g.beginPath(); g.roundRect(-7, -4, 14, 23, 7); paint(g, c);
    ell(g, 5, 19, 11, 6); paint(g, INK, 0);
    g.restore();
  };
  leg(-swing, look.legs[0]);
  g.translate(0, -bob);
  look.tail(g, swing);
  // body
  ell(g, 0, -36, 25, 23, -0.25); paint(g, look.fur);
  g.save(); ell(g, 0, -36, 23, 21, -0.25); g.clip(); ell(g, 11, -27, 17, 17); paint(g, look.belly, 0); g.restore();
  g.translate(0, bob); leg(swing, look.legs[1]); g.translate(0, -bob);
  // arm
  g.save(); g.translate(5, -42); g.rotate(wave ? -2.3 + Math.sin(t * 7) * 0.3 : fly ? -1.9 : air ? -1.2 : swing * 0.9);
  g.beginPath(); g.roundRect(-6, -3, 12, 25, 6); paint(g, look.arm); g.restore();
  // scarf tails
  for (const [k, c] of [[1, look.scarf[1]], [0, look.scarf[0]]]) {
    const f = Math.sin(t * 11 + k) * 5;
    g.beginPath(); g.moveTo(-6, -58); g.quadraticCurveTo(-28, -66 + f + k * 7, -48, -54 - f + k * 9); g.lineTo(-46, -44 - f + k * 9); g.quadraticCurveTo(-26, -53 + f + k * 7, -5, -48); g.closePath(); paint(g, c, 3.5);
  }
  look.head(g);
  // scarf band
  g.beginPath(); g.moveTo(-13, -57); g.quadraticCurveTo(3, -43, 20, -51); g.lineTo(19, -42); g.quadraticCurveTo(1, -35, -15, -48); g.closePath(); paint(g, look.scarf[0], 3.5);
  g.restore();
}

// ---------- things on the roofs ----------
function carton(g, x, y, w, h, c, tilt) {
  g.save(); g.translate(x, y); g.rotate(tilt);
  g.beginPath(); g.rect(-w / 2, -h, w, h); paint(g, c);
  g.fillStyle = '#f3d79f'; g.fillRect(-w * 0.12, -h + 2, w * 0.24, h * 0.42);
  g.fillStyle = '#00000022'; g.fillRect(-w / 2 + 2, -9, w - 4, 7);
  g.restore();
}
export function obstacle(g, kind, fallen = 0) {
  const { w, h } = OBSTACLES[kind];
  const rows = kind === 'tower' ? 3 : 2, each = h / rows;
  for (let i = 0; i < rows; i++) {
    const slip = fallen * (30 + i * 46), jig = (hash(i + rows) - 0.5) * 8;
    carton(g, jig + slip, -i * each * (1 - fallen * 0.9), w - i * 8, each, ['#c98a4a', '#dda25c', '#b87839'][i], fallen * (0.3 + i * 0.5));
  }
}
export function pearIcon(g, t = 0) {
  g.save(); g.scale(0.82 + 0.18 * Math.cos(t * 4), 1); g.lineJoin = 'round';
  g.beginPath(); g.moveTo(0, -17); g.bezierCurveTo(9, -17, 7, -5, 12, 2); g.bezierCurveTo(18, 18, -18, 18, -12, 2); g.bezierCurveTo(-7, -5, -9, -17, 0, -17); paint(g, '#ffdf3d', 3.5);
  ell(g, -5, 5, 2.8, 5, 0.3); paint(g, '#fffbd0', 0);
  g.beginPath(); g.moveTo(0, -17); g.lineTo(2, -24); g.lineWidth = 3.5; g.strokeStyle = INK; g.stroke();
  ell(g, 8, -21, 6, 3.2, -0.4); paint(g, '#4fae5b', 2.5);
  g.restore();
}
export function kiteIcon(g, t = 0) {
  g.save(); g.rotate(0.35 + Math.sin(t * 3) * 0.12); g.lineJoin = 'round';
  g.beginPath(); g.moveTo(0, 26); g.quadraticCurveTo(-14, 34, -4, 42); g.quadraticCurveTo(4, 48, -6, 54); g.lineWidth = 3.5; g.strokeStyle = INK; g.stroke();
  poly(g, [[0, -30], [21, -6], [0, 27], [-21, -6]]); paint(g, '#ff5c4d');
  poly(g, [[0, -30], [21, -6], [0, -6]]); paint(g, '#fff3dc', 0); poly(g, [[0, 27], [-21, -6], [0, -6]]); paint(g, '#fff3dc', 0);
  poly(g, [[0, -30], [21, -6], [0, 27], [-21, -6]]); g.lineWidth = 4; g.stroke();
  g.restore();
}
export function shieldIcon(g, t = 0) {
  // an umbrella
  g.save(); g.rotate(Math.sin(t * 2.5) * 0.12); g.lineJoin = g.lineCap = 'round';
  g.beginPath(); g.moveTo(0, -20); g.lineTo(0, 21); g.quadraticCurveTo(0, 30, 9, 28); g.lineWidth = 5; g.strokeStyle = INK; g.stroke();
  g.beginPath(); g.moveTo(-29, 2); g.bezierCurveTo(-26, -34, 26, -34, 29, 2);
  g.quadraticCurveTo(19, -7, 10, 2); g.quadraticCurveTo(0, -7, -10, 2); g.quadraticCurveTo(-19, -7, -29, 2); g.closePath(); paint(g, '#23b7b0');
  g.beginPath(); g.moveTo(-10, 1); g.quadraticCurveTo(-9, -20, 0, -25); g.quadraticCurveTo(9, -20, 10, 1); g.lineWidth = 3; g.stroke();
  g.restore();
}
export function buoyIcon(g, t = 0) {
  g.save(); g.rotate(Math.sin(t * 2.5) * 0.2);
  const ring = (r, w, color, from = 0, to = TAU) => { g.beginPath(); g.arc(0, 0, r, from, to); g.lineWidth = w; g.strokeStyle = color; g.lineCap = 'butt'; g.stroke(); };
  ring(20, 22, INK); ring(20, 14, '#fff3dc');
  for (let i = 0; i < 4; i++) ring(20, 14, '#ff5c4d', i * TAU / 4 + 0.4, i * TAU / 4 + 1.17);
  g.restore();
}
const POWER = { kite: kiteIcon, shield: shieldIcon, revive: buoyIcon };
function awning(g, x, y, w) {
  g.lineJoin = 'round';
  g.strokeStyle = INK; g.lineWidth = 5; g.beginPath();
  g.moveTo(x + 22, y + 10); g.lineTo(x + 34, y + 44); g.moveTo(x + w - 22, y + 10); g.lineTo(x + w - 34, y + 44); g.stroke();
  const n = Math.max(4, Math.round(w / 30)), s = w / n;
  for (let i = 0; i < n; i++) {
    g.beginPath(); g.moveTo(x + i * s, y + 6); g.lineTo(x + i * s, y + 21); g.arc(x + (i + 0.5) * s, y + 21, s / 2, Math.PI, 0, true); g.lineTo(x + (i + 1) * s, y + 6); g.closePath();
    paint(g, i % 2 ? '#fff3dc' : '#f0584a', 3);
  }
  g.beginPath(); g.roundRect(x - 4, y, w + 8, 11, 5); paint(g, '#fff3dc', 3.5);
}

// ---------- town ----------
function skyline(g, layer, color, scroll, W, base, glow) {
  const tile = 150 + layer * 40, first = Math.floor(scroll / tile) - 1;
  for (let i = first; i * tile - scroll < W + tile; i++) {
    const r = hash(i * 3.3 + layer * 71), q = hash(i * 7.7 + layer * 13);
    const x = i * tile - scroll, w = tile + 2, h = 130 + r * 150 - layer * 28 + (2 - layer) * 65, y = base - h;
    g.fillStyle = color;
    g.fillRect(x, y, w, h + 400);
    if (q < 0.45) { poly(g, [[x - 10, y + 1], [x + w / 2, y - 70 - r * 30], [x + w + 10, y + 1]]); g.fill(); }
    else if (q < 0.75) { for (let k = 0; k < 4; k++) g.fillRect(x + (w / 8) * k, y - 18 * (k + 1), w - (w / 4) * k, 19); }
    else if (q < 0.87) { g.fillRect(x + w * 0.3, y - 90, w * 0.4, 92); poly(g, [[x + w * 0.24, y - 89], [x + w * 0.5, y - 190], [x + w * 0.76, y - 89]]); g.fill(); }
    else { ell(g, x + w / 2, y, w * 0.42, 62); g.fill(); g.fillRect(x + w / 2 - 3, y - 96, 6, 40); }
    g.fillRect(x + w * 0.76, y - 48, 17, 50);
    for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) {
      const on = hash(i * 31 + a * 5 + b * 17 + layer) < 0.25 + glow * 0.35;
      g.fillStyle = on ? `rgba(255,214,120,${0.3 + glow * 0.6})` : 'rgba(0,0,0,.12)';
      g.beginPath(); g.roundRect(x + w * (0.17 + a * 0.26), y + 24 + b * 46, 17, 25, [8, 8, 0, 0]); g.fill();
    }
  }
}
function lanterns(g, scroll, W, y, t) {
  const span = 420, cols = ['#ffc02e', '#ff5c4d', '#23b7b0', '#fff3dc'];
  for (let i = Math.floor(scroll / span) - 1; i * span - scroll < W + span; i++) {
    const x = i * span - scroll;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + span / 2, y + 110, x + span, y); g.lineWidth = 3; g.strokeStyle = INK; g.stroke();
    for (let k = 1; k < 6; k++) {
      const u = k / 6, lx = x + u * span, ly = y + 220 * u * (1 - u) + 13 + Math.sin(t * 2 + k + i) * 2;
      ell(g, lx, ly, 22, 22); g.fillStyle = 'rgba(255,220,130,.18)'; g.fill();
      ell(g, lx, ly, 10, 12); paint(g, cols[(k + i * 5 + 5000) % 4], 3);
    }
  }
}
function roof(g, scroll, W, y, bottom) {
  g.fillStyle = '#0e5a62'; g.fillRect(0, y, W, bottom - y);
  const tw = 44, th = 30;
  g.beginPath();
  for (let r = 0; y + 14 + r * th < bottom; r++) {
    const off = (scroll + (r % 2) * (tw / 2)) % tw, ty = y + 14 + r * th;
    for (let x = -off - tw; x < W + tw; x += tw) { g.moveTo(x + tw, ty); g.arc(x + tw / 2, ty, tw / 2, 0, Math.PI); }
  }
  g.strokeStyle = '#0a434c'; g.lineWidth = 4; g.stroke();
  g.fillStyle = INK; g.fillRect(0, y - 1, W, 17);
  g.fillStyle = '#8fe3cf'; g.fillRect(0, y + 1, W, 10);
}

// ---------- whole frame ----------
// view: { W, H, ground } in game pixels; lead: seconds since the last tick
export function drawScene(g, s, view, { t, lead = 0, parts = [], menu = false, shake = 0 }) {
  const { W, H, ground } = view;
  const cam = s.cam + lead * camSpeed(s);
  const c = skyAt(s.cam);
  const sky = g.createLinearGradient(0, 0, 0, ground); sky.addColorStop(0, c.top); sky.addColorStop(1, c.low);
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  ell(g, W * 0.62, ground - 330, 150, 150); g.fillStyle = c.sun; g.globalAlpha = 0.25; g.fill();
  ell(g, W * 0.62, ground - 330, 112, 112); g.globalAlpha = 1; g.fill();
  c.rows.forEach((col, i) => skyline(g, i, col, cam * (0.08 + i * 0.11), W, ground + 10, c.glow));
  g.save();
  g.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  lanterns(g, cam * 0.55, W, Math.max(20, ground - 560), t);
  roof(g, cam, W, ground, H);
  const X = (x) => x - cam, Y = (h) => ground - h;
  for (const q of s.plats) if (X(q.x) < W + 20) awning(g, X(q.x), Y(q.h), q.w);
  for (const o of s.obs) {
    if (X(o.x) > W + 80) continue;
    g.save(); g.translate(X(o.x), Y(o.h)); obstacle(g, o.kind, o.down ? Math.min(1, (s.t - o.down) * 5) : 0); g.restore();
  }
  for (const i of s.items) {
    if (X(i.x) > W + 40) continue;
    g.save(); g.translate(X(i.x), Y(i.h) + Math.sin(t * 4 + i.x) * 3);
    if (i.kind === 'pear') pearIcon(g, t + i.x / 300);
    else { ell(g, 0, 0, 46, 46); g.fillStyle = 'rgba(255,255,255,.3)'; g.fill(); if (i.kind !== 'revive') g.translate(0, -4); POWER[i.kind](g, t); }
    g.restore();
  }
  // Player one is drawn last, so in front.
  if (!menu) for (let i = s.players.length - 1; i >= 0; i--) if (!s.players[i].out) hero(g, s, s.players[i], CAST[i], Y, t);
  for (const q of parts) { g.globalAlpha = Math.max(0, q.life / q.max); g.fillStyle = q.color; if (q.text) { g.font = '26px "Titan One", sans-serif'; g.textAlign = 'center'; g.lineWidth = 6; g.strokeStyle = INK; g.strokeText(q.text, X(q.x), Y(q.h)); g.fillText(q.text, X(q.x), Y(q.h)); } else { ell(g, X(q.x), Y(q.h), q.r, q.r); g.fill(); } }
  g.globalAlpha = 1;
  g.restore();
}
function hero(g, s, p, draw, Y, t) {
  const y = Y(p.h);
  const floor = s.plats.reduce((m, q) => (q.h <= p.h + 1 && q.x < s.cam + p.x && q.x + q.w > s.cam + p.x ? Math.max(m, q.h) : m), 0);
  const far = Math.min(1, (p.h - floor) / 340);
  ell(g, p.x, Y(floor) + 4, 32 * (1 - far * 0.6), 6); g.fillStyle = 'rgba(20,8,30,.35)'; g.fill();
  if (p.fly > 0) {
    g.beginPath(); g.moveTo(p.x + 22, y - 72); g.lineTo(p.x + 34, y - 118); g.lineWidth = 3; g.strokeStyle = INK; g.stroke();
    g.save(); g.translate(p.x + 34, y - 134); g.scale(1.15, 1.15); kiteIcon(g, t * 2); g.restore();
  }
  g.save(); g.translate(p.x, y + 2);
  if (p.grace > 0 && Math.floor(t * 14) % 2) g.globalAlpha = 0.35;
  draw(g, { run: s.cam / 34, air: p.h > floor + 2 || p.vh !== 0, spin: p.spin, fly: p.fly > 0, t });
  g.restore();
  const ring = (r, left, color) => { g.beginPath(); g.arc(p.x, y - 42, r, -Math.PI / 2, -Math.PI / 2 + TAU * left); g.lineWidth = 7; g.strokeStyle = color; g.lineCap = 'round'; g.stroke(); };
  if (p.shield > 0) {
    ell(g, p.x, y - 42, 62, 62); g.fillStyle = p.shield < 1.5 && Math.floor(t * 8) % 2 ? 'rgba(60,220,205,.1)' : 'rgba(60,220,205,.32)'; g.fill();
    ring(62, p.shield / TUNE.shieldTime, '#7df5e2');
  }
  if (p.fly > 0) ring(74, p.fly / TUNE.flyTime, '#ff8a5c');
}
