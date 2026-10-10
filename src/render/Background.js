import { W, H } from '../config.js';
import { rand, TAU } from '../core/math.js';
import { THEMES, buildTheme } from './Themes.js';

/** Parallax space backdrop: gradient, scrolling nebula, 3 star layers, drifting rocks. */
export class Background {
  constructor(sprites) {
    this.sprites = sprites;
    this.cache = new Map();
    this.cur = this.getTheme(0);
    this.prev = null;
    this.fade = 1;
    this.themeIndex = 0;
    this.offset = 0;
    this.layers = [
      { speed: 16, size: 1, alpha: 0.55, stars: this.makeStars(46) },
      { speed: 38, size: 1.4, alpha: 0.8, stars: this.makeStars(26) },
      { speed: 78, size: 2, alpha: 1, stars: this.makeStars(10) },
    ];
    this.rocks = Array.from({ length: 6 }, (_, i) => ({
      x: rand(0, W),
      y: rand(0, H),
      vy: rand(34, 80),
      rot: rand(0, TAU),
      vr: rand(-0.8, 0.8),
      s: rand(0.45, 1),
      sprite: i % 3,
    }));
    this.t = 0;
  }

  getTheme(i) {
    let t = this.cache.get(i);
    if (!t) {
      t = buildTheme(THEMES[i]);
      this.cache.set(i, t);
    }
    return t;
  }

  /** Switch stage scenery (cross-fades unless instant). */
  setTheme(i, instant = false) {
    if (i === this.themeIndex) return;
    const old = this.themeIndex;
    this.themeIndex = i;
    this.prev = instant ? null : this.cur;
    this.cur = this.getTheme(i);
    this.fade = instant ? 1 : 0;
    // keep memory bounded: only the current and previous theme stay cached
    for (const k of [...this.cache.keys()]) if (k !== i && k !== old) this.cache.delete(k);
  }

  get name() {
    return this.cur.name;
  }

  makeStars(n) {
    return Array.from({ length: n }, () => ({ x: rand(0, W), y: rand(0, H), tw: rand(0, TAU) }));
  }

  update(dt) {
    this.t += dt;
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / 0.9);
      if (this.fade >= 1) this.prev = null;
    }
    this.offset = (this.offset + 12 * dt) % H;
    for (const l of this.layers) {
      for (const s of l.stars) {
        s.y += l.speed * dt;
        if (s.y > H) {
          s.y -= H;
          s.x = rand(0, W);
        }
      }
    }
    for (const r of this.rocks) {
      r.y += r.vy * dt;
      r.rot += r.vr * dt;
      if (r.y > H + 30) {
        r.y = -30;
        r.x = rand(0, W);
      }
    }
  }

  draw(ctx) {
    const layers = this.prev ? [[this.prev, 1], [this.cur, this.fade]] : [[this.cur, 1]];
    for (const [t, a] of layers) {
      ctx.globalAlpha = a;
      ctx.drawImage(t.base, 0, 0, W, H);
      ctx.drawImage(t.nebula, 0, this.offset, W, H);
      ctx.drawImage(t.nebula, 0, this.offset - H, W, H);
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = this.cur.tint;
    for (const l of this.layers) {
      for (const s of l.stars) {
        ctx.globalAlpha = l.alpha * (0.6 + 0.4 * Math.sin(this.t * 2 + s.tw));
        ctx.fillRect(s.x, s.y, l.size, l.size * (1 + l.speed / 90));
      }
    }
    ctx.globalAlpha = 1;
    // a few soft bright stars
    const glow = this.sprites.glow.cyan;
    ctx.globalCompositeOperation = 'lighter';
    for (const s of this.layers[2].stars) {
      ctx.globalAlpha = 0.35;
      ctx.drawImage(glow, s.x - 8, s.y - 8, 16, 16);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    for (const r of this.rocks) {
      const spr = this.sprites.rocks[r.sprite];
      const w = spr.logicalW * r.s;
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(r.rot);
      ctx.globalAlpha = 0.75;
      ctx.drawImage(spr, -w / 2, -w / 2, w, w);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}
