// Badger and dolphin as pixel art. Every body part is a small map of coloured cells.
// Parts are turned on the cell grid first and outlined afterwards, so the pixels stay
// square and the outline stays closed in every pose, even halfway through a salto.
const INK = '#241327';
const CELL = 3; // game pixels per cell
const SIZE = 56, MID = SIZE / 2; // cells per sprite; the runner turns around the middle
const FEET = 13; // cells from the middle down to the feet
const TURNS = 16, STRIDE = 8; // steps in a full salto, frames in a run cycle
const TAU = Math.PI * 2;

// at: the cell of the map that sits on the joint. Dots are empty.
const part = (x, y, rows) => ({ at: [x, y], rows });

// Shared by both. f/F fur light and dark, b/B belly, a/A arm, l leg, k ink.
const BODY = part(8, 7, [
  '.....fffff.....',
  '...fffffffff...',
  '..fffffffffbb..',
  '.ffffffffbbbbb.',
  '.fffffffbbbbbb.',
  'fffffffbbbbbbbb',
  'fffffffbbbbbbbb',
  'FffffffbbbbbbbB',
  'FffffffbbbbbbbB',
  '.FfffffbbbbbbB.',
  '.FFffffbbbbbBB.',
  '..FFFffbbbBBB..',
  '....FFFBBBB....',
]);
// Legs are drawn, not turned, for the stride: far back, back, straight, forward, far forward
const LEGS = [
  part(7, 1, ['.....llll', '....lllll', '..llllll.', 'kkllll...', 'kkkll....', 'kkk......', '.kk......']),
  part(4, 1, ['...ll..', '..llll.', '..llll.', '.llll..', '.llll..', 'kkll...', 'kkkk...', '.kkkk..']),
  part(2, 1, ['.ll....', 'llll...', 'llll...', 'llll...', 'llll...', '.lll...', '.kkkkk.', '.kkkkkk']),
  part(2, 1, ['.ll.....', 'llll....', 'llll....', '.llll...', '.llll...', '..llkkk.', '..kkkkkk', '..kkkk..']),
  part(2, 1, ['llll......', 'lllll.....', '.llllll.kk', '..lllllkkk', '...llllkkk', '.....lkkk.']),
];
const ARM = part(1.5, 1, ['.a.', 'aaa', 'aaa', 'aaa', 'aaA', 'aaA', '.A.']);
const BAND = part(5, 1, ['y.........y', 'yyy.....yyy', 'yyyyyyyyyyy', '.YyyyyyyyY.', '...YYYYY...']);
// Scarf tails for the three positions of the flutter
const TAILS = [
  part(14, 2, ['yyy...........', 'yyyyyyy.......', 'yyyyyyyyyyyyyy', '...yyyyyyyyyyy', '........yyyyyy']),
  part(14, 2, ['....yyyyyy....', 'yyyyyyyyyyyyyy', 'yyyyyyyyyyyyyy', 'yyyy....yyyyyy']),
  part(14, 2, ['.......yyyyyyy', '....yyyyyyyyyy', 'yyyyyyyyyyyyyy', 'yyyyyyy...yyyy', 'yyy...........']),
];

const BADGER = {
  colors: {
    f: '#8b8492', F: '#6f6877', b: '#4c4452', B: '#3d3543', a: '#4c4452', A: '#3d3543', l: '#5d5464', L: '#4c4452',
    y: '#ffc02e', Y: '#d99a10', w: '#fbf3e6', W: '#dccdbd', t: '#a9a3ac', T: '#857e8a', n: '#7a6478', e: '#ffffff', k: INK,
  },
  tail: part(9, 3, ['..ttttt...', '.tttttttt.', 'tttttttttt', 'tttttttttt', 'TTtttttttt', '.TTTTTTT..']),
  crest: part(4, 5, ['.bbb..', 'bbbbb.', 'bbwwb.', 'bbwwb.', '.bbbb.']),
  // white face, long snout, one dark stripe from the ear to the nose
  head: part(5, 12, [
    '....wwwwwww..........',
    '..wwwwwwwwwww........',
    '.wwwwwwwwwwwwww......',
    'kkkkkkkkkkkwwwwww....',
    'kkkkkkkeekkkkwwwww...',
    'kkkkkkkeekkkkkkwwwkk.',
    'kkkkkkkeekkkkkkkwknnk',
    'wwkkkkkkkkkkkkkwwkkkk',
    'wwwwwwwwwwwwwwwwwwkk.',
    'wwwwwwwwwwwwkwwwwW...',
    '.wwwwwwwwwwwwkkkW....',
    '..WWwwwwwwwwWWW......',
    '....WWWWWWWW.........',
  ]),
};
const DOLPHIN = {
  colors: {
    f: '#4fa3d9', F: '#3787bd', b: '#e9f6fb', B: '#b9d9e8', a: '#3787bd', A: '#2c6f9e', l: '#3787bd', L: '#2c6f9e',
    y: '#ff5c4d', Y: '#c23a3a', w: '#e9f6fb', W: '#b9d9e8', t: '#4fa3d9', T: '#3787bd', h: '#7cc4ee', e: '#ffffff', k: INK,
  },
  tail: part(14, 5, [
    'tt.............',
    'tttt...........',
    '.tttt..........',
    '..tttt...tttttt',
    '...tttttttttttt',
    '...tttttttttttt',
    '..ttttTTttttttt',
    '.tttt....TTTTTT',
    'tttt...........',
    'TT.............',
  ]),
  crest: part(8, 7, ['aaaa......', '.aaaaaa...', '...aaaaaa.', '....aaaaaa', '.....aaaaa', '.....AAAAA', '......AAAA']),
  head: part(5, 12, [
    '....hhhhhh..........',
    '..hhhfffffff........',
    '.hfffffffffff.......',
    '.ffffffffffff.......',
    'fffffffeeeffff......',
    'fffffffekefffff.....',
    'fffffffekeffffffff..',
    'fffffffffffffffffff.',
    'fffffwwwwkfffffffkkk',
    'fffwwwwwwwkkkkkkkwww',
    '.wwwwwwwwwwwwwwwwww.',
    '..WWWWWWWWWWWW......',
  ]),
};

// Puts one part on the grid: turned by `angle` around its joint at (x, y), then with the
// whole runner by `spin`. Cells are measured from the middle of the sprite.
function stamp(grid, colors, { at, rows }, x, y, angle, spin) {
  const cs = Math.cos(-spin), sn = Math.sin(-spin), ca = Math.cos(-angle), sa = Math.sin(-angle);
  const hit = new Map();
  for (let i = 0; i < SIZE * SIZE; i++) {
    const px = (i % SIZE) + 0.5 - MID, py = Math.floor(i / SIZE) + 0.5 - MID;
    const qx = px * cs - py * sn - x, qy = px * sn + py * cs - y;
    const c = rows[Math.floor(qx * sa + qy * ca + at[1])]?.[Math.floor(qx * ca - qy * sa + at[0])];
    if (c && c !== '.') hit.set(i, colors[c]);
  }
  for (const i of hit.keys()) for (const n of [i - 1, i + 1, i - SIZE, i + SIZE]) if (!hit.has(n)) grid[n] = INK;
  for (const [i, c] of hit) grid[i] = c;
}

function build(look, { step, air, fly, turn, flap, wave }) {
  const grid = [], spin = (turn / TURNS) * TAU;
  const run = (step / STRIDE) * TAU, still = air || fly;
  const swing = still ? 0.9 : Math.sin(run) * 0.95;
  const stride = Math.round(swing * 2);
  const bob = !still && Math.abs(Math.cos(run)) > 0.5 ? 1 : 0;
  const put = (p, x, y, angle = 0, colors = look.colors) => stamp(grid, colors, p, x, y + FEET - bob, angle, spin);
  put(LEGS[2 - stride], -1, -7, 0, { ...look.colors, l: look.colors.L });
  put(look.tail, -6, -9 + Math.round(swing));
  put(BODY, 0, -12);
  put(LEGS[2 + stride], -1, -7);
  put(ARM, 2, -14, wave ? [-2.1, -2.5][wave - 1] : fly ? -1.9 : air ? -1.2 : swing * 0.9);
  put(TAILS[2 - flap], -2, -16, 0, { ...look.colors, y: look.colors.Y });
  put(TAILS[flap], -2, -18);
  put(look.crest, -1, -26);
  put(look.head, 0, -17);
  put(BAND, 0, -18);

  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d');
  grid.forEach((color, i) => { g.fillStyle = color; g.fillRect(i % SIZE, Math.floor(i / SIZE), 1, 1); });
  return c;
}

// Origin is between the feet, facing right, about 86 px tall.
function runner(look) {
  const made = new Map(); // finished sprites by pose
  const loop = (v, n) => ((Math.round(v) % n) + n) % n;
  return (g, { run = 0, air = false, spin = 0, fly = false, t = 0, wave = false } = {}) => {
    const pose = {
      step: air || fly ? 0 : loop((run / TAU) * STRIDE, STRIDE), air, fly,
      turn: loop((spin / TAU) * TURNS + (fly ? 1 : 0), TURNS),
      flap: [1, 2, 1, 0][loop(t * 8, 4)],
      wave: wave ? 1 + loop(t * 4, 2) : 0,
    };
    const key = Object.values(pose).join();
    if (!made.has(key)) made.set(key, build(look, pose));
    g.save();
    // Whole screen pixels only, otherwise the cells shimmer while moving.
    const m = g.getTransform();
    g.setTransform(m.a, m.b, m.c, m.d, Math.round(m.e), Math.round(m.f));
    g.imageSmoothingEnabled = false;
    g.drawImage(made.get(key), -MID * CELL, -(MID + FEET) * CELL, SIZE * CELL, SIZE * CELL);
    g.restore();
  };
}
export const badger = runner(BADGER);
export const dolphin = runner(DOLPHIN);
export const CAST = [badger, dolphin]; // by player number
