// FARLIGHT DRIFT E2 — the world: sector, flight, scan, landing, artifacts,
// asteroids (with post-collision grace, Darul §1) and win/lose. Pure logic:
// no DOM, no canvas, no Math.random — every run from the same seed is identical.
import {
  ASTEROID_COUNT, COLLISION_GRACE, FUEL_TANK, LAND_RANGE, PLANET_LAND_RANGE,
  PLANETS, SCAN_COOLDOWN, SCAN_COST, SCAN_RADIUS, SECTOR_H, SECTOR_W, SEED,
  SHIP_ACCEL, SHIP_DRAG, SHIP_MAX_SPEED, SHIP_R, THRUST_DRAIN, finalScore,
  fuelCostFor, liveScore,
} from './config.js';
import { mulberry32, range, rangeInt } from './random.js';

export { finalScore, fuelCostFor, liveScore };

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function sitePos(planet, site) {
  return {
    x: planet.x + Math.cos(site.angle) * (planet.r - 18),
    y: planet.y + Math.sin(site.angle) * (planet.r - 18),
  };
}

export function createWorld(seed = SEED) {
  const rng = mulberry32(seed);
  const planets = PLANETS.map((p) => ({
    ...p,
    sites: p.sites.map((s) => ({ ...s, ...sitePos(p, s), found: false, collected: false })),
    scanned: false,
  }));
  // Stars: fixed by seed, drawn by render.js.
  const stars = [];
  for (let i = 0; i < 220; i++) {
    stars.push({ x: rng() * SECTOR_W, y: rng() * SECTOR_H, r: 0.6 + rng() * 1.4, a: 0.25 + rng() * 0.45 });
  }
  // Asteroids: 1 large + 6 small, kept off the spawn->Keeler lane and off planet rims.
  const asteroids = [];
  const laneClear = (x, y) => {
    const ax = 320, ay = 800, bx = 980, by = 760; // spawn -> Keeler lane
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
    return dist(x, y, ax + t * (bx - ax), ay + t * (by - ay)) > 180;
  };
  let guard = 0;
  while (asteroids.length < ASTEROID_COUNT && guard++ < 500) {
    const x = 300 + rng() * (SECTOR_W - 600);
    const y = 200 + rng() * (SECTOR_H - 400);
    if (!laneClear(x, y)) continue;
    if (planets.some((p) => dist(x, y, p.x, p.y) < p.r + 90)) continue;
    const large = asteroids.length === 0;
    const a = range(rng, 0, Math.PI * 2);
    const sp = large ? 10 : range(rng, 12, 30);
    asteroids.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      r: large ? 46 : range(rng, 18, 26), large, rot: range(rng, 0, Math.PI * 2),
      vr: range(rng, -0.4, 0.4), sides: rangeInt(rng, 6, 8),
    });
  }
  return {
    seed, time: 0,
    ship: { x: 320, y: 800, vx: 0, vy: 0, angle: 0, thrusting: false },
    fuel: FUEL_TANK, ore: 0, artifacts: [], hull: 3, aegis: false,
    visited: new Set(), planets, asteroids, stars,
    log: ['Ship away — find Keeler Reach.'],
    status: 'playing', reason: '',
    scanCooldownUntil: 0, scanWave: null, particles: [],
    invulnUntil: 0, trail: [],
  };
}

export function nearestPlanet(state, x, y) {
  let best = null; let bd = Infinity;
  for (const p of state.planets) {
    if (p.hidden) continue;
    const d = dist(x, y, p.x, p.y);
    if (d < bd) { bd = d; best = p; }
  }
  return { planet: best, d: bd };
}

function addLog(state, msg) {
  state.log.push(msg);
  if (state.log.length > 6) state.log.shift();
}

function burst(state, x, y, color, n = 14) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    state.particles.push({ x, y, vx: Math.cos(a) * (40 + (i % 5) * 18), vy: Math.sin(a) * (40 + (i % 5) * 18), life: 0.7, color });
  }
}

export function scanWorld(state) {
  if (state.status !== 'playing') return 'idle';
  if (state.time < state.scanCooldownUntil) return 'cooldown';
  const { planet, d } = nearestPlanet(state, state.ship.x, state.ship.y);
  if (!planet || d > planet.r + SCAN_RADIUS) {
    addLog(state, 'Scan: no planet in range.');
    return 'empty';
  }
  if (state.fuel < SCAN_COST) return 'no-fuel';
  state.fuel -= SCAN_COST;
  state.scanCooldownUntil = state.time + SCAN_COOLDOWN;
  state.scanWave = { x: planet.x, y: planet.y, t: 0 };
  const hidden = planet.sites.filter((s) => !s.found);
  for (const s of hidden) s.found = true;
  if (hidden.length === 0) {
    addLog(state, `Scan: ${planet.name} — already charted.`);
    return 'done';
  }
  if (hidden.every((s) => s.kind !== 'artifact')) {
    addLog(state, `Scan: ${planet.name} — ${hidden.length} site${hidden.length > 1 ? 's' : ''} found.`);
  } else {
    addLog(state, `Scan: ${planet.name} — ${hidden.length} sites, artifact signal!`);
  }
  if (hidden.length > 0 && planet.sites.every((s) => s.found)) planet.scanned = true;
  checkWin(state);
  return 'ok';
}

export function landWorld(state) {
  if (state.status !== 'playing') return 'idle';
  const ship = state.ship;
  for (const p of state.planets) {
    if (p.hidden) continue;
    if (dist(ship.x, ship.y, p.x, p.y) > p.r + PLANET_LAND_RANGE) continue;
    for (const s of p.sites) {
      if (!s.found || s.collected) continue;
      if (dist(ship.x, ship.y, s.x, s.y) > LAND_RANGE) continue;
      s.collected = true;
      state.visited.add(p.id);
      ship.vx *= 0.2; ship.vy *= 0.2;
      burst(state, s.x, s.y, '#FFD23F');
      if (s.kind === 'ore') {
        state.ore += 15;
        addLog(state, `Landed ${p.name} — ORE +15.`);
      } else if (s.kind === 'fuel') {
        state.fuel = Math.min(FUEL_TANK, state.fuel + 30);
        addLog(state, `Landed ${p.name} — FUEL +30.`);
      } else if (s.kind === 'artifact') {
        state.artifacts.push(s.artifact);
        if (s.artifact === 'sun-compass') {
          const ember = state.planets.find((q) => q.id === 'emberfall');
          if (ember) ember.hidden = false;
          addLog(state, 'Sun Compass — far planet revealed!');
        } else if (s.artifact === 'aegis-shard') {
          state.aegis = true;
          addLog(state, 'Aegis Shard — shield vs 1 hit.');
        } else if (s.artifact === 'star-chart') {
          for (const q of p.sites) q.found = true;
          p.scanned = true;
          addLog(state, 'Star Chart — all sites revealed.');
        } else if (s.artifact === 'fuel-cell') {
          state.fuel = Math.min(FUEL_TANK, state.fuel + 30);
          addLog(state, 'Artifact: Fuel Cell — FUEL +30.');
        } else {
          addLog(state, 'Grand Relic — the sector remembers.');
        }
      }
      if (p.sites.every((q) => q.found)) p.scanned = true;
      checkWin(state);
      return 'ok';
    }
  }
  return 'none';
}

function checkWin(state) {
  if (state.status !== 'playing') return;
  if (state.planets.every((p) => p.scanned)) {
    state.status = 'won';
    state.reason = 'SECTOR CHARTED';
    addLog(state, `SECTOR CHARTED — final score ${finalScore(state)}.`);
  }
}

function collideAsteroids(state) {
  const ship = state.ship;
  for (let i = state.asteroids.length - 1; i >= 0; i--) {
    const a = state.asteroids[i];
    if (dist(ship.x, ship.y, a.x, a.y) < SHIP_R + a.r - 4) {
      // Grace: one hit per second at most — chain-death (Darul §1) is gone.
      if (state.time < state.invulnUntil) continue;
      if (state.aegis) {
        state.aegis = false;
        state.artifacts = state.artifacts.filter((x) => x !== 'aegis-shard');
        addLog(state, 'Aegis Shard absorbed the impact.');
      } else {
        state.hull -= 1;
        addLog(state, `Collision — HULL ${Math.max(0, state.hull)}.`);
        if (state.hull <= 0) {
          state.status = 'lost';
          state.reason = 'HULL BREACH';
          addLog(state, `HULL BREACH — final score ${finalScore(state)}.`);
          return;
        }
      }
      state.invulnUntil = state.time + COLLISION_GRACE;
      burst(state, ship.x, ship.y, '#FF7A1A', 18);
      // Bounce the ship away from the rock.
      const d = Math.max(1, dist(ship.x, ship.y, a.x, a.y));
      const nx = (ship.x - a.x) / d, ny = (ship.y - a.y) / d;
      ship.vx = nx * 220; ship.vy = ny * 220;
      // A large rock splits into 3 small ones, flying apart from the ship.
      if (a.large) {
        state.asteroids.splice(i, 1);
        for (let k = 0; k < 3; k++) {
          const ang = Math.atan2(ship.y - a.y, ship.x - a.x) + (k - 1) * 0.9;
          state.asteroids.push({
            x: a.x + Math.cos(ang) * 30, y: a.y + Math.sin(ang) * 30,
            vx: Math.cos(ang) * 55, vy: Math.sin(ang) * 55,
            r: 16, large: false, rot: 0, vr: 0.5, sides: 6,
          });
        }
      }
    }
  }
}

export function stepWorld(state, input, dt = 1 / 60) {
  if (state.status !== 'playing') return state;
  state.time += dt;
  const ship = state.ship;
  const tx = input.tx || 0, ty = input.ty || 0;
  const thrusting = (tx !== 0 || ty !== 0) && state.fuel > 0;
  ship.thrusting = thrusting;
  if (thrusting) {
    const len = Math.hypot(tx, ty) || 1;
    ship.vx += (tx / len) * SHIP_ACCEL * dt;
    ship.vy += (ty / len) * SHIP_ACCEL * dt;
    state.fuel = Math.max(0, state.fuel - THRUST_DRAIN * dt);
    ship.angle = Math.atan2(ty, tx);
  }
  const drag = Math.max(0, 1 - SHIP_DRAG * dt);
  ship.vx *= drag; ship.vy *= drag;
  const sp = Math.hypot(ship.vx, ship.vy);
  if (sp > SHIP_MAX_SPEED) { ship.vx = (ship.vx / sp) * SHIP_MAX_SPEED; ship.vy = (ship.vy / sp) * SHIP_MAX_SPEED; }
  ship.x = Math.max(40, Math.min(SECTOR_W - 40, ship.x + ship.vx * dt));
  ship.y = Math.max(40, Math.min(SECTOR_H - 40, ship.y + ship.vy * dt));
  if (Math.hypot(ship.vx, ship.vy) > 20) ship.angle = Math.atan2(ship.vy, ship.vx);
  // Drift trail (render only).
  state.trail.push({ x: ship.x, y: ship.y });
  if (state.trail.length > 26) state.trail.shift();
  // Scan wave + particles age.
  if (state.scanWave) {
    state.scanWave.t += dt;
    if (state.scanWave.t > 1.2) state.scanWave = null;
  }
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
  if (input.scan) scanWorld(state);
  if (input.land) landWorld(state);
  // Asteroids drift, wrap at the sector edge.
  for (const a of state.asteroids) {
    a.x += a.vx * dt; a.y += a.vy * dt; a.rot += a.vr * dt;
    if (a.x < -60) a.x = SECTOR_W + 60; if (a.x > SECTOR_W + 60) a.x = -60;
    if (a.y < -60) a.y = SECTOR_H + 60; if (a.y > SECTOR_H + 60) a.y = -60;
  }
  collideAsteroids(state);
  // Emberfall shows itself once the ship flies far enough, even without the compass.
  const ember = state.planets.find((p) => p.id === 'emberfall');
  if (ember && ember.hidden && dist(ship.x, ship.y, ember.x, ember.y) < 700) {
    ember.hidden = false;
    addLog(state, 'New contact: Emberfall, 34 fuel →');
  }
  // Stranded: out of fuel and nowhere to land.
  if (state.fuel <= 0) {
    const near = state.planets.some((p) => !p.hidden && dist(ship.x, ship.y, p.x, p.y) < p.r + PLANET_LAND_RANGE + 40);
    if (!near) {
      state.status = 'lost';
      state.reason = 'STRANDED';
      addLog(state, `STRANDED — out of fuel. Final score ${finalScore(state)}.`);
    }
  }
  return state;
}

// Autopilot for tests and Darul's duels: fly to the nearest unfinished planet,
// scan it, land on found sites, dodge rocks. Deliberately simple — the game is
// the product, the autopilot is only a measuring stick.
export function autopilotInput(state) {
  const out = { tx: 0, ty: 0, scan: false, land: false };
  if (state.status !== 'playing') return out;
  const ship = state.ship;
  // 1. A found, uncollected site wins over everything.
  let target = null; let want = 'site';
  for (const p of state.planets) {
    if (p.hidden) continue;
    for (const s of p.sites) {
      if (s.found && !s.collected) {
        const d = dist(ship.x, ship.y, s.x, s.y);
        if (!target || d < target.d) target = { x: s.x, y: s.y, d };
      }
    }
  }
  // 2. Else the nearest planet with sites still hidden.
  if (!target) {
    want = 'planet';
    for (const p of state.planets) {
      if (p.hidden || p.sites.every((s) => s.found)) continue;
      const d = dist(ship.x, ship.y, p.x, p.y);
      if (!target || d < target.d) target = { x: p.x, y: p.y, d, planet: p };
    }
  }
  if (!target) return out;
  let dx = target.x - ship.x, dy = target.y - ship.y;
  const d = Math.hypot(dx, dy) || 1;
  // Brake when close so we do not overshoot the site.
  const arrive = want === 'site' ? 90 : 140;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (d < arrive && speed > 60) { dx = -ship.vx; dy = -ship.vy; }
  // Dodge: push away from any rock closer than 130 px.
  for (const a of state.asteroids) {
    const ad = dist(ship.x, ship.y, a.x, a.y);
    if (ad < 130 && ad > 1) {
      dx += ((ship.x - a.x) / ad) * 260;
      dy += ((ship.y - a.y) / ad) * 260;
    }
  }
  const len = Math.hypot(dx, dy) || 1;
  out.tx = dx / len; out.ty = dy / len;
  if (want === 'planet' && target.planet && d < target.planet.r + SCAN_RADIUS) out.scan = true;
  if (want === 'site' && target.d < LAND_RANGE) out.land = true;
  return out;
}
