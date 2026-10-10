// Central tuning values. Logical resolution is portrait 9:16.
export const W = 360;
export const H = 640;

export const MAX_LEVEL = 10000;

/** Difficulty ramps linearly to level 40, then grows with sqrt so 10,000 levels stay playable. */
export const hpScaleFor = (L) => (L <= 40 ? 1 + 0.25 * (L - 1) : 10.75 * Math.sqrt(L / 40));
/** Level used for speed-type scaling (bullet speed, fire rate) - capped to keep things dodgeable. */
export const tierOf = (L) => Math.min(L, 40);
export const BOSS_EVERY = 5; // every Nth level has the big boss
export const WAVES_PER_LEVEL = 5; // waves 1-4 formations, wave 5 boss

export const PLAYER = {
  y: H - 108,
  rx: 15,
  ry: 20,
  maxHp: 5,
  startHp: 3,
  invuln: 1.5,
  followRate: 16, // pointer smoothing (higher = snappier)
  keySpeed: 360,
  baseFireRate: 8,
  bulletSpeed: 640,
};

export const ENEMY_TYPES = {
  drone: { hp: 6, size: 42, rx: 18, ry: 18, score: 100, coinChance: 0.35, coins: 1, shoots: true, powerChance: 0.05 },
  dart: { hp: 3, size: 38, rx: 14, ry: 16, score: 80, coinChance: 0.3, coins: 1, shoots: false, powerChance: 0.04, dives: true },
  heavy: { hp: 18, size: 70, rx: 30, ry: 26, score: 300, coinChance: 1, coins: 3, shoots: true, powerChance: 0.22 },
};

export const POWERUPS = {
  rapid: { label: 'RAPID FIRE', duration: 10, color: 'orange' },
  double: { label: 'DOUBLE SHOT', duration: 10, color: 'cyan' },
  shield: { label: 'SHIELD', duration: 8, color: 'blue' },
  health: { label: '+1 HEALTH', duration: 0, color: 'green' },
  coinx: { label: 'COINS x2', duration: 15, color: 'gold' },
  damage: { label: 'DAMAGE UP', duration: 10, color: 'red' },
};
export const POWERUP_KEYS = Object.keys(POWERUPS);

export const STORAGE_KEY = 'nova-rift:v1';
