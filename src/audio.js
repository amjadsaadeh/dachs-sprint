// Small synth: sound effects plus a walking-bass loop that speeds up with the run.
let ctx, out, on = true, beat = 0, next = 0;
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

export function unlock() {
  try {
    if (!ctx) { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = on ? 0.5 : 0; out.connect(ctx.destination); }
    ctx.resume();
  } catch { ctx = undefined; }
}
export function setSound(v) { on = v; if (out) out.gain.value = v ? 0.5 : 0; }

function tone(from, to, len, type = 'triangle', vol = 0.2, at = 0) {
  if (!ctx) return;
  const t = Math.max(ctx.currentTime, at), o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len);
}
const later = (s) => (ctx ? ctx.currentTime + s : 0);
export const sfx = {
  jump: () => tone(300, 560, 0.14),
  salto: () => { tone(260, 780, 0.3); tone(520, 1100, 0.25, 'sine', 0.1, later(0.08)); },
  pear: () => { tone(880, 890, 0.07, 'square', 0.06); tone(1320, 1330, 0.12, 'square', 0.06, later(0.06)); },
  shield: () => [0, 4, 7].forEach((n, i) => tone(hz(67 + n), hz(67 + n), 0.3, 'triangle', 0.16, later(i * 0.07))),
  kite: () => tone(240, 1300, 0.55, 'sawtooth', 0.07),
  smash: () => tone(190, 60, 0.2, 'square', 0.13),
  hit: () => { tone(230, 55, 0.35, 'sawtooth', 0.2); tone(120, 40, 0.3, 'square', 0.12); },
  out: () => [60, 55, 48].forEach((n, i) => tone(hz(n), hz(n), 0.25, 'triangle', 0.18, later(0.2 + i * 0.14))),
  back: () => [60, 64, 67, 72].forEach((n, i) => tone(hz(n), hz(n), 0.25, 'triangle', 0.18, later(i * 0.08))),
  over: () => [64, 60, 57, 52].forEach((n, i) => tone(hz(n), hz(n), 0.35, 'triangle', 0.2, later(0.25 + i * 0.2))),
};

const ROOTS = [45, 45, 50, 50, 41, 43, 45, 40];
const WALK = [0, 7, 12, 7, 3, 7, 10, 7];
export function music(speed) {
  if (!ctx || !on) return;
  if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
  while (next < ctx.currentTime + 0.15) {
    const root = ROOTS[(beat >> 3) % 8], k = beat % 8, len = 0.21 - (speed - 380) / 7000;
    tone(hz(root + WALK[k]), hz(root + WALK[k]), len * 1.3, 'triangle', 0.13, next);
    if (k === 2 || k === 5) for (const n of [12, 15, 19]) tone(hz(root + 12 + n), hz(root + 12 + n), 0.09, 'square', 0.013, next);
    if (k % 2) tone(6000, 3000, 0.03, 'square', 0.012, next);
    next += len; beat++;
  }
}
