import { STORAGE_KEY, PLANE_IDS, UPGRADE_KEYS, MAX_UPGRADE } from '../config.js';
import { clamp } from './math.js';

/** Phones default to the lighter graphics path (no bloom, lower resolution). */
function isTouchDevice() {
  try {
    return window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

const DEFAULTS = {
  highScore: 0,
  bestLevel: 1,
  totalCoins: 0,
  settings: { music: true, sfx: true, shake: true, hq: !isTouchDevice() },
  planes: { owned: ['falcon'], selected: 'falcon', upgrades: {} },
};

const num = (v, max) => (Number.isFinite(v) ? Math.floor(clamp(v, 0, max)) : 0);
const bool = (v, d) => (typeof v === 'boolean' ? v : d);

/** Persists only non-sensitive progress; every value is validated on load. */
export class Storage {
  constructor() {
    this.data = structuredClone(DEFAULTS);
    this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const p = JSON.parse(raw);
      if (!p || typeof p !== 'object') return;
      this.data.highScore = num(p.highScore, 1e9);
      this.data.bestLevel = Math.max(1, num(p.bestLevel, 99999));
      this.data.totalCoins = num(p.totalCoins, 1e9);
      this.loadPlanes(p.planes);
      const s = p.settings || {};
      this.data.settings.music = bool(s.music, true);
      this.data.settings.sfx = bool(s.sfx, true);
      this.data.settings.shake = bool(s.shake, true);
      this.data.settings.hq = bool(s.hq, DEFAULTS.settings.hq);
    } catch {
      /* corrupt or unavailable storage: fall back to defaults */
    }
  }

  /** Whitelist plane ids and clamp upgrade levels so tampered saves cannot break the game. */
  loadPlanes(p) {
    const out = { owned: ['falcon'], selected: 'falcon', upgrades: {} };
    if (p && typeof p === 'object') {
      if (Array.isArray(p.owned)) for (const id of p.owned) if (PLANE_IDS.includes(id) && !out.owned.includes(id)) out.owned.push(id);
      if (typeof p.selected === 'string' && out.owned.includes(p.selected)) out.selected = p.selected;
      const up = p.upgrades && typeof p.upgrades === 'object' ? p.upgrades : {};
      for (const id of out.owned) {
        const u = up[id];
        if (!u || typeof u !== 'object') continue;
        out.upgrades[id] = {};
        for (const k of UPGRADE_KEYS) out.upgrades[id][k] = Math.floor(clamp(Number(u[k]) || 0, 0, MAX_UPGRADE));
      }
    }
    this.data.planes = out;
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      /* quota / private mode: ignore */
    }
  }

  reset() {
    this.data = structuredClone(DEFAULTS);
    this.save();
  }

  get settings() {
    return this.data.settings;
  }
}
