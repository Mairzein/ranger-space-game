// FARLIGHT DRIFT — keyboard + mouse, nothing else. Edge-triggered
// actions (scan, land) fire once per press: holding SHIFT must not
// scan every frame and drain the tank.

// Keys that thrust, as screen-space directions (8-way).
const THRUST_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  const state = {
    mouseX: 0, mouseY: 0, // screen coords; main.js converts to world coords
    mouseDown: false,
    scanQueued: false,   // set on keydown/click, consumed once by the step
    landQueued: false,
    routePlanetId: null, // set by main.js after hit-testing a planet click
    clickX: 0, clickY: 0, clickQueued: false,
  };

  function onKeyDown(e) {
    if (THRUST_KEYS[e.code]) {
      held.add(e.code);
      e.preventDefault();
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (!e.repeat) state.scanQueued = true;
      e.preventDefault();
    } else if (e.code === 'KeyE' || e.code === 'Enter') {
      if (!e.repeat) state.landQueued = true;
      e.preventDefault();
    }
  }

  function onKeyUp(e) {
    held.delete(e.code);
  }

  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    state.mouseX = e.clientX - rect.left;
    state.mouseY = e.clientY - rect.top;
  }

  function onMouseDown(e) {
    onMouseMove(e);
    if (e.button === 2) {
      state.scanQueued = true; // right-click scans
    } else if (e.button === 0) {
      state.clickX = state.mouseX;
      state.clickY = state.mouseY;
      state.clickQueued = true; // left-click: route marker (hit-tested in main)
    }
  }

  function onContextMenu(e) {
    e.preventDefault(); // right-click is a game action, not a menu
  }

  function onBlur() {
    held.clear();
  }

  // Keys listen on the window, not the canvas: play must not stop
  // because the canvas lost focus after a click.
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('blur', onBlur);
  canvas.tabIndex = 0;
  canvas.focus();

  // Read the current frame's input. Edge flags are cleared on read so a
  // press is consumed exactly once, even if the step runs twice.
  state.read = function read(camera, viewW, viewH) {
    let tx = 0;
    let ty = 0;
    for (const code of held) {
      const dir = THRUST_KEYS[code];
      if (dir) { tx += dir[0]; ty += dir[1]; }
    }
    const mag = Math.hypot(tx, ty);
    if (mag > 1) { tx /= mag; ty /= mag; }
    const out = {
      thrustX: tx,
      thrustY: ty,
      scan: state.scanQueued,
      land: state.landQueued,
      mouseX: state.mouseX + camera.x,
      mouseY: state.mouseY + camera.y,
      routePlanetId: state.routePlanetId,
      click: state.clickQueued
        ? { x: state.clickX + camera.x, y: state.clickY + camera.y }
        : null,
    };
    state.scanQueued = false;
    state.landQueued = false;
    state.clickQueued = false;
    state.routePlanetId = null;
    return out;
  };

  return state;
}
