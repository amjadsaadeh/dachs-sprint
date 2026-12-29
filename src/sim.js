// Pure game rules: no DOM, no canvas, no clock. State is plain data, so it can
// be cloned, and a run is fully determined by its seed and inputs.
// Units: pixels and seconds. x grows to the right, h is height above the roof.

export const STEP = 1 / 120;
export const TUNE = {
  lives: 3,
  gravity: 2600,
  smallJump: 950, // peaks about 173 px up
  bigJump: 1310, // peaks about 330 px up
  diveSpeed: 1500,
  moveSpeed: 430,
  startSpeed: 380,
  topSpeed: 900,
  speedRamp: 45000, // distance over which most of the speed-up happens
  lowPlat: 150,
  highPlat: 300,
  flyHeight: 335,
  flyTime: 3.2,
  flySpeedUp: 1.35,
  shieldTime: 6,
  hitGrace: 1.6,
  landGrace: 1,
  reviveWait: 6, // seconds from going out until a lifebuoy can scroll into view
  reviveEvery: 12, // seconds until the next one if it was missed
  reviveGrace: 2.5,
  reviveHeight: 420,
  pxPerPoint: 4,
  pearPoints: 50,
};
export const BODY = { w: 46, h: 70 };
export const OBSTACLES = { stack: { w: 72, h: 66 }, tower: { w: 62, h: 108 } };

function rnd(s) {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const player = (x) => ({
  x, h: 0, vx: 0, vh: 0, plat: 0, dropped: 0, spin: 0, spinRate: 0, coyote: 0, buffer: 0, want: '',
  lives: TUNE.lives, out: false, fly: 0, shield: 0, grace: 0, downHeld: false,
});

export function createRun(seed = 1, width = 1280, count = 1) {
  const s = {
    rng: seed | 0, width, t: 0, cam: 0, speed: TUNE.startSpeed,
    pears: 0, over: false, nextId: 1,
    players: Array.from({ length: count }, (_, i) => player(width * (0.2 + 0.1 * i))),
    plats: [], obs: [], items: [],
    nextGround: 1700, nextLow: 1300, nextHigh: 2300, nextPower: 2400, nextRevive: 0,
    events: [],
  };
  spawn(s);
  return s;
}

export const score = (s) => Math.floor(s.cam / TUNE.pxPerPoint / 10) * 10 + s.pears * TUNE.pearPoints;
export const baseSpeed = (cam) =>
  TUNE.startSpeed + (TUNE.topSpeed - TUNE.startSpeed) * (1 - Math.exp(-cam / TUNE.speedRamp));

// The kite speeds up the town, but never under the feet of someone still running.
export const camSpeed = (s) => s.speed * (s.players.every((p) => p.out || p.fly > 0) ? TUNE.flySpeedUp : 1);

// ---------- level generation ----------
const pear = (s, x, h) => s.items.push({ id: s.nextId++, kind: 'pear', x, h });

function obstacle(s, x, h, kind) {
  s.obs.push({ id: s.nextId++, kind, x, h, ...hitSize(kind), down: 0 });
}
const hitSize = (kind) => ({ w: OBSTACLES[kind].w, tall: OBSTACLES[kind].h });

function platform(s, x, h, w, hard) {
  s.plats.push({ id: s.nextId++, x, h, w });
  const roll = rnd(s);
  const end = x + w - 48;
  if (x > s.nextRevive && s.players.some((p) => p.out)) {
    s.items.push({ id: s.nextId++, kind: 'revive', x: x + w * 0.6, h: h + 38 });
    s.nextRevive = x + s.speed * TUNE.reviveEvery;
    return;
  }
  if (x > s.nextPower && roll < 0.45) {
    s.items.push({ id: s.nextId++, kind: rnd(s) < 0.55 ? 'shield' : 'kite', x: x + w * 0.6, h: h + 38 });
    s.nextPower = x + s.speed * (8 + rnd(s) * 6);
    return;
  }
  // A carton on a low platform must never block the jump over a carton below it.
  const clash = h === TUNE.lowPlat && s.obs.some((o) => o.h === 0 && Math.abs(o.x - end) < s.speed * 0.8 + 130);
  const boxed = roll > 0.9 - 0.45 * hard && w > 260 && !clash;
  if (boxed) obstacle(s, end, h, 'stack');
  if (roll > 0.35) {
    const room = boxed ? w - 130 : w - 50;
    for (let i = 0; i < Math.floor(room / 52); i++) pear(s, x + 32 + i * 52, h + 30);
  }
}

function spawn(s) {
  const hard = Math.min(1, s.cam / 60000);
  const far = s.cam + s.width;
  // The ground row runs ahead of the platforms, which look at it for clashes.
  while (s.nextGround < far + 1800) {
    const x = s.nextGround;
    const kind = rnd(s) < 0.2 + 0.3 * hard ? 'tower' : 'stack';
    obstacle(s, x, 0, kind);
    const gap = s.speed * (1.25 + rnd(s) * (1.9 - hard)) + 120;
    if (rnd(s) < 0.4) {
      for (let i = -2; i <= 2; i++) pear(s, x + i * 62, 200 - i * i * 24);
    } else if (rnd(s) < 0.75) {
      const n = 3 + Math.floor(rnd(s) * 3);
      for (let i = 0; i < n; i++) pear(s, x + gap / 2 + (i - (n - 1) / 2) * 72, 32);
    }
    s.nextGround += gap;
  }
  while (s.nextLow < far + 600) {
    const w = 210 + rnd(s) * 230;
    platform(s, s.nextLow, TUNE.lowPlat, w, hard);
    s.nextLow += w + 160 + rnd(s) * 460;
  }
  while (s.nextHigh < far + 600) {
    const w = 200 + rnd(s) * 190;
    platform(s, s.nextHigh, TUNE.highPlat, w, hard);
    s.nextHigh += w + 260 + rnd(s) * 620;
  }
}

function cull(s) {
  const left = s.cam - 500;
  s.plats = s.plats.filter((q) => q.x + q.w > left);
  s.obs = s.obs.filter((o) => o.x > left);
  s.items = s.items.filter((i) => i.x > left);
}

// ---------- one tick ----------
// inputs: one { move: -1..1, down: held, jump: pressed now, big: pressed now } per player
export function step(s, inputs, dt = STEP) {
  s.events.length = 0;
  if (s.over) return s;
  s.t += dt;
  s.speed = baseSpeed(s.cam);
  s.cam += camSpeed(s) * dt;
  s.players.forEach((p, who) => { if (!p.out) move(s, p, who, inputs[who], dt); });
  spawn(s);
  cull(s);
  return s;
}

function move(s, p, who, input, dt) {
  p.grace = Math.max(0, p.grace - dt);
  if (p.shield > 0 && (p.shield -= dt) <= 0) { p.shield = 0; p.grace = Math.max(p.grace, 0.4); s.events.push({ type: 'shieldEnd', who }); }

  p.vx += (input.move * TUNE.moveSpeed - p.vx) * Math.min(1, 14 * dt);
  p.x = Math.max(50, Math.min(s.width * 0.75, p.x + p.vx * dt));
  const wx = s.cam + p.x;

  const downPressed = input.down && !p.downHeld;
  p.downHeld = !!input.down;

  if (p.fly > 0) {
    p.fly -= dt;
    p.h += (TUNE.flyHeight - p.h) * Math.min(1, 6 * dt);
    p.vh = 0; p.plat = 0; p.spin = 0; p.spinRate = 0; p.buffer = 0; p.coyote = 0;
    if (p.fly <= 0) { p.fly = 0; p.grace = Math.max(p.grace, TUNE.landGrace); }
  } else walkAndJump(s, p, who, input, downPressed, wx, dt);

  hits(s, p, who, wx);
}

function walkAndJump(s, p, who, input, downPressed, wx, dt) {
  const over = (q) => wx + BODY.w / 2 > q.x && wx - BODY.w / 2 < q.x + q.w;
  const plat = s.plats.find((q) => q.id === p.plat);
  let standing = p.vh === 0 && (p.h === 0 || (plat && over(plat)));
  p.coyote = standing ? 0.09 : Math.max(0, p.coyote - dt);

  if (input.big || input.jump) { p.want = input.big ? 'big' : 'small'; p.buffer = 0.13; }
  if (p.buffer > 0 && p.coyote > 0) {
    const big = p.want === 'big';
    p.vh = big ? TUNE.bigJump : TUNE.smallJump;
    p.buffer = 0; p.coyote = 0; p.plat = 0; p.dropped = 0; standing = false;
    // One full turn over the time a big jump takes to land where it started.
    p.spinRate = big ? (Math.PI * 2) / ((2 * TUNE.bigJump) / TUNE.gravity) : 0;
    p.spin = 0;
    s.events.push({ type: big ? 'salto' : 'jump', who });
  }
  p.buffer = Math.max(0, p.buffer - dt);

  if (standing && p.h > 0 && downPressed) { p.dropped = p.plat; p.plat = 0; p.coyote = 0; standing = false; p.vh = -200; }
  if (standing) return;

  const before = p.h;
  if (input.down) p.vh = Math.min(p.vh, -TUNE.diveSpeed);
  p.vh = Math.max(-TUNE.diveSpeed, p.vh - TUNE.gravity * dt);
  p.h += p.vh * dt;
  if (p.spinRate) {
    p.spin += p.spinRate * dt;
    if (p.spin >= Math.PI * 2) { p.spin = 0; p.spinRate = 0; }
  }
  if (p.vh > 0) return;
  const land = s.plats.find((q) => q.id !== p.dropped && before >= q.h && p.h <= q.h && over(q));
  if (!land && p.h > 0) return;
  p.h = land ? land.h : 0;
  p.plat = land ? land.id : 0;
  p.vh = 0; p.dropped = 0; p.spin = 0; p.spinRate = 0;
  s.events.push({ type: 'land', who });
}

// Everyone who is out drops back in from above, next to the rescuer, with one life.
function revive(s, rescuer) {
  s.players.forEach((p, who) => {
    if (!p.out) return;
    Object.assign(p, player(Math.max(50, rescuer.x - 70)), { h: TUNE.reviveHeight, lives: 1, grace: TUNE.reviveGrace });
    s.events.push({ type: 'back', who });
  });
}

function hits(s, p, who, wx) {
  const found = s.items;
  s.items = []; // the kite adds its pear trail here while we loop
  const left = found.filter((i) => {
    const near = Math.abs(i.x - wx) < 44 && Math.abs(i.h - (p.h + BODY.h / 2)) < 58;
    if (!near) return true;
    s.events.push({ type: i.kind, who, x: i.x, h: i.h });
    if (i.kind === 'pear') s.pears++;
    if (i.kind === 'shield') p.shield = TUNE.shieldTime;
    if (i.kind === 'revive') revive(s, p);
    if (i.kind === 'kite') {
      p.fly = TUNE.flyTime;
      const v = camSpeed(s);
      for (let x = v * 0.6; x < v * (TUNE.flyTime - 0.1); x += 95) pear(s, wx + x, TUNE.flyHeight + 35 + Math.sin(x / 190) * 22);
    }
    return false;
  });
  s.items = left.concat(s.items);
  if (s.players.every((q) => !q.out)) s.items = s.items.filter((i) => i.kind !== 'revive');
  if (p.fly > 0) return;
  for (const o of s.obs) {
    if (o.down) continue;
    const touch = Math.abs(o.x - wx) < (o.w + BODY.w) / 2 - 8 && p.h < o.h + o.tall - 6 && p.h + BODY.h > o.h;
    if (!touch) continue;
    if (p.shield > 0) { o.down = s.t; s.events.push({ type: 'smash', who, x: o.x, h: o.h }); continue; }
    if (p.grace > 0) continue;
    o.down = s.t;
    p.lives--;
    p.grace = TUNE.hitGrace;
    s.events.push({ type: 'hit', who, x: o.x, h: o.h });
    if (p.lives > 0) continue;
    // The run goes on for as long as anybody is left.
    p.out = true;
    s.nextRevive = s.cam + s.width + s.speed * TUNE.reviveWait;
    s.over = s.players.every((q) => q.out);
    s.events.push({ type: s.over ? 'over' : 'out', who });
    return;
  }
}
