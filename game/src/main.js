// FARLIGHT DRIFT — boot and the one loop: input is read every frame, the
// world advances in fixed 1/60 s steps (several in a slow frame, none in a
// fast one), and the renderer paints what is there. There is no title screen
// blocking play: the game starts flying on frame one, with the ship already
// drifting and the first planet in view.
//
// ?seed=N fixes the sector. ?shot=cover|scan|route|emberfall (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, FIELD, SEED, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_ARTIFACT, EVENT_HIT, EVENT_LAND, EVENT_OVER, EVENT_SCAN } from './world.js';
import { ACTION_LAND, ACTION_SCAN, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PLAY } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : SEED;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed), seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, world.finalScore());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  // Screen point -> world point, for mouse aim and planet clicks. The canvas
  // fills the window, so the view transform is recomputed from the window.
  function getWorldPoint(clientX, clientY) {
    const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    const ox = (window.innerWidth - FIELD.width * scale) / 2;
    const oy = (window.innerHeight - FIELD.height * scale) / 2;
    const lx = (clientX - ox) / scale;
    const ly = (clientY - oy) / scale;
    const wx = lx + world.state.camera.x;
    const wy = ly + world.state.camera.y;
    const ship = world.state.ship;
    let planetId = null;
    let nearest = 1e9;
    for (const planet of world.state.planets) {
      if (planet.hidden && !world.state.artifacts.includes('sun-compass')) continue;
      const d = Math.hypot(wx - planet.x, wy - planet.y);
      if (d < planet.radius + 14 && d < nearest) {
        nearest = d;
        planetId = planet.id;
      }
    }
    return { angle: Math.atan2(wy - ship.y, wx - ship.x), planetId };
  }

  const input = createInput(canvas, getWorldPoint);
  let screen = SCREEN_PLAY;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Flying. Find Keeler Reach, scan it, land on a site.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const final = world.finalScore();
    if (final > best) {
      best = final;
      saveBest(best);
    }
    announce(world.state.over === 'win'
      ? `Sector charted. Final score ${final}. Best ${best}.`
      : `Game over. Final score ${final}. Best ${best}.`);
  }

  function step() {
    const thrust = input.thrust();
    const actions = input.takeActions();
    const route = input.takeRoute();
    const events = world.step(STEP, {
      tx: thrust.tx,
      ty: thrust.ty,
      scan: Boolean(actions & ACTION_SCAN),
      land: Boolean(actions & ACTION_LAND),
      aim: input.aimAngle(),
      route,
    });
    if (events & EVENT_SCAN) announce('Scan pulse sent.');
    if (events & EVENT_LAND) announce(`Landed. Ore ${world.state.ore}. Artifacts ${world.state.artifacts.length}.`);
    if (events & EVENT_ARTIFACT) announce(`Artifact found: ${world.state.artifacts[world.state.artifacts.length - 1]}.`);
    if (events & EVENT_HIT) announce(world.state.ship.hull === 1 ? 'Hull hit. 1 hull left.' : `Hull hit. ${world.state.ship.hull} hull left.`);
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    if (screen === SCREEN_OVER) {
      const actions = input.takeActions();
      if (actions & (ACTION_LAND | ACTION_SCAN)) startGame();
      accumulator = 0;
    } else {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
        if (screen === SCREEN_OVER) break;
      }
    }
    renderer.draw(world.state, screen, best, world.finalScore());
  }

  // Leaving the tab pauses the drain of nothing (there is no time drain), but
  // a hidden tab's frames are dropped by MAX_FRAME anyway.
  announce('Farlight Drift. Thrust with WASD, scan with Shift, land with E.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
