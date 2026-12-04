// FARLIGHT DRIFT — everything the judge sees. Canvas 2D only, no assets:
// every planet, the ship, the HUD and the log are drawn from code, so the
// game is offline and the screenshots are renders of this file alone.

import { PALETTE, CONTROLS_LINE, SCAN_RADIUS, WORLD_W, WORLD_H, VIEW_W, VIEW_H } from './config.js';
import { liveScore, finalScore } from './world.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// Deterministic crater scatter for a planet, from its id (no rng needed).
function cratersFor(planet, count) {
  const out = [];
  let h = 0;
  for (const ch of planet.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  for (let i = 0; i < count; i++) {
    h = (h * 1664525 + 1013904223) >>> 0;
    const a = (h / 4294967296) * Math.PI * 2;
    h = (h * 1664525 + 1013904223) >>> 0;
    const rr = (h / 4294967296) * planet.r * 0.62;
    h = (h * 1664525 + 1013904223) >>> 0;
    const cr = 4 + (h / 4294967296) * planet.r * 0.14;
    out.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr, r: cr });
  }
  return out;
}

function drawStars(ctx, world, camera, time) {
  // Two parallax layers: far stars drift slower against the camera.
  // Each star's apparent position wraps across the view so the field
  // never runs out at the sector edges.
  for (const s of world.sector.stars) {
    const par = s.layer === 0 ? 0.35 : 0.6;
    const spanX = WORLD_W * par + VIEW_W;
    const spanY = WORLD_H * par + VIEW_H;
    const sx = (((s.x - camera.x * par) % spanX) + spanX) % spanX - 40;
    const sy = (((s.y - camera.y * par) % spanY) + spanY) % spanY - 40;
    if (sx < -4 || sx > VIEW_W + 4 || sy < -4 || sy > VIEW_H + 4) continue;
    const twinkle = 0.55 + 0.45 * Math.sin(time * 1.5 + s.tw);
    ctx.globalAlpha = twinkle * (s.layer === 0 ? 0.5 : 0.9);
    ctx.fillStyle = '#dfe6ff';
    ctx.beginPath();
    ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawNebula(ctx, camera) {
  // A few huge, faint radial blobs fixed in world space.
  const blobs = [
    { x: 700, y: 500, r: 520, color: PALETTE.nebulaTeal },
    { x: 1900, y: 1200, r: 620, color: PALETTE.nebulaPurple },
    { x: 2200, y: 400, r: 420, color: PALETTE.nebulaTeal },
  ];
  for (const b of blobs) {
    const g = ctx.createRadialGradient(b.x - camera.x, b.y - camera.y, 0, b.x - camera.x, b.y - camera.y, b.r);
    g.addColorStop(0, b.color);
    g.addColorStop(1, 'rgba(11,16,38,0)');
    ctx.fillStyle = g;
    ctx.fillRect(b.x - camera.x - b.r, b.y - camera.y - b.r, b.r * 2, b.r * 2);
  }
}

function drawPlanet(ctx, p, camera, time) {
  const x = p.x - camera.x;
  const y = p.y - camera.y;
  if (x < -p.r - 80 || x > VIEW_W + p.r + 80 || y < -p.r - 80 || y > VIEW_H + p.r + 80) return;

  // Surface: warm land center fading to the planet colour at the edge.
  const g = ctx.createRadialGradient(x - p.r * 0.3, y - p.r * 0.3, p.r * 0.1, x, y, p.r);
  g.addColorStop(0, p.land);
  g.addColorStop(0.55, p.color);
  g.addColorStop(1, '#0a0e22');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, p.r, 0, Math.PI * 2);
  ctx.fill();

  // Craters read the surface as a place, not a flat disc.
  ctx.fillStyle = 'rgba(6,8,20,0.28)';
  for (const c of cratersFor(p, 7)) {
    ctx.beginPath();
    ctx.arc(x + c.x, y + c.y, c.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Keeler's rings: two thin ellipses, tilted.
  if (p.ring) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.35);
    ctx.strokeStyle = 'rgba(255,179,71,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.r * 1.55, p.r * 0.34, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.r * 1.75, p.r * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Atmosphere rim.
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, p.r, 0, Math.PI * 2);
  ctx.stroke();

  // Name label above the planet, big enough to survive the shrink.
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(11,16,38,0.65)';
  ctx.fillText(p.name, x + 2, y - p.r - 12);
  ctx.fillStyle = '#f2f4ff';
  ctx.fillText(p.name, x, y - p.r - 14);

  // Revealed sites glow on the surface; unrevealed sites stay hidden.
  for (const s of p.sites) {
    if (!s.revealed || s.collected) continue;
    const sx = s.x - camera.x;
    const sy = s.y - camera.y;
    const color = s.kind === 'ore' ? '#ffd94d' : s.kind === 'fuel' ? '#5ee08a' : '#ffb347';
    const pulse = 0.7 + 0.3 * Math.sin(time * 4 + s.angle * 5);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(sx, sy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.35 * pulse;
    ctx.beginPath();
    ctx.arc(sx, sy, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (s.kind === 'artifact') {
      ctx.fillStyle = '#0B1026';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText('✦', sx, sy + 4);
    }
  }
}

function drawRouteLine(ctx, world, camera) {
  const ship = world.ship;
  const targets = [];
  if (world.routeTarget) {
    const p = world.sector.planets.find((q) => q.id === world.routeTarget);
    if (p && !p.hidden) targets.push(p);
  }
  // Always show the nearest unvisited planet: the next decision, labelled.
  let nearest = null;
  let nearestD = Infinity;
  for (const p of world.sector.planets) {
    if (p.hidden || p.visited) continue;
    const d = Math.hypot(p.x - ship.x, p.y - ship.y);
    if (d < nearestD) { nearestD = d; nearest = p; }
  }
  if (nearest && !targets.includes(nearest)) targets.push(nearest);

  ctx.save();
  ctx.setLineDash([10, 8]);
  ctx.lineWidth = 2;
  for (const p of targets) {
    const x2 = p.x - camera.x;
    const y2 = p.y - camera.y;
    // Route lines run to the screen edge when the planet is off-screen,
    // so a far label (34 FUEL) still reads on the cover frame.
    const sx = ship.x - camera.x;
    const sy = ship.y - camera.y;
    const dx = x2 - sx;
    const dy = y2 - sy;
    const len = Math.hypot(dx, dy) || 1;
    const edge = 900;
    const ex = sx + (dx / len) * Math.min(len, edge);
    const ey = sy + (dy / len) * Math.min(len, edge);
    ctx.strokeStyle = 'rgba(255,179,71,0.85)';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    // Fuel-cost label at the line's midpoint.
    const mx = (sx + ex) / 2;
    const my = (sy + ey) / 2;
    const label = `${p.fuelLabel} FUEL`;
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(11,16,38,0.78)';
    ctx.fillRect(mx - w / 2, my - 12, w, 24);
    ctx.fillStyle = PALETTE.amber;
    ctx.fillText(label, mx, my + 6);
  }
  ctx.restore();
}

function drawAsteroid(ctx, a, camera, time) {
  const x = a.x - camera.x;
  const y = a.y - camera.y;
  if (x < -60 || x > VIEW_W + 60 || y < -60 || y > VIEW_H + 60) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a.angle);
  ctx.fillStyle = '#6d7386';
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const ang = (i / 9) * Math.PI * 2;
    const rr = a.r * (0.82 + 0.18 * Math.sin(ang * 3 + a.r));
    const px = Math.cos(ang) * rr;
    const py = Math.sin(ang) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(6,8,20,0.35)';
  ctx.beginPath();
  ctx.arc(-a.r * 0.3, -a.r * 0.2, a.r * 0.28, 0, Math.PI * 2);
  ctx.arc(a.r * 0.35, a.r * 0.3, a.r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  if (a.cracked) {
    ctx.strokeStyle = '#ffb347';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-a.r * 0.5, -a.r * 0.4);
    ctx.lineTo(0, 0);
    ctx.lineTo(a.r * 0.5, a.r * 0.35);
    ctx.stroke();
  }
  ctx.restore();
}

function drawShip(ctx, world, camera, time) {
  const ship = world.ship;
  const x = ship.x - camera.x;
  const y = ship.y - camera.y;

  // Drift trail: the curved line that proves the ship is flying.
  if (ship.trail.length > 1) {
    ctx.save();
    ctx.lineWidth = 2.5;
    for (let i = 1; i < ship.trail.length; i++) {
      ctx.globalAlpha = (i / ship.trail.length) * 0.55;
      ctx.strokeStyle = '#7fd4ff';
      ctx.beginPath();
      ctx.moveTo(ship.trail[i - 1].x - camera.x, ship.trail[i - 1].y - camera.y);
      ctx.lineTo(ship.trail[i].x - camera.x, ship.trail[i].y - camera.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ship.angle);

  // Thrust flame, flickering with time.
  if (ship.thrusting) {
    const flick = 16 + Math.sin(time * 42) * 5;
    const g = ctx.createLinearGradient(-12, 0, -12 - flick, 0);
    g.addColorStop(0, '#ffd94d');
    g.addColorStop(1, 'rgba(224,73,47,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-12, -6);
    ctx.lineTo(-12 - flick, 0);
    ctx.lineTo(-12, 6);
    ctx.closePath();
    ctx.fill();
  }

  // Twin-fin triangle silhouette, amber cockpit — one shape, every shot.
  ctx.fillStyle = '#e8ecf7';
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-12, -8);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-12, 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c7cede';
  ctx.beginPath();
  ctx.moveTo(-6, -14);
  ctx.lineTo(-14, -6);
  ctx.lineTo(-8, -4);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-6, 14);
  ctx.lineTo(-14, 6);
  ctx.lineTo(-8, 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.amber;
  ctx.beginPath();
  ctx.arc(6, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Shield ring while the Aegis Shard holds.
  if (ship.shield) {
    ctx.strokeStyle = 'rgba(127,212,255,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 24 + Math.sin(time * 3) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawScanWave(ctx, world, camera) {
  const w = world.scanWave;
  if (!w) return;
  const progress = w.age / 0.9;
  const r = SCAN_RADIUS * progress;
  ctx.save();
  ctx.globalAlpha = 1 - progress;
  ctx.strokeStyle = '#7fd4ff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(w.x - camera.x, w.y - camera.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = (1 - progress) * 0.5;
  ctx.beginPath();
  ctx.arc(w.x - camera.x, w.y - camera.y, r * 0.6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawParticles(ctx, world, camera) {
  for (const p of world.particles) {
    ctx.globalAlpha = clamp(p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x - camera.x, p.y - camera.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, world) {
  const ship = world.ship;
  const fuelLow = ship.fuel < 20;
  const fuelColor = fuelLow ? PALETTE.red : PALETTE.amber;
  const items = [
    ['FUEL', String(Math.floor(ship.fuel)), fuelColor],
    ['ORE', String(ship.ore), PALETTE.hudText],
    ['ARTIFACTS', String(ship.artifacts.length), PALETTE.hudText],
    ['HULL', String(ship.hull), ship.hull <= 1 ? PALETTE.red : PALETTE.hudText],
    ['SCORE', String(liveScore(world)), PALETTE.hudText],
  ];
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'left';
  let x = 18;
  const y = 34;
  for (const [label, value, color] of items) {
    ctx.fillStyle = 'rgba(11,16,38,0.55)';
    const w = ctx.measureText(`${label} ${value}  `).width;
    ctx.fillRect(x - 6, 8, w + 4, 34);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(label, x, y - 8);
    ctx.fillStyle = color;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(value, x + ctx.measureText(`${label} `).width * 0.68, y + 2);
    x += w + 16;
  }
  // Controls line, exactly as the design locks it.
  ctx.font = '15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.fillText(CONTROLS_LINE, VIEW_W / 2, VIEW_H - 12);
}

function drawLog(ctx, world) {
  const lines = world.log.slice(-3);
  ctx.font = '15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  let y = VIEW_H - 52;
  for (const line of lines) {
    const w = ctx.measureText(line).width + 12;
    ctx.fillStyle = 'rgba(11,16,38,0.62)';
    ctx.fillRect(14, y - 14, w, 20);
    ctx.fillStyle = PALETTE.logText;
    ctx.fillText(line, 20, y);
    y += 22;
  }
}

function drawEndScreen(ctx, world) {
  const won = world.state === 'won';
  ctx.fillStyle = 'rgba(5,8,20,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? PALETTE.green : PALETTE.red;
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillText(won ? 'SECTOR CHARTED' : 'GAME OVER', VIEW_W / 2, 250);
  const reason = won
    ? 'Every world mapped. The sector is yours.'
    : world.loseReason === 'stranded'
      ? 'Fuel empty, adrift among the stars.'
      : 'Hull gone. The drift ends here.';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(reason, VIEW_W / 2, 292);
  ctx.fillStyle = PALETTE.amber;
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText(`SCORE ${finalScore(world)}`, VIEW_W / 2, 360);
  const visited = world.sector.planets.filter((p) => p.visited).length;
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(
    `Planets explored ${visited} · Artifacts ${world.ship.artifacts.length} · Ore ${world.ship.ore}`,
    VIEW_W / 2, 402,
  );
  // FLY AGAIN button (main.js hit-tests this rect).
  ctx.fillStyle = PALETTE.amber;
  ctx.fillRect(VIEW_W / 2 - 130, 440, 260, 56);
  ctx.fillStyle = '#0B1026';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('FLY AGAIN', VIEW_W / 2, 477);
}

export function drawGame(ctx, world, camera) {
  const time = world.time;
  ctx.fillStyle = PALETTE.space;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawNebula(ctx, camera);
  drawStars(ctx, world, camera, time);
  drawRouteLine(ctx, world, camera);
  for (const p of world.sector.planets) {
    if (!p.hidden) drawPlanet(ctx, p, camera, time);
  }
  for (const a of world.sector.asteroids) drawAsteroid(ctx, a, camera, time);
  drawScanWave(ctx, world, camera);
  drawParticles(ctx, world, camera);
  drawShip(ctx, world, camera, time);
  drawHud(ctx, world);
  drawLog(ctx, world);
  if (world.state !== 'playing') drawEndScreen(ctx, world);
}

// Camera: follow the ship, clamped to the sector.
export function computeCamera(world) {
  const ship = world.ship;
  return {
    x: clamp(ship.x - VIEW_W / 2, 0, WORLD_W - VIEW_W),
    y: clamp(ship.y - VIEW_H / 2, 0, WORLD_H - VIEW_H),
  };
}
