// FARLIGHT DRIFT — keyboard and pointer input. WASD / arrows give 8-way
// thrust; SHIFT or right-click scans; E / Enter lands on a revealed site;
// mouse aim turns the ship, clicking a planet marks it as the route target.
// One-shot presses (scan, land) are queued as bit flags and taken once by
// the loop, so a press between two frames is never lost or counted twice.
export const ACTION_SCAN = 1;
export const ACTION_LAND = 2;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const SCAN = new Set(['ShiftLeft', 'ShiftRight']);
const LAND = new Set(['KeyE', 'Enter']);

export function createInput(target, getWorldPoint) {
  const held = new Set();
  let actions = 0;
  let aim = null;
  let route = undefined;
  let mouseSeen = false;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)) {
      held.add(event.code);
    } else if (SCAN.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SCAN;
    } else if (LAND.has(event.code)) {
      if (!event.repeat) actions |= ACTION_LAND;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => {
    held.clear();
  });
  // Right-click scans (and never opens the menu over the game).
  target.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    actions |= ACTION_SCAN;
  });
  target.addEventListener('pointermove', (event) => {
    mouseSeen = true;
    const rect = target.getBoundingClientRect();
    const point = getWorldPoint(event.clientX - rect.left, event.clientY - rect.top);
    if (point) aim = point.angle;
  });
  target.addEventListener('pointerdown', (event) => {
    if (event.button === 2) return; // right-click is scan, handled above
    const rect = target.getBoundingClientRect();
    const point = getWorldPoint(event.clientX - rect.left, event.clientY - rect.top);
    if (point && point.planetId) route = point.planetId;
  });

  return {
    /** Thrust direction this frame: tx, ty each in -1..1. */
    thrust() {
      let tx = 0;
      let ty = 0;
      for (const code of held) {
        if (UP.has(code)) ty -= 1;
        if (DOWN.has(code)) ty += 1;
        if (LEFT.has(code)) tx -= 1;
        if (RIGHT.has(code)) tx += 1;
      }
      return { tx, ty };
    },
    /** The ship's aim angle from the mouse, or null when the mouse never moved. */
    aimAngle() {
      return mouseSeen ? aim : null;
    },
    /** A planet id clicked since the last call, or undefined when none. */
    takeRoute() {
      const taken = route;
      route = undefined;
      return taken;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
