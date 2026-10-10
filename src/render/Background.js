import { W, H } from '../config.js';
import { rand, TAU } from '../core/math.js';

function buildBase() {
  const c = document.createElement('canvas');
  c.width = W * 2;
  c.height = H * 2;
  const g = c.getContext('2d');
  g.scale(2, 2);
  const lg = g.createLinearGradient(0, 0, 0, H);
  lg.addColorStop(0, '#0a0720');
  lg.addColorStop(0.4, '#1a0e46');
  lg.addColorStop(0.75, '#14246b');
  lg.addColorStop(1, '#0b1a52');
  g.fillStyle = lg;
  g.fillRect(0, 0, W, H);
  return c;
}

function buildNebula() {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const blobs = [
    [70, 110, 190, 'rgba(150,70,255,0.30)'],
    [300, 250, 210, 'rgba(60,120,255,0.26)'],
    [120, 420, 200, 'rgba(210,70,200,0.20)'],
    [290, 560, 190, 'rgba(60,200,255,0.20)'],
    [180, 330, 150, 'rgba(120,80,255,0.18)'],
  ];
  for (const [x, y, r, col] of blobs) {
    for (const dy of [-H, 0, H]) {
      const gr = g.createRadialGradient(x, y + dy, 0, x, y + dy, r);
      gr.addColorStop(0, col);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    }
  }
  return c;
}

/** Parallax space backdrop: gradient, scrolling nebula, 3 star layers, drifting rocks. */
export class Background {
  constructor(sprites) {
    this.sprites = sprites;
    this.base = buildBase();
    this.nebula = buildNebula();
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

  makeStars(n) {
    return Array.from({ length: n }, () => ({ x: rand(0, W), y: rand(0, H), tw: rand(0, TAU) }));
  }

  update(dt) {
    this.t += dt;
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
    ctx.drawImage(this.base, 0, 0, W, H);
    ctx.drawImage(this.nebula, 0, this.offset, W, H);
    ctx.drawImage(this.nebula, 0, this.offset - H, W, H);

    ctx.fillStyle = '#fff';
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
