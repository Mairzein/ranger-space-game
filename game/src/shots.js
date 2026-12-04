// FARLIGHT DRIFT — the four locked shots (design §2). Each one builds a
// deterministic world state by scripted play from the fixed seed, then
// main.js renders exactly one real frame of it. Nothing here is a
// composite: every pixel comes from render.js drawing this state.

import { SEED } from './config.js';
import { addLog } from './world.js';

function planet(world, id) {
  return world.sector.planets.find((p) => p.id === id);
}

function site(world, planetId, index) {
  return planet(world, planetId).sites[index];
}

// Place the ship somewhere and point its nose at a target. The trail
// runs straight back along the nose so the ship reads as flying, not
// drifting sideways: one direction, not velocity plus angle mixed.
function placeShip(world, x, y, angle, vx = 0, vy = 0) {
  const s = world.ship;
  s.x = x; s.y = y; s.vx = vx; s.vy = vy; s.angle = angle;
  s.trail = [];
  for (let i = 0; i < 18; i++) {
    const back = (18 - i) * 7;
    s.trail.push({ x: x - Math.cos(angle) * back, y: y - Math.sin(angle) * back });
  }
}

export function applyShot(world, name) {
  const ship = world.ship;
  if (name === 'cover') {
    // "Keputusan di Keeler Reach": after the first discovery, fuel
    // pressing. Locked numbers from design §2 — change none of them.
    const keeler = planet(world, 'keeler');
    const ember = planet(world, 'ember');
    ember.hidden = false;
    placeShip(world, 560, 700, 0.12, 130, -20);
    ship.thrusting = true;
    ship.fuel = 64;
    ship.ore = 15;
    ship.artifacts = ['Sun Compass'];
    ship.hull = 3;
    site(world, 'keeler', 0).revealed = true;
    site(world, 'keeler', 0).collected = true;
    site(world, 'keeler', 1).revealed = true;
    keeler.visited = true;
    world.log = [];
    addLog(world, 'LOG — Scan: Keeler Reach, 2 sites');
    addLog(world, 'LOG — Artifact: Sun Compass — far planet revealed');
    addLog(world, 'LOG — New contact: Emberfall, 34 fuel →');
    world.routeTarget = 'ember';
    // One near asteroid with a glowing crack cuts the bottom-right corner.
    const belt = world.sector.asteroids[0];
    belt.x = 1080; belt.y = 1080; belt.cracked = true;
  } else if (name === 'scan') {
    // The scan moment: wave expanding on Keeler's surface, 2 sites lit,
    // the artifact found, the log growing.
    const keeler = planet(world, 'keeler');
    placeShip(world, keeler.x - 260, keeler.y + 60, 0.35, 60, -10);
    ship.thrusting = false;
    ship.fuel = 92;
    ship.ore = 0;
    ship.artifacts = [];
    ship.hull = 3;
    site(world, 'keeler', 0).revealed = true;
    site(world, 'keeler', 1).revealed = true;
    world.scanWave = { x: ship.x, y: ship.y, age: 0.45 };
    world.log = [];
    addLog(world, 'LOG — Scan: Keeler Reach, 2 sites');
    addLog(world, 'LOG — Artifact: Sun Compass — far planet revealed');
    world.routeTarget = 'keeler';
  } else if (name === 'route') {
    // The route decision: FUEL 18, the ship at a crossroads, two planet
    // choices (12 vs 34 FUEL), an asteroid on the far route.
    const ember = planet(world, 'ember');
    ember.hidden = false;
    placeShip(world, 1250, 820, -0.15, 0, 0);
    ship.thrusting = false;
    ship.fuel = 18;
    ship.ore = 30;
    ship.artifacts = ['Sun Compass', 'Aegis Shard'];
    ship.hull = 2;
    site(world, 'keeler', 0).revealed = true;
    site(world, 'keeler', 0).collected = true;
    site(world, 'keeler', 1).revealed = true;
    site(world, 'keeler', 1).collected = true;
    planet(world, 'keeler').visited = true;
    world.log = [];
    addLog(world, 'LOG — Scan: Keeler Reach, 2 sites');
    addLog(world, 'LOG — Artifact: Sun Compass — far planet revealed');
    addLog(world, 'LOG — Fuel low: choose your next world');
    world.routeTarget = 'ember';
    const rock = world.sector.asteroids[1] || world.sector.asteroids[0];
    rock.x = 1750; rock.y = 560; rock.cracked = true;
  } else if (name === 'emberfall') {
    // Emberfall close-up: the biggest artifact, ARTIFACTS 3, top score,
    // discovery particles still in the air.
    const ember = planet(world, 'ember');
    ember.hidden = false;
    placeShip(world, ember.x - 300, ember.y + 150, 0.5, 40, -15);
    ship.thrusting = true;
    ship.fuel = 52;
    ship.ore = 45;
    ship.artifacts = ['Sun Compass', 'Aegis Shard', 'Star Chart'];
    ship.hull = 3;
    for (const p of world.sector.planets) {
      for (const s of p.sites) s.revealed = true;
      p.visited = true;
    }
    site(world, 'ember', 0).collected = true;
    world.log = [];
    addLog(world, 'LOG — Artifact: Star Chart — Emberfall fully scanned');
    addLog(world, 'LOG — New contact: Emberfall, 34 fuel →');
    addLog(world, 'LOG — Ore +15 from Emberfall');
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      world.particles.push({
        x: ember.x + Math.cos(a) * 60, y: ember.y + Math.sin(a) * 60,
        vx: Math.cos(a) * 30, vy: Math.sin(a) * 30,
        life: 0.9, color: '#ffb347', r: 3,
      });
    }
    world.routeTarget = 'ember';
  } else {
    throw new Error(`unknown shot: ${name}`);
  }
}

export const SHOT_NAMES = ['cover', 'scan', 'route', 'emberfall'];
export const SHOT_SEED = SEED;
