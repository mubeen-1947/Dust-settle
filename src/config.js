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
  minY: 300, // how far forward the ship may fly
  maxY: H - 50, // how far back
  rx: 15,
  ry: 20,
  maxHp: 6,
  startHp: 3,
  invuln: 1.5,
  followRate: 16, // pointer smoothing (higher = snappier)
  keySpeed: 360,
  keySpeedY: 290,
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

// ---------------------------------------------------------------- planes
export const MAX_UPGRADE = 10;

/** Upgradable stats. `per` = bonus per level (hull is special: +1 HP every 4 levels). */
export const UPGRADES = {
  damage: { label: 'Damage', per: 0.08, desc: '+8% damage per level' },
  fireRate: { label: 'Fire Rate', per: 0.05, desc: '+5% fire rate per level' },
  hull: { label: 'Hull', per: 0.25, desc: '+1 starting HP every 4 levels' },
  magnet: { label: 'Magnet', per: 0.1, desc: '+10% coin pickup range per level' },
};
export const UPGRADE_KEYS = Object.keys(UPGRADES);

/**
 * Plane roster. Index 0 is free; the rest are bought with banked coins.
 * mods: damage/fireRate/speed/magnet/coinMult are multipliers; hp/streams/pierce add;
 * crit = chance of double damage; shield = seconds of shield at the start of each level.
 */
export const PLANES = [
  { id: 'falcon', name: 'Falcon', cost: 0, accent: '#3aa8ff', trait: 'Balanced all-rounder.', mods: {} },
  { id: 'viper', name: 'Viper', cost: 300, accent: '#4dff88', trait: 'Rapid fire and a nimble hull.', mods: { fireRate: 1.2, speed: 1.15 } },
  { id: 'titan', name: 'Titan', cost: 700, accent: '#ffa24a', trait: 'Armored: +1 HP, heavier shots.', mods: { hp: 1, damage: 1.1 } },
  { id: 'phantom', name: 'Phantom', cost: 1300, accent: '#b66bff', trait: 'Bullets pierce one extra enemy.', mods: { pierce: 1, damage: 1.05 } },
  { id: 'nova', name: 'Nova', cost: 2200, accent: '#ff6bd6', trait: 'Fires one extra stream of bullets.', mods: { streams: 1 } },
  { id: 'aegis', name: 'Aegis', cost: 3500, accent: '#3affe0', trait: 'Starts every level with a shield.', mods: { shield: 5, hp: 1 } },
  { id: 'magnus', name: 'Magnus', cost: 5200, accent: '#ffd54a', trait: 'Huge coin magnet, +25% coins.', mods: { magnet: 2, coinMult: 1.25 } },
  { id: 'striker', name: 'Striker', cost: 7500, accent: '#ff4a5a', trait: 'Brutal damage (+40%).', mods: { damage: 1.4, fireRate: 0.95 } },
  { id: 'comet', name: 'Comet', cost: 10500, accent: '#8ae8ff', trait: '20% chance to deal double damage.', mods: { crit: 0.2, fireRate: 1.1 } },
  { id: 'eclipse', name: 'Eclipse', cost: 14500, accent: '#ff7a2a', trait: 'Fast, strong and +1 HP.', mods: { fireRate: 1.15, damage: 1.2, hp: 1 } },
  { id: 'omega', name: 'Omega', cost: 20000, accent: '#ffffff', trait: 'The ultimate fighter: best at everything.', mods: { streams: 1, pierce: 1, damage: 1.35, hp: 1, fireRate: 1.15, magnet: 1.3 } },
];
export const PLANE_IDS = PLANES.map((p) => p.id);
