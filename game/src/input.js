// Keyboard + mouse input. DOM-guarded: createInput(null) returns an empty,
// safe state so Node tests can import this module without a browser.
const KEYS = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
};

export function createInput(canvas) {
  const input = {
    tx: 0, ty: 0, scan: false, land: false,
    mouse: { x: 0, y: 0, down: false },
    keys: new Set(),
  };
  if (!canvas || typeof window === 'undefined') return input;

  const down = (e) => {
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { input.scan = true; return; }
    if (e.code === 'KeyE' || e.code === 'Enter') { input.land = true; return; }
    if (e.code === 'Space') { input.keys.add('space'); e.preventDefault(); return; }
    if (KEYS[e.code]) { input.keys.add(KEYS[e.code]); e.preventDefault(); }
  };
  const up = (e) => {
    if (e.code === 'Space') { input.keys.delete('space'); return; }
    if (KEYS[e.code]) input.keys.delete(KEYS[e.code]);
  };
  const recompute = () => {
    input.tx = (input.keys.has('right') ? 1 : 0) - (input.keys.has('left') ? 1 : 0);
    input.ty = (input.keys.has('down') ? 1 : 0) - (input.keys.has('up') ? 1 : 0);
  };
  window.addEventListener('keydown', (e) => { down(e); recompute(); });
  window.addEventListener('keyup', (e) => { up(e); recompute(); });
  window.addEventListener('blur', () => { input.keys.clear(); recompute(); });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = e.clientX - r.left;
    input.mouse.y = e.clientY - r.top;
  });
  canvas.addEventListener('mousedown', (e) => {
    input.mouse.down = true;
    if (e.button === 2) input.scan = true;
  });
  canvas.addEventListener('mouseup', () => { input.mouse.down = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  return input;
}

// Edge-triggered actions are consumed once per frame by the loop.
export function consumeEdges(input) {
  const out = { tx: input.tx, ty: input.ty, scan: input.scan, land: input.land };
  input.scan = false;
  input.land = false;
  return out;
}
