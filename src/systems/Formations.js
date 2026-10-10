import { W } from '../config.js';
import { TAU, rand, randInt, clamp } from '../core/math.js';

/**
 * Procedural formation generators. Each returns:
 *  { offsets:[{x,y}], targetY, motion:{omega,swayA,swayF,waveA,waveF,waveK} }
 * Offsets are relative to the formation centre; rotation/sway/wave are applied
 * every frame by the world so formations stay cohesive while they move.
 */
const motion = (o = {}) => ({ omega: 0, swayA: 0, swayF: 0, waveA: 0, waveF: 0, waveK: 0, ...o });

const GENERATORS = {
  line(n) {
    n = clamp(n, 4, 8);
    const gap = Math.min(46, (W - 70) / (n - 1));
    const offsets = [];
    for (let i = 0; i < n; i++) offsets.push({ x: (i - (n - 1) / 2) * gap, y: 0 });
    return { offsets, targetY: 120, motion: motion({ swayA: 18, swayF: 0.8 }) };
  },

  v(n) {
    n = clamp(n | 1, 5, 11);
    const mid = (n - 1) / 2;
    const offsets = [];
    for (let i = 0; i < n; i++) offsets.push({ x: (i - mid) * 34, y: -Math.abs(i - mid) * 30 + 40 });
    return { offsets, targetY: 150, motion: motion({ swayA: 22, swayF: 0.6 }) };
  },

  circle(n) {
    n = clamp(n, 8, 18);
    const R = Math.min(122, 52 + n * 4.2);
    const offsets = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      offsets.push({ x: Math.cos(a) * R, y: Math.sin(a) * R });
    }
    return { offsets, targetY: 100 + R + 20, motion: motion({ omega: rand(0.35, 0.55) * (Math.random() < 0.5 ? -1 : 1) }) };
  },

  arc(n) {
    n = clamp(n, 6, 12);
    const R = 120;
    const flip = Math.random() < 0.5 ? 1 : -1; // 1 = opens downward (dome), -1 = bowl
    const offsets = [];
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (0.12 + 0.76 * (i / (n - 1)));
      offsets.push({ x: -Math.cos(a) * R, y: -flip * Math.sin(a) * R * 0.75 });
    }
    return { offsets, targetY: flip === 1 ? 210 : 150, motion: motion({ swayA: 16, swayF: 0.7 }) };
  },

  spiral(n) {
    n = clamp(n, 10, 18);
    const offsets = [{ x: 0, y: 0 }];
    for (let i = 1; i < n; i++) {
      const a = i * 0.62;
      const r = 22 + i * 7.5;
      offsets.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
    return { offsets, targetY: 230, motion: motion({ omega: 0.7 * (Math.random() < 0.5 ? -1 : 1) }) };
  },

  wave(n) {
    n = clamp(n, 6, 10);
    const gap = Math.min(36, (W - 70) / (n - 1));
    const offsets = [];
    for (let i = 0; i < n; i++) offsets.push({ x: (i - (n - 1) / 2) * gap, y: (i % 2) * 26 });
    return { offsets, targetY: 140, motion: motion({ swayA: 30, swayF: 0.5, waveA: 34, waveF: 2.6, waveK: 0.03 }) };
  },

  random(n) {
    n = clamp(n, 5, 12);
    const offsets = [];
    let guard = 0;
    while (offsets.length < n && guard++ < 200) {
      const p = { x: rand(-125, 125), y: rand(-60, 70) };
      if (offsets.every((o) => (o.x - p.x) ** 2 + (o.y - p.y) ** 2 > 46 * 46)) offsets.push(p);
    }
    return { offsets, targetY: 160, motion: motion({ swayA: 26, swayF: 0.4 }) };
  },

  /** Ring of escorts orbiting the boss (the boss itself is spawned separately). */
  boss(n) {
    n = clamp(n, 4, 10);
    const offsets = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      offsets.push({ x: Math.cos(a) * 112, y: Math.sin(a) * 78 });
    }
    return { offsets, targetY: 150, motion: motion({ omega: 0.9 }) };
  },
};

export const FORMATION_KINDS = Object.keys(GENERATORS);

/** Formations unlocked per level (new ones are introduced as levels rise). */
export function availableFormations(level) {
  const list = ['line', 'circle'];
  if (level >= 2) list.push('arc', 'v');
  if (level >= 3) list.push('wave');
  if (level >= 4) list.push('spiral');
  if (level >= 6) list.push('random');
  return list;
}

export function generateFormation(kind, count) {
  return GENERATORS[kind](count ?? randInt(7, 10));
}
