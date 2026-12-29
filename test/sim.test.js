import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, step as stepAll, score, baseSpeed, camSpeed, STEP, TUNE } from '../src/sim.js';

const step = (s, ...inputs) => stepAll(s, inputs); // one input per player
const idle = { move: 0, down: false, jump: false, big: false };
const empty = (s) => { s.plats = []; s.obs = []; s.items = []; s.nextGround = s.nextLow = s.nextHigh = 1e9; return s; };
const peak = (input) => {
  const s = empty(createRun(1)); step(s, { ...idle, ...input });
  let top = 0, spun = 0;
  for (let i = 0; i < 200; i++) { step(s, idle); top = Math.max(top, s.players[0].h); spun = Math.max(spun, s.players[0].spin); }
  assert.equal(s.players[0].h, 0);
  return { top, spun };
};
const box = (s, x) => s.obs.push({ id: 9e5 + x, kind: 'stack', x: s.cam + s.players[0].x + x, h: 0, w: 72, tall: 66, down: 0 });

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
    s.players[0].grace = 0; box(s, 60); box(s, 200);
    for (let i = 0; i < 90; i++) step(s, idle);
    assert.equal(s.players[0].lives, left);
  }
  assert.ok(s.over);
  const cam = s.cam; step(s, idle); assert.equal(s.cam, cam);
});

test('shield smashes cartons, kite flies over them', () => {
  for (const kind of ['shield', 'kite']) {
    const s = empty(createRun(1));
    s.items.push({ id: 1, kind, x: s.cam + s.players[0].x, h: 35 }); step(s, idle);
    box(s, 300); box(s, 700);
    for (let i = 0; i < 240; i++) step(s, idle);
    assert.equal(s.players[0].lives, 3, kind);
    if (kind === 'kite') assert.ok(s.pears > 5 && s.players[0].h > 300);
    for (let i = 0; i < 900; i++) step(s, idle);
    assert.equal(s.players[0].shield + s.players[0].fly + s.players[0].h, 0);
  }
});

test('down drops through a platform; pears add points', () => {
  const s = empty(createRun(1));
  s.plats.push({ id: 5, x: -1000, h: 150, w: 9000 }); s.players[0].h = 150; s.players[0].plat = 5;
  for (let i = 0; i < 10; i++) step(s, idle);
  assert.equal(s.players[0].h, 150);
  for (let i = 0; i < 60; i++) step(s, { ...idle, down: true });
  assert.equal(s.players[0].h, 0);
  const before = score(s); s.pears++; assert.equal(score(s) - before, 50);
});

test('same seed and inputs give the same run', () => {
  const go = () => { const s = createRun(42); for (let i = 0; i < 3000; i++) step(s, { ...idle, jump: i % 97 === 0 }); return JSON.stringify(s); };
  assert.equal(go(), go());
});

test('two players: own controls and lives, shared pears, and the run goes on until both are out', () => {
  const s = empty(createRun(1, 1280, 2)), [a, b] = s.players;
  step(s, idle, { ...idle, big: true });
  assert.ok(a.h === 0 && b.h > 0);
  for (let i = 0; i < 200; i++) step(s, idle, idle);
  for (const p of s.players) { s.items.push({ id: 1, kind: 'pear', x: s.cam + p.x, h: 35 }); step(s, idle, idle); }
  assert.equal(s.pears, 2);
  const crash = (p) => { p.lives = 1; p.grace = 0; s.obs = [{ id: 2, kind: 'stack', x: s.cam + p.x, h: 0, w: 72, tall: 66, down: 0 }]; step(s, idle, idle); };
  crash(b);
  assert.ok(b.out && !a.out && a.lives === 3 && !s.over);
  assert.equal(s.events.at(-1).type, 'out');
  const x = b.x, cam = s.cam;
  step(s, idle, { ...idle, move: 1 });
  assert.ok(b.x === x && s.cam > cam);
  crash(a);
  assert.ok(s.over);
});

test('two players: a kite does not speed up the town for the one still running', () => {
  const s = empty(createRun(1, 1280, 2)), [a, b] = s.players;
  b.fly = 1; assert.equal(camSpeed(s), s.speed);
  a.out = true; assert.equal(camSpeed(s), s.speed * TUNE.flySpeedUp);
});

test('two players: a lifebuoy appears only while someone is out, and brings them back', () => {
  const s = createRun(3, 1280, 2), [a, b] = s.players;
  const buoys = () => s.items.filter((i) => i.kind === 'revive');
  const run = (seconds, until = () => false) => { for (let i = 0; i < seconds / STEP && !until(); i++) { a.grace = 1; if (!b.out) b.grace = 1; step(s, idle, idle); } };
  run(30);
  assert.equal(buoys().length, 0);
  b.lives = 1; b.grace = 0; s.obs.push({ id: 9e7, kind: 'stack', x: s.cam + b.x, h: b.h, w: 72, tall: 66, down: 0 });
  step(s, idle, idle);
  assert.ok(b.out);
  const left = s.t;
  run(20, () => buoys().some((i) => i.x < s.cam + s.width));
  assert.ok(s.t - left > 5 && s.t - left < 15, `in view after ${s.t - left}s`);
  run(20, () => buoys().some((i) => i.x < s.cam - 100));
  run(20, () => buoys().some((i) => i.x > s.cam + a.x)); // missed one, the next one comes
  const next = buoys().at(-1);
  assert.ok(next.x > s.cam + a.x);
  a.h = next.h - 35; a.vh = 0; next.x = s.cam + a.x;
  step(s, idle, idle);
  assert.ok(!b.out && b.lives === 1 && b.grace > 2 && a.lives === 3);
  assert.equal(buoys().length, 0);
  assert.ok(s.events.some((e) => e.type === 'back' && e.who === 1));
  for (let i = 0; i < 240; i++) { b.grace = 1; step(s, idle, idle); }
  assert.ok(b.h < TUNE.reviveHeight && b.vh === 0);
});

// A look-ahead player that only presses buttons ten times a second must be able
// to finish without a scratch: otherwise the generator builds impossible spots.
test('generated levels are always survivable without power-ups', () => {
  const acts = [{}, { jump: true }, { down: true }, { big: true }];
  const tick = (s, a, n) => { for (let i = 0; i < n; i++) step(s, { ...idle, ...a, jump: a.jump && i === 0, big: a.big && i === 0 }); return s; };
  const plain = (s) => { s.items = []; s.players[0].shield = s.players[0].fly = 0; return s; };
  const safe = (s, a, depth) => {
    const c = tick(structuredClone(s), a, 12);
    if (c.players[0].lives < s.players[0].lives) return false;
    if (depth === 0) return tick(c, {}, 60).players[0].lives === s.players[0].lives;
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
      assert.equal(s.players[0].lives, 3, `seed ${seed} at ${(s.t).toFixed(1)}s, x ${s.cam | 0}`);
    }
  }
});
