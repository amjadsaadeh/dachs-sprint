// Small 8-bit synth: sound effects plus a chiptune theme that speeds up with the run.
// Voices as on an old console: two pulse waves, a triangle bass and noise drums.
let ctx, out, tune, fx, pulse, hiss, on = true, beat = 0, next = 0, playing = '';
const LOUD = 0.7;
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

function build() {
  ctx = new AudioContext();
  out = ctx.createGain(); out.gain.value = on ? LOUD : 0;
  // Keeps music and several effects at once from distorting.
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -10; limit.ratio.value = 12; limit.attack.value = 0.002; limit.release.value = 0.12;
  out.connect(limit).connect(ctx.destination);
  tune = ctx.createGain(); tune.gain.value = 0.75; tune.connect(out);
  fx = ctx.createGain(); fx.connect(out);
  // A pulse wave that is high for a quarter of the time: the typical console lead.
  const real = new Float32Array(32), imag = new Float32Array(32);
  for (let n = 1; n < 32; n++) {
    real[n] = Math.sin(Math.PI * n / 2) / (Math.PI * n); imag[n] = (1 - Math.cos(Math.PI * n / 2)) / (Math.PI * n);
  }
  pulse = ctx.createPeriodicWave(real, imag);
  // Each random value is held for a few samples, which makes the noise crunchy.
  hiss = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
  const d = hiss.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = i % 4 ? d[i - 1] : Math.random() < 0.5 ? -1 : 1;
}
// Browsers only allow sound after a click, tap or key press, and phones may stop it
// again after a call, so this is called on every one of those.
export function unlock() {
  try {
    if (!ctx) build();
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  } catch { ctx = undefined; }
}
export function setSound(v) { on = v; if (out) out.gain.value = v ? LOUD : 0; }

// While the browser still blocks sound its clock stands still; anything
// scheduled then would come out all at once later.
const ready = () => ctx?.state === 'running';
export const state = () => ctx?.state ?? 'off';
function tone(from, to, len, type = 'pulse', vol = 0.2, at = 0, bus = fx) {
  if (!ready()) return;
  const t = Math.max(ctx.currentTime, at), o = ctx.createOscillator(), g = ctx.createGain();
  if (type === 'pulse') o.setPeriodicWave(pulse); else o.type = type;
  o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(bus); o.start(t); o.stop(t + len);
}
function noise(len, vol, at = 0, bus = fx, rate = 1) {
  if (!ready()) return;
  const t = Math.max(ctx.currentTime, at), s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = hiss; s.playbackRate.value = rate;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(g).connect(bus); s.start(t); s.stop(t + len);
}
const later = (s) => (ctx ? ctx.currentTime + s : 0);
const jingle = (notes, gap, len, vol, wait = 0) => notes.forEach((n, i) => tone(hz(n), hz(n), len, 'pulse', vol, later(wait + i * gap)));
export const sfx = {
  jump: () => tone(300, 620, 0.13, 'pulse', 0.16),
  salto: () => { tone(260, 780, 0.28, 'pulse', 0.16); tone(520, 1200, 0.22, 'pulse', 0.1, later(0.08)); },
  pear: () => { tone(988, 988, 0.07, 'square', 0.1); tone(1319, 1319, 0.16, 'square', 0.1, later(0.06)); },
  shield: () => jingle([67, 71, 74, 79], 0.06, 0.2, 0.18),
  kite: () => jingle([60, 64, 67, 72, 76, 79, 84], 0.045, 0.12, 0.18),
  smash: () => { noise(0.22, 0.25, 0, fx, 0.5); tone(190, 60, 0.2, 'square', 0.15); },
  hit: () => { noise(0.3, 0.25, 0, fx, 0.35); tone(300, 55, 0.35, 'square', 0.2); },
  out: () => jingle([60, 55, 48], 0.14, 0.25, 0.22, 0.2),
  back: () => jingle([60, 64, 67, 72], 0.08, 0.25, 0.2),
  over: () => jingle([76, 72, 69, 68, 64, 57], 0.16, 0.32, 0.22, 0.25),
};

// The theme: one line per bar, eight steps each. '-' holds the note before, '.' is silence.
export const THEME = [
  ['Am', 'A4 -  C5 E5 -  D5 C5 B4'],
  ['Am', 'A4 -  E4 A4 -  -  .  . '],
  ['Dm', 'D5 -  F5 A5 -  G5 F5 E5'],
  ['Dm', 'D5 -  A4 D5 -  -  .  . '],
  ['F',  'C5 -  A4 C5 F5 -  E5 D5'],
  ['G',  'B4 -  G4 B4 D5 -  C5 B4'],
  ['Am', 'C5 -  B4 A4 -  C5 E5 - '],
  ['E',  'E5 -  D5 B4 G#4 - B4 - '],
  ['C',  'G5 -  E5 C5 -  E5 G5 - '],
  ['G',  'D5 -  B4 G4 -  B4 D5 - '],
  ['Am', 'E5 -  C5 A4 -  C5 E5 - '],
  ['Em', 'B4 -  -  G4 B4 -  .  . '],
  ['F',  'A5 -  F5 C5 -  F5 A5 - '],
  ['C',  'G5 -  E5 C5 -  E5 G5 - '],
  ['Dm', 'F5 -  E5 D5 -  A4 D5 F5'],
  ['E',  'E5 -  -  B4 G#4 B4 D5 E5'],
];
// Bass note and the chord above it.
export const CHORDS = {
  Am: [45, 0, 3, 7], C: [48, 0, 4, 7], Dm: [50, 0, 3, 7], E: [40, 0, 4, 7], Em: [40, 0, 3, 7], F: [41, 0, 4, 7], G: [43, 0, 4, 7],
};
export function midi(name) {
  const [, letter, sharp, octave] = /^([A-G])(#?)(\d)$/.exec(name);
  return 12 * (+octave + 1) + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[letter] + (sharp ? 1 : 0);
}
// Flat list of steps: { chord, note, hold }, where hold counts the steps a note lasts.
export const STEPS = THEME.flatMap(([chord, line]) => {
  const cells = line.trim().split(/\s+/);
  return cells.map((c, i) => {
    if (c === '-' || c === '.') return { chord };
    let hold = 1;
    while (cells[i + hold] === '-') hold++;
    return { chord, note: midi(c), hold };
  });
});
// Length of one step: quicker as the town speeds up, but still a tune at top speed.
export const stepLength = (speed) => Math.max(0.135, 0.2 - (speed - 380) / 8000);

// Call every frame. mode 'menu' plays the theme slower and without drums, 'play' the full band.
export function music(mode, speed = 380) {
  if (mode !== playing) { playing = mode; beat = 0; next = 0; }
  if (!mode || !on || !ready()) return;
  if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
  while (next < ctx.currentTime + 0.2) {
    const full = mode === 'play', len = full ? stepLength(speed) : 0.25;
    const { chord, note, hold } = STEPS[beat % STEPS.length], [root, ...up] = CHORDS[chord], k = beat % 8;
    if (note) tone(hz(note), hz(note), len * hold * 1.1, 'pulse', 0.2, next, tune);
    const low = hz(root + (k % 2 ? 12 : 0));
    tone(low, low, len * 1.2, 'triangle', 0.3, next, tune);
    for (const half of [0, 1]) { // the quick broken chords
      const n = hz(root + 24 + up[(beat * 2 + half) % 3]);
      tone(n, n, len * 0.5, 'square', 0.035, next + half * len / 2, tune);
    }
    if (full) {
      if (k % 4 === 0) tone(170, 45, 0.11, 'triangle', 0.45, next, tune);
      if (k % 4 === 2) noise(0.12, 0.13, next, tune, 0.8);
      else if (k % 2) noise(0.035, 0.06, next, tune, 2);
    }
    next += len; beat++;
  }
}
