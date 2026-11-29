// TIMBERFALL — configuration, palette, tools, tuning.
// All numbers here are the game's own tuning, chosen in-session.
export const VIEW = { width: 1280, height: 720 };
export const FIELD = {
  // Play area: the toolbar owns the left strip, the HUD the top strip.
  toolbarWidth: 176,
  hudHeight: 58,
  groundY: 652,
  left: 176,
  right: 1280,
  top: 58,
  bottom: 652,
};
// 1 metre = 40 px, for the height/distance readouts.
export const PX_PER_M = 40;
export const GRAVITY = 1500; // px/s^2, Earth-like at this scale
export const WIND_MAX = 420; // px/s^2 sideways push at full wind
export const STEP = 1 / 60;
export const SUBSTEPS = 2;
export const ITERATIONS = 9;

export const PALETTE = {
  skyTop: '#1d3a5f',
  skyMid: '#3f6d8e',
  skyLow: '#e8b06a',
  ground: '#5d4632',
  groundTop: '#7a5c40',
  grass: '#4d7a3a',
  wood: '#b07a3e',
  woodDark: '#8a5c28',
  woodLight: '#d9a45c',
  steel: '#7d8a99',
  steelDark: '#57616e',
  rope: '#c9b078',
  spring: '#e05252',
  ball: '#e06666',
  wheel: '#3a3f4a',
  wheelHub: '#d9d9d9',
  anchor: '#ffd166',
  ghost: 'rgba(255,255,255,0.55)',
  hudBg: 'rgba(12,20,32,0.92)',
  hudLine: '#2c4a68',
  text: '#f2f5f7',
  dim: '#9fb4c6',
  accent: '#ffd166',
  good: '#7ddc7d',
  warn: '#ffb347',
  bad: '#ff6b6b',
  panel: '#16283c',
  panelEdge: '#33506e',
};

// The nine build tools. `key` is the hotkey, `label` the toolbar caption,
// `hint` the one-line help shown at the bottom of the screen.
export const TOOLS = [
  { id: 'beam', key: '1', label: 'BEAM', hint: 'Drag to lay a beam — snap its ends to nearby joints', cost: 1 },
  { id: 'plank', key: '2', label: 'PLANK', hint: 'Drag to lay a plank — wide, stiff, great for floors', cost: 2 },
  { id: 'box', key: '3', label: 'BOX', hint: 'Click to drop a crate — stacks, topples, crushes', cost: 2 },
  { id: 'ball', key: '4', label: 'BALL', hint: 'Click to drop a wrecking ball — heavy, rolls, smashes', cost: 1 },
  { id: 'wheel', key: '5', label: 'WHEEL', hint: 'Click to drop a wheel — rolls downhill, drives vehicles', cost: 2 },
  { id: 'rope', key: '6', label: 'ROPE', hint: 'Drag from an anchor or joint — hangs, swings, snaps under load', cost: 1 },
  { id: 'spring', key: '7', label: 'SPRING', hint: 'Drag between two joints — bouncy, launches things', cost: 1 },
  { id: 'anchor', key: '8', label: 'ANCHOR', hint: 'Click a wall or the sky to pin a fixed anchor point', cost: 0 },
  { id: 'erase', key: '9', label: 'ERASE', hint: 'Click a part to delete it — or drag to clear a swath', cost: 0 },
  { id: 'grab', key: '0', label: 'GRAB', hint: 'Drag any part to shove it while physics runs', cost: 0 },
];

export const SCENES = [
  { id: 'tower', label: 'TOWER', title: 'THE 40-PART TOWER', blurb: 'A tall timber tower. Press TOPPLE and watch it fold.' },
  { id: 'bridge', label: 'BRIDGE', title: 'ROPE BRIDGE GAP', blurb: 'A bridge over the gorge. Roll the cart across — or cut a rope.' },
  { id: 'launcher', label: 'LAUNCHER', title: 'WHEEL LAUNCHER', blurb: 'A ramp, a cart and a spring. Fire it and measure the flight.' },
];

export const LIMITS = { maxParts: 120, maxPoints: 420 };
