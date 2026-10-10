import { W, H, WAVES_PER_LEVEL } from '../config.js';
import { clamp, fmt } from '../core/math.js';
import { buildSprites } from './Sprites.js';
import { Background } from './Background.js';
import { Hud, outlinedText } from './Hud.js';
import { P_GLOW, P_RING } from '../entities/Particle.js';

const MAX_DPR = 2;

/** Owns the canvas: sizing, camera shake and every draw call. */
export class Renderer {
  constructor(canvas, stage) {
    this.canvas = canvas;
    this.stage = stage;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.sprites = buildSprites();
    this.bg = new Background(this.sprites);
    this.hud = new Hud(this.sprites);
    this.scale = 1;
    this.time = 0;
    this.resize();
  }

  /** Fit the 9:16 playfield into the window and size the backing store for DPR. */
  resize() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const scale = Math.min(vw / W, vh / H);
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    this.scale = scale;
    const cssW = Math.floor(W * scale);
    const cssH = Math.floor(H * scale);
    this.stage.style.width = cssW + 'px';
    this.stage.style.height = cssH + 'px';
    this.stage.style.setProperty('--u', scale + 'px');
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.ratio = this.canvas.width / W;
  }

  update(dt) {
    this.time += dt;
    this.bg.update(dt);
  }

  /**
   * @param view { world, mode: 'menu'|'play', banner, warning }
   */
  render(view) {
    const ctx = this.ctx;
    const world = view.world;
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.imageSmoothingQuality = 'high';

    this.bg.draw(ctx);

    ctx.save();
    const sh = world.fx.shake;
    if (sh > 0.1) ctx.translate((Math.random() - 0.5) * sh * 2, (Math.random() - 0.5) * sh * 2);

    if (view.mode !== 'menu') {
      this.drawPickups(ctx, world);
      this.drawEnemies(ctx, world);
      this.drawEnemyBullets(ctx, world);
    }
    this.drawPlayer(ctx, world, view.mode === 'menu');
    if (view.mode !== 'menu') this.drawPlayerBullets(ctx, world);
    this.drawParticles(ctx, world.fx);
    this.drawTexts(ctx, world.fx);
    ctx.restore();

    if (world.fx.flashAlpha > 0.01) {
      ctx.globalAlpha = world.fx.flashAlpha;
      ctx.fillStyle = world.fx.flashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }

    if (view.mode === 'play') {
      this.hud.draw(ctx, world, this.time);
      if (view.banner) this.hud.banner(ctx, view.banner.title, view.banner.sub, view.banner.k, view.banner.stage);
      if (view.warning) this.hud.bossWarning(ctx, this.time, world.levels.bigBoss, WAVES_PER_LEVEL);
    }
  }

  drawPlayer(ctx, world, menu) {
    const p = world.player;
    if (!p.alive) return;
    const S = this.sprites;
    const t = menu ? this.time : p.t || this.time;
    const bob = Math.sin(t * 3.2) * 2;
    const x = p.x;
    const y = p.y + bob;
    const blink = !menu && p.invuln > 0 && world.buffs.shield <= 0 && Math.floor(p.invuln * 14) % 2 === 0;

    // engine flame (additive)
    ctx.globalCompositeOperation = 'lighter';
    const fl = 0.8 + 0.2 * Math.sin(this.time * 55) + Math.random() * 0.15;
    ctx.globalAlpha = 0.95;
    ctx.drawImage(S.glow[p.glow || 'p0'], x - 14, y + 18, 28, 46 * fl);
    ctx.drawImage(S.glow.white, x - 6, y + 22, 12, 22 * fl);
    if (p.muzzle > 0) {
      ctx.globalAlpha = p.muzzle * 0.9;
      ctx.drawImage(S.glow[p.glow || 'p0'], x - 14, y - 40, 28, 28);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(clamp(p.vx / 1400, -0.22, 0.22));
    if (blink) ctx.globalAlpha = 0.35;
    const spr = S.planes[world.planeIndex];
    ctx.drawImage(spr, -spr.logicalW / 2, -spr.logicalH / 2 - 2, spr.logicalW, spr.logicalH);
    ctx.restore();

    if (world.buffs.shield > 0) {
      const low = world.buffs.shield < 2 && Math.floor(this.time * 8) % 2 === 0;
      ctx.globalAlpha = low ? 0.25 : 0.8;
      const gr = ctx.createRadialGradient(x, y, 14, x, y, 36);
      gr.addColorStop(0, 'rgba(90,140,255,0)');
      gr.addColorStop(0.8, 'rgba(90,160,255,0.35)');
      gr.addColorStop(1, 'rgba(160,220,255,0.9)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(x, y, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  drawEnemies(ctx, world) {
    const S = this.sprites;
    for (const e of world.enemies.active) {
      const spr = S.enemy[e.type];
      const w = spr.logicalW;
      const h = spr.logicalH;
      const wob = e.type === 'dart' ? 0 : Math.sin(e.t * 2 + e.seed) * 0.06;
      ctx.save();
      ctx.translate(e.x, e.y);
      if (wob) ctx.rotate(wob);
      if (e.type === 'dart' && e.mode === 'dive') ctx.rotate(Math.atan2(e.vy, e.vx) - Math.PI / 2);
      ctx.drawImage(spr, -w / 2, -h / 2, w, h);
      if (e.flash > 0.02) {
        ctx.globalAlpha = Math.min(0.85, e.flash);
        ctx.drawImage(S.enemyFlash[e.type], -w / 2, -h / 2, w, h);
        ctx.globalAlpha = 1;
      }
      ctx.restore();

      if (e.isBoss) {
        const k = 0.8 + 0.2 * Math.sin(this.time * 6);
        const col = e.phase === 3 ? S.glow.red : e.phase === 2 ? S.glow.orange : S.glow.green;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = k * 0.55;
        ctx.drawImage(col, e.x - 30, e.y - 24, 60, 60);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      } else {
        const hp = fmt(e.hp);
        const base = e.type === 'heavy' ? 19 : 15;
        const size = hp.length >= 5 ? base - 6 : hp.length === 4 ? base - 4 : hp.length === 3 ? base - 2 : base;
        outlinedText(ctx, hp, e.x, e.y + (e.type === 'dart' ? -2 : e.type === 'heavy' ? -4 : -2), size, '#ffffff', 800);
      }
    }
  }

  drawPlayerBullets(ctx, world) {
    const S = this.sprites;
    ctx.globalCompositeOperation = 'lighter';
    for (const b of world.bullets.active) {
      const spr = (b.kind ? S.bulletsHot : S.bullets)[world.planeIndex];
      ctx.drawImage(spr, b.x - 13, b.y - 10, 26, 40);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  drawEnemyBullets(ctx, world) {
    const S = this.sprites;
    ctx.globalCompositeOperation = 'lighter';
    for (const b of world.enemyBullets.active) {
      const spr = b.kind ? S.enemyOrbBig : S.enemyOrb;
      const w = spr.logicalW;
      ctx.drawImage(spr, b.x - w / 2, b.y - w / 2, w, w);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  drawPickups(ctx, world) {
    const S = this.sprites;
    for (const c of world.pickups.active) {
      if (c.kind === 'coin') {
        const sx = Math.max(0.14, Math.abs(Math.cos(c.t * 6 + c.seed)));
        const w = 28 * sx;
        ctx.drawImage(S.coin, c.x - w / 2, c.y - 14, w, 28);
      } else {
        const s = 1 + Math.sin(c.t * 5) * 0.08;
        const spr = S.powerup[c.kind];
        const sz = 38 * s;
        ctx.drawImage(spr, c.x - sz / 2, c.y - sz / 2 + Math.sin(c.t * 3) * 2, sz, sz);
      }
    }
  }

  drawParticles(ctx, fx) {
    const S = this.sprites;
    const list = fx.particles.active;
    ctx.globalCompositeOperation = 'lighter';
    for (const p of list) {
      const a = clamp(p.life / p.max, 0, 1);
      if (p.kind === P_GLOW) {
        const s = p.size * (0.4 + 0.6 * a) * 2;
        ctx.globalAlpha = a;
        ctx.drawImage(S.glow[p.color], p.x - s / 2, p.y - s / 2, s, s);
      } else if (p.kind === P_RING) {
        ctx.globalAlpha = a;
        ctx.strokeStyle = p.color === 'blue' ? '#8fb8ff' : p.color === 'orange' ? '#ffb070' : '#ffffff';
        ctx.lineWidth = 3 * a + 0.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#6b6f80';
    for (const p of list) {
      if (p.kind !== 2) continue;
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawTexts(ctx, fx) {
    for (const t of fx.texts.active) {
      ctx.globalAlpha = clamp(t.life / t.max * 1.5, 0, 1);
      outlinedText(ctx, t.text, t.x, t.y, t.size, t.color, 800);
    }
    ctx.globalAlpha = 1;
  }
}
