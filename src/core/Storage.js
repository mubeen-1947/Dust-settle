import { STORAGE_KEY } from '../config.js';
import { clamp } from './math.js';

const DEFAULTS = {
  highScore: 0,
  bestLevel: 1,
  totalCoins: 0,
  settings: { music: true, sfx: true, shake: true },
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
      const s = p.settings || {};
      this.data.settings.music = bool(s.music, true);
      this.data.settings.sfx = bool(s.sfx, true);
      this.data.settings.shake = bool(s.shake, true);
    } catch {
      /* corrupt or unavailable storage: fall back to defaults */
    }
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
