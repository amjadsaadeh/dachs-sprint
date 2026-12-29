import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step, score, baseSpeed, STEP, TUNE } from '../src/sim.js';

const idle = { move: 0, down: false, jump: false, big: false };
const empty = (s) => { s.plats = []; s.obs = []; s.items = []; s.nextGround = s.nextLow = s.nextHigh = 1e9; return s; };
const peak = (input) => {
  const s = empty(createRun(1)); step(s, { ...idle, ...input });
  let top = 0, spun = 0;
  for (let i = 0; i < 200; i++) { step(s, idle); top = Math.max(top, s.p.h); spun = Math.max(spun, s.p.spin); }
  assert.equal(s.p.h, 0);
  return { top, spun };
};
const box = (s, x) => s.obs.push({ id: 9e5 + x, kind: 'stack', x: s.cam + s.p.x + x, h: 0, w: 72, tall: 66, down: 0 });

test('small jump reaches low platforms only; big jump reaches high ones with a full salto', () => {
  const a = peak({ jump: true }), b = peak({ big: true });
  assert.ok(a.top > TUNE.lowPlat && a.top < TUNE.highPlat && a.spun === 0);
  assert.ok(b.top > TUNE.highPlat && b.spun > 6);
});

test('the run gets faster with distance, up to a limit', () => {
  assert.ok(baseSpeed(0) < baseSpeed(20000) && baseSpeed(20000) < baseSpeed(80000));
  assert.ok(baseSpeed(1e7) <= TUNE.topSpeed);
});

test('three hits end the run, one life each, with a grace period', () => {
  const s = empty(createRun(1));
  for (const left of [2, 1, 0]) {
    s.grace = 0; box(s, 60); box(s, 200);
    for (let i = 0; i < 90; i++) step(s, idle);
    assert.equal(s.lives, left);
  }
  assert.ok(s.over);
  const cam = s.cam; step(s, idle); assert.equal(s.cam, cam);
});

test('shield smashes cartons, kite flies over them', () => {
  for (const kind of ['shield', 'kite']) {
    const s = empty(createRun(1));
    s.items.push({ id: 1, kind, x: s.cam + s.p.x, h: 35 }); step(s, idle);
    box(s, 300); box(s, 700);
    for (let i = 0; i < 240; i++) step(s, idle);
    assert.equal(s.lives, 3, kind);
    if (kind === 'kite') assert.ok(s.pears > 5 && s.p.h > 300);
    for (let i = 0; i < 900; i++) step(s, idle);
    assert.equal(s.shield + s.fly + s.p.h, 0);
  }
});

test('down drops through a platform; pears add points', () => {
  const s = empty(createRun(1));
  s.plats.push({ id: 5, x: -1000, h: 150, w: 9000 }); s.p.h = 150; s.p.plat = 5;
  for (let i = 0; i < 10; i++) step(s, idle);
  assert.equal(s.p.h, 150);
  for (let i = 0; i < 60; i++) step(s, { ...idle, down: true });
  assert.equal(s.p.h, 0);
  const before = score(s); s.pears++; assert.equal(score(s) - before, 50);
});

test('same seed and inputs give the same run', () => {
  const go = () => { const s = createRun(42); for (let i = 0; i < 3000; i++) step(s, { ...idle, jump: i % 97 === 0 }); return JSON.stringify(s); };
  assert.equal(go(), go());
});

// A look-ahead player that only presses buttons ten times a second must be able
// to finish without a scratch: otherwise the generator builds impossible spots.
test('generated levels are always survivable without power-ups', () => {
  const acts = [{}, { jump: true }, { down: true }, { big: true }];
  const tick = (s, a, n) => { for (let i = 0; i < n; i++) step(s, { ...idle, ...a, jump: a.jump && i === 0, big: a.big && i === 0 }); return s; };
  const plain = (s) => { s.items = []; s.shield = s.fly = 0; return s; };
  const safe = (s, a, depth) => {
    const c = tick(structuredClone(s), a, 12);
    if (c.lives < s.lives) return false;
    if (depth === 0) return tick(c, {}, 60).lives === s.lives;
    return acts.some((b) => safe(c, b, depth - 1));
  };
  for (let seed = 1; seed <= 12; seed++) {
    const s = plain(createRun(seed, 900));
    if (seed > 6) { // late game, at almost top speed
      Object.assign(s, { cam: 150000, plats: [], obs: [], nextGround: 151700, nextLow: 151300, nextHigh: 151900 });
    }
    for (let i = 0; i < 700; i++) {
      const act = acts.find((a) => safe(s, a, 0)) ?? acts.find((a) => safe(s, a, 1)) ?? acts.find((a) => safe(s, a, 3)) ?? {};
      tick(s, act, 12); plain(s);
      assert.equal(s.lives, 3, `seed ${seed} at ${(s.t).toFixed(1)}s, x ${s.cam | 0}`);
    }
  }
});
