// FARLIGHT DRIFT — every number the game runs on, in one place.
// Balance is Endo-locked (design §4): change nothing here without telling Endo.

export const SEED = 20261204;

// World and view
export const WORLD_W = 2600;
export const WORLD_H = 1700;
export const VIEW_W = 1280;
export const VIEW_H = 720;

// Ship flight
export const SHIP_RADIUS = 14;
export const THRUST_ACCEL = 260;      // px/s^2 while a thrust key is held
export const SHIP_DRAG = 0.35;        // exponential velocity damping per second
export const SHIP_MAX_SPEED = 340;    // px/s, keeps the first planet <5 s away
export const TURN_RATE = 6.5;         // rad/s the nose follows the mouse

// Fuel is the route pressure: tank 100, thrust drains 2/s, scan costs 5.
// No time drain. Refuel only from Fuel sites (+30, once per planet)
// or a Fuel Cell artifact.
export const FUEL_TANK = 100;
export const THRUST_DRAIN = 2;        // per second of burning
export const SCAN_COST = 5;
export const SCAN_RADIUS = 260;
export const FUEL_SITE_GAIN = 30;
export const ORE_SITE_GAIN = 15;

// Hull and hazards
export const HULL_MAX = 3;
export const ASTEROID_MIN = 6;
export const ASTEROID_MAX = 9;
export const ASTEROID_SPEED = 26;     // slow: danger is the route, not reflexes

// Scoring: live SCORE shows artifacts only (artifacts x 150), so the
// cover frame reads SCORE 150 with exactly 1 artifact and ORE 15.
// The full formula lands only on the final screen (design §3.5):
// planets visited x100 + artifacts x150 + ore x1 + fuel left x2.
export const SCORE_PER_PLANET = 100;
export const SCORE_PER_ARTIFACT = 150;
export const SCORE_PER_ORE = 1;
export const SCORE_PER_FUEL = 2;

// Landing: a site is collectable when the ship is this close to it.
export const LAND_RANGE = 46;
export const COLLECT_TIME = 0.7;      // seconds the docked animation runs
export const SCAN_COOLDOWN = 0.6;     // seconds between scans (holding SHIFT must not machine-gun them)

// The sector: 5 original planets. Keeler Reach is the big ringed first
// planet, guaranteed ~12 fuel from spawn. Emberfall is far (34) and
// hidden until the Sun Compass artifact reveals it.
export const PLANETS = [
  { id: 'keeler', name: 'Keeler Reach', x: 980, y: 640, r: 112, color: '#2fbfae', land: '#e07840', ring: true,  hidden: false, fuelLabel: 12 },
  { id: 'voss',   name: 'Voss Minor',   x: 1560, y: 380, r: 58,  color: '#8f7be8', land: '#c9b8ff', ring: false, hidden: false, fuelLabel: 18 },
  { id: 'anvil',  name: 'The Pale Anvil', x: 1480, y: 1250, r: 72, color: '#cfd6e4', land: '#8fa3bf', ring: false, hidden: false, fuelLabel: 20 },
  { id: 'juno',   name: "Juno's Rest",  x: 1980, y: 860, r: 56,  color: '#3fae7a', land: '#a8e6c3', ring: false, hidden: false, fuelLabel: 24 },
  { id: 'ember',  name: 'Emberfall',    x: 2280, y: 330, r: 88,  color: '#e0492f', land: '#ffb37a', ring: false, hidden: true,  fuelLabel: 34 },
];

export const SPAWN = { x: 330, y: 760 };

// Palette: deep space navy, thin teal-purple nebula, amber for numbers.
export const PALETTE = {
  space: '#0B1026',
  nebulaTeal: 'rgba(47,191,174,0.10)',
  nebulaPurple: 'rgba(143,123,232,0.10)',
  amber: '#ffb347',
  amberDim: '#d99a3d',
  hudText: '#f2f4ff',
  hudMuted: '#9aa7c7',
  logText: '#cfe3ff',
  green: '#5ee08a',
  yellow: '#ffd94d',
  gray: '#8b93a7',
  red: '#ff5d5d',
  ice: '#7fd4ff',
};

// The one control line, verbatim from the design (§1).
export const CONTROLS_LINE = 'WASD / Arrows = thrust · SHIFT = scan · Land on a planet to explore';
