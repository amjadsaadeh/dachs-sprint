// Plays the game in a real Chrome set up like a phone and measures how smoothly it runs.
// Needs Chrome or Chromium (set CHROME_PATH if it is somewhere unusual), but no packages.
// The fps here come from a computer slowed down, not from a phone, and vary with the machine. So the strict
// limits are on the work per frame, which does not; the limit on fps only catches a disaster.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMeter } from '../src/fps.js';

const SLOWDOWN = 4; // how much slower than this computer the page runs
const LIMIT = { calls: 400, sprites: 8, fps: 20 };

test('the meter gives the average fps and the longest gap of each half second', () => {
  const m = createMeter();
  let t = 1000, told = 0;
  m.tick(t);
  for (let i = 0; i < 24; i++) told += m.tick(t += 20);
  told += m.tick(t += 60);
  assert.deepEqual([told, m.fps, m.worst], [1, 46, 60]);
  assert.equal(m.tick(t += 60000), false); // back from the background
  for (let i = 0; i < 50; i++) told += m.tick(t += 10);
  assert.deepEqual([told, m.fps, m.worst], [2, 100, 10]);
});

const chrome = [process.env.CHROME_PATH, 'google-chrome', 'chromium', 'chromium-browser', '/opt/pw-browsers/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((c) => c && spawnSync(c, ['--version']).status === 0);

// Runs in the page before the game: counts the work of each frame.
function spy() {
  let seed = 5;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // the same town every time
  const frames = window.frameLog = [];
  let calls = 0, sprites = 0, last = 0;
  const plain = (c) => c.getContext('2d').getContextAttributes().willReadFrequently;
  window.onGpu = 0;
  const proto = CanvasRenderingContext2D.prototype;
  for (const name of ['fillRect', 'drawImage', 'fill', 'stroke', 'fillText']) {
    const real = proto[name];
    proto[name] = function (...a) { if (this.canvas.id === 'game') { calls++; if (!plain(this.canvas) || (name === 'drawImage' && !plain(a[0]))) onGpu++; } return real.apply(this, a); };
  }
  const create = document.createElement;
  // Sprites made ahead have a time budget; the ones needed at once are what makes a frame late.
  document.createElement = function (name, ...a) { if (name === 'canvas' && !new Error().stack.includes('prepare')) sprites++; return create.call(this, name, ...a); };
  const raf = window.requestAnimationFrame;
  window.requestAnimationFrame = (f) => raf((ms) => {
    calls = sprites = 0;
    const t = performance.now();
    f(ms);
    frames.push({ gap: ms - last, script: performance.now() - t, calls, sprites });
    last = ms;
  });
}

async function openPhone(t, query = '') {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
  const server = createServer(async (req, res) => {
    const path = normalize(req.url.replace(/\?.*/, '').replace(/\/$/, '/index.html'));
    try { const body = await readFile(join(root, path)); res.setHeader('content-type', types[extname(path)] ?? 'text/plain'); res.end(body); } catch { res.statusCode = 404; res.end(); }
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const profile = await mkdtemp(join(tmpdir(), 'dachsprint-'));
  const browser = spawn(chrome, ['--headless', '--no-sandbox', '--no-first-run', '--mute-audio', '--disable-background-networking', '--disable-component-update', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const gone = new Promise((ok) => browser.once('exit', ok));
  let socket;
  t.after(async () => {
    socket?.close(); browser.kill(); server.close(); await gone;
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
  const debug = await new Promise((ok, fail) => {
    let text = '';
    browser.stderr.on('data', (d) => { text += d; const m = text.match(/ws:\/\/\S+/); if (m) ok(new URL(m[0])); });
    browser.once('exit', () => fail(new Error(`Chrome did not start: ${text}`)));
  });
  const page = (await (await fetch(`http://${debug.host}/json`)).json()).find((p) => p.type === 'page');
  socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, fail) => { socket.onopen = ok; socket.onerror = fail; });
  let id = 0;
  const waiting = new Map(), errors = [];
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description);
    const w = waiting.get(m.id);
    if (w) { waiting.delete(m.id); if (m.error) w.fail(new Error(m.error.message)); else w.ok(m.result); }
  };
  const send = (method, params = {}) => new Promise((ok, fail) => { waiting.set(++id, { ok, fail }); socket.send(JSON.stringify({ id, method, params })); });
  const run = async (f, ...args) => {
    const r = await send('Runtime.evaluate', { expression: `(${f})(...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
    return r.result.value;
  };
  const tap = async (selector) => {
    const at = await run((s) => { const b = document.querySelector(s).getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }, selector);
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 3, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${spy})()` });
  await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/${query}` });
  await wait(1000);
  return { send, run, tap, errors };
}
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

// A missing browser may skip this at home, but must not go unnoticed on the build server.
test('runs smoothly on a phone', { skip: !chrome && !process.env.CI && 'no Chrome found, set CHROME_PATH', timeout: 60000 }, async (t) => {
  assert.ok(chrome, 'no Chrome found');
  const { send, run, tap, errors } = await openPhone(t);
  const fps = () => run(() => ({ on: document.querySelector('#menu .fps').getAttribute('aria-checked'), shown: !!document.querySelector('#fps').offsetParent, text: document.querySelector('#fps').textContent }));

  assert.equal((await fps()).on, 'false');
  await tap('#menu .fps');
  await tap('#play');
  await wait(1200);
  const meter = await fps();
  assert.ok(meter.on === 'true' && meter.shown, 'the switch shows the fps');
  assert.match(meter.text, /^\d+ fps, worst \d+ ms$/);

  // Go to shortly before the sky first changes colour, which redraws the whole town.
  await run(() => {
    const cam = 11400;
    Object.assign(dachsprint.run, { cam, plats: [], obs: [], items: [], nextGround: cam + 1700, nextLow: cam + 1300, nextHigh: cam + 1900 });
    dachsprint.run.players[0].lives = 99; // so the run lasts as long as the test
  });
  await wait(1500);
  await send('Emulation.setCPUThrottlingRate', { rate: SLOWDOWN });
  await run(() => { frameLog.length = 0; window.helped = 0; new MutationObserver(() => { helped++; }).observe(document.querySelector('.keys'), { childList: true }); });
  for (let i = 0; i < 20; i++) { await tap(i % 3 ? '[data-act=jump]' : '[data-act=big]'); await wait(450); }
  const { frames, cam, screen, helped } = await run(() => ({ frames: frameLog, cam: dachsprint.run.cam, screen: dachsprint.screen, helped }));
  await send('Emulation.setCPUThrottlingRate', { rate: 1 });

  const at = (key, share) => frames.map((f) => f[key]).sort((a, b) => a - b)[Math.min(frames.length - 1, Math.floor(frames.length * share))];
  const average = (1000 * frames.length) / frames.reduce((sum, f) => sum + f.gap, 0);
  t.diagnostic(`${average.toFixed(1)} fps at ${SLOWDOWN}x slowdown over ${frames.length} frames`);
  for (const [key, name] of [['gap', 'ms between frames'], ['script', 'ms of script'], ['calls', 'draw calls'], ['sprites', 'sprites made late']]) {
    t.diagnostic(`${name}: half of the frames up to ${at(key, 0.5).toFixed(1)}, 95% up to ${at(key, 0.95).toFixed(1)}, all up to ${at(key, 1).toFixed(1)}`);
  }
  assert.deepEqual(errors, []);
  assert.ok(screen === 'play' && cam > 14200, `should have passed a sky change, got to ${cam}`);
  // Chrome hardly minds, but Firefox drops to a fraction of its fps.
  assert.equal(await run(() => onGpu), 0, 'game canvas and sprites must all use PLAIN from art.js');
  assert.equal(helped, 0, 'tapping must not rebuild the help panel');
  assert.ok(at('calls', 1) <= LIMIT.calls, `${at('calls', 1)} draw calls in one frame`);
  assert.ok(at('sprites', 1) <= LIMIT.sprites, `${at('sprites', 1)} sprites made late in one frame`);
  assert.ok(average >= LIMIT.fps, `${average.toFixed(1)} fps`);

  await run(() => document.querySelector('#pause').click());
  await tap('#paused .fps');
  assert.deepEqual([(await fps()).on, (await fps()).shown], ['false', false]);
});

test('the speed check goes through all rounds and leaves the game as it was', { skip: !chrome && !process.env.CI && 'no Chrome found, set CHROME_PATH', timeout: 60000 }, async (t) => {
  const { run, tap, errors } = await openPhone(t, '?check=200');
  const look = () => run(() => ['game', 'hud', 'touch'].map((id) => document.getElementById(id).style.visibility + document.getElementById(id).style.imageRendering));
  const before = await look();
  await tap('#check button');
  let text = '';
  for (let i = 0; i < 40 && !text.includes('Copying'); i++) { await wait(250); text = await run(() => document.querySelector('#check pre').textContent); }
  assert.deepEqual(errors, []);
  assert.doesNotMatch(text, /INTERRUPTED/);
  assert.equal(text.match(/^[A-Z][a-z ]+ +[1-9][\d.]* +[\d.]+ +[\d.]+$/gm)?.length, 9, text);
  assert.equal(text.match(/ ms$/gm)?.length, 5, text);
  assert.deepEqual(await look(), before);
});
