import { W, POWERUPS, WAVES_PER_LEVEL } from '../config.js';
import { clamp, fmt } from '../core/math.js';

const FONT = 'Inter, system-ui, sans-serif';
const CARD_R = 15;

function card(ctx, x, y, w, h) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, CARD_R);
  ctx.fillStyle = 'rgba(12,10,44,0.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(130,160,255,0.38)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function label(ctx, text, x, y, align = 'left') {
  ctx.font = `700 9px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(190,205,255,0.85)';
  ctx.fillText(text, x, y);
}

function value(ctx, text, x, y, align = 'left', size = 19, color = '#fff') {
  ctx.font = `800 ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

export function outlinedText(ctx, text, x, y, size, fill, weight = 800) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, size / 5);
  ctx.strokeStyle = 'rgba(8,6,30,0.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

/** Canvas-drawn HUD. Strings are cached so nothing allocates per frame. */
export class Hud {
  constructor(sprites) {
    this.s = sprites;
    this.cache = { score: -1, scoreStr: '0', coins: -1, coinsStr: '0' };
  }

  draw(ctx, world, time) {
    const c = this.cache;
    const sc = Math.floor(world.score);
    if (sc !== c.score) {
      c.score = sc;
      c.scoreStr = sc.toLocaleString('en-US');
    }
    if (world.coins !== c.coins) {
      c.coins = world.coins;
      c.coinsStr = world.coins.toLocaleString('en-US');
    }

    // --- top row cards
    card(ctx, 8, 8, 110, 42);
    label(ctx, 'SCORE', 18, 22);
    value(ctx, c.scoreStr, 18, 42, 'left', c.scoreStr.length > 8 ? 15 : 19);

    card(ctx, 126, 8, 108, 42);
    const lv = world.levels;
    label(ctx, lv.currentWave ? `LEVEL  -  WAVE ${lv.currentWave}/${WAVES_PER_LEVEL}` : 'LEVEL', W / 2, 22, 'center');
    value(ctx, String(world.level), W / 2, 43, 'center', 21, '#9fd0ff');

    card(ctx, 242, 8, 110, 42);
    label(ctx, 'COINS', 276, 22);
    value(ctx, c.coinsStr, 276, 42, 'left', c.coinsStr.length > 6 ? 15 : 19, '#ffd54a');
    ctx.drawImage(this.s.coin, 246, 15, 26, 26);

    // --- hearts
    const p = world.player;
    for (let i = 0; i < p.maxHp; i++) {
      const spr = i < p.hp ? this.s.heart : this.s.heartEmpty;
      ctx.drawImage(spr, 10 + i * 19, 58, 18, 16);
    }
    if (world.buffs.shield > 0) {
      ctx.strokeStyle = 'rgba(120,170,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(7, 55, p.maxHp * 19 + 5, 22, 8);
      ctx.stroke();
    }

    // --- combo
    if (world.combo >= 2) {
      const k = clamp(world.comboTimer / 2.4, 0, 1);
      const pop = 1 + Math.max(0, 0.25 - (2.4 - world.comboTimer) * 1.2) * (world.comboTimer > 2.2 ? 1 : 0);
      ctx.save();
      ctx.translate(W / 2 + 6, 70);
      ctx.scale(pop, pop);
      outlinedText(ctx, `COMBO x${world.combo}`, 0, 0, 17, '#ffe066');
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(W / 2 - 40, 82, 92, 3);
      ctx.fillStyle = '#ffd24a';
      ctx.fillRect(W / 2 - 40, 82, 92 * k, 3);
      label(ctx, `SCORE x${world.comboMultiplier.toFixed(2)}`, W / 2 + 6, 96, 'center');
    }

    // --- boss bar
    let y = 90;
    const boss = world.boss;
    if (boss) {
      const r = clamp(boss.hp / boss.maxHp, 0, 1);
      const bx = 14;
      const bw = W - 28;
      y = 128;
      ctx.beginPath();
      ctx.roundRect(bx, 104, bw, 16, 8);
      ctx.fillStyle = 'rgba(10,8,30,0.75)';
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(bx + 2, 106, Math.max(0, (bw - 4) * r), 12, 6);
      ctx.fillStyle = r > 0.66 ? '#ff6a3a' : r > 0.33 ? '#ff4a4a' : '#ff2a6a';
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(bx, 104, bw, 16, 8);
      ctx.stroke();
      outlinedText(ctx, `${boss.big ? 'DREADNOUGHT' : 'WARDEN'}  ${fmt(boss.hp)} / ${fmt(boss.maxHp)}`, W / 2, 112.5, 10, '#fff', 800);
    }

    // --- power-up chips
    let px = 10;
    for (const k in world.buffs) {
      const t = world.buffs[k];
      if (t <= 0) continue;
      const max = POWERUPS[k].duration;
      const flicker = t < 2 && Math.floor(time * 6) % 2 === 0;
      ctx.globalAlpha = flicker ? 0.45 : 1;
      ctx.drawImage(this.s.powerup[k], px, y - 4, 28, 28);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(px + 3, y + 25, 22, 3);
      ctx.fillStyle = '#fff';
      ctx.fillRect(px + 3, y + 25, 22 * clamp(t / max, 0, 1), 3);
      ctx.globalAlpha = 1;
      px += 32;
    }

    // --- weapon level (bottom-left, like the reference)
    ctx.font = `800 11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText('Lv:', 10, 624);
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.roundRect(32 + i * 9, 618, 6, 12, 3);
      ctx.fillStyle = i < p.weaponLevel ? '#ffb347' : 'rgba(255,255,255,0.22)';
      ctx.fill();
    }
  }

  banner(ctx, title, sub, k, stage) {
    // k: 0..1 progress; fade in/out
    const a = Math.min(1, k * 5, (1 - k) * 4);
    ctx.globalAlpha = clamp(a, 0, 1);
    const slide = (1 - Math.min(1, k * 6)) * 40;
    outlinedText(ctx, title, W / 2 - slide, 250, title.length > 12 ? 27 : 40, '#ffffff', 900);
    if (sub) outlinedText(ctx, sub, W / 2 + slide, 288, 15, '#9fd0ff', 700);
    if (stage) outlinedText(ctx, 'STAGE: ' + stage.toUpperCase(), W / 2, 318, 13, '#ffd78a', 800);
    ctx.globalAlpha = 1;
  }

  /** Full-screen alert shown before the wave-5 boss. */
  bossWarning(ctx, t, big, wave) {
    const pulse = 0.55 + 0.45 * Math.sin(t * 12);
    ctx.fillStyle = `rgba(255,30,60,${0.1 + 0.14 * pulse})`;
    ctx.fillRect(0, 0, W, 640);
    // pulsing red edges
    const edge = ctx.createLinearGradient(0, 0, W, 0);
    edge.addColorStop(0, `rgba(255,20,50,${0.45 * pulse})`);
    edge.addColorStop(0.18, "rgba(255,20,50,0)");
    edge.addColorStop(0.82, "rgba(255,20,50,0)");
    edge.addColorStop(1, `rgba(255,20,50,${0.45 * pulse})`);
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, W, 640);
    ctx.fillStyle = "rgba(20,0,10,0.78)";
    ctx.fillRect(0, 200, W, 126);
    ctx.fillStyle = `rgba(255,60,80,${0.5 + 0.5 * pulse})`;
    ctx.fillRect(0, 200, W, 4);
    ctx.fillRect(0, 322, W, 4);
    outlinedText(ctx, "⚠ WARNING ⚠", W / 2, 236, 38, `rgba(255,${(90 + 100 * pulse) | 0},100,1)`, 900);
    outlinedText(ctx, big ? "MASSIVE BOSS APPROACHING" : "BOSS APPROACHING", W / 2, 274, 15, "#ffd0d6", 800);
    outlinedText(ctx, `FINAL WAVE ${wave}/${wave}  -  GET READY`, W / 2, 300, 12, "#ffb3bd", 700);
  }
}
