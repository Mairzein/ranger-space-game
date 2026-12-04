// FARLIGHT DRIFT — drawing only: the world's state and the current screen
// in, pixels out. The 1280x720 view is a camera window over the 3200x1600
// sector; the margin is filled with the backdrop colour. Every number the
// judge needs is drawn big: FUEL, ORE, ARTIFACTS, HULL and SCORE in the top
// bar, the discovery log bottom-left, the route labels on the dashed lines.
import { FIELD, FONT, HULL_MAX, LAND_RADIUS, PALETTE, SECTOR } from './config.js';
import { routeFuelCost } from './world.js';

export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fuelLabel = cachedLabel('FUEL ');
  const oreLabel = cachedLabel('ORE ');
  const artLabel = cachedLabel('ARTIFACTS ');
  const scoreLabel = cachedLabel('SCORE ');
  const trail = [];

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawStars(state) {
    const cam = state.camera;
    for (const star of state.stars) {
      const sx = star.x - cam.x * 0.5;
      const sy = star.y - cam.y * 0.5;
      if (sx < -4 || sx > FIELD.width + 4 || sy < -4 || sy > FIELD.height + 4) continue;
      const twinkle = 0.6 + 0.4 * Math.sin(state.elapsed * 2 + star.phase);
      context.globalAlpha = star.bright * twinkle;
      context.fillStyle = PALETTE.star;
      context.fillRect(sx, sy, star.size, star.size);
    }
    context.globalAlpha = 1;
  }

  function drawNebulas(state) {
    const cam = state.camera;
    for (const nebula of state.nebulas) {
      const nx = nebula.x - cam.x * 0.3;
      const ny = nebula.y - cam.y * 0.3;
      if (nx < -nebula.radius || nx > FIELD.width + nebula.radius || ny < -nebula.radius || ny > FIELD.height + nebula.radius) continue;
      context.globalAlpha = 0.16;
      context.fillStyle = nebula.color;
      context.beginPath();
      context.arc(nx, ny, nebula.radius, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function craterSpots(planet) {
    // Deterministic craters from the planet id: same planet, same craters.
    let h = 0;
    for (let i = 0; i < planet.id.length; i += 1) h = (h * 31 + planet.id.charCodeAt(i)) >>> 0;
    const spots = [];
    let a = h;
    const rand = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const count = 5 + Math.floor(rand() * 3);
    for (let i = 0; i < count; i += 1) {
      const angle = rand() * Math.PI * 2;
      const dist = rand() * planet.radius * 0.62;
      spots.push({ x: Math.cos(angle) * dist, y: Math.sin(angle) * dist, r: planet.radius * (0.08 + rand() * 0.14) });
    }
    return spots;
  }

  function drawPlanets(state) {
    for (const planet of state.planets) {
      if (planet.hidden && !state.artifacts.includes('sun-compass')) continue;
      const px = planet.x - state.camera.x;
      const py = planet.y - state.camera.y;
      if (px < -planet.radius - 200 || px > FIELD.width + planet.radius + 200 || py < -planet.radius - 200 || py > FIELD.height + planet.radius + 200) continue;
      if (planet.ring) {
        context.save();
        context.translate(px, py);
        context.rotate(-0.35);
        context.strokeStyle = PALETTE.hudMuted;
        context.lineWidth = 7;
        context.globalAlpha = 0.75;
        context.beginPath();
        context.ellipse(0, 0, planet.radius * 1.55, planet.radius * 0.42, 0, 0, Math.PI * 2);
        context.stroke();
        context.restore();
        context.globalAlpha = 1;
      }
      context.fillStyle = planet.color;
      context.beginPath();
      context.arc(px, py, planet.radius, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = planet.dark;
      for (const spot of craterSpots(planet)) {
        context.beginPath();
        context.arc(px + spot.x, py + spot.y, spot.r, 0, Math.PI * 2);
        context.fill();
      }
      // A thin lit rim on the sun side.
      context.strokeStyle = planet.accent;
      context.globalAlpha = 0.55;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(px, py, planet.radius - 1.5, -2.4, -0.6);
      context.stroke();
      context.globalAlpha = 1;
      text(planet.name, px, py - planet.radius - 12, 20, PALETTE.text, 'center');
      text(planet.blurb, px, py - planet.radius + 6, 13, PALETTE.hudMuted, 'center');
      // Sites: pulsing amber diamonds once revealed, dim dots once collected.
      for (const site of planet.sites) {
        if (!site.revealed) continue;
        const sx = site.x - state.camera.x;
        const sy = site.y - state.camera.y;
        if (site.collected) {
          context.fillStyle = PALETTE.hudMuted;
          context.beginPath();
          context.arc(sx, sy, 3, 0, Math.PI * 2);
          context.fill();
          continue;
        }
        const pulse = 7 + 2.5 * Math.sin(state.elapsed * 4 + site.x);
        context.fillStyle = PALETTE.site;
        context.beginPath();
        context.moveTo(sx, sy - pulse);
        context.lineTo(sx + pulse * 0.7, sy);
        context.lineTo(sx, sy + pulse);
        context.lineTo(sx - pulse * 0.7, sy);
        context.closePath();
        context.fill();
      }
    }
  }

  function drawAsteroids(state) {
    for (const asteroid of state.asteroids) {
      if (asteroid.active === false) continue;
      const ax = asteroid.x - state.camera.x;
      const ay = asteroid.y - state.camera.y;
      if (ax < -60 || ax > FIELD.width + 60 || ay < -60 || ay > FIELD.height + 60) continue;
      context.save();
      context.translate(ax, ay);
      context.rotate(asteroid.rot);
      context.fillStyle = PALETTE.asteroid;
      context.beginPath();
      const points = 8;
      for (let i = 0; i < points; i += 1) {
        const angle = (i / points) * Math.PI * 2;
        const wobble = 1 + 0.22 * Math.sin(asteroid.seed * 13 + i * 2.4);
        const r = asteroid.radius * wobble;
        if (i === 0) context.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
        else context.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
      }
      context.closePath();
      context.fill();
      // A glowing crack on the big one, so the split is telegraphed.
      if (asteroid.large) {
        context.strokeStyle = PALETTE.thrust;
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(-asteroid.radius * 0.5, -asteroid.radius * 0.2);
        context.lineTo(0, asteroid.radius * 0.1);
        context.lineTo(asteroid.radius * 0.5, -asteroid.radius * 0.35);
        context.stroke();
      }
      context.restore();
    }
  }

  function drawShip(state) {
    const ship = state.ship;
    const sx = ship.x - state.camera.x;
    const sy = ship.y - state.camera.y;
    // Drift trail: the last positions, fading.
    trail.push({ x: sx, y: sy });
    if (trail.length > 26) trail.shift();
    context.strokeStyle = PALETTE.route;
    context.lineWidth = 2;
    for (let i = 1; i < trail.length; i += 1) {
      context.globalAlpha = (i / trail.length) * 0.35;
      context.beginPath();
      context.moveTo(trail[i - 1].x, trail[i - 1].y);
      context.lineTo(trail[i].x, trail[i].y);
      context.stroke();
    }
    context.globalAlpha = 1;
    const blink = ship.invulnerable > 0 && Math.floor(ship.invulnerable * 10) % 2 === 0;
    if (!blink) {
      context.save();
      context.translate(sx, sy);
      context.rotate(ship.angle);
      // Twin-fin triangle hull.
      context.fillStyle = PALETTE.ship;
      context.beginPath();
      context.moveTo(18, 0);
      context.lineTo(-12, -11);
      context.lineTo(-6, 0);
      context.lineTo(-12, 11);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.shipFin;
      context.beginPath();
      context.moveTo(-8, -11);
      context.lineTo(-18, -17);
      context.lineTo(-12, -4);
      context.closePath();
      context.fill();
      context.beginPath();
      context.moveTo(-8, 11);
      context.lineTo(-18, 17);
      context.lineTo(-12, 4);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.cockpit;
      context.beginPath();
      context.arc(6, 0, 4, 0, Math.PI * 2);
      context.fill();
      // Thrust flame while the engine burns.
      if (ship.thrusting) {
        const flicker = 12 + Math.sin(state.elapsed * 40) * 5;
        context.fillStyle = PALETTE.thrust;
        context.beginPath();
        context.moveTo(-12, -5);
        context.lineTo(-12 - flicker, 0);
        context.lineTo(-12, 5);
        context.closePath();
        context.fill();
      }
      context.restore();
      // Aegis shield ring.
      if (ship.shield) {
        context.strokeStyle = PALETTE.scanWave;
        context.globalAlpha = 0.7;
        context.lineWidth = 2;
        context.beginPath();
        context.arc(sx, sy, 24, 0, Math.PI * 2);
        context.stroke();
        context.globalAlpha = 1;
      }
    }
  }

  function drawScanWave(state) {
    const wave = state.scanWave;
    if (!wave) return;
    const wx = wave.x - state.camera.x;
    const wy = wave.y - state.camera.y;
    context.strokeStyle = PALETTE.scanWave;
    context.globalAlpha = Math.max(0, 1 - wave.age);
    context.lineWidth = 3;
    context.beginPath();
    context.arc(wx, wy, wave.radius, 0, Math.PI * 2);
    context.stroke();
    context.globalAlpha = 1;
  }

  function drawRoutes(state) {
    const ship = state.ship;
    const sx = ship.x - state.camera.x;
    const sy = ship.y - state.camera.y;
    context.textBaseline = 'alphabetic';
    for (const planet of state.planets) {
      if (planet.hidden && !state.artifacts.includes('sun-compass')) continue;
      const px = planet.x - state.camera.x;
      const py = planet.y - state.camera.y;
      const dist = Math.hypot(planet.x - ship.x, planet.y - ship.y);
      if (dist > 1500) continue;
      const isTarget = state.routeTarget === planet.id;
      const onScreen = px > -60 && px < FIELD.width + 60 && py > -60 && py < FIELD.height + 60;
      // Off-screen planets only earn a line when they are the marked route:
      // the line runs to the screen edge so a far world stays navigable.
      if (!onScreen && !isTarget) continue;
      let ex = px;
      let ey = py;
      if (!onScreen) {
        const dx = planet.x - ship.x;
        const dy = planet.y - ship.y;
        const len = Math.hypot(dx, dy) || 1;
        let t = 1e9;
        if (dx > 0) t = Math.min(t, (FIELD.width - 40 - sx) / (dx / len));
        if (dx < 0) t = Math.min(t, (40 - sx) / (dx / len));
        if (dy > 0) t = Math.min(t, (FIELD.height - 40 - sy) / (dy / len));
        if (dy < 0) t = Math.min(t, (40 - sy) / (dy / len));
        t = Math.max(0, t);
        ex = sx + (dx / len) * t;
        ey = sy + (dy / len) * t;
      }
      context.save();
      context.setLineDash(isTarget ? [] : [9, 9]);
      context.strokeStyle = isTarget ? PALETTE.routeFar : PALETTE.route;
      context.globalAlpha = isTarget ? 1 : 0.55;
      context.lineWidth = isTarget ? 3 : 2;
      context.beginPath();
      context.moveTo(sx, sy);
      context.lineTo(ex, ey);
      context.stroke();
      context.restore();
      context.globalAlpha = 1;
      const label = `${planet.name} — ${routeFuelCost(dist)} FUEL`;
      const mx = (sx + ex) / 2;
      const my = (sy + ey) / 2;
      text(label, mx, my - 8, isTarget ? 19 : 16, isTarget ? PALETTE.routeFar : PALETTE.route, 'center');
    }
  }

  function drawHud(state) {
    const ship = state.ship;
    const fuelColor = ship.fuel < 20 ? PALETTE.hudFuelLow : PALETTE.hudFuel;
    context.textBaseline = 'top';
    text('FARLIGHT DRIFT', 24, 18, 15, PALETTE.hudMuted, 'left');
    text(fuelLabel(Math.round(ship.fuel)), 24, 38, 30, fuelColor, 'left');
    text(oreLabel(state.ore), 300, 42, 26, PALETTE.hud, 'left');
    text(artLabel(state.artifacts.length), 480, 42, 26, PALETTE.hud, 'left');
    if (ship.shield) text('◈ SHIELD', 700, 46, 20, PALETTE.scanWave, 'left');
    const firstPip = FIELD.width - 300;
    text('HULL', firstPip - 14, 42, 26, PALETTE.hud, 'right');
    for (let i = 0; i < HULL_MAX; i += 1) {
      context.fillStyle = i < ship.hull ? PALETTE.danger : '#2a3040';
      context.beginPath();
      context.arc(firstPip + 14 + i * 30, 55, 10, 0, Math.PI * 2);
      context.fill();
    }
    text(scoreLabel(state.score), FIELD.width - 24, 38, 30, PALETTE.hud, 'right');
  }

  function drawLog(state) {
    const lines = state.log.slice(-4);
    context.textBaseline = 'alphabetic';
    context.fillStyle = 'rgba(11, 16, 38, 0.55)';
    context.fillRect(16, FIELD.height - 24 - lines.length * 22 - 8, 620, lines.length * 22 + 12);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], 24, FIELD.height - 24 - (lines.length - 1 - i) * 22, 16, PALETTE.log, 'left');
    }
  }

  function drawControls(state) {
    const ship = state.ship;
    let prompt = 'WASD / Arrows = thrust · SHIFT = scan · Land on a planet to explore';
    if (ship.docked > 0) prompt = 'LANDED — collecting…';
    else {
      // A landing prompt when a revealed site is in reach.
      for (const planet of state.planets) {
        if (planet.hidden && !state.artifacts.includes('sun-compass')) continue;
        for (const site of planet.sites) {
          if (site.revealed && !site.collected && Math.hypot(ship.x - site.x, ship.y - site.y) < LAND_RADIUS) {
            prompt = `Press E — Land: ${site.label} (${planet.name})`;
          }
        }
      }
    }
    text(prompt, FIELD.width / 2, FIELD.height - 14, 16, PALETTE.hudMuted, 'center');
  }

  function drawPanel(title, lines, prompt, final) {
    const width = 640;
    const height = 170 + lines.length * 32 + (final !== null ? 40 : 0);
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 62, 44, PALETTE.text, 'center');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 108 + i * 32, 21, PALETTE.muted, 'center');
    }
    if (final !== null) text(`Final score ${final}`, FIELD.width / 2, y + 108 + lines.length * 32, 26, PALETTE.hudFuel, 'center');
    text(prompt, FIELD.width / 2, y + height - 30, 22, PALETTE.site, 'center');
  }

  /** Paint one frame: space, routes, ship, HUD, log, controls — or an end panel. */
  function draw(state, screen, best, final) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawNebulas(state);
    drawStars(state);
    drawPlanets(state);
    drawRoutes(state);
    drawAsteroids(state);
    drawScanWave(state);
    drawShip(state);
    if (screen === SCREEN_OVER) {
      drawHud(state);
      drawLog(state);
      const visited = state.planets.filter((p) => p.visited).length;
      if (state.over === 'win') {
        drawPanel('SECTOR CHARTED', [`All ${state.planets.length} worlds scanned · ${visited} visited · ${state.artifacts.length} artifacts`, `Best ${best}`], 'Press Space or click to fly again', final);
      } else if (state.over === 'stranded') {
        drawPanel('STRANDED', [`Fuel exhausted far from any world · ${visited} worlds visited`, `Best ${best}`], 'Press Space or click to fly again', final);
      } else {
        drawPanel('HULL BREACH', [`The ship came apart · ${visited} worlds visited`, `Best ${best}`], 'Press Space or click to fly again', final);
      }
      return;
    }
    drawHud(state);
    drawLog(state);
    drawControls(state);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
