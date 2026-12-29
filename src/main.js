import { createRun, step, score, STEP, TUNE } from './sim.js';
import * as art from './art.js';
import { createInput } from './input.js';
import * as audio from './audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game'), g = canvas.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('dachsprint.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('dachsprint.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
if (matchMedia('(pointer: coarse)').matches) document.documentElement.dataset.input = 'touch';

let screen = 'menu', view = { W: 1280, H: 720, ground: 600, scale: 1 };
let players = 1; // 2 in couch co-op
let run = createRun(7), parts = [], shake = 0, spare = 0, last = 0, clock = 0, overAt = 0;
let sound = store.get('sound', true);

// ---------- screens ----------
function go(name) {
  screen = name;
  document.body.dataset.screen = name;
  input.reset();
  document.activeElement?.blur?.();
  resize();
}
function start(count) {
  players = count;
  document.body.dataset.players = count;
  audio.unlock();
  go('play'); // sizes the view first, so the run knows how far ahead to build
  run = createRun((Math.random() * 2 ** 31) | 0, view.W, players);
  parts = []; shake = 0; spare = 0;
}
function home() { run = createRun(7, view.W); parts = []; go('menu'); showBest(); }
function pause() { if (screen === 'play') go('paused'); }
function resume() { audio.unlock(); spare = 0; go('play'); }
function toggleSound() {
  sound = !sound; store.set('sound', sound); audio.unlock(); showSound();
}
function showSound() { audio.setSound(sound); document.querySelectorAll('.sound').forEach((b) => { b.textContent = sound ? 'Sound on' : 'Sound off'; }); }
// Two players gather more pears than one, so each mode keeps its own list.
const scoreList = (count) => (count === 2 ? 'scores2' : 'scores');
function showBest() {
  $('best').textContent = [['Best', 1], ['Best together', 2]].flatMap(([name, n]) => {
    const top = store.get(scoreList(n), [])[0];
    return top ? [`${name} ${top.toLocaleString('en')}`] : [];
  }).join(' · ');
}

function finish() {
  overAt = performance.now();
  const now = score(run), old = store.get(scoreList(players), []);
  const all = [...old, now].sort((a, b) => b - a).slice(0, 5), rank = all.indexOf(now);
  store.set(scoreList(players), all);
  $('verdict').textContent = rank === 0 && old.length ? 'New best run!' : 'Game over';
  $('final').textContent = now.toLocaleString('en');
  $('detail').textContent = `${run.pears} pears ${players === 2 ? 'together ' : ''}in ${Math.round(run.t)} seconds`;
  $('scores').replaceChildren(...all.map((v, i) => {
    const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span');
    a.textContent = i === rank ? `${i + 1}. This run` : `${i + 1}.`; b.textContent = v.toLocaleString('en');
    li.className = i === rank ? 'now' : ''; li.append(a, b); return li;
  }));
  go('over');
}

const input = createInput({
  touchRoot: $('touch'),
  isPlaying: () => screen === 'play',
  players: () => players,
  onMenu(what) {
    if (what === 'mute') return toggleSound();
    if (what === 'padLost') return pause();
    if (what === 'pause') return screen === 'paused' ? resume() : pause();
    if (what === 'duo') { if (screen === 'menu') start(2); return; }
    if (screen === 'menu') start(1);
    else if (screen === 'paused') resume();
    // Someone still hammering jump should get to see their score.
    else if (screen === 'over' && performance.now() - overAt > 700) start(players);
  },
});
$('play').onclick = () => start(1);
$('duo').onclick = () => start(2);
$('again').onclick = () => start(players);
$('resume').onclick = resume;
$('pause').onclick = pause;
document.querySelectorAll('.home').forEach((b) => { b.onclick = home; });
document.querySelectorAll('.sound').forEach((b) => { b.onclick = toggleSound; });
addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// ---------- view ----------
function resize() {
  const w = innerWidth, h = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
  if (!w || !h) return;
  const W = Math.max(900, (720 * w) / h), scale = w / W, H = h / scale;
  const touch = document.documentElement.dataset.input === 'touch';
  // Tall screens put the roof higher; thumbs then rest below the action.
  view = { W, H, scale, ground: H * (w / h < 1 ? 0.64 : touch ? 0.79 : 0.84) };
  run.width = W;
  const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
  if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
  g.setTransform((cw / W), 0, 0, (ch / H), 0, 0);
}
addEventListener('resize', resize);

const HEART = '<svg viewBox="0 0 28 26"><path d="M14 23C5 16 3 12 3 8.500 3 2.500 11 1.500 14 7 17 1.500 25 2.500 25 8.500 25 12 23 16 14 23Z" stroke="#241327" stroke-width="3" stroke-linejoin="round" fill="F"/></svg>';
const NAMES = ['Badger', 'Dolphin'];
const shown = {};
function hud() {
  const set = (k, v, f) => { if (shown[k] !== v) { shown[k] = v; f(v); } };
  set('score', score(run), (v) => { $('score').textContent = v; });
  set('pears', run.pears, (v) => { $('pears').textContent = v; });
  run.players.forEach((p, n) => set('lives' + n, p.out && !run.over ? 'out' : p.lives, (v) => {
    const el = $('lives' + n);
    if (v === 'out') { el.textContent = 'Find the lifebuoy!'; el.setAttribute('aria-label', `${NAMES[n]} is out`); return; }
    el.innerHTML = Array.from({ length: TUNE.lives }, (_, i) => HEART.replace('"F"', i < v ? '"#ff4b4b"' : '"#0005"')).join('');
    el.setAttribute('aria-label', `${NAMES[n]}: ${v} lives`);
  }));
}

// ---------- effects ----------
function burst(x, h, n, color) {
  for (let i = 0; i < n; i++) parts.push({ x, h, vx: (Math.random() - 0.3) * 420, vh: Math.random() * 380, r: 3 + Math.random() * 6, color, life: 0.5, max: 0.5 });
}
const label = (x, h, text, color, vx = run.speed * 0.8) => parts.push({ x, h, vx, vh: 90, text, color, life: 0.8, max: 0.8, float: true });
function react(e) {
  audio.sfx[e.type]?.();
  const p = run.players[e.who], x = run.cam + p.x, h = p.h;
  if (e.type === 'land' || e.type === 'jump' || e.type === 'salto') burst(x - 10, h + 4, 5, '#fff3dc');
  if (e.type === 'pear') { burst(e.x, e.h, 4, '#ffdf3d'); label(e.x, e.h + 40, '+50', '#ffdf3d', 0); }
  if (e.type === 'kite') label(x, h + 110, 'Kite!', '#ff9a7a');
  if (e.type === 'shield') label(x, h + 110, 'Umbrella!', '#7df5e2');
  if (e.type === 'smash') { burst(e.x, e.h + 35, 14, '#dda25c'); shake = 7; }
  if (e.type === 'hit') { burst(e.x, e.h + 35, 12, '#ff4b4b'); label(x, h + 110, '−1 life', '#ff7a6b'); shake = 16; }
  if (e.type === 'out') { burst(x, h + 40, 20, '#fff3dc'); label(x, h + 150, `${NAMES[e.who]} is out!`, '#fff3dc'); }
  if (e.type === 'back') { burst(x, h + 40, 20, '#7df5e2'); label(x + 60, h - 170, `${NAMES[e.who]} is back!`, '#7df5e2'); }
}
function fade(dt) {
  shake = Math.max(0, shake - 45 * dt);
  for (const q of parts) { q.life -= dt; q.x += q.vx * dt; q.h += q.vh * dt; if (!q.float) q.vh -= 1100 * dt; }
  parts = parts.filter((q) => q.life > 0);
}

// ---------- loop ----------
function frame(ms) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (ms - last) / 1000 || 0);
  last = ms; clock += dt;
  input.pollPads();
  if (screen === 'play') {
    spare += dt;
    let now = null;
    while (spare >= STEP) {
      spare -= STEP;
      // Presses go to the first tick of a frame, held directions to all of them.
      now = now ? now.map((i) => ({ ...i, jump: false, big: false })) : input.take();
      step(run, now);
      run.events.forEach(react);
      if (run.over) { finish(); break; }
    }
    audio.music(run.speed);
    hud();
  }
  if (screen !== 'paused') fade(dt);
  const menu = screen === 'menu';
  if (menu && !calm.matches) run.cam = (clock * 60) % 60000;
  art.drawScene(g, menu ? { ...run, plats: [], obs: [], items: [] } : run, view, {
    t: clock, parts, menu, shake: calm.matches ? 0 : shake, lead: screen === 'play' ? spare : 0,
  });
  if (menu) poster();
}
function poster() {
  // The big badger next to the title; portrait screens get it between title and help.
  const tall = view.W / view.H < 1, k = tall ? 3 : Math.min(3.4, view.W / 390);
  g.save(); g.translate(view.W * (tall ? 0.4 : 0.73), view.ground - (tall ? 120 : 34)); g.scale(k, k);
  // The dolphin runs behind, at the same scale so that all pixels are the same size.
  g.save(); g.translate(54, -33);
  art.dolphin(g, { run: calm.matches ? 2.4 : clock * 7 + 1.6, t: clock });
  g.restore();
  art.badger(g, { run: calm.matches ? 0.8 : clock * 7, t: clock, wave: true });
  g.restore();
}

// ---------- help panel ----------
const HELP = {
  keys: ['← →', '↓', 'Space', '↑'],
  pad: ['Stick', 'Stick down', 'A', 'B or Y'],
  touch: ['◀ ▶', '▼', 'Jump', 'Salto'],
};
function help() {
  const names = HELP[document.documentElement.dataset.input] ?? HELP.keys;
  const what = ['Move', 'Dive or drop', 'Small jump', 'Big salto jump'];
  document.querySelector('.keys').replaceChildren(...names.flatMap((n, i) => {
    const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = n; b.textContent = what[i]; return [a, b];
  }));
}
new MutationObserver(() => { help(); resize(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-input'] });
for (const c of document.querySelectorAll('[data-icon]')) {
  c.width = c.height = 156;
  const q = c.getContext('2d'); q.scale(1.5, 1.5); q.translate(52, 52);
  const kind = c.dataset.icon;
  if (kind === 'stack') { q.translate(0, 34); art.obstacle(q, 'stack'); }
  if (kind === 'pear') { q.scale(1.7, 1.7); q.translate(0, 4); art.pearIcon(q); }
  if (kind === 'kite') { q.scale(0.95, 0.95); q.translate(4, -8); art.kiteIcon(q); }
  if (kind === 'badger' || kind === 'dolphin') { q.scale(1.05, 1.05); q.translate(-13, 72); art[kind](q, { run: 0.8 }); }
  if (kind === 'shield') { q.scale(1.4, 1.4); art.shieldIcon(q); }
}

help(); showSound(); showBest(); resize(); hud();
requestAnimationFrame(frame);

// For the browser test: read-only peek at the running game.
window.dachsprint = { get run() { return run; }, get screen() { return screen; } };
