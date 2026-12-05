// FARLIGHT DRIFT — Entry 2 (identity class) — config: every number, the EMBER ATLAS
// palette (Ifin, locked), the five planets and the balance. No logic lives here.

export const SEED = 20261206;
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const SECTOR_W = 3000;
export const SECTOR_H = 1800;

// EMBER ATLAS (Ifin, art direction 2026-12-04 §1.2): a warm charcoal atlas, not a
// navy void. FORBIDDEN here: navy blue, purple nebula, cyan glow/neon, realistic
// gradient planet balls, grey metallic ship — that is the generic look E1 lost with.
export const PALETTE = {
  void: '#211812',        // warm charcoal-brown, NOT blue space
  star: '#F3E9D2',        // cream stars
  ship: '#F6EFE3',        // bone-white ship
  thrust: '#FF7A1A',      // ember-orange flame
  route: '#E8C87A',       // brass dotted route lines
  site: '#FFD23F',        // gold discovery sites / artifacts
  parchment: '#F3E9D2',   // HUD + log cards
  ink: '#2A1D12',         // text on parchment
  chip: '#FFD23F',        // gold resource chips
  asteroid: '#6E6259',    // warm-grey asteroids
  asteroidEdge: '#FF7A1A',// ember edge on danger
  danger: '#E4572E',      // low-fuel red (burnt orange, still warm)
  textVoid: '#F6EFE3',    // cream text drawn on the void
  // Planets: flat poster discs with thick terrain bands (Ifin §1.3).
  keeler: '#C1502E', keelerBand: '#8F3418', keelerRing: '#F3E9D2', // Rust, ringed
  emberfall: '#B02E1E', emberfallBand: '#7A1E12', emberfallGlow: '#FF7A1A', // ember red
  voss: '#D9A441', vossBand: '#A8742C',       // Ochre
  anvil: '#D8CDB8', anvilBand: '#8A7D64',     // Pale Anvil, pale stone
  juno: '#7D8C5C', junoBand: '#5B6B3E',       // Sage
};

// Balance (Endo §4, unchanged from E1 except the grace fix in world.js).
export const FUEL_TANK = 100;
export const THRUST_DRAIN = 2;       // fuel per second while thrusting
export const SCAN_COST = 5;
export const SCAN_RADIUS = 260;
export const SCAN_COOLDOWN = 0.6;    // holding SHIFT must not drain fuel per frame
export const SHIP_ACCEL = 260;       // px/s^2
export const SHIP_MAX_SPEED = 340;   // px/s
export const SHIP_DRAG = 0.4;        // /s, drift you can feel, brake in ~1 s
export const SHIP_R = 16;
export const HULL_MAX = 3;
export const ASTEROID_COUNT = 7;
export const COLLISION_GRACE = 1.0;  // seconds of invulnerability after a hit
export const LAND_RANGE = 70;        // px from a found site to land on it
export const PLANET_LAND_RANGE = 50; // px outside the planet rim to be "at" it

// Route cost shown on the dashed lines: fuel units per pixel of distance.
// Tuned so the staged journey reads 12 (Keeler from spawn), 34 (Emberfall).
export function fuelCostFor(distPx) {
  return Math.max(4, Math.round(distPx / 55));
}

// The five planets. Positions are fixed by design (not RNG) so the staged
// journey's route costs are exact: cover ship -> Voss 12, Pale Anvil 20,
// Emberfall 34. Sites: kind 'ore' | 'fuel' | 'artifact'; artifact is one of
// 'sun-compass' | 'aegis-shard' | 'star-chart' | 'fuel-cell' | 'grand'.
export const PLANETS = [
  {
    id: 'keeler', name: 'Keeler Reach', x: 980, y: 760, r: 150,
    fill: PALETTE.keeler, band: PALETTE.keelerBand, ring: true,
    hidden: false,
    sites: [
      { angle: -0.7, kind: 'ore' },
      { angle: 0.5, kind: 'artifact', artifact: 'sun-compass' },
    ],
  },
  {
    id: 'voss', name: 'Voss Minor', x: 1470, y: 610, r: 95,
    fill: PALETTE.voss, band: PALETTE.vossBand, ring: false,
    hidden: false,
    sites: [
      { angle: -1.2, kind: 'ore' },
      { angle: 0.9, kind: 'artifact', artifact: 'aegis-shard' },
    ],
  },
  {
    id: 'anvil', name: 'The Pale Anvil', x: 1850, y: 1150, r: 110,
    fill: PALETTE.anvil, band: PALETTE.anvilBand, ring: false,
    hidden: false,
    sites: [
      { angle: -0.4, kind: 'fuel' },
      { angle: 1.1, kind: 'artifact', artifact: 'star-chart' },
    ],
  },
  {
    id: 'juno', name: "Juno's Rest", x: 2750, y: 350, r: 100,
    fill: PALETTE.juno, band: PALETTE.junoBand, ring: false,
    hidden: false,
    sites: [
      { angle: 2.4, kind: 'ore' },
      { angle: -2.2, kind: 'artifact', artifact: 'fuel-cell' },
    ],
  },
  {
    id: 'emberfall', name: 'Emberfall', x: 2600, y: 1300, r: 140,
    fill: PALETTE.emberfall, band: PALETTE.emberfallBand, ring: false,
    hidden: true, // revealed by the Sun Compass artifact (or by flying far)
    sites: [
      { angle: -1.0, kind: 'ore' },
      { angle: 0.3, kind: 'fuel' },
      { angle: 1.6, kind: 'artifact', artifact: 'grand' },
    ],
  },
];

// Live score shown in the HUD (fuel bonus joins only at round end, per Endo §3):
// planets visited x100 + artifacts x150 + ore x1.
export function liveScore(s) {
  return s.visited.size * 100 + s.artifacts.length * 150 + s.ore;
}
export function finalScore(s) {
  return liveScore(s) + Math.max(0, Math.round(s.fuel)) * 2;
}

export const CONTROL_LINE = 'WASD / Arrows = thrust · SHIFT = scan · E = land';
export const TITLE = 'FARLIGHT DRIFT';
