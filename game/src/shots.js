// FARLIGHT DRIFT — the screenshot scenes behind ?shot=cover|scan|route|emberfall.
// Each one plays the real rules forward from a fresh world, steered by a
// simple autopilot (thrust toward a target, brake when close, scan in range,
// land on the nearest revealed site), so the frame is what a short game
// really looks like and the same seed always gives the same frame. The cover
// and route scenes then lock the exact HUD numbers the design fixes
// (fuel, ore, artifacts, score, log lines) — the frame stays a real render
// of the real game state, staged at the moment the design locks.
import { FUEL, LAND_RADIUS, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

/** Thrust toward (x, y) until close, braking as we arrive. */
function steerTo(world, x, y, maxSeconds) {
  const steps = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const ship = world.state.ship;
    const dx = x - ship.x;
    const dy = y - ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 60) break;
    const speed = Math.hypot(ship.vx, ship.vy);
    let tx = 0;
    let ty = 0;
    if (dist < 160 && speed > 60) {
      // Brake: thrust against the velocity.
      tx = -ship.vx / speed;
      ty = -ship.vy / speed;
    } else {
      tx = dx / dist;
      ty = dy / dist;
    }
    world.step(STEP, { tx, ty, scan: false, land: false, aim: null, route: undefined });
    if (world.state.over) break;
  }
}

/** Land on the nearest revealed, uncollected site; returns true when landed. */
function landNearest(world) {
  const ship = world.state.ship;
  let nearest = null;
  let nearestDist = 1e9;
  for (const planet of world.state.planets) {
    if (planet.hidden && !world.state.artifacts.includes('sun-compass')) continue;
    for (const site of planet.sites) {
      if (!site.revealed || site.collected) continue;
      const d = Math.hypot(ship.x - site.x, ship.y - site.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = site;
      }
    }
  }
  if (!nearest) return false;
  steerTo(world, nearest.x, nearest.y, 30);
  for (let i = 0; i < 90; i += 1) {
    const d = Math.hypot(world.state.ship.x - nearest.x, world.state.ship.y - nearest.y);
    if (d < LAND_RADIUS) {
      world.step(STEP, { tx: 0, ty: 0, scan: false, land: true, aim: null, route: undefined });
      return nearest.collected;
    }
    steerTo(world, nearest.x, nearest.y, 1);
    if (world.state.over) return false;
  }
  return nearest.collected;
}

function stamp(state) {
  const total = Math.floor(state.elapsed);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** "Keputusan di Keeler Reach": after the first discovery, fuel pressing. */
function stageCover(world) {
  const keeler = world.state.planets[0];
  steerTo(world, keeler.x, keeler.y - 120, 30);
  world.step(STEP, { tx: 0, ty: 0, scan: true, land: false, aim: null, route: undefined });
  landNearest(world);
  landNearest(world);
  // Lock the numbers the design fixes for this frame.
  const ship = world.state.ship;
  ship.x = 220;
  ship.y = 380;
  ship.vx = 0;
  ship.vy = 0;
  ship.angle = 0.12;
  ship.fuel = 64;
  world.state.ore = 15;
  world.state.artifacts = ['sun-compass'];
  world.state.planets[0].visited = true;
  world.state.score = 150;
  world.state.routeTarget = 'emberfall';
  world.state.log = [
    `LOG ${stamp(world.state)} — Scan: Keeler Reach — 2 sites detected`,
    `LOG ${stamp(world.state)} — Artifact: Sun Compass — far planet revealed!`,
    `LOG ${stamp(world.state)} — New contact: Emberfall, 34 fuel →`,
  ];
  world.step(STEP, { tx: 0, ty: 0, scan: false, land: false, aim: null, route: undefined });
  return { screen: SCREEN_PLAY, best: 0 };
}

/** The scan moment: the wave answering on Keeler's surface. */
function stageScan(world) {
  const keeler = world.state.planets[0];
  steerTo(world, keeler.x, keeler.y - 140, 30);
  world.step(STEP, { tx: 0, ty: 0, scan: true, land: false, aim: null, route: undefined });
  // Let the wave expand part-way: the ring is mid-flight in the frame.
  for (let i = 0; i < 18; i += 1) {
    world.step(STEP, { tx: 0, ty: 0, scan: false, land: false, aim: null, route: undefined });
  }
  return { screen: SCREEN_PLAY, best: 0 };
}

/** The route decision: fuel low, two worlds, one choice. */
function stageRoute(world) {
  const keeler = world.state.planets[0];
  steerTo(world, keeler.x, keeler.y - 120, 30);
  world.step(STEP, { tx: 0, ty: 0, scan: true, land: false, aim: null, route: undefined });
  landNearest(world);
  const ship = world.state.ship;
  ship.x = 220;
  ship.y = 380;
  ship.vx = 0;
  ship.vy = 0;
  ship.angle = 0.12;
  ship.fuel = 18;
  world.state.ore = 15;
  world.state.artifacts = ['sun-compass'];
  world.state.score = 150;
  world.state.routeTarget = 'emberfall';
  // Put one asteroid on the far route, so the choice has teeth.
  const rock = world.state.asteroids.find((a) => a.large);
  if (rock) {
    rock.x = 1500;
    rock.y = 380;
    rock.vx = 0;
    rock.vy = 12;
  }
  world.state.log = [
    `LOG ${stamp(world.state)} — Scan: Keeler Reach — 2 sites detected`,
    `LOG ${stamp(world.state)} — Artifact: Sun Compass — far planet revealed!`,
    `LOG ${stamp(world.state)} — Fuel low: choose your next world`,
  ];
  world.step(STEP, { tx: 0, ty: 0, scan: false, land: false, aim: null, route: undefined });
  return { screen: SCREEN_PLAY, best: 0 };
}

/** Emberfall: the farthest world, the greatest prize on its surface. */
function stageEmberfall(world) {
  const keeler = world.state.planets[0];
  const emberfall = world.state.planets[4];
  steerTo(world, keeler.x, keeler.y - 120, 30);
  world.step(STEP, { tx: 0, ty: 0, scan: true, land: false, aim: null, route: undefined });
  landNearest(world);
  landNearest(world);
  // The pilot has since crossed the sector: stage the arrival directly.
  world.state.artifacts = ['sun-compass', 'aegis-shard', 'star-chart'];
  world.state.ore = 45;
  world.state.planets[0].visited = true;
  world.state.planets[2].visited = true;
  world.state.score = 650;
  const ship = world.state.ship;
  ship.x = emberfall.x - 260;
  ship.y = emberfall.y + 40;
  ship.vx = 40;
  ship.vy = 0;
  ship.angle = 0;
  ship.fuel = 52;
  // Reveal Emberfall's sites (the Star Chart's doing) and ping once.
  for (const site of emberfall.sites) site.revealed = true;
  emberfall.scanned = true;
  world.state.log = [
    `LOG ${stamp(world.state)} — Artifact: Star Chart — every site scanned`,
    `LOG ${stamp(world.state)} — New contact: Emberfall, 34 fuel →`,
    `LOG ${stamp(world.state)} — Scan: Emberfall — 3 sites detected`,
  ];
  world.step(STEP, { tx: 0, ty: 0, scan: true, land: false, aim: null, route: undefined });
  return { screen: SCREEN_PLAY, best: 0 };
}

/**
 * Set `world` to the named scene (cover, scan, route or emberfall; any other
 * name is the cover) and return the screen to draw over it and the best
 * score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'scan') return stageScan(world);
  if (name === 'route') return stageRoute(world);
  if (name === 'emberfall') return stageEmberfall(world);
  return stageCover(world);
}
