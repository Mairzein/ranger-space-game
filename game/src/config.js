// FARLIGHT DRIFT — every tuning number, colour and sector fact in one place.
// The playfield is a fixed 1280x720 logical view over a 3200x1600 sector; the
// renderer scales the view to the window, so no rule depends on screen size.
// Written in the build session that started after 19:00 WIB, 2026-12-04.
export const FIELD = { width: 1280, height: 720 };
export const SECTOR = { width: 3200, height: 1600 };

/** Fixed sector seed: the same seed gives the same sector, every run. */
export const SEED = 20261204;

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const SHIP = {
  radius: 14,
  accel: 320,
  maxSpeed: 340,
  drag: 0.12,
  turnRate: 7,
  spawn: { x: 180, y: 380 },
};

export const FUEL = {
  max: 100,
  thrustDrain: 2,
  scanCost: 5,
  scanRadius: 260,
  scanCooldown: 0.8,
  siteFuel: 30,
  siteOre: 15,
  /** Route label: one fuel per this many pixels of distance. */
  labelDivisor: 64,
};

export const HULL_MAX = 3;

/** Live score counts artifacts only (x150); visited planets, ore and
 * remaining fuel join at the end screen, per the design's end formula. */
export const SCORE = { planet: 100, artifact: 150 };

export const ASTEROID = {
  count: 8,
  minSpeed: 12,
  maxSpeed: 34,
  largeRadius: 34,
  smallRadius: 12,
  /** Seconds a ship stays invulnerable after a hit. */
  grace: 1.2,
};

/** A site is collectable when the ship is this close and the player lands. */
export const LAND_RADIUS = 78;

export const PLANETS = [
  {
    id: 'keeler',
    name: 'Keeler Reach',
    x: 940, y: 320, radius: 72,
    color: '#2fa8a0', dark: '#17635d', accent: '#f2a541',
    ring: true,
    blurb: 'ringed world',
    sites: [
      { kind: 'artifact', artifact: 'sun-compass', label: 'Sun Compass' },
      { kind: 'ore', label: 'Ore vein' },
    ],
  },
  {
    id: 'voss',
    name: 'Voss Minor',
    x: 560, y: 1050, radius: 48,
    color: '#8f7fd4', dark: '#4d3f8f', accent: '#c9b8ff',
    ring: false,
    blurb: 'ice moon',
    sites: [
      { kind: 'ore', label: 'Ore vein' },
      { kind: 'fuel', label: 'Fuel vent' },
    ],
  },
  {
    id: 'anvil',
    name: 'The Pale Anvil',
    x: 1560, y: 240, radius: 56,
    color: '#b8bcc4', dark: '#6d727c', accent: '#e8ecf2',
    ring: false,
    blurb: 'dead foundry',
    sites: [
      { kind: 'fuel', label: 'Fuel vent' },
      { kind: 'artifact', artifact: 'aegis-shard', label: 'Aegis Shard' },
    ],
  },
  {
    id: 'juno',
    name: "Juno's Rest",
    x: 2050, y: 1180, radius: 52,
    color: '#3fae7a', dark: '#1f6b48', accent: '#9fe8c0',
    ring: false,
    blurb: 'green haven',
    sites: [
      { kind: 'ore', label: 'Ore vein' },
      { kind: 'artifact', artifact: 'star-chart', label: 'Star Chart' },
    ],
  },
  {
    id: 'emberfall',
    name: 'Emberfall',
    x: 2350, y: 380, radius: 84,
    color: '#e5533a', dark: '#8f2a18', accent: '#ffb347',
    ring: false,
    blurb: 'ember giant',
    hidden: true,
    sites: [
      { kind: 'ore', label: 'Ore vein' },
      { kind: 'fuel', label: 'Fuel vent' },
      { kind: 'artifact', artifact: 'heart', label: 'Heart of Emberfall' },
    ],
  },
];

export const ARTIFACTS = {
  'sun-compass': { name: 'Sun Compass', text: 'far planet revealed' },
  'aegis-shard': { name: 'Aegis Shard', text: 'shield armed — one hit free' },
  'star-chart': { name: 'Star Chart', text: 'every site on this world scanned' },
  heart: { name: 'Heart of Emberfall', text: 'the sector’s greatest prize' },
};

export const PALETTE = {
  backdrop: '#0b1026',
  nebulaTeal: '#123a4d',
  nebulaPurple: '#2a1e4d',
  star: '#dfe6ff',
  starDim: '#5a6480',
  ship: '#e8ecf2',
  shipFin: '#f2a541',
  cockpit: '#ffb347',
  thrust: '#ff9a3c',
  asteroid: '#8d93a3',
  asteroidDark: '#565c6b',
  route: '#7fd4c9',
  routeFar: '#f2a541',
  hud: '#eef1f5',
  hudFuel: '#ffd166',
  hudFuelLow: '#ff6b5e',
  hudMuted: '#8b93a3',
  log: '#b8c4d8',
  panel: '#141a30',
  text: '#eef1f5',
  muted: '#8b93a3',
  site: '#ffd166',
  scanWave: '#7fd4c9',
  danger: '#ff6b5e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'farlight-drift.best';
