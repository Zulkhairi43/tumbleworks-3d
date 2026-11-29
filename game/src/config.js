// TUMBLEWORKS 3D — a physics sandbox. Every tuning number and colour in one
// place. The playfield is a 3D ground plane; blocks are sized in world units
// (1 unit is about a metre). The camera orbits a target above the ground.

export const FIELD = { size: 44, groundY: 0, targetY: 6 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;
/** Gravity, in units/s^2, for each gravity mode. */
export const GRAVITY = {
  normal: { x: 0, y: -22, z: 0 },
  flip: { x: 0, y: 22, z: 0 },
  zero: { x: 0, y: 0, z: 0 },
};

/** Wind pushes sideways, in units/s^2, for each wind mode. */
export const WIND = { off: 0, left: -6, right: 6 };

/** How many player bodies can exist at once; the oldest placed one goes first. */
export const MAX_BODIES = 120;

/** The challenge's target height: build above this, then survive the quake. */
export const TARGET_Y = 6;
/** Seconds the quake shakes, then seconds to settle before the result. */
export const QUAKE_SECONDS = 3;
export const SETTLE_SECONDS = 2;

/** Block sizes, in world units. */
export const SIZES = {
  crate: { x: 1.4, y: 1.4, z: 1.4 },
  plank: { x: 3.2, y: 0.4, z: 1.0 },
  ball: { r: 0.6 },
  wheel: { r: 0.7 },
  ramp: { x: 3.6, y: 0.35, z: 1.4 },
  balloon: { r: 0.65 },
  cart: { x: 2.6, y: 0.6, z: 1.2 },
};

/** Tools in toolbar order: key, name, what a click places. */
export const TOOLS = [
  { key: '1', id: 'crate', name: 'Crate', hint: 'Peti' },
  { key: '2', id: 'plank', name: 'Plank', hint: 'Balok kayu' },
  { key: '3', id: 'ball', name: 'Ball', hint: 'Bola' },
  { key: '4', id: 'wheel', name: 'Wheel', hint: 'Roda' },
  { key: '5', id: 'ramp', name: 'Ramp', hint: 'Landasan' },
  { key: '6', id: 'cart', name: 'Cart', hint: 'Gerobak' },
  { key: '7', id: 'balloon', name: 'Balloon', hint: 'Balon' },
  { key: '8', id: 'bomb', name: 'Bomb', hint: 'Bom' },
  { key: '9', id: 'erase', name: 'Erase', hint: 'Hapus' },
  { key: '0', id: 'grab', name: 'Grab', hint: 'Tarik' },
];

export const PALETTE = {
  sky: 0x87c5eb,
  fog: 0xbfd9ea,
  ground: 0x8a6b46,
  groundTop: 0x5da24a,
  grid: 0xffffff,
  wood: 0xc98f4e,
  woodDark: 0xa06a33,
  crate: 0xd8a24a,
  metal: 0x7d8aa0,
  metalDark: 0x55627a,
  rubber: 0x3a3f4a,
  ball: 0xe5534b,
  balloon: 0xef476f,
  bomb: 0x22242a,
  panel: 'rgba(20,28,40,0.88)',
  panelEdge: 'rgba(255,255,255,0.25)',
  text: '#f4f7fa',
  muted: '#b9c4d0',
  accent: '#ffd166',
  danger: '#ff5d5d',
  good: '#7be495',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best challenge score is kept between visits (this browser only). */
export const BEST_KEY = 'tumbleworks3d.best';
