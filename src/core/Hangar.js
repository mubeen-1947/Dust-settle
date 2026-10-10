import { PLANES, UPGRADES, UPGRADE_KEYS, MAX_UPGRADE, PLAYER } from '../config.js';

/**
 * Pure helpers over the saved `planes` data:
 *   { owned: [ids], selected: id, upgrades: { id: { damage, fireRate, hull, magnet } } }
 */
export const planeIndex = (id) => Math.max(0, PLANES.findIndex((p) => p.id === id));
export const isOwned = (data, id) => data.planes.owned.includes(id);
export const upgradeLevel = (data, id, key) => (data.planes.upgrades[id] && data.planes.upgrades[id][key]) || 0;

/** Coins needed to raise `key` from its current level (null when maxed). */
export function upgradeCost(data, id, key) {
  const lvl = upgradeLevel(data, id, key);
  if (lvl >= MAX_UPGRADE) return null;
  return Math.round((60 + 40 * lvl) * (1 + planeIndex(id) * 0.35));
}

export function buyPlane(data, id) {
  const plane = PLANES[planeIndex(id)];
  if (isOwned(data, id) || data.totalCoins < plane.cost) return false;
  data.totalCoins -= plane.cost;
  data.planes.owned.push(id);
  return true;
}

export function selectPlane(data, id) {
  if (!isOwned(data, id)) return false;
  data.planes.selected = id;
  return true;
}

export function buyUpgrade(data, id, key) {
  if (!isOwned(data, id) || !(key in UPGRADES)) return false;
  const cost = upgradeCost(data, id, key);
  if (cost === null || data.totalCoins < cost) return false;
  data.totalCoins -= cost;
  const up = (data.planes.upgrades[id] ||= {});
  up[key] = upgradeLevel(data, id, key) + 1;
  return true;
}

/** Final gameplay numbers for a plane = its traits combined with purchased upgrades. */
export function planeStats(data, id) {
  const m = PLANES[planeIndex(id)].mods;
  const lv = (k) => upgradeLevel(data, id, k);
  return {
    damage: (m.damage ?? 1) * (1 + UPGRADES.damage.per * lv('damage')),
    fireRate: (m.fireRate ?? 1) * (1 + UPGRADES.fireRate.per * lv('fireRate')),
    startHp: Math.min(PLAYER.maxHp, PLAYER.startHp + (m.hp ?? 0) + Math.floor(lv('hull') / 4)),
    magnet: (m.magnet ?? 1) * (1 + UPGRADES.magnet.per * lv('magnet')),
    speed: m.speed ?? 1,
    coinMult: m.coinMult ?? 1,
    streams: m.streams ?? 0,
    pierce: m.pierce ?? 0,
    crit: m.crit ?? 0,
    shield: m.shield ?? 0,
  };
}

export { UPGRADE_KEYS };
