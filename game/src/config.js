// Lantern League — Night Final: pitch geometry, kits, formations and tuning.
// The whole pitch is always on screen, so a move can be shaped, not chased.

export const VIEW = { width: 1280, height: 720 };

export const PITCH = {
  left: 112,
  right: 1168,
  top: 104,
  bottom: 636,
  get width() { return this.right - this.left; },
  get height() { return this.bottom - this.top; },
  get cx() { return (this.left + this.right) / 2; },
  get cy() { return (this.top + this.bottom) / 2; },
};

export const GOAL = {
  mouthHalf: 47,      // half the goal mouth, in pixels
  depth: 30,          // how far the net box reaches behind the line
  postRadius: 4,
};

export const BOX = {
  penaltyDepth: 132,
  penaltyHalf: 150,
  sixDepth: 52,
  sixHalf: 78,
  spotFromGoal: 92,
  arcRadius: 74,
};

export const TEAMS = [
  {
    id: 'ember',
    name: 'EMBER FOXES',
    short: 'EMB',
    shirt: '#ff7a1a',
    shirtDark: '#d65400',
    trim: '#fff3e2',
    shorts: '#23202b',
    socks: '#ff7a1a',
    keeper: '#ffd23f',
    banner: '#ff7a1a',
  },
  {
    id: 'tide',
    name: 'TIDE WHALES',
    short: 'TID',
    shirt: '#2456d6',
    shirtDark: '#173a94',
    trim: '#dceaff',
    shorts: '#eef3ff',
    socks: '#2456d6',
    keeper: '#37e08b',
    banner: '#2456d6',
  },
];

// 8-a-side: keeper, three defenders, two midfielders, two forwards.
// Anchors are fractions of the pitch from the team's own goal (x) and
// across it (y), so the same table serves both halves and both teams.
export const FORMATION = [
  { role: 'GK', shirt: 1, ax: 0.035, ay: 0.50, pace: 0.82 },
  { role: 'DF', shirt: 4, ax: 0.20, ay: 0.20, pace: 0.94 },
  { role: 'DF', shirt: 5, ax: 0.16, ay: 0.50, pace: 0.92 },
  { role: 'DF', shirt: 6, ax: 0.20, ay: 0.80, pace: 0.94 },
  { role: 'MF', shirt: 8, ax: 0.40, ay: 0.32, pace: 1.00 },
  { role: 'MF', shirt: 10, ax: 0.40, ay: 0.68, pace: 1.00 },
  { role: 'FW', shirt: 9, ax: 0.60, ay: 0.38, pace: 1.06 },
  { role: 'FW', shirt: 11, ax: 0.60, ay: 0.62, pace: 1.06 },
];

export const TUNING = {
  playerRadius: 11,
  ballRadius: 7,
  walkSpeed: 168,
  sprintSpeed: 252,
  aiSpeed: 172,
  dribbleSpeed: 148,
  ballFriction: 0.42,        // fraction of speed kept after one second
  ballStopSpeed: 9,
  passSpeed: 430,
  throughSpeed: 470,
  shotSpeedMin: 520,
  shotSpeedMax: 900,
  tackleReach: 30,
  tackleCooldown: 0.85,
  controlRadius: 17,
  keeperReach: 30,
  staminaDrain: 0.16,        // per second of sprinting
  staminaRegen: 0.055,
  matchChoices: [120, 240, 360], // real seconds for a full 90 minutes
};

export const DIFFICULTY = [
  { name: 'Sunday Kickabout', aiPace: 0.86, aiPress: 0.75, aiShoot: 0.7, keeper: 0.8 },
  { name: 'Lantern League', aiPace: 1.0, aiPress: 1.0, aiShoot: 1.0, keeper: 1.0 },
  { name: 'Cup Final Night', aiPace: 1.1, aiPress: 1.22, aiShoot: 1.25, keeper: 1.18 },
];

export function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Deterministic pseudo-random stream, so staged screenshots and the
// headless play-test replay the same match every time.
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function rng() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) % 100000) / 100000;
  };
}
