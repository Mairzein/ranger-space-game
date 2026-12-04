// FARLIGHT DRIFT — boot + fixed-step loop. No title screen: the game
// is already flying on frame one, HUD full from the first frame.

import { VIEW_W, VIEW_H } from './config.js';
import { createWorld, stepWorld } from './world.js';
import { createInput } from './input.js';
import { drawGame, computeCamera } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '20261204');

let world = createWorld(seed);
const input = createInput(canvas);

// Staged shot: ?shot=cover|scan|route|emberfall&seed=20261204 renders one
// deterministic frame and flags readiness for the screenshot tool.
// An unknown shot name falls back to the cover instead of a blank page.
if (shotName) {
  try {
    applyShot(world, shotName);
  } catch (err) {
    console.error(`unknown shot "${shotName}", falling back to cover:`, err);
    world = createWorld(seed);
    applyShot(world, 'cover');
  }
  const camera = computeCamera(world);
  drawGame(ctx, world, camera);
  window.__shotReady = true;
} else {
  const STEP = 1 / 60;
  let acc = 0;
  let last = performance.now();
  let camera = computeCamera(world);

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25; // tab-away clamp: no spiral of death
    acc += dt;
    while (acc >= STEP) {
      const frameInput = input.read(camera, VIEW_W, VIEW_H);
      // Left-click on a planet sets the route marker (hit-test here, where
      // the planets live — input.js only records the click point).
      if (frameInput.click) {
        for (const p of world.sector.planets) {
          if (p.hidden) continue;
          if (Math.hypot(frameInput.click.x - p.x, frameInput.click.y - p.y) <= p.r + 24) {
            frameInput.routePlanetId = p.id;
            break;
          }
        }
      }
      stepWorld(world, frameInput, STEP);
      acc -= STEP;
    }
    camera = computeCamera(world);
    drawGame(ctx, world, camera);
  }

  // FLY AGAIN: click the end-screen button, or press Enter.
  canvas.addEventListener('click', (e) => {
    if (world.state === 'playing') return;
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (VIEW_W / rect.width);
    const y = (e.clientY - rect.top) * (VIEW_H / rect.height);
    if (x >= VIEW_W / 2 - 130 && x <= VIEW_W / 2 + 130 && y >= 440 && y <= 496) {
      world = createWorld(seed);
    }
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Enter' && world.state !== 'playing') world = createWorld(seed);
  });

  requestAnimationFrame(frame);
}
