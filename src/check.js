// Finds out what costs the time on a device: open the game with ?check at the end of the address.
// Plays the same stretch of town several times, each time with something switched off, and shows a table.
// Loaded only then; it works from the outside, so the game itself knows nothing about it.
import * as audio from './audio.js';
import { PLAIN } from './art.js';

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const long = +new URLSearchParams(location.search).get('check') || 3000; // milliseconds per round
const canvas = $('game'), g = canvas.getContext('2d');

// Every frame of the game passes through here, so it can be timed or held back.
let frames = [], last = 0, hold = false;
const raf = window.requestAnimationFrame.bind(window);
window.requestAnimationFrame = (f) => raf(function tick(ms) {
  const start = performance.now();
  if (hold) raf(tick); else f(ms);
  frames.push([ms - last, performance.now() - start]);
  last = ms;
});

const hide = (...ids) => { for (const id of ids) $(id).style.visibility = 'hidden'; return () => { for (const id of ids) $(id).style.visibility = ''; }; };
const style = (name, value) => { const old = canvas.style[name]; canvas.style[name] = value; return () => { canvas.style[name] = old; }; };
const DRAWING = ['fillRect', 'drawImage'];
// Each switches something off and returns how to switch it on again.
const ROUNDS = {
  'Everything on': () => () => {},
  'Empty page': () => { const show = hide('game', 'hud', 'touch'); hold = true; return () => { show(); hold = false; }; },
  'No score or buttons': () => hide('hud', 'touch'),
  'No sound': () => { audio.setSound(false); return () => audio.setSound(localStorage.getItem('dachsprint.sound') !== 'false'); },
  'No drawing': () => { for (const n of DRAWING) g[n] = () => {}; return () => { for (const n of DRAWING) delete g[n]; }; },
  'Drawn but hidden': () => hide('game'),
  'Not enlarged': () => { const a = style('width', `${canvas.width / devicePixelRatio}px`), b = style('height', `${canvas.height / devicePixelRatio}px`); return () => { a(); b(); }; },
  'Enlarged smoothly': () => style('imageRendering', 'auto'),
  'Everything on again': () => () => {}, // slower than the first time: the device is getting warm
};

async function round(change) {
  const undo = change(), cam = 2000;
  // The same place and speed every time. Lives enough to never end.
  Object.assign(dachsprint.run, { cam, plats: [], obs: [], items: [], nextGround: cam + 1700, nextLow: cam + 1300, nextHigh: cam + 1900, nextPower: 1e9 });
  dachsprint.run.players[0].lives = 99;
  await wait(long / 5);
  frames = [];
  await wait(long);
  const seen = frames, mid = (i) => seen.map((f) => f[i]).sort((a, b) => a - b)[seen.length >> 1] ?? 0;
  undo();
  const time = seen.reduce((sum, f) => sum + f[0], 0);
  return [time ? (1000 * seen.length) / time : 0, mid(0), mid(1)];
}

// Milliseconds for the 160 sprites of a frame, by where they are copied from and to.
async function copying() {
  const make = (w, h, options) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d', options); q.fillStyle = '#e4523f'; q.fillRect(1, 1, w - 2, h - 2); return c; };
  const many = (options) => Array.from({ length: 40 }, () => make(60, 100, options));
  const plain = many(PLAIN), onChip = many(), bitmaps = await Promise.all(plain.map((c) => createImageBitmap(c)));
  const measure = (options, sources) => {
    const q = make(canvas.width, canvas.height, options).getContext('2d'), start = performance.now();
    let n = 0;
    do {
      for (let i = 0; i < 160; i++) q.drawImage(sources[i % sources.length], (i * 37) % canvas.width, i % 100);
      q.getImageData(0, 0, 1, 1); // waits until it is really drawn
      n++;
    } while (performance.now() - start < 100);
    return (performance.now() - start) / n;
  };
  return {
    'processor, as in the game': measure(PLAIN, plain), 'processor, from bitmaps': measure(PLAIN, bitmaps), 'processor, from one sheet': measure(PLAIN, plain.slice(0, 1)),
    'graphics chip': measure(undefined, onChip), 'graphics chip, from bitmaps': measure(undefined, bitmaps),
  };
}

const panel = document.createElement('div'), text = document.createElement('pre'), button = document.createElement('button');
panel.id = 'check';
panel.style.cssText = 'position:fixed;inset:0 auto auto 0;z-index:9;max-width:100vw;max-height:100vh;overflow:auto;touch-action:auto;padding:10px;background:#241327;color:#fff3dc;-webkit-user-select:text;user-select:text';
text.style.cssText = 'font:12px/1.35 monospace;white-space:pre-wrap';
text.textContent = `Speed check, takes about ${Math.round((Object.keys(ROUNDS).length * long * 1.2) / 1000)} seconds.\nPlease don't touch the screen meanwhile.`;
button.textContent = 'Start';
panel.append(text, button);
document.body.append(panel);

button.onclick = async () => { // the tap also allows sound
  button.remove();
  panel.style.visibility = 'hidden';
  $('play').click();
  const lines = [], names = Object.keys(ROUNDS);
  for (const name of names) {
    const [fps, gap, script] = await round(ROUNDS[name]);
    lines.push(`${name.padEnd(20)}${fps.toFixed(1).padStart(6)}${gap.toFixed(1).padStart(7)}${script.toFixed(1).padStart(8)}`);
  }
  const paused = dachsprint.screen !== 'play';
  $('pause').click();
  const copies = Object.entries(await copying()).map(([name, ms]) => `${name.padEnd(27)}${ms.toFixed(2).padStart(6)} ms`);
  text.textContent = [
    ...(paused ? ['THE GAME WAS INTERRUPTED, please run this again', ''] : []),
    `${'milliseconds:'.padEnd(20)}   fps  frame  script`, ...lines, '', 'Copying 160 sprites:', ...copies, '',
    `page ${innerWidth}x${innerHeight} at ${devicePixelRatio.toFixed(2)}, canvas ${canvas.width}x${canvas.height}, sound ${audio.state()}`, navigator.userAgent,
  ].join('\n');
  panel.style.visibility = '';
  const copy = document.createElement('button');
  copy.textContent = 'Copy';
  copy.onclick = () => navigator.clipboard.writeText(text.textContent).then(() => { copy.textContent = 'Copied'; }, () => { copy.textContent = 'Please take a screenshot'; });
  panel.append(copy);
};
