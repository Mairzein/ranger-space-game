// FARLIGHT DRIFT — the sector, the ship, and every rule. No DOM here:
// this file runs in Node for logic tests and in the browser for play.
// Determinism: everything random comes from the seeded rng in random.js.

import {
  SEED, WORLD_W, WORLD_H, SHIP_RADIUS, THRUST_ACCEL, SHIP_DRAG,
  SHIP_MAX_SPEED, FUEL_TANK, THRUST_DRAIN, SCAN_COST, SCAN_RADIUS,
  FUEL_SITE_GAIN, ORE_SITE_GAIN, HULL_MAX, ASTEROID_MIN, ASTEROID_MAX,
  ASTEROID_SPEED, SCORE_PER_PLANET, SCORE_PER_ARTIFACT, SCORE_PER_ORE,
  SCORE_PER_FUEL, LAND_RANGE, COLLECT_TIME, SCAN_COOLDOWN,
  PLANETS, SPAWN,
} from './config.js';
import { makeRng, range, intRange, shuffle } from './random.js';

// What a site holds. Only three kinds — each one changes the next step.
const ARTIFACTS = {
  compass: { name: 'Sun Compass', effect: 'reveal-far' },
  aegis: { name: 'Aegis Shard', effect: 'shield' },
  chart: { name: 'Star Chart', effect: 'reveal-planet' },
};

// Fixed site plan per planet (seeded angles, fixed contents): the first
// artifact is guaranteed on Keeler Reach so the 10-second hook lands.
const SITE_PLAN = {
  keeler: [['artifact', 'compass'], ['ore', null]],
  voss: [['ore', null], ['fuel', null]],
  anvil: [['ore', null], ['artifact', 'aegis']],
  juno: [['fuel', null], ['ore', null]],
  ember: [['artifact', 'chart'], ['ore', null], ['fuel', null]],
};

function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

// Distance from point (px,py) to segment (x1,y1)-(x2,y2): keeps asteroids
// off the spawn -> first-planet lane the design guarantees clear.
function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return dist(px, py, x1 + t * dx, y1 + t * dy);
}

export function createSector(seed) {
  const rng = makeRng(seed);
  const planets = PLANETS.map((p) => {
    const plan = SITE_PLAN[p.id];
    const baseAngle = range(rng, 0, Math.PI * 2);
    const sites = plan.map(([kind, artifact], i) => {
      const angle = baseAngle + (i * (Math.PI * 2)) / plan.length + range(rng, -0.3, 0.3);
      return {
        id: `${p.id}-s${i}`,
        planetId: p.id,
        kind,
        artifact: artifact ? ARTIFACTS[artifact].name : null,
        effect: artifact ? ARTIFACTS[artifact].effect : null,
        angle,
        x: p.x + Math.cos(angle) * (p.r + 16),
        y: p.y + Math.sin(angle) * (p.r + 16),
        revealed: false,
        collected: false,
      };
    });
    return { ...p, sites, visited: false };
  });

  // 6-9 slow asteroids, none on the spawn -> Keeler lane, none inside a planet.
  const asteroidCount = intRange(rng, ASTEROID_MIN, ASTEROID_MAX);
  const asteroids = [];
  let guard = 0;
  while (asteroids.length < asteroidCount && guard < 400) {
    guard++;
    const big = asteroids.length === 0; // exactly one big splitter
    const r = big ? range(rng, 30, 38) : range(rng, 12, 18);
    const x = range(rng, 120, WORLD_W - 120);
    const y = range(rng, 120, WORLD_H - 120);
    if (distToSegment(x, y, SPAWN.x, SPAWN.y, PLANETS[0].x, PLANETS[0].y) < 140) continue;
    if (planets.some((p) => dist(x, y, p.x, p.y) < p.r + r + 70)) continue;
    const a = range(rng, 0, Math.PI * 2);
    const sp = range(rng, ASTEROID_SPEED * 0.6, ASTEROID_SPEED);
    asteroids.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r, big, spin: range(rng, -0.6, 0.6), angle: range(rng, 0, Math.PI * 2), cracked: false });
  }

  // Starfield: two parallax layers, seeded so every run matches.
  const stars = [];
  for (let i = 0; i < 240; i++) {
    stars.push({ x: range(rng, 0, WORLD_W), y: range(rng, 0, WORLD_H), r: range(rng, 0.6, 1.9), layer: i % 2, tw: range(rng, 0, Math.PI * 2) });
  }

  return { seed, planets, asteroids, stars, rngState: null };
}

export function createShip() {
  return {
    x: SPAWN.x, y: SPAWN.y, vx: 0, vy: 0, angle: 0,
    fuel: FUEL_TANK, ore: 0, hull: HULL_MAX, artifacts: [],
    shield: false, thrusting: false, trail: [],
    docked: null, // { site, t } while the collect animation runs
  };
}

export function createWorld(seed = SEED) {
  return {
    sector: createSector(seed),
    ship: createShip(),
    state: 'playing', // 'playing' | 'won' | 'lost'
    loseReason: null, // 'stranded' | 'hull'
    time: 0,
    log: [],
    scanWave: null, // { x, y, age }
    scanCooldown: 0, // seconds until the next scan may fire (holding SHIFT must not machine-gun scans)
    routeTarget: null, // planet id the player clicked for a route marker
    particles: [], // { x, y, vx, vy, life, color, r }
  };
}

export function addLog(world, text) {
  world.log.push(text);
  if (world.log.length > 6) world.log.shift();
}

export function liveScore(world) {
  return world.ship.artifacts.length * SCORE_PER_ARTIFACT;
}

export function finalScore(world) {
  const visited = world.sector.planets.filter((p) => p.visited).length;
  return (
    visited * SCORE_PER_PLANET +
    world.ship.artifacts.length * SCORE_PER_ARTIFACT +
    world.ship.ore * SCORE_PER_ORE +
    Math.max(0, Math.floor(world.ship.fuel)) * SCORE_PER_FUEL
  );
}

export function revealedSiteCount(world) {
  let n = 0;
  for (const p of world.sector.planets) for (const s of p.sites) if (s.revealed) n++;
  return n;
}

export function totalSiteCount(world) {
  let n = 0;
  for (const p of world.sector.planets) n += p.sites.length;
  return n;
}

function planetById(world, id) {
  return world.sector.planets.find((p) => p.id === id);
}

function burst(world, x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const sp = 40 + (i % 5) * 22;
    world.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.9, color, r: 2 + (i % 3) });
  }
}

function collectSite(world, site) {
  const ship = world.ship;
  const planet = planetById(world, site.planetId);
  site.collected = true;
  planet.visited = true;
  if (site.kind === 'ore') {
    ship.ore += ORE_SITE_GAIN;
    addLog(world, `LOG — Ore +${ORE_SITE_GAIN} from ${planet.name}`);
    burst(world, site.x, site.y, '#ffd94d', 10);
  } else if (site.kind === 'fuel') {
    ship.fuel = Math.min(FUEL_TANK, ship.fuel + FUEL_SITE_GAIN);
    addLog(world, `LOG — Fuel +${FUEL_SITE_GAIN} from ${planet.name}`);
    burst(world, site.x, site.y, '#5ee08a', 10);
  } else if (site.kind === 'artifact') {
    ship.artifacts.push(site.artifact);
    if (site.effect === 'reveal-far') {
      const ember = planetById(world, 'ember');
      ember.hidden = false;
      addLog(world, `LOG — Artifact: ${site.artifact} — far planet revealed`);
      addLog(world, `LOG — New contact: Emberfall, 34 fuel →`);
    } else if (site.effect === 'shield') {
      ship.shield = true;
      addLog(world, `LOG — Artifact: ${site.artifact} — shield ready`);
    } else if (site.effect === 'reveal-planet') {
      for (const s of planet.sites) s.revealed = true;
      addLog(world, `LOG — Artifact: ${site.artifact} — ${planet.name} fully scanned`);
    }
    burst(world, site.x, site.y, '#ffb347', 16);
  }
}

function doScan(world) {
  const ship = world.ship;
  if (world.scanCooldown > 0) return; // still cooling down: no fuel spent, no log spam
  if (ship.fuel < SCAN_COST) {
    addLog(world, 'LOG — Scan failed: not enough fuel');
    return;
  }
  ship.fuel -= SCAN_COST;
  world.scanCooldown = SCAN_COOLDOWN;
  world.scanWave = { x: ship.x, y: ship.y, age: 0 };
  let found = 0;
  let nearest = null;
  let nearestD = Infinity;
  for (const p of world.sector.planets) {
    if (p.hidden) continue;
    const d = dist(ship.x, ship.y, p.x, p.y);
    if (d < nearestD) { nearestD = d; nearest = p; }
    for (const s of p.sites) {
      if (!s.revealed && dist(ship.x, ship.y, s.x, s.y) <= SCAN_RADIUS) {
        s.revealed = true;
        found++;
      }
    }
  }
  if (found > 0 && nearest) {
    addLog(world, `LOG — Scan: ${nearest.name}, ${found} site${found > 1 ? 's' : ''} detected`);
  } else {
    addLog(world, 'LOG — Scan: nothing in range');
  }
}

function nearestCollectableSite(world) {
  const ship = world.ship;
  let best = null;
  let bestD = Infinity;
  for (const p of world.sector.planets) {
    if (p.hidden) continue;
    for (const s of p.sites) {
      if (!s.revealed || s.collected) continue;
      const d = dist(ship.x, ship.y, s.x, s.y);
      if (d < bestD) { bestD = d; best = s; }
    }
  }
  return bestD <= LAND_RANGE ? best : null;
}

function splitAsteroid(world, a) {
  // One large asteroid splits into 3 small ones (design §3.4).
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2 + a.angle;
    world.sector.asteroids.push({
      x: a.x + Math.cos(ang) * 24, y: a.y + Math.sin(ang) * 24,
      vx: Math.cos(ang) * 34, vy: Math.sin(ang) * 34,
      r: a.r / 2.2, big: false, spin: a.spin * 1.5, angle: ang, cracked: false,
    });
  }
}

function collideAsteroids(world) {
  const ship = world.ship;
  const keep = [];
  for (const a of world.sector.asteroids) {
    const d = dist(ship.x, ship.y, a.x, a.y);
    if (d < a.r + SHIP_RADIUS && world.state === 'playing' && !ship.docked) {
      // Bounce: push the ship out and reflect its velocity off the rock.
      const nx = (ship.x - a.x) / (d || 1);
      const ny = (ship.y - a.y) / (d || 1);
      ship.x = a.x + nx * (a.r + SHIP_RADIUS + 2);
      ship.y = a.y + ny * (a.r + SHIP_RADIUS + 2);
      const dot = ship.vx * nx + ship.vy * ny;
      if (dot < 0) { ship.vx -= 2 * dot * nx; ship.vy -= 2 * dot * ny; }
      ship.vx *= 0.55;
      ship.vy *= 0.55;
      if (ship.shield) {
        ship.shield = false;
        addLog(world, 'LOG — Aegis Shard absorbed the impact');
        burst(world, ship.x, ship.y, '#7fd4ff', 12);
      } else {
        ship.hull -= 1;
        addLog(world, `LOG — Hull hit! Hull ${Math.max(0, ship.hull)} left`);
        burst(world, ship.x, ship.y, '#ff5d5d', 12);
      }
      a.cracked = true;
      if (a.big) {
        splitAsteroid(world, a);
        // The big one is spent: it does not stay in the list.
        continue;
      }
      if (ship.hull <= 0) {
        world.state = 'lost';
        world.loseReason = 'hull';
        addLog(world, 'LOG — Hull gone. The drift ends here.');
      }
    }
    keep.push(a);
  }
  world.sector.asteroids = keep;
}

// One fixed step. `input` is { thrustX, thrustY, scan, land, mouseX, mouseY,
// routePlanetId } — edge-triggered scan/land are consumed here, once.
export function stepWorld(world, input, dt) {
  if (world.state !== 'playing') return;
  const ship = world.ship;
  world.time += dt;

  // Docked: the collect animation runs, thrust is paused, then the site pays out.
  if (ship.docked) {
    ship.docked.t += dt;
    if (ship.docked.t >= COLLECT_TIME) {
      const site = ship.docked.site;
      ship.docked = null;
      collectSite(world, site);
    }
    return;
  }

  // Thrust: 8 directions in screen space; the nose follows the mouse.
  const mag = Math.hypot(input.thrustX, input.thrustY);
  ship.thrusting = mag > 0.1 && ship.fuel > 0;
  if (ship.thrusting) {
    const nx = input.thrustX / (mag || 1);
    const ny = input.thrustY / (mag || 1);
    ship.vx += nx * THRUST_ACCEL * dt;
    ship.vy += ny * THRUST_ACCEL * dt;
    ship.fuel = Math.max(0, ship.fuel - THRUST_DRAIN * dt);
  }
  // Nose follows the mouse (world coords) when the mouse moved there.
  if (input.mouseX !== undefined && input.mouseY !== undefined) {
    const want = Math.atan2(input.mouseY - ship.y, input.mouseX - ship.x);
    let diff = want - ship.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const maxTurn = 6.5 * dt;
    ship.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));
  }

  // Drift: velocity persists, damped so counter-thrust brakes in ~1 s.
  const damp = Math.exp(-SHIP_DRAG * dt);
  ship.vx *= damp;
  ship.vy *= damp;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP_MAX_SPEED) {
    ship.vx = (ship.vx / speed) * SHIP_MAX_SPEED;
    ship.vy = (ship.vy / speed) * SHIP_MAX_SPEED;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Sector edges are star walls: soft bounce, never out of bounds.
  if (ship.x < 20) { ship.x = 20; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > WORLD_W - 20) { ship.x = WORLD_W - 20; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 20) { ship.y = 20; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > WORLD_H - 20) { ship.y = WORLD_H - 20; ship.vy = -Math.abs(ship.vy) * 0.5; }

  // Trail: the curved drift line behind the ship.
  ship.trail.push({ x: ship.x, y: ship.y });
  if (ship.trail.length > 26) ship.trail.shift();

  // Scan and land are edge-triggered: one press, one action.
  if (input.scan) doScan(world);
  if (input.land) {
    const site = nearestCollectableSite(world);
    if (site) {
      ship.docked = { site, t: 0 };
      ship.vx = 0;
      ship.vy = 0;
      addLog(world, `LOG — Landed — collecting...`);
    }
  }
  if (input.routePlanetId) {
    world.routeTarget = input.routePlanetId;
  }

  // Asteroids drift, spin, wrap at the sector edge.
  for (const a of world.sector.asteroids) {
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.angle += a.spin * dt;
    if (a.x < -40) a.x = WORLD_W + 40;
    if (a.x > WORLD_W + 40) a.x = -40;
    if (a.y < -40) a.y = WORLD_H + 40;
    if (a.y > WORLD_H + 40) a.y = -40;
  }

  collideAsteroids(world);

  // Scan cooldown ticks down; the wave and particles age out.
  if (world.scanCooldown > 0) world.scanCooldown -= dt;
  if (world.scanWave) {
    world.scanWave.age += dt;
    if (world.scanWave.age > 0.9) world.scanWave = null;
  }
  world.particles = world.particles.filter((p) => {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    return p.life > 0;
  });

  // Stranded: fuel 0 away from any planet surface is game over.
  if (ship.fuel <= 0 && !ship.docked) {
    const nearPlanet = world.sector.planets.some(
      (p) => !p.hidden && dist(ship.x, ship.y, p.x, p.y) <= p.r + 60,
    );
    if (!nearPlanet) {
      world.state = 'lost';
      world.loseReason = 'stranded';
      addLog(world, 'LOG — Fuel empty, adrift. Game over.');
    }
  }

  // Win: every planet revealed and every site scanned.
  const allRevealed = world.sector.planets.every((p) => !p.hidden);
  const allScanned = world.sector.planets.every((p) => p.sites.every((s) => s.revealed));
  if (allRevealed && allScanned) {
    world.state = 'won';
    addLog(world, 'LOG — SECTOR CHARTED. Every world mapped.');
  }
}

// Deterministic autopilot used by tests (and Darul's duel): thrust toward
// the nearest unrevealed site, scan in range, land when close. No input
// device needed, no randomness: the same seed plays the same game.
export function autopilotInput(world) {
  const ship = world.ship;
  let target = null;
  let bestD = Infinity;
  for (const p of world.sector.planets) {
    if (p.hidden) continue;
    for (const s of p.sites) {
      if (s.collected) continue;
      const d = dist(ship.x, ship.y, s.x, s.y);
      if (d < bestD) { bestD = d; target = s; }
    }
  }
  if (!target) return { thrustX: 0, thrustY: 0, scan: false, land: false, mouseX: ship.x + 1, mouseY: ship.y };
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const d = Math.hypot(dx, dy) || 1;
  // Brake when close so we do not overshoot the site.
  const want = d < 90 ? 0.25 : 1;
  return {
    thrustX: (dx / d) * want,
    thrustY: (dy / d) * want,
    scan: d < SCAN_RADIUS + 40,
    land: d < LAND_RANGE,
    mouseX: target.x,
    mouseY: target.y,
  };
}
