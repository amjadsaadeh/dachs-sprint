// Keyboard, gamepads and touch, merged into one input object per player and tick.
// Alone, every key and every gamepad steers the badger. With two players each gets
// a set of keys and a gamepad; touch always belongs to the badger.
const SOLO = [{
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowDown: 'down', KeyS: 'down',
  Space: 'jump', KeyJ: 'jump', ArrowUp: 'big', KeyW: 'big', KeyK: 'big',
}];
// Enter is the dolphin's small jump because Shift and Ctrl trigger system and browser shortcuts.
const DUO = [
  { KeyA: 'left', KeyD: 'right', KeyS: 'down', KeyW: 'big', Space: 'jump' },
  { ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'down', ArrowUp: 'big', Enter: 'jump', NumpadEnter: 'jump', Numpad0: 'jump' },
];
const MENU = { Enter: 'start', NumpadEnter: 'start', Space: 'start', Digit2: 'duo', Numpad2: 'duo', Escape: 'pause', KeyP: 'pause', KeyM: 'mute' };

export function createInput({ onMenu, isPlaying, players, touchRoot }) {
  const keys = new Set(), fingers = new Map(); // key codes held; finger id -> action
  const pressed = [{}, {}]; // jumps waiting to be handed out, by player
  const pads = [null, null]; // claimed gamepads: { index, before, stick, down }
  const maps = () => (players() === 2 ? DUO : SOLO);
  const press = (who, a) => { if (a === 'jump' || a === 'big') pressed[who][a] = true; };
  const device = (d) => {
    if (document.documentElement.dataset.input === d) return; // called on every tap; setting it again would redraw the help
    document.documentElement.dataset.input = d;
    if (d !== 'touch') document.documentElement.dataset.second = 'yes'; // something for a second player to hold
  };

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const who = maps().findIndex((m) => m[e.code]), act = maps()[who]?.[e.code], menu = MENU[e.code];
    if (!act && !menu) return;
    device('keys');
    if (isPlaying()) {
      e.preventDefault();
      if (act) { keys.add(e.code); if (!e.repeat) press(who, act); return; }
    }
    // Let a focused button handle its own Enter and Space.
    if (e.repeat || !menu || (menu === 'start' && e.target.closest?.('button'))) return;
    e.preventDefault();
    onMenu(menu);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));

  // A finger may slide from one button to the next without lifting.
  const show = () => touchRoot.querySelectorAll('[data-act]').forEach((b) => b.classList.toggle('on', [...fingers.values()].includes(b.dataset.act)));
  const track = (e) => {
    const act = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-act]')?.dataset.act;
    if (act !== fingers.get(e.pointerId)) { if (act) press(0, act); fingers.set(e.pointerId, act); show(); }
  };
  touchRoot.addEventListener('pointerdown', (e) => { if (!e.target.closest('[data-act]')) return; e.preventDefault(); track(e); });
  addEventListener('pointermove', (e) => { if (fingers.has(e.pointerId)) track(e); });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { if (fingers.delete(e.pointerId)) show(); });
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') device('touch'); }, true);
  touchRoot.addEventListener('contextmenu', (e) => e.preventDefault());

  // A gamepad joins with its first button press: the first is the badger's, the second the
  // dolphin's. It keeps that place until unplugged, so losing one never swaps the players.
  function pollPads() {
    let live = [];
    try { live = [...navigator.getGamepads()].filter((p) => p?.connected); } catch { /* blocked by the browser */ }
    pads.forEach((mine, i) => {
      if (mine && !live.some((p) => p.index === mine.index)) { pads[i] = null; onMenu('padLost'); }
    });
    for (const pad of live) {
      let slot = pads.findIndex((p) => p?.index === pad.index);
      if (slot < 0 && pad.buttons.some((b) => b.pressed)) {
        slot = pads.indexOf(null);
        if (slot >= 0) pads[slot] = { index: pad.index, before: [], stick: 0, down: false };
      }
      if (slot >= 0) readPad(pad, pads[slot], players() === 2 ? slot : 0);
    }
  }
  // Standard mapping: 0 = A, 1 = B, 2 = X, 3 = Y, 9 = Start, 12-15 = d-pad.
  function readPad(pad, mine, who) {
    const now = pad.buttons.map((b) => b.pressed), before = mine.before, hit = (i) => now[i] && !before[i];
    const x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0;
    mine.before = now;
    mine.stick = now[14] ? -1 : now[15] ? 1 : Math.abs(x) > 0.2 ? x : 0;
    mine.down = !!now[13] || y > 0.55;
    if (now.some(Boolean) || mine.stick || mine.down) device('pad');
    if (isPlaying()) {
      if (hit(0) || hit(2)) press(who, 'jump');
      if (hit(1) || hit(3) || hit(12)) press(who, 'big');
      if (hit(9)) onMenu('pause');
    } else if (hit(0) || hit(9)) onMenu('start');
    else if (hit(3)) onMenu('duo');
  }

  return {
    pollPads,
    // Reads the current input of every player; presses are handed out once.
    take() {
      return maps().map((map, who) => {
        const held = (a) => [...keys].some((c) => map[c] === a) || (who === 0 && [...fingers.values()].includes(a));
        const mine = pads.filter((p, i) => p && (players() === 1 || i === who));
        const stick = mine.reduce((sum, p) => sum + p.stick, 0);
        const { jump = false, big = false } = pressed[who];
        pressed[who] = {};
        return { move: Math.max(-1, Math.min(1, held('right') - held('left') + stick)), down: held('down') || mine.some((p) => p.down), jump, big };
      });
    },
    reset() { keys.clear(); fingers.clear(); pressed[0] = {}; pressed[1] = {}; show(); },
  };
}
