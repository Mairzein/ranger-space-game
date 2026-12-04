// FARLIGHT DRIFT — the game's rules and state, with no drawing and no browser
// in it: the ship and its drift, the five planets and their sites, scanning,
// landing and artifacts, fuel as route pressure, asteroids, score, win and
// loss. step() advances one fixed step and returns what happened as bit
// flags, so the caller can react without the world knowing about screens.
// The sector is generated from the fixed seed, so the same seed always
// builds the same sector; nothing here reads Math.random or the clock.
import {
  ARTIFACTS,
  ASTEROID,
  FIELD,
  FUEL,
  HULL_MAX,
  LAND_RADIUS,
  PLANETS,
  SCORE,
  SECTOR,
  SHIP,
} from './config.js';
import { createRandom } from './random.js';

export const EVENT_SCAN = 1;
export const EVENT_LAND = 2;
export const EVENT_HIT = 4;
export const EVENT_ARTIFACT = 8;
export const EVENT_OVER = 16;
export const EVENT_WIN = 32;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Fuel a route of this length costs, as shown on the dashed route lines. */
export function routeFuelCost(dist) {
  return Math.ceil(dist / FUEL.labelDivisor);
}

export function createWorld(random, seed) {
  const state = {
    ship: { x: 0, y: 0, vx: 0, vy: 0, angle: 0, fuel: FUEL.max, hull: HULL_MAX, shield: false, docked: 0, invulnerable: 0, thrusting: false },
    planets: [],
    asteroids: [],
    stars: [],
    nebulas: [],
    ore: 0,
    artifacts: [],
    score: 0,
    log: [],
    elapsed: 0,
    scanCooldown: 0,
    scanWave: null,
    routeTarget: null,
    over: null,
    camera: { x: 0, y: 0 },
  };

  function addLog(text) {
    const total = Math.floor(state.elapsed);
    const stamp = `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
    state.log.push(`LOG ${stamp} — ${text}`);
    if (state.log.length > 40) state.log.shift();
  }

  function recomputeScore() {
    // Live score is artifacts only: the design's locked cover frame reads
    // SCORE 150 with one artifact collected and Keeler already visited, so
    // visited planets must not inflate the live number.
    state.score = state.artifacts.length * SCORE.artifact;
  }

  /** End score, per the design: planets x100 + artifacts x150 + ore + fuel x2. */
  function finalScore() {
    const visited = state.planets.filter((p) => p.visited).length;
    return state.score + visited * SCORE.planet + state.ore + Math.round(state.ship.fuel) * 2;
  }

  function generate() {
    const rng = createRandom(seed);
    state.planets = PLANETS.map((def) => {
      const planet = { ...def, sites: [], visited: false, scanned: false };
      planet.sites = def.sites.map((siteDef) => {
        const angle = rng() * Math.PI * 2;
        const dist = def.radius * (0.55 + rng() * 0.25);
        return {
          ...siteDef,
          x: def.x + Math.cos(angle) * dist,
          y: def.y + Math.sin(angle) * dist,
          revealed: false,
          collected: false,
        };
      });
      return planet;
    });
    // Asteroids: one large, the rest small; none on the spawn-to-Keeler lane.
    state.asteroids = [];
    const laneA = { x: SHIP.spawn.x, y: SHIP.spawn.y };
    const laneB = { x: PLANETS[0].x, y: PLANETS[0].y };
    function clearOfLane(x, y) {
      const dx = laneB.x - laneA.x;
      const dy = laneB.y - laneA.y;
      const len2 = dx * dx + dy * dy;
      let t = ((x - laneA.x) * dx + (y - laneA.y) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      return distance(x, y, laneA.x + dx * t, laneA.y + dy * t) > 130;
    }
    let placed = 0;
    let guard = 0;
    while (placed < ASTEROID.count && guard < 400) {
      guard += 1;
      const x = 200 + rng() * (SECTOR.width - 400);
      const y = 200 + rng() * (SECTOR.height - 400);
      if (!clearOfLane(x, y)) continue;
      if (state.planets.some((p) => distance(x, y, p.x, p.y) < p.radius + 90)) continue;
      if (distance(x, y, SHIP.spawn.x, SHIP.spawn.y) < 220) continue;
      const angle = rng() * Math.PI * 2;
      const speed = ASTEROID.minSpeed + rng() * (ASTEROID.maxSpeed - ASTEROID.minSpeed);
      state.asteroids.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: placed === 0 ? ASTEROID.largeRadius : 12 + rng() * 10,
        large: placed === 0,
        split: false,
        rot: rng() * Math.PI * 2,
        rotSpeed: (rng() - 0.5) * 0.6,
        seed: rng(),
      });
      placed += 1;
    }
    state.stars = [];
    for (let i = 0; i < 150; i += 1) {
      state.stars.push({
        x: rng() * SECTOR.width,
        y: rng() * SECTOR.height,
        size: 0.6 + rng() * 1.6,
        phase: rng() * Math.PI * 2,
        bright: 0.35 + rng() * 0.65,
      });
    }
    state.nebulas = [];
    const nebulaColors = ['#123a4d', '#2a1e4d', '#1d2f4d', '#3d1e3a'];
    for (let i = 0; i < 7; i += 1) {
      state.nebulas.push({
        x: rng() * SECTOR.width,
        y: rng() * SECTOR.height,
        radius: 260 + rng() * 320,
        color: nebulaColors[i % nebulaColors.length],
      });
    }
  }

  function reset() {
    const ship = state.ship;
    ship.x = SHIP.spawn.x;
    ship.y = SHIP.spawn.y;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = 0;
    ship.fuel = FUEL.max;
    ship.hull = HULL_MAX;
    ship.shield = false;
    ship.docked = 0;
    ship.invulnerable = 0;
    ship.thrusting = false;
    state.ore = 0;
    state.artifacts = [];
    state.score = 0;
    state.log = [];
    state.elapsed = 0;
    state.scanCooldown = 0;
    state.scanWave = null;
    state.routeTarget = null;
    state.over = null;
    generate();
    addLog('Sector chart started — find Keeler Reach');
  }

  function planetVisible(planet) {
    return !planet.hidden || state.artifacts.includes('sun-compass');
  }

  function revealSites(planet) {
    let found = 0;
    for (const site of planet.sites) {
      if (!site.revealed) {
        site.revealed = true;
        found += 1;
      }
    }
    if (found > 0) addLog(`Scan: ${planet.name} — ${found} site${found > 1 ? 's' : ''} detected`);
    planet.scanned = planet.sites.every((s) => s.revealed);
    return found;
  }

  function doScan() {
    const ship = state.ship;
    if (state.scanCooldown > 0 || ship.fuel < FUEL.scanCost || ship.docked > 0) return 0;
    ship.fuel -= FUEL.scanCost;
    state.scanCooldown = FUEL.scanCooldown;
    state.scanWave = { x: ship.x, y: ship.y, radius: 0, age: 0 };
    let events = EVENT_SCAN;
    let any = false;
    for (const planet of state.planets) {
      if (!planetVisible(planet)) continue;
      if (distance(ship.x, ship.y, planet.x, planet.y) <= FUEL.scanRadius + planet.radius) {
        if (revealSites(planet) > 0) any = true;
      }
    }
    if (!any) addLog('Scan: nothing new in range');
    return events;
  }

  function applyArtifact(site) {
    const info = ARTIFACTS[site.artifact];
    state.artifacts.push(site.artifact);
    if (site.artifact === 'sun-compass') {
      addLog(`Artifact: ${info.name} — far planet revealed!`);
    } else if (site.artifact === 'aegis-shard') {
      state.ship.shield = true;
      addLog(`Artifact: ${info.name} — shield armed, one hit free`);
    } else if (site.artifact === 'star-chart') {
      const planet = state.planets.find((p) => p.sites.includes(site));
      if (planet) {
        for (const s of planet.sites) s.revealed = true;
        planet.scanned = true;
        addLog(`Artifact: ${info.name} — every site on ${planet.name} scanned`);
      }
    } else {
      addLog(`Artifact: ${info.name} — the sector’s greatest prize`);
    }
  }

  function doLand() {
    const ship = state.ship;
    // No docked guard here: a fresh press may land on a different nearby
    // site right after the previous collection (collected sites are never
    // candidates again, so the same site cannot be farmed twice). The docked
    // timer only pauses thrust, it never blocks the next landing.
    let nearest = null;
    let nearestDist = LAND_RADIUS;
    for (const planet of state.planets) {
      if (!planetVisible(planet)) continue;
      for (const site of planet.sites) {
        if (!site.revealed || site.collected) continue;
        const d = distance(ship.x, ship.y, site.x, site.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = { planet, site };
        }
      }
    }
    if (!nearest) return 0;
    const { planet, site } = nearest;
    site.collected = true;
    planet.visited = true;
    ship.docked = 0.7;
    ship.vx = 0;
    ship.vy = 0;
    let events = EVENT_LAND;
    if (site.kind === 'ore') {
      state.ore += FUEL.siteOre;
      addLog(`Landed: Ore +${FUEL.siteOre} at ${planet.name}`);
    } else if (site.kind === 'fuel') {
      ship.fuel = Math.min(FUEL.max, ship.fuel + FUEL.siteFuel);
      addLog(`Landed: Fuel +${FUEL.siteFuel} at ${planet.name}`);
    } else if (site.kind === 'artifact') {
      applyArtifact(site);
      events |= EVENT_ARTIFACT;
    }
    recomputeScore();
    return events;
  }

  function splitAsteroid(asteroid) {
    asteroid.split = true;
    asteroid.active = false;
    for (let i = 0; i < 3; i += 1) {
      const angle = (i / 3) * Math.PI * 2 + random() * 0.5;
      const speed = 30 + random() * 26;
      state.asteroids.push({
        x: asteroid.x,
        y: asteroid.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: ASTEROID.smallRadius,
        large: false,
        split: true,
        rot: random() * Math.PI * 2,
        rotSpeed: (random() - 0.5) * 1.2,
        seed: random(),
        active: true,
      });
    }
  }

  function hitAsteroid(asteroid) {
    const ship = state.ship;
    if (ship.invulnerable > 0 || ship.docked > 0) return 0;
    ship.invulnerable = ASTEROID.grace;
    // Bounce the ship away from the rock.
    const dx = ship.x - asteroid.x;
    const dy = ship.y - asteroid.y;
    const len = Math.hypot(dx, dy) || 1;
    ship.vx = (dx / len) * 260;
    ship.vy = (dy / len) * 260;
    let events = EVENT_HIT;
    if (asteroid.large && !asteroid.split) splitAsteroid(asteroid);
    if (ship.shield) {
      ship.shield = false;
      addLog('Aegis shield absorbed the hit');
      return events;
    }
    ship.hull -= 1;
    addLog(`Hull hit — asteroid impact (HULL ${ship.hull})`);
    if (ship.hull <= 0) {
      state.over = 'hull';
      events |= EVENT_OVER;
    }
    return events;
  }

  /**
   * One fixed step. `input` is { tx, ty, scan, land, aim, route } where tx/ty
   * is the thrust direction (-1..1 each), scan/land are one-shot presses, aim
   * is the mouse angle (or null), and route is a planet id to mark (or null).
   */
  function step(dt, input) {
    if (state.over) return 0;
    let events = 0;
    state.elapsed += dt;
    const ship = state.ship;
    if (state.scanCooldown > 0) state.scanCooldown -= dt;
    if (ship.docked > 0) ship.docked -= dt;
    if (ship.invulnerable > 0) ship.invulnerable -= dt;
    if (state.scanWave) {
      state.scanWave.age += dt;
      state.scanWave.radius = Math.min(FUEL.scanRadius, state.scanWave.age * 420);
      if (state.scanWave.age > 0.9) state.scanWave = null;
    }

    if (input.route !== undefined) state.routeTarget = input.route;

    if (input.scan) events |= doScan();
    if (input.land) events |= doLand();

    // Thrust: 8-way, with drift — velocity persists, opposite thrust brakes.
    const thrusting = (input.tx !== 0 || input.ty !== 0) && ship.docked <= 0 && ship.fuel > 0;
    ship.thrusting = thrusting;
    if (thrusting) {
      const len = Math.hypot(input.tx, input.ty) || 1;
      ship.vx += (input.tx / len) * SHIP.accel * dt;
      ship.vy += (input.ty / len) * SHIP.accel * dt;
      ship.fuel = Math.max(0, ship.fuel - FUEL.thrustDrain * dt);
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > SHIP.maxSpeed) {
        ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
        ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
      }
    }
    // Light drag so the ship is steerable, but drift is still felt.
    const drag = Math.max(0, 1 - SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    // Sector walls are star walls: bounce softly, never leave the sector.
    if (ship.x < 20) { ship.x = 20; ship.vx = Math.abs(ship.vx) * 0.5; }
    if (ship.x > SECTOR.width - 20) { ship.x = SECTOR.width - 20; ship.vx = -Math.abs(ship.vx) * 0.5; }
    if (ship.y < 20) { ship.y = 20; ship.vy = Math.abs(ship.vy) * 0.5; }
    if (ship.y > SECTOR.height - 20) { ship.y = SECTOR.height - 20; ship.vy = -Math.abs(ship.vy) * 0.5; }
    if (input.aim !== null && input.aim !== undefined) ship.angle = input.aim;
    else if (Math.hypot(ship.vx, ship.vy) > 30) ship.angle = Math.atan2(ship.vy, ship.vx);

    // Asteroids drift, bounce off the sector walls, and hit the ship.
    for (const asteroid of state.asteroids) {
      if (asteroid.active === false) continue;
      asteroid.x += asteroid.vx * dt;
      asteroid.y += asteroid.vy * dt;
      asteroid.rot += asteroid.rotSpeed * dt;
      if (asteroid.x < asteroid.radius) { asteroid.x = asteroid.radius; asteroid.vx = Math.abs(asteroid.vx); }
      if (asteroid.x > SECTOR.width - asteroid.radius) { asteroid.x = SECTOR.width - asteroid.radius; asteroid.vx = -Math.abs(asteroid.vx); }
      if (asteroid.y < asteroid.radius) { asteroid.y = asteroid.radius; asteroid.vy = Math.abs(asteroid.vy); }
      if (asteroid.y > SECTOR.height - asteroid.radius) { asteroid.y = SECTOR.height - asteroid.radius; asteroid.vy = -Math.abs(asteroid.vy); }
      if (ship.docked <= 0 && distance(ship.x, ship.y, asteroid.x, asteroid.y) < SHIP.radius + asteroid.radius) {
        events |= hitAsteroid(asteroid);
        if (state.over) break;
      }
    }

    // Camera follows the ship, clamped inside the sector.
    state.camera.x = Math.max(0, Math.min(SECTOR.width - FIELD.width, ship.x - FIELD.width / 2));
    state.camera.y = Math.max(0, Math.min(SECTOR.height - FIELD.height, ship.y - FIELD.height / 2));

    if (ship.fuel <= 0 && ship.docked <= 0) {
      state.over = 'stranded';
      addLog('Stranded — fuel exhausted far from any world');
      events |= EVENT_OVER;
    } else if (state.planets.every((p) => p.sites.every((s) => s.revealed))) {
      state.over = 'win';
      addLog(`SECTOR CHARTED — final score ${finalScore()}`);
      events |= EVENT_OVER | EVENT_WIN;
    }
    return events;
  }

  reset();
  return { state, reset, step, finalScore, routeFuelCost, planetVisible };
}
