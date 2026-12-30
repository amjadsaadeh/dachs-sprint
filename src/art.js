// Everything drawn on the canvas. All shapes are made here in code.
import { TUNE, OBSTACLES, camSpeed } from './sim.js';
import { TORSO, LEG, ARM, BOB, LEAP } from './frames.js';

export const PX = 3; // game units per art pixel; the canvas has one real pixel per art pixel
const INK = '#241327', CREAM = '#fff3dc';
const TAU = Math.PI * 2, RUN = LEG.length; // frames in a stride
const hash = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => { const p = hex(a), q = hex(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const px = (v) => Math.round(v / PX);

// ---------- sprites ----------
// Shapes are described in game units and baked once per frame of animation. Baking snaps every
// shape to whole pixels, so there are no soft edges, then adds the outline and a lit and a shaded rim.
const cache = new Map();
function cached(key, make) {
  let v = cache.get(key);
  if (v) cache.delete(key); // and back in at the end, so the front holds what was unused the longest
  else { v = make(); if (cache.size >= 900) cache.delete(cache.keys().next().value); }
  cache.set(key, v);
  return v;
}
// Asks for a canvas drawn by the processor. The picture is tiny, so that is cheap, while Firefox needs
// far longer to copy this many small sprites on the graphics chip. The game canvas and all sprites must
// be of the same kind, or pictures have to travel between the two.
export const PLAIN = { willReadFrequently: true };
function sheet(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d', PLAIN); return c; }
const scratch = sheet(1, 1).getContext('2d');
let pen; // the sprite being baked: { out, w, h, line, rim }

// w, h and the origin ox, oy are in art pixels; k enlarges the drawing, not its pixels.
function bake(key, w, h, ox, oy, draw, k = 1) {
  return cached(key, () => {
    scratch.canvas.width = w; scratch.canvas.height = h; // also resets the context
    scratch.setTransform(k / PX, 0, 0, k / PX, ox, oy);
    scratch.lineJoin = scratch.lineCap = 'round';
    pen = { out: new ImageData(w, h), w, h, k, line: Math.max(1, Math.round(k * 0.65)), rim: Math.max(1, Math.round(k * 0.7)) };
    draw(scratch);
    const c = sheet(w, h); c.getContext('2d').putImageData(pen.out, 0, 0);
    return { c, ox, oy };
  });
}
const put = (g, s, x, y) => g.drawImage(s.c, Math.round(x) - s.ox, Math.round(y) - s.oy);

// Moves what was just drawn on the scratch canvas into the sprite as hard pixels.
const word = new Uint32Array(1), bytes = new Uint8Array(word.buffer);
const pack = (c) => { bytes.set(hex(c)); bytes[3] = 255; return word[0]; }; // a colour as one 32-bit pixel
function commit(g, color, line, rim) {
  const { out, w, h } = pen, src = g.getImageData(0, 0, w, h).data, to = new Uint32Array(out.data.buffer);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.restore();
  // The mask has a margin, so looking past the edge finds nothing instead of the next row.
  const m = Math.max(pen.rim, 1), W = w + m * 2, mask = new Uint8Array(W * (h + m * 2)), found = [];
  for (let y = 0, i = 3; y < h; y++) for (let x = 0; x < w; x++, i += 4) if (src[i] > 115) { const at = (y + m) * W + x + m; mask[at] = 1; found.push(at); }
  if (line) {
    const ink = pack(INK), r = pen.line, round = r * r + (r > 1 ? 1 : 0);
    for (const at of found) {
      if (mask[at - 1] && mask[at + 1] && mask[at - W] && mask[at + W]) continue;
      const x = (at % W) - m, y = Math.floor(at / W) - m;
      for (let b = Math.max(-r, -y); b <= r && y + b < h; b++) for (let a = Math.max(-r, -x); a <= r && x + a < w; a++) if (a * a + b * b <= round) to[(y + b) * w + x + a] = ink;
    }
  }
  const base = pack(color), lit = pack(mix(color, '#ffffff', 0.3)), dim = pack(mix(color, '#3a1a4a', 0.28)), d = pen.rim;
  for (const at of found) to[(Math.floor(at / W) - m) * w + (at % W) - m] = !rim ? base : !mask[at + d * W] || !mask[at + d * W + d] ? dim : !mask[at - d * W] ? lit : base;
}

// Sky, sun and three rows of houses for each time of day.
const TIMES = [
  { top: '#e4523f', low: '#ffcd86', sun: '#fff0b8', rows: ['#e08763', '#b34f50', '#74304a'], glow: 0.25 },
  { top: '#0f2350', low: '#2f7391', sun: '#f3f0da', rows: ['#27597a', '#1a3f61', '#122a49'], glow: 1 },
  { top: '#3fa5b8', low: '#ffe9bd', sun: '#fff8d6', rows: ['#8dbdb6', '#5597a0', '#2f6c7e'], glow: 0.1 },
];
const skyKey = (cam) => { const at = (cam / 20000) % TIMES.length; return `${Math.floor(at)}/${Math.floor(Math.max(0, (at % 1) * 3 - 2) * 8) / 8}`; };
const skyAt = (cam) => cached(`tones/${skyKey(cam)}`, () => {
  const at = (cam / 20000) % TIMES.length;
  const a = TIMES[Math.floor(at)], b = TIMES[(Math.floor(at) + 1) % TIMES.length];
  const t = Math.floor(Math.max(0, (at % 1) * 3 - 2) * 8) / 8; // fades in steps
  return { key: skyKey(cam), top: mix(a.top, b.top, t), low: mix(a.low, b.low, t), sun: mix(a.sun, b.sun, t), rows: a.rows.map((c, i) => mix(c, b.rows[i], t)), glow: a.glow + (b.glow - a.glow) * t };
});

const ell = (g, x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); };
// line: ink outline, rim: lit top and shaded bottom edge
const paint = (g, fill, line = true, rim = line) => { g.fillStyle = '#000'; g.fill(); commit(g, fill, line, rim); };
const trace = (g, width, color = INK) => { g.lineWidth = Math.max(width, 3.6 / pen.k); g.strokeStyle = '#000'; g.stroke(); commit(g, color, false, false); };
const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };

// ---------- runners ----------
// Badger and dolphin share the body, limbs, scarf and movement; tail and head are their own.
const BADGER = {
  fur: '#8b8492', belly: '#4c4452', arm: '#4c4452', legs: ['#4c4452', '#5d5464'], scarf: ['#ffc02e', '#d99a10'],
  body: { a: '#8b8492', b: '#4c4452', c: '#74667e' },
  armEdge: '#33253a',
  near: { L: '#a39cab', M: '#746b7c', S: '#5a5063', F: '#4c4452', f: '#372a40' },
  far: { L: '#4c4452', M: '#4c4452', S: '#3d3346', F: '#372a40', f: '#372a40' },
  tail(g, swing) {
    g.beginPath(); g.moveTo(-20, -34); g.quadraticCurveTo(-46, -44 + swing * 5, -44, -26); g.quadraticCurveTo(-34, -18, -18, -22); g.closePath(); paint(g, '#a9a3ac');
  },
  head(g) {
    // white face, long snout, one dark stripe
    const face = () => { g.beginPath(); g.moveTo(-14, -62); g.bezierCurveTo(-17, -88, 13, -93, 24, -77); g.quadraticCurveTo(43, -72, 43, -62); g.quadraticCurveTo(38, -52, 16, -51); g.quadraticCurveTo(-11, -48, -14, -62); g.closePath(); };
    ell(g, -5, -84, 8, 8); paint(g, '#4c4452'); ell(g, -5, -84, 3.5, 3.5); paint(g, '#fbf3e6', false);
    face(); paint(g, '#fbf3e6');
    g.save(); face(); g.clip(); poly(g, [[-20, -82], [14, -80], [34, -67], [30, -63], [12, -65], [-20, -63]]); paint(g, INK, false); g.restore();
    if (pen.k > 1.5) { ell(g, 13, -72, 4.4, 5); paint(g, '#ffffff', false); ell(g, 14.5, -72, 2.4, 3.2); paint(g, INK, false); }
    else { ell(g, 13.5, -72, 3.4, 3.4); paint(g, '#ffffff', false); } // a pupil would vanish in the dark stripe
    ell(g, 42, -65, 5.5, 4.8); paint(g, INK, false);
    g.beginPath(); g.moveTo(24, -57); g.quadraticCurveTo(30, -55, 34, -59); trace(g, 2.5);
  },
};
const DOLPHIN = {
  fur: '#4fa3d9', belly: '#e9f6fb', arm: '#3787bd', legs: ['#2c6f9e', '#3787bd'], scarf: ['#ff5c4d', '#c23a3a'],
  body: { a: '#4fa3d9', b: '#e9f6fb', c: '#497db1' },
  armEdge: '#234a78',
  near: { L: '#84bfe4', M: '#3787bd', S: '#38689d', F: '#2c5a8a', f: '#25406c' },
  far: { L: '#2c5a8a', M: '#2c5a8a', S: '#25406c', F: '#25406c', f: '#25406c' },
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
    g.save(); face(); g.clip(); g.beginPath(); g.moveTo(52, -64); g.lineTo(26, -64); g.quadraticCurveTo(6, -66, -16, -54); g.lineTo(-16, -40); g.lineTo(52, -40); g.closePath(); paint(g, '#e9f6fb', false); g.restore();
    ell(g, 13, -74, 4.8, 5.6); paint(g, '#ffffff', false); ell(g, 14.5, -74, 2.6, 3.5); paint(g, INK, false);
    g.beginPath(); g.moveTo(46, -64.5); g.lineTo(27, -64); g.quadraticCurveTo(22, -64, 20, -67); trace(g, 2.5);
  },
};
const CAST = { badger: BADGER, dolphin: DOLPHIN };
const BY_PLAYER = ['badger', 'dolphin'];

// Copies a hand-drawn picture from frames.js into the sprite, turned the way the runner is.
function stamp(g, { top, rows }, colors) {
  const fill = (color, wanted) => {
    g.beginPath();
    rows.forEach((row, y) => [...row].forEach((c, x) => { if (wanted(c)) g.rect((x - 12) * PX, (y + top - 16) * PX, PX, PX); }));
    paint(g, color, false);
  };
  // Ink goes below everything, so turning the picture leaves no holes.
  fill(colors['#'] ?? INK, (c) => c !== '.');
  for (const [c, color] of Object.entries(colors)) if (c !== '#' && rows.some((row) => row.includes(c))) fill(color, (d) => d === c);
}

// Origin is between the feet, facing right, about 86 px tall.
// run is the angle of the stride, flap the angle of the scarf's flutter.
function runner(g, look, pose) {
  const { run = 0, air = false, spin = 0, fly = false, flap = 0 } = pose;
  g.save();
  g.lineJoin = g.lineCap = 'round';
  g.translate(0, -40); g.rotate(spin + (fly ? 0.35 : 0)); g.translate(0, 40);
  const swing = air || fly ? 0.9 : Math.sin(run) * 0.95;
  // The big poster has room for round shapes; in the game every pixel of the body is drawn by hand.
  if (pen.k > 1.5) posterBody(g, look, pose, swing); else gameBody(g, look, pose, swing);
  // scarf tails
  for (const [k, c] of [[1, look.scarf[1]], [0, look.scarf[0]]]) {
    const f = Math.sin(flap + k) * 5;
    g.beginPath(); g.moveTo(-6, -58); g.quadraticCurveTo(-28, -66 + f + k * 7, -48, -54 - f + k * 9); g.lineTo(-46, -44 - f + k * 9); g.quadraticCurveTo(-26, -53 + f + k * 7, -5, -48); g.closePath(); paint(g, c);
  }
  look.head(g);
  // scarf band
  g.beginPath(); g.moveTo(-13, -57); g.quadraticCurveTo(3, -43, 20, -51); g.lineTo(19, -42); g.quadraticCurveTo(1, -35, -15, -48); g.closePath(); paint(g, look.scarf[0]);
  g.restore();
}

function gameBody(g, look, { run = 0, air, fly }, swing) {
  const f = Math.round((run / TAU) * RUN) % RUN, leap = air || fly;
  g.save(); g.translate(PX, 0); stamp(g, leap ? LEAP.far : LEG[(f + RUN / 2) % RUN], look.far); g.restore();
  const bob = leap ? 0 : BOB[f] * PX;
  g.translate(0, bob);
  look.tail(g, swing);
  stamp(g, TORSO, look.body);
  g.translate(0, -bob); stamp(g, leap ? LEAP.near : LEG[f], look.near); g.translate(0, bob);
  stamp(g, leap ? LEAP.arm : ARM[f], { ...look.near, s: look.body.c, '#': look.armEdge }); // softer than ink, as it lies on the body
}
function posterBody(g, look, { run = 0, wave = false }, swing) {
  const bob = Math.round((Math.abs(Math.cos(run)) * 4) / PX) * PX;
  const leg = (a, c) => {
    g.save(); g.translate(-3, -22 - bob); g.rotate(-a);
    g.beginPath(); g.roundRect(-7, -4, 14, 23, 7); paint(g, c);
    ell(g, 5, 19, 11, 6); paint(g, INK, false);
    g.restore();
  };
  leg(-swing, look.legs[0]);
  g.translate(0, -bob);
  look.tail(g, swing);
  // body
  ell(g, 0, -36, 25, 23, -0.25); paint(g, look.fur);
  g.save(); ell(g, 0, -36, 23, 21, -0.25); g.clip(); ell(g, 11, -27, 17, 17); paint(g, look.belly, false); g.restore();
  g.translate(0, bob); leg(swing, look.legs[1]); g.translate(0, -bob);
  // arm
  g.save(); g.translate(5, -42); g.rotate(wave ? -2.3 + Math.sin(run) * 0.3 : swing * 0.9);
  g.beginPath(); g.roundRect(-6, -3, 12, 25, 6); paint(g, look.arm); g.restore();
}

// ---------- things on the roofs ----------
function carton(g, x, y, w, h, c, tilt) {
  g.save(); g.translate(x, y); g.rotate(tilt);
  g.beginPath(); g.rect(-w / 2, -h, w, h); paint(g, c);
  g.beginPath(); g.rect(-w * 0.12, -h, w * 0.24, h * 0.42); paint(g, '#f3d79f', false);
  g.restore();
}
function obstacle(g, kind, fallen = 0) {
  const { w, h } = OBSTACLES[kind];
  const rows = kind === 'tower' ? 3 : 2, each = h / rows;
  for (let i = 0; i < rows; i++) {
    const slip = fallen * (30 + i * 46), jig = (hash(i + rows) - 0.5) * 8;
    carton(g, jig + slip, -i * each * (1 - fallen * 0.9), w - i * 8, each, ['#c98a4a', '#dda25c', '#b87839'][i], fallen * (0.3 + i * 0.5));
  }
}
function pearIcon(g, t = 0) {
  g.save(); g.scale(0.82 + 0.18 * Math.cos(t * 4), 1); g.lineJoin = 'round';
  g.beginPath(); g.moveTo(0, -17); g.bezierCurveTo(9, -17, 7, -5, 12, 2); g.bezierCurveTo(18, 18, -18, 18, -12, 2); g.bezierCurveTo(-7, -5, -9, -17, 0, -17); paint(g, '#ffdf3d');
  ell(g, -5, 5, 2.8, 5, 0.3); paint(g, '#fffbd0', false);
  g.beginPath(); g.moveTo(0, -17); g.lineTo(2, -24); trace(g, 3.5);
  ell(g, 8, -21, 6, 3.2, -0.4); paint(g, '#4fae5b');
  g.restore();
}
function kiteIcon(g, t = 0) {
  g.save(); g.rotate(0.35 + Math.sin(t * 3) * 0.12); g.lineJoin = 'round';
  g.beginPath(); g.moveTo(0, 26); g.quadraticCurveTo(-14, 34, -4, 42); g.quadraticCurveTo(4, 48, -6, 54); trace(g, 3.5);
  poly(g, [[0, -30], [21, -6], [0, 27], [-21, -6]]); paint(g, '#ff5c4d');
  poly(g, [[0, -30], [21, -6], [0, -6]]); paint(g, '#fff3dc', false); poly(g, [[0, 27], [-21, -6], [0, -6]]); paint(g, '#fff3dc', false);
  poly(g, [[0, -30], [21, -6], [0, 27], [-21, -6]]); trace(g, 4);
  g.restore();
}
function shieldIcon(g, t = 0) {
  // an umbrella
  g.save(); g.rotate(Math.sin(t * 2.5) * 0.12); g.lineJoin = g.lineCap = 'round';
  g.beginPath(); g.moveTo(0, -20); g.lineTo(0, 21); g.quadraticCurveTo(0, 30, 9, 28); trace(g, 5);
  g.beginPath(); g.moveTo(-29, 2); g.bezierCurveTo(-26, -34, 26, -34, 29, 2);
  g.quadraticCurveTo(19, -7, 10, 2); g.quadraticCurveTo(0, -7, -10, 2); g.quadraticCurveTo(-19, -7, -29, 2); g.closePath(); paint(g, '#23b7b0');
  g.beginPath(); g.moveTo(-10, 1); g.quadraticCurveTo(-9, -20, 0, -25); g.quadraticCurveTo(9, -20, 10, 1); trace(g, 3);
  g.restore();
}
function buoyIcon(g, t = 0) {
  g.save(); g.rotate(Math.sin(t * 2.5) * 0.2);
  const ring = (r, w, color, from = 0, to = TAU) => { g.beginPath(); g.arc(0, 0, r, from, to); g.lineCap = 'butt'; trace(g, w, color); };
  ring(20, 22, INK); ring(20, 14, '#fff3dc');
  for (let i = 0; i < 4; i++) ring(20, 14, '#ff5c4d', i * TAU / 4 + 0.4, i * TAU / 4 + 1.17);
  g.restore();
}
const POWER = { kite: kiteIcon, shield: shieldIcon, revive: buoyIcon };
function awning(g, x, y, w) {
  g.beginPath();
  g.moveTo(x + 22, y + 10); g.lineTo(x + 34, y + 44); g.moveTo(x + w - 22, y + 10); g.lineTo(x + w - 34, y + 44); trace(g, 5);
  const n = Math.max(4, Math.round(w / 30)), s = w / n;
  for (let i = 0; i < n; i++) {
    g.beginPath(); g.moveTo(x + i * s, y + 6); g.lineTo(x + i * s, y + 21); g.arc(x + (i + 0.5) * s, y + 21, s / 2, Math.PI, 0, true); g.lineTo(x + (i + 1) * s, y + 6); g.closePath();
    paint(g, i % 2 ? '#fff3dc' : '#f0584a');
  }
  g.beginPath(); g.roundRect(x - 4, y, w + 8, 11, 5); paint(g, '#fff3dc');
}


// ---------- baked frames ----------
// Animations run on a few fixed frames: `beat` is the frame number, `angle` the angle it stands for.
const beat = (angle, n) => ((Math.floor((angle / TAU) * n) % n) + n) % n;
const angle = (frame, n) => (frame / n) * TAU;

function runnerSprite(who, { run = 0, flap = 0, spin = 0, air = false, fly = false, wave = false }, k = 1) {
  const a = air || fly ? 0 : beat(run, RUN), f = beat(flap, 4), r = beat(spin + TAU / 32, 16);
  const size = Math.ceil(64 * k);
  return bake(`${who}/${a}/${f}/${r}/${+air}${+fly}${+wave}/${k}`, size, size, size >> 1, Math.round(45 * k), (g) =>
    runner(g, CAST[who], { run: angle(a, RUN), flap: angle(f, 4), spin: angle(r, 16), air, fly, wave }), k);
}
const boxSprite = (kind, fallen) => {
  const f = Math.round(fallen * 5);
  return bake(`box/${kind}/${f}`, 90, 70, 24, 45, (g) => obstacle(g, kind, f / 5));
};
// Each thing sways at its own rate (radians per second).
const THING = { pear: [pearIcon, 4], kite: [kiteIcon, 3], shield: [shieldIcon, 2.5], revive: [buoyIcon, 2.5] };
const thingSprite = (kind, t) => {
  const [draw, rate] = THING[kind], f = beat(t * rate, 8);
  return bake(`${kind}/${f}`, 44, 44, 22, 20, (g) => draw(g, angle(f, 8) / rate));
};
const awningSprite = (w) => bake(`awning/${w}`, w + 8, 20, 4, 2, (g) => awning(g, 0, 0, w * PX));

// Arrows for the key help and the touch buttons, as no pixel font has all of them.
const ARROW = ['...X...', '..XX...', '.XXXXXX', 'XXXXXXX', '.XXXXXX', '..XX...', '...X...'];
const TURN = { left: (x, y) => [x, y], right: (x, y) => [6 - x, y], up: (x, y) => [y, x], down: (x, y) => [y, 6 - x] };
const HEART = ['.XX..XX.', 'XoXXXXXX', 'XXXXXXXX', 'XXXXXXXX', '.XXXXXX.', '..XXXX..', '...XX...'];
function heart(g, full) {
  HEART.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === '.') return;
    g.fillStyle = INK; g.fillRect(x, y + 1, 3, 1); g.fillRect(x + 1, y, 1, 3);
  }));
  HEART.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === '.') return;
    g.fillStyle = !full ? '#5a3a52' : c === 'o' ? '#ffd0c4' : y > 3 ? '#c9303f' : '#ff4b4b'; g.fillRect(x + 1, y + 1, 1, 1);
  }));
}
// Pictures for the page around the canvas. The page scales them up, see style.css.
export function icon(canvas, kind) {
  const [w, h] = kind in TURN ? [7, 7] : kind.startsWith('heart') ? [10, 9] : kind === 'pear' ? [13, 17] : kind in CAST ? [21, 17] : [26, 24];
  canvas.width = w; canvas.height = h;
  canvas.style.setProperty('--w', w); canvas.style.setProperty('--h', h);
  const g = canvas.getContext('2d');
  if (kind in TURN) ARROW.forEach((row, y) => [...row].forEach((c, x) => { if (c === 'X') box(g, INK, ...TURN[kind](x, y), 1, 1); }));
  else if (kind.startsWith('heart')) heart(g, kind === 'heart');
  else if (kind in CAST) put(g, runnerSprite(kind, { run: 0.8 }), 5, 32);
  else if (kind === 'stack') put(g, boxSprite('stack', 0), 13, 23);
  else if (kind === 'pear') put(g, thingSprite('pear', 0), 6, 10);
  else put(g, thingSprite(kind, 0), kind === 'kite' ? 14 : 13, kind === 'kite' ? 10 : 12);
}

// ---------- hard-edged helpers, in art pixels ----------
const box = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
// A disc is dozens of rows, so it is made once and then copied.
const disc = (g, color, cx, cy, rx, ry = rx) => put(g, cached(`disc/${color}/${rx}/${ry}`, () => {
  const ox = Math.ceil(rx), oy = Math.ceil(ry), c = sheet(ox * 2, oy * 2);
  rowsOf(c.getContext('2d'), color, ox, oy, rx, ry);
  return { c, ox, oy };
}), cx, cy);
function rowsOf(g, color, cx, cy, rx, ry) {
  g.fillStyle = color;
  for (let y = -Math.ceil(ry); y < ry; y++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - ((y + 0.5) / ry) ** 2)));
    if (half) g.fillRect(cx - half, cy + y, half * 2, 1);
  }
}
function wire(g, color, x0, y0, x1, y1) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  g.fillStyle = color;
  for (let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1, 1);
}
let fontReady = false;
function text(g, str, color, x, y) {
  const font = '8px "Press Start 2P"', ready = fontReady ||= document.fonts.check(font);
  const draw = () => bake(`text/${str}/${color}/${ready}`, str.length * 8 + 6, 14, str.length * 4 + 3, 7, (q) => {
    q.setTransform(1, 0, 0, 1, 0, 0);
    q.font = ready ? font : 'bold 9px monospace'; q.textBaseline = 'alphabetic'; q.fillText(str, 3, 11);
    commit(q, color, true, false);
  });
  put(g, draw(), x, y);
}

// ---------- town ----------
// Ordered dithering: how far a colour step has progressed decides which pixels already changed.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function skySheet(sky, ground, rows) {
  return cached(`sky/${sky.key}/${ground}/${rows}`, () => {
    const c = sheet(4, rows), g = c.getContext('2d'), n = 9;
    const tones = Array.from({ length: n + 1 }, (_, i) => mix(sky.top, sky.low, i / n));
    for (let y = 0; y < rows; y++) for (let x = 0; x < 4; x++) {
      const at = Math.min(1, y / ground) * n, i = Math.floor(at);
      // Flat bands with a dithered seam between them.
      const seam = ((at % 1) - 0.5) * 2;
      box(g, tones[Math.min(n, i + (seam > (BAYER[(y % 4) * 4 + x] + 0.5) / 16 ? 1 : 0))], x, y, 1, 1);
    }
    return g.createPattern(c, 'repeat-x');
  });
}
const HALO = 50, SUN = 37;
const sunSheet = (sky) => cached(`sun/${sky.key}`, () => {
  const c = sheet(HALO * 2, HALO * 2), g = c.getContext('2d'), out = new ImageData(HALO * 2, HALO * 2);
  const to = new Uint32Array(out.data.buffer), color = pack(sky.sun);
  for (let y = 0; y < HALO * 2; y++) for (let x = 0; x < HALO * 2; x++) {
    const d = Math.hypot(x + 0.5 - HALO, y + 0.5 - HALO);
    if (d < SUN || (d < HALO && (1 - (d - SUN) / (HALO - SUN)) * 0.6 > (BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16)) to[y * HALO * 2 + x] = color;
  }
  g.putImageData(out, 0, 0);
  return { c, ox: HALO, oy: HALO };
});

const TOP = 72; // room above the walls for the tallest spire
const EAVE = 5; // and beside them for the eaves
function house(i, layer, sky) {
  return cached(`house/${i}/${layer}/${sky.key}`, () => {
    const r = hash(i * 3.3 + layer * 71), q = hash(i * 7.7 + layer * 13);
    const w = tileOf(layer), h = Math.round((130 + r * 150 - layer * 28 + (2 - layer) * 65) / PX);
    const c = sheet(w + EAVE * 2, TOP + h), g = c.getContext('2d');
    g.translate(EAVE, TOP);
    const wall = sky.rows[layer], dark = mix(wall, INK, 0.16), deep = mix(wall, INK, 0.32), light = mix(wall, sky.sun, 0.22);
    // One pixel row of a roof, `half` wide to each side of cx: lit left edge, shaded right side, tile courses.
    const row = (cx, y, half, course) => {
      box(g, course ? dark : wall, cx - half, y, half * 2, 1);
      box(g, course ? deep : dark, cx + Math.round(half * 0.35), y, half - Math.round(half * 0.35), 1);
      box(g, light, cx - half, y, 1, 1);
    };
    const cone = (cx, base, half, tall) => { for (let y = 0; y < tall; y++) row(cx, base - tall + y, Math.max(1, Math.round((half * (y + 1)) / tall)), y % 4 === 3); };
    const mid = w >> 1;
    const chimney = (y) => { box(g, wall, Math.round(w * 0.76), y, 6, -y + 2); box(g, dark, Math.round(w * 0.76) + 4, y, 2, -y + 2); box(g, deep, Math.round(w * 0.76) - 1, y, 8, 2); };
    chimney(-17);
    if (q < 0.45) cone(mid, 0, mid + 3, Math.round((70 + r * 30) / PX));
    else if (q < 0.75) for (let k = 0; k < 4; k++) {
      const x = Math.round((w / 8) * k), y = -6 * (k + 1), wide = w - x * 2;
      box(g, wall, x, y, wide, 6); box(g, light, x, y, wide, 1); box(g, dark, x + wide - 3, y + 1, 3, 5);
    }
    else if (q < 0.87) {
      const half = Math.round(w * 0.2);
      box(g, wall, mid - half, -30, half * 2, 30); box(g, light, mid - half, -30, 1, 30); box(g, dark, mid + half - 3, -30, 3, 30);
      cone(mid, -30, half + 3, 34);
      box(g, deep, mid - 2, -22, 4, 7); box(g, deep, mid - 1, -23, 2, 1);
    } else {
      const wide = Math.round(w * 0.42), tall = 20;
      box(g, wall, mid - 1, -tall - 12, 2, 13);
      for (let y = 0; y < tall; y++) row(mid, y - tall, Math.max(2, Math.round(wide * Math.sqrt(1 - (1 - (y + 0.5) / tall) ** 2))), y % 5 === 4);
    }
    box(g, wall, 0, 0, w, h); box(g, dark, w - 3, 0, 3, h); box(g, light, 0, 0, 1, h); box(g, deep, 0, 0, w, 1);
    // a few loose bricks
    for (let k = 0; k < h / 5; k++) box(g, dark, 2 + Math.floor(hash(i * 5 + k * 9.1 + layer) * (w - 10)), 3 + Math.floor(hash(i + k * 4.7) * h), 3, 1);
    for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) {
      const on = hash(i * 31 + a * 5 + b * 17 + layer) < 0.25 + sky.glow * 0.35;
      const x = Math.round(w * (0.17 + a * 0.26)), y = 8 + b * 15, glass = on ? mix(wall, '#ffd678', 0.35 + sky.glow * 0.6) : deep;
      box(g, glass, x + 1, y, 4, 1); box(g, glass, x, y + 1, 6, 7);
      box(g, on ? mix(glass, INK, 0.3) : dark, x + 3, y, 1, 8); box(g, on ? mix(glass, INK, 0.3) : dark, x, y + 4, 6, 1);
      box(g, light, x - 1, y + 8, 8, 1);
    }
    return { c, ox: EAVE, oy: TOP + h };
  });
}
const tileOf = (layer) => Math.round((150 + layer * 40) / PX);
function skyline(g, layer, sky, scroll, cols, base) {
  const tile = tileOf(layer);
  for (let i = Math.floor(scroll / tile) - 1; i * tile - scroll < cols + EAVE; i++) put(g, house(i, layer, sky), i * tile - scroll, base);
}
const BULBS = ['#ffc02e', '#ff5c4d', '#23b7b0', CREAM];
const bulb = (color) => bake(`bulb/${color}`, 12, 14, 6, 6, (g) => { ell(g, 0, 0, 7.5, 9); paint(g, color); });
const span = 140, sag = (u) => Math.round(73 * u * (1 - u));
const cord = () => cached('cord', () => {
  const c = sheet(span, 24), g = c.getContext('2d');
  for (let k = 0; k < span; k++) {
    const a = sag(k / span), b = sag((k + 1) / span);
    box(g, INK, k, Math.min(a, b), 1, Math.max(1, Math.abs(b - a)));
  }
  return { c, ox: 0, oy: 0 };
});
function lanterns(g, scroll, cols, y, t) {
  for (let i = Math.floor(scroll / span) - 1; i * span - scroll < cols; i++) {
    const x = i * span - scroll;
    put(g, cord(), x, y);
    for (let k = 1; k < 6; k++) {
      const lx = x + Math.round((k / 6) * span), ly = y + sag(k / 6) + 5 + Math.round(Math.sin(t * 2 + k + i) * 0.7);
      disc(g, 'rgba(255,220,130,.18)', lx, ly, 8);
      put(g, bulb(BULBS[(k + i * 5 + 5000) % 4]), lx, ly);
    }
  }
}
const TW = 14, TH = 10;
const tiles = () => cached('tiles', () => {
  const c = sheet(TW, TH * 2), g = c.getContext('2d');
  box(g, '#0e5a62', 0, 0, TW, TH * 2);
  for (let r = -1; r < 2; r++) for (let x = 0; x < TW; x++) {
    const u = (x + (r & 1) * (TW / 2)) % TW, y = r * TH + Math.round(Math.sqrt(1 - ((u - 6.5) / 7) ** 2) * 6) + 2;
    box(g, '#0a434c', x, y, 1, 2);
    if (u > 1 && u < 7) box(g, '#1a7378', x, y - 2, 1, 1);
  }
  return g.createPattern(c, 'repeat');
});
function roof(g, scroll, cols, y, rows) {
  const off = scroll % TW;
  g.save(); g.translate(-off, y + 5); g.fillStyle = tiles(); g.fillRect(0, 0, cols + TW, rows - y); g.restore();
  box(g, INK, 0, y, cols, 6); box(g, '#8fe3cf', 0, y + 1, cols, 3); box(g, '#c9f7e6', 0, y + 1, cols, 1);
  // Gutter joints, so the edge shows the speed too.
  for (let x = -(scroll % 32); x < cols; x += 32) box(g, '#4fae9f', x, y + 1, 1, 3);
}

// ---------- drawing ahead ----------
// Making a sprite takes far longer than copying it. Whatever is about to come into view is made
// here a little at a time; left to drawScene, a new sky alone would mean two dozen houses in one frame.
const AHEAD = 1600; // game units
function* upcoming(s, { cols, rows, ground }) {
  for (const q of s.plats) if (px(q.x - s.cam) < cols + 200) yield () => awningSprite(px(q.w));
  for (const cam of [s.cam, s.cam + AHEAD]) {
    const sky = skyAt(cam);
    yield () => skySheet(sky, px(ground), rows);
    yield () => sunSheet(sky);
    for (let layer = 0; layer < 3; layer++) {
      const tile = tileOf(layer), from = px(s.cam * (0.08 + layer * 0.11)), to = px(cam * (0.08 + layer * 0.11)) + cols + EAVE + tile;
      for (let i = Math.floor(from / tile) - 1; i * tile < to; i++) yield () => house(i, layer, sky);
    }
  }
  for (let n = 0; n < s.players.length; n++) {
    const who = BY_PLAYER[n];
    for (let flap = 0; flap < 4; flap++) {
      const pose = { flap: angle(flap, 4) + 0.01 };
      for (let run = 0; run < RUN; run++) yield () => runnerSprite(who, { ...pose, run: angle(run, RUN) + 0.01 });
      for (let spin = 0; spin < 16; spin++) yield () => runnerSprite(who, { ...pose, air: true, spin: angle(spin, 16) });
      yield () => runnerSprite(who, { ...pose, fly: true, air: true });
    }
  }
  for (const kind in THING) for (let f = 0; f < 8; f++) yield () => thingSprite(kind, (angle(f, 8) + 0.01) / THING[kind][1]);
  for (const kind in OBSTACLES) for (let f = 0; f <= 5; f++) yield () => boxSprite(kind, f / 5);
}
// Works through the list for up to `budget` milliseconds, then goes on in the next frame.
// Once through, it rests until something new is ahead.
let list, listFor = '';
export function prepare(s, view, budget) {
  const now = `${skyKey(s.cam + AHEAD)}/${Math.floor(s.cam / 400)}/${s.plats.at(-1)?.id}/${s.players.length}/${view.cols}/${view.rows}/${view.ground}`;
  if (now !== listFor) { listFor = now; list = upcoming(s, view); }
  const end = performance.now() + budget;
  while (list && performance.now() < end) {
    const { value: make, done } = list.next();
    if (done) list = null; else make();
  }
}

// ---------- whole frame ----------
// view: { cols, rows, ground } where ground is in game units; lead: seconds since the last tick
export function drawScene(g, s, view, { t, lead = 0, parts = [], menu = false, shake = 0 }) {
  const { cols, rows } = view, ground = px(view.ground);
  const cam = s.cam + lead * camSpeed(s), sky = skyAt(s.cam);
  g.imageSmoothingEnabled = false;
  g.fillStyle = skySheet(sky, ground, rows); g.fillRect(0, 0, cols, rows);
  put(g, sunSheet(sky), cols * 0.62, ground - 110);
  for (let i = 0; i < 3; i++) skyline(g, i, sky, px(cam * (0.08 + i * 0.11)), cols, ground + 1);
  g.save();
  const jolt = () => Math.round(((Math.random() - 0.5) * shake) / PX);
  g.translate(jolt(), jolt());
  lanterns(g, px(cam * 0.55), cols, Math.max(7, ground - 187), t);
  roof(g, px(cam), cols, ground, rows);
  // World and camera are rounded separately, so things keep their distance to each other.
  const X = (x) => px(x) - px(cam), Y = (h) => ground - px(h);
  for (const q of s.plats) if (X(q.x) < cols + 8) put(g, awningSprite(px(q.w)), X(q.x), Y(q.h));
  for (const o of s.obs) if (X(o.x) < cols + 30) put(g, boxSprite(o.kind, o.down ? Math.min(1, (s.t - o.down) * 5) : 0), X(o.x), Y(o.h));
  for (const i of s.items) {
    const x = X(i.x), y = Y(i.h) + Math.round(Math.sin(t * 4 + i.x));
    if (x > cols + 16) continue;
    if (i.kind !== 'pear') { disc(g, 'rgba(255,255,255,.3)', x, y, 16); disc(g, 'rgba(255,255,255,.2)', x, y, 13); }
    put(g, thingSprite(i.kind, i.kind === 'pear' ? t + i.x / 300 : t), x, y);
  }
  // Player one is drawn last, so in front.
  if (!menu) for (let i = s.players.length - 1; i >= 0; i--) if (!s.players[i].out) hero(g, s, s.players[i], BY_PLAYER[i], Y, t);
  for (const q of parts) {
    const left = Math.max(0, q.life / q.max);
    if (q.text) { if (left > 0.25 || Math.floor(t * 20) % 2) text(g, q.text, q.color, X(q.x), Y(q.h)); continue; }
    const size = Math.max(1, Math.round((q.r * 2 * left) / PX));
    box(g, q.color, X(q.x) - (size >> 1), Y(q.h) - (size >> 1), size, size);
  }
  g.restore();
}
function hero(g, s, p, who, Y, t) {
  const x = px(p.x), y = Y(p.h);
  const floor = s.plats.reduce((m, q) => (q.h <= p.h + 1 && q.x < s.cam + p.x && q.x + q.w > s.cam + p.x ? Math.max(m, q.h) : m), 0);
  const far = Math.min(1, (p.h - floor) / 340);
  disc(g, 'rgba(20,8,30,.35)', x, Y(floor) + 2, Math.round(11 * (1 - far * 0.6)), 2);
  if (p.fly > 0) {
    wire(g, INK, x + 7, y - 24, x + 11, y - 36);
    put(g, thingSprite('kite', t * 2), x + 11, y - 45);
  }
  if (p.shield > 0) disc(g, p.shield < 1.5 && Math.floor(t * 8) % 2 ? 'rgba(60,220,205,.12)' : 'rgba(60,220,205,.4)', x, y - 14, 21);
  // Blinks while nothing can hurt it.
  if (!(p.grace > 0 && Math.floor(t * 14) % 2)) put(g, runnerSprite(who, { run: s.cam / 34, air: p.h > floor + 2 || p.vh !== 0, spin: p.spin, fly: p.fly > 0, flap: t * 11 }), x, y + 1);
  const ring = (r, left, color) => {
    const n = Math.round(r * 2.5);
    for (let i = 0; i < n * left; i++) box(g, color, Math.round(x - 1 + Math.sin(angle(i, n)) * r), Math.round(y - 15 - Math.cos(angle(i, n)) * r), 2, 2);
  };
  if (p.shield > 0) ring(21, p.shield / TUNE.shieldTime, '#7df5e2');
  if (p.fly > 0) ring(25, p.fly / TUNE.flyTime, '#ff8a5c');
}
// The big badger next to the title, with the dolphin peeking out from behind. Same pixels, more of them.
export function poster(g, view, t, still) {
  const { cols, rows } = view, ground = px(view.ground), tall = cols < rows;
  const k = Math.round((tall ? 3.4 : Math.min(4.6, cols / 100)) * 5) / 5, small = Math.round(k * 3.1) / 5;
  const x = cols * (tall ? 0.52 : 0.78), y = ground - (tall ? 20 : 11);
  const pose = (run) => ({ run, flap: run * 2 });
  put(g, runnerSprite('dolphin', pose(still ? 2.4 : t * 7 + 1.6), small), x + ((tall ? 48 : 34) * k) / PX, y - (34 * k) / PX);
  put(g, runnerSprite('badger', { ...pose(still ? 0.8 : t * 7), wave: true }, k), x, y);
}
