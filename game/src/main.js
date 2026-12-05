// FARLIGHT DRIFT E2 — main loop: fixed-step simulation, camera follows the
// ship, `?shot=` renders one staged frame (used by the screenshot pipeline).
// No title screen: the game is already flying on frame one.
import { SEED, VIEW_H, VIEW_W } from './config.js';
import { createWorld, stepWorld } from './world.js';
import { createInput, consumeEdges } from './input.js';
import { draw } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || SEED);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(canvas.clientWidth * dpr);
  canvas.height = Math.floor(canvas.clientHeight * dpr);
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

let state;
let camera = { x: 0, y: 0 };
if (shotName) {
  state = stageShot(shotName, seed);
  camera = { x: state.ship.x - VIEW_W / 2, y: state.ship.y - VIEW_H / 2 };
  draw(ctx, state, { camera, title: shotName === 'cover' });
  if (status) status.textContent = `FARLIGHT DRIFT — staged shot ${shotName}.`;
  window.__shotReady = true;
} else {
  state = createWorld(seed);
  const input = createInput(canvas);
  let last = performance.now();
  let acc = 0;
  const DT = 1 / 60;
  function frame(now) {
    requestAnimationFrame(frame);
    acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    while (acc >= DT) {
      acc -= DT;
      stepWorld(state, consumeEdges(input), DT);
      if (state.status !== 'playing') {
        // FLY AGAIN: Space or Enter restarts from the end panel.
        if (input.keys.has('space') || input.land) { state = createWorld(seed); }
      }
    }
    // Camera follows the ship, clamped to the sector.
    const tx = Math.max(0, Math.min(3000 - VIEW_W, state.ship.x - VIEW_W / 2));
    const ty = Math.max(0, Math.min(1800 - VIEW_H, state.ship.y - VIEW_H / 2));
    camera.x += (tx - camera.x) * 0.12;
    camera.y += (ty - camera.y) * 0.12;
    draw(ctx, state, { camera, title: false });
    if (status) {
      status.textContent = state.status === 'playing'
        ? `Fuel ${Math.round(state.fuel)}, ore ${state.ore}, artifacts ${state.artifacts.length}, hull ${state.hull}.`
        : `${state.reason}. Press Space to fly again.`;
    }
  }
  requestAnimationFrame(frame);
}
