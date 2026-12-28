// Keyboard, gamepad and touch, merged into one input object per tick.
const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowDown: 'down', KeyS: 'down',
  Space: 'jump', KeyJ: 'jump', ArrowUp: 'big', KeyW: 'big', KeyK: 'big',
};
const MENU = { Enter: 'start', NumpadEnter: 'start', Space: 'start', Escape: 'pause', KeyP: 'pause', KeyM: 'mute' };

export function createInput({ onMenu, isPlaying, touchRoot }) {
  const keys = new Set(), fingers = new Map();
  let jump = false, big = false, stick = 0, padDown = false, before = [], padSeen = false;
  const press = (a) => { if (a === 'jump') jump = true; if (a === 'big') big = true; };
  const device = (d) => { document.documentElement.dataset.input = d; };

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const act = KEYS[e.code], menu = MENU[e.code];
    if (!act && !menu) return;
    device('keys');
    if (isPlaying()) {
      e.preventDefault();
      if (act) { keys.add(act); if (!e.repeat) press(act); return; }
    }
    // Let a focused button handle its own Enter and Space.
    if (e.repeat || !menu || (menu === 'start' && e.target.closest?.('button'))) return;
    e.preventDefault();
    onMenu(menu);
  });
  addEventListener('keyup', (e) => keys.delete(KEYS[e.code]));

  // A finger may slide from one button to the next without lifting.
  const show = () => touchRoot.querySelectorAll('[data-act]').forEach((b) => b.classList.toggle('on', [...fingers.values()].includes(b.dataset.act)));
  const track = (e) => {
    const act = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-act]')?.dataset.act;
    if (act !== fingers.get(e.pointerId)) { if (act) press(act); fingers.set(e.pointerId, act); show(); }
  };
  touchRoot.addEventListener('pointerdown', (e) => { if (!e.target.closest('[data-act]')) return; e.preventDefault(); track(e); });
  addEventListener('pointermove', (e) => { if (fingers.has(e.pointerId)) track(e); });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { if (fingers.delete(e.pointerId)) show(); });
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') device('touch'); }, true);
  touchRoot.addEventListener('contextmenu', (e) => e.preventDefault());

  // Standard mapping: 0 = A, 1 = B, 2 = X, 3 = Y, 9 = Start, 12-15 = d-pad.
  function pollPad() {
    let pad = null;
    try { pad = [...navigator.getGamepads()].find((p) => p?.connected) ?? null; } catch { /* blocked by the browser */ }
    if (!pad) { if (padSeen) { padSeen = false; onMenu('padLost'); } stick = 0; padDown = false; before = []; return; }
    padSeen = true;
    const now = pad.buttons.map((b) => b.pressed), hit = (i) => now[i] && !before[i];
    const x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0;
    stick = now[14] ? -1 : now[15] ? 1 : Math.abs(x) > 0.2 ? x : 0;
    padDown = !!now[13] || y > 0.55;
    if (now.some(Boolean) || stick || padDown) device('pad');
    if (isPlaying()) {
      if (hit(0) || hit(2)) press('jump');
      if (hit(1) || hit(3) || hit(12)) press('big');
      if (hit(9)) onMenu('pause');
    } else if (hit(0) || hit(9)) onMenu('start');
    before = now;
  }

  return {
    pollPad,
    // Reads the current input; presses are handed out once.
    take() {
      const held = (a) => keys.has(a) || [...fingers.values()].includes(a);
      const move = Math.max(-1, Math.min(1, held('right') - held('left') + stick));
      const out = { move, down: held('down') || padDown, jump, big };
      jump = big = false;
      return out;
    },
    reset() { keys.clear(); fingers.clear(); jump = big = false; show(); },
  };
}
