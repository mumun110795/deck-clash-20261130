// Keyboard state for both players plus the menu keys.
// Tracks held keys (isDown) and one-frame presses (wasPressed) so menus and
// move inputs can react to the exact frame a key goes down.

const held = new Set();
const pressed = new Set();
let initialised = false;

export function initInput() {
  if (initialised) return;
  initialised = true;
  window.addEventListener('keydown', (event) => {
    if (!event.repeat) pressed.add(event.code);
    held.add(event.code);
    if (event.code.startsWith('Arrow') || event.code === 'Space') event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => {
    held.clear();
  });
}

export function isDown(code) {
  return held.has(code);
}

export function wasPressed(code) {
  return pressed.has(code);
}

/** Called once at the end of each frame by the game loop. */
export function clearPressed() {
  pressed.clear();
}

// Control maps. Player 1 is REY on the left, Player 2 is KAGE on the right.
export const P1_KEYS = {
  left: 'KeyA', right: 'KeyD', jump: 'KeyW', block: 'KeyS',
  light: 'KeyF', heavy: 'KeyG', ult: 'KeyH',
};

export const P2_KEYS = {
  left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', block: 'ArrowDown',
  light: 'KeyK', heavy: 'KeyL', ult: 'KeyM',
};

export const MENU_KEYS = { start: 'Enter', back: 'Escape', cpu: 'KeyC' };
