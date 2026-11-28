import { W, H, PLAYER, ENEMY_TYPES, POWERUPS, POWERUP_KEYS, BOSS_EVERY, hpScaleFor, tierOf } from '../config.js';
import { Pool } from '../core/Pool.js';
import { clamp, rand, pick, damp } from '../core/math.js';
import { Player } from '../entities/Player.js';
import { Enemy } from '../entities/Enemy.js';
import { Projectile } from '../entities/Projectile.js';
import { Pickup } from '../entities/Pickup.js';
import { P_RING } from '../entities/Particle.js';
import { Grid, hitsEllipse, overlapEllipses } from './Collision.js';
import { generateFormation } from './Formations.js';
import { LevelManager } from './LevelManager.js';
import { updateBoss, createBoss } from './BossAI.js';

const DEFAULT_STATS = { damage: 1, fireRate: 1, startHp: PLAYER.startHp, magnet: 1, speed: 1, coinMult: 1, streams: 0, pierce: 0, crit: 0, shield: 0 };

const newBuffs = () => ({ rapid: 0, double: 0, shield: 0, coinx: 0, damage: 0 });

/** All simulation state + rules. No drawing and no DOM access in here. */
export class World {
  constructor(fx, audio) {
    this.fx = fx;
    this.audio = audio;
    this.player = new Player();
    this.bullets = new Pool(() => new Projectile(), 260);
    this.enemyBullets = new Pool(() => new Projectile(), 160);
    this.enemies = new Pool(() => new Enemy(), 90);
    this.pickups = new Pool(() => new Pickup(), 140);
    this.grid = new Grid(48);
    this.formations = [];
    this.levels = new LevelManager(this);
    this.stats = DEFAULT_STATS;
    this.planeIndex = 0;
    this.events = { levelComplete() {}, gameOver() {}, bossWarning() {}, wave() {} };
    this.startRun();
  }

  // ---------- run / level lifecycle ----------
  /** Apply the chosen plane (traits + purchased upgrades). Call before startRun(). */
  setLoadout(planeIndex, stats) {
    this.planeIndex = planeIndex;
    this.stats = { ...DEFAULT_STATS, ...stats };
  }

  startRun() {
    this.fx.clear();
    this.bullets.clear();
    this.enemyBullets.clear();
    this.enemies.clear();
    this.pickups.clear();
    this.formations.length = 0;
    this.player.reset();
    this.player.hp = this.stats.startHp;
    this.player.glow = 'p' + this.planeIndex;
    this.coinFrac = 0;
    this.score = 0;
    this.coins = 0;
    this.kills = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.coinChain = 0;
    this.coinChainTimer = 0;
    this.buffs = newBuffs();
    this.boss = null;
    this.level = 1;
    this.time = 0;
    this.levelDone = false;
    this.completeTimer = 0;
    this.deathTimer = 0;
    this.bossDeathTimer = 0;
    this.levelKills = 0;
    this.levelCoins = 0;
    this.over = false;
  }

  startLevel(level) {
    this.level = level;
    this.player.weaponLevel = Math.min(5, 1 + Math.floor((level - 1) / 2));
    this.player.invuln = Math.max(this.player.invuln, 1.5);
    this.bullets.clear();
    this.enemyBullets.clear();
    this.enemies.clear();
    this.formations.length = 0;
    this.boss = null;
    this.completeTimer = 0;
    this.levelDone = false;
    this.bossDeathTimer = 0;
    this.levelKills = 0;
    this.levelCoins = 0;
    if (this.stats.shield > 0) this.buffs.shield = Math.max(this.buffs.shield, this.stats.shield);
    this.levels.start(level);
  }

  get hpScale() {
    return hpScaleFor(this.level);
  }

  get speedScale() {
    return Math.min(2, 1 + 0.04 * (this.level - 1));
  }

  get enemyCount() {
    let n = 0;
    for (const e of this.enemies.active) if (e.active && !e.isBoss) n++;
    return n;
  }

  get comboMultiplier() {
    return 1 + Math.min(this.combo, 40) * 0.05;
  }

  // ---------- spawning ----------
  typeFor() {
    const L = this.level;
    const wDart = L >= 2 ? 0.55 : 0;
    const wHeavy = L >= 4 ? Math.min(0.35, 0.1 + 0.015 * L) : 0;
    let r = Math.random() * (1 + wDart + wHeavy);
    if ((r -= 1) < 0) return 'drone';
    if ((r -= wDart) < 0) return 'dart';
    return 'heavy';
  }

  spawnEnemy(type) {
    const e = this.enemies.get();
    if (!e) return null;
    e.reset();
    const def = ENEMY_TYPES[type];
    e.type = type;
    e.def = def;
    e.rx = def.rx;
    e.ry = def.ry;
    e.maxHp = e.hp = Math.max(1, Math.round(def.hp * this.hpScale * rand(0.92, 1.08)));
    e.fireTimer = rand(2, 5) / (1 + tierOf(this.level) * 0.05);
    e.diveTimer = def.dives && this.level >= 2 ? rand(5, 11) : 1e9;
    return e;
  }

  /** Spawns a formation of enemies entering from the top of the screen. */
  spawnFormation(kind, count, opts = {}) {
    const gen = generateFormation(kind, count);
    const spread = Math.max(40, ...gen.offsets.map((o) => Math.hypot(o.x, o.y)));
    const f = {
      kind,
      cx: W / 2,
      cy: -spread - 30,
      targetY: opts.targetY ?? gen.targetY,
      ang: 0,
      t: 0,
      alive: 0,
      drift: Math.min(22, 5 + tierOf(this.level) * 1.1),
      ...gen.motion,
    };
    f.omega *= this.speedScale;
    for (const o of gen.offsets) {
      const e = this.spawnEnemy(opts.types ? pick(opts.types) : this.typeFor());
      if (!e) continue;
      e.formation = f;
      e.ox = o.x;
      e.oy = o.y;
      f.alive++;
      this.placeInFormation(e, f);
    }
    if (f.alive) this.formations.push(f);
    return f;
  }

  spawnBoss() {
    this.boss = createBoss(this);
    return this.boss;
  }

  placeInFormation(e, f) {
    const c = Math.cos(f.ang);
    const s = Math.sin(f.ang);
    const cx = f.cx + Math.sin(f.t * f.swayF) * f.swayA;
    e.x = cx + e.ox * c - e.oy * s;
    e.y = f.cy + e.ox * s + e.oy * c + Math.sin(f.t * f.waveF + e.ox * f.waveK * 10) * f.waveA;
  }

  spawnEnemyBullet(x, y, angle, speed, kind = 0) {
    const b = this.enemyBullets.get();
    if (!b) return;
    b.x = x;
    b.y = y;
    b.vx = Math.cos(angle) * speed;
    b.vy = Math.sin(angle) * speed;
    b.r = kind ? 7 : 5;
    b.kind = kind;
    b.friendly = false;
    b.dmg = 1;
  }

  aimAngle(x, y) {
    return Math.atan2(this.player.y - y, this.player.x - x);
  }

  // ---------- main update ----------
  update(dt, input) {
    this.time += dt;
    if (this.player.alive) this.updatePlayer(dt, input);
    this.levels.update(dt);
    this.updateFormations(dt);
    this.updateEnemies(dt);
    this.updateBullets(dt);
    this.collide();
    this.updatePickups(dt);
    this.updateTimers(dt);
    this.fx.update(dt);
    this.bullets.sweep();
    this.enemyBullets.sweep();
    this.enemies.sweep();
    this.pickups.sweep();
    this.checkProgress(dt);
  }

  /** Cheap update used while a menu overlay is shown. */
  updateIdle(dt) {
    this.fx.update(dt);
  }

  updatePlayer(dt, input) {
    const p = this.player;
    const px = p.x;
    const py = p.y;
    const sp = this.stats.speed;
    if (input.axisX !== 0 || input.axisY !== 0) {
      p.x += input.axisX * PLAYER.keySpeed * sp * dt;
      p.y += input.axisY * PLAYER.keySpeedY * sp * dt;
    } else if (input.targetX !== null) {
      const k = damp(PLAYER.followRate * sp, dt);
      p.x += (input.targetX - p.x) * k;
      p.y += (input.targetY - p.y) * k;
    }
    p.x = clamp(p.x, 24, W - 24);
    p.y = clamp(p.y, PLAYER.minY, PLAYER.maxY);
    p.vx = (p.x - px) / Math.max(dt, 1e-4);
    p.vy = (p.y - py) / Math.max(dt, 1e-4);
    p.t += dt;
    p.invuln = Math.max(0, p.invuln - dt);
    p.muzzle = Math.max(0, p.muzzle - dt * 8);

    p.engineTimer -= dt;
    if (p.engineTimer <= 0) {
      p.engineTimer = 0.022;
      p.engineTick = (p.engineTick || 0) + 1;
      const fire = p.engineTick % 3 === 0 ? p.glow : p.engineTick % 3 === 1 ? 'orange' : 'yellow';
      this.fx.engine(p.x - 5, p.y + 40, p.vx, fire);
      this.fx.engine(p.x + 5, p.y + 40, p.vx, fire === 'orange' ? 'yellow' : 'orange');
    }

    const rate = PLAYER.baseFireRate * this.stats.fireRate * (this.buffs.rapid > 0 ? 1.7 : 1);
    // Fire only while the trigger (Space / touch) is held; the cooldown keeps running when released.
    if (input.firing) {
      p.fireTimer -= dt;
      while (p.fireTimer <= 0) {
        p.fireTimer += 1 / rate;
        this.firePlayer();
      }
    } else p.fireTimer = Math.max(0, p.fireTimer - dt);
    p.firing = input.firing;
  }

  firePlayer() {
    const p = this.player;
    const lv = p.weaponLevel;
    const st = this.stats;
    let streams = [1, 2, 2, 3, 3][lv - 1] + st.streams;
    if (this.buffs.double > 0) streams = Math.min(6, streams + 2);
    const boosted = this.buffs.damage > 0;
    const base = (2 + lv) * (1 + (this.hpScale - 1) * 0.35) * st.damage * (boosted ? 1.7 : 1);
    const mid = (streams - 1) / 2;
    for (let i = 0; i < streams; i++) {
      const b = this.bullets.get();
      if (!b) break;
      const o = i - mid;
      b.x = p.x + o * 11;
      b.y = p.y - 24;
      b.vx = streams > 2 ? o * 22 : 0;
      b.vy = -PLAYER.bulletSpeed;
      b.dmg = Math.ceil(st.crit > 0 && Math.random() < st.crit ? base * 2 : base);
      b.pierce = st.pierce;
      b.lastHit = 0;
      b.r = boosted ? 6 : 4.5;
      b.kind = boosted ? 1 : 0;
      b.friendly = true;
    }
    p.muzzle = 1;
    this.audio.play('shoot');
  }

  updateFormations(dt) {
    for (let i = this.formations.length - 1; i >= 0; i--) {
      const f = this.formations[i];
      if (f.alive <= 0) {
        this.formations.splice(i, 1);
        continue;
      }
      f.t += dt;
      f.ang += f.omega * dt;
      if (f.cy < f.targetY) f.cy += Math.min(150, 40 + (f.targetY - f.cy) * 1.4) * dt * this.speedScale;
      else f.cy += f.drift * dt;
    }
  }

  detach(e) {
    if (e.formation) {
      e.formation.alive--;
      e.formation = null;
    }
  }

  updateEnemies(dt) {
    const p = this.player;
    for (const e of this.enemies.active) {
      if (!e.active) continue;
      e.t += dt;
      e.flash = Math.max(0, e.flash - dt * 7);

      if (e.isBoss) {
        updateBoss(this, e, dt);
        continue;
      }

      if (e.mode === 'formation') {
        this.placeInFormation(e, e.formation);
        e.diveTimer -= dt;
        if (e.diveTimer <= 0 && e.y > 30 && e.y < 300 && p.alive) {
          this.detach(e);
          e.mode = 'dive';
          const a = this.aimAngle(e.x, e.y);
          const sp = 190 + tierOf(this.level) * 8;
          e.vx = Math.cos(a) * sp;
          e.vy = Math.sin(a) * sp * 1.2;
        }
      } else if (e.mode === 'dive') {
        e.vy += 260 * dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
      }

      if (e.def.shoots && this.level >= 2 && e.y > 30 && e.y < 380 && p.alive) {
        e.fireTimer -= dt;
        if (e.fireTimer <= 0) {
          e.fireTimer = rand(3, 6.5) / (1 + tierOf(this.level) * 0.05);
          const a = this.aimAngle(e.x, e.y);
          const sp = 160 + tierOf(this.level) * 5;
          if (e.type === 'heavy' && this.level >= 6) {
            for (let k = -1; k <= 1; k++) this.spawnEnemyBullet(e.x, e.y + 14, a + k * 0.22, sp, 1);
          } else this.spawnEnemyBullet(e.x, e.y + 12, a, sp, e.type === 'heavy' ? 1 : 0);
        }
      }

      if (e.y > H + 50 || e.x < -80 || e.x > W + 80) {
        this.detach(e);
        e.active = false;
        this.combo = 0;
      }
    }
  }

  updateBullets(dt) {
    for (const b of this.bullets.active) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -30 || b.x < -20 || b.x > W + 20) b.active = false;
    }
    for (const b of this.enemyBullets.active) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y > H + 30 || b.y < -40 || b.x < -30 || b.x > W + 30) b.active = false;
    }
  }

  // ---------- collisions ----------
  collide() {
    const grid = this.grid;
    grid.clear();
    for (const e of this.enemies.active) if (e.active) grid.insert(e);

    for (const b of this.bullets.active) {
      if (!b.active) continue;
      const cell = grid.at(b.x, b.y);
      if (!cell) continue;
      for (let i = 0; i < cell.length; i++) {
        const e = cell[i];
        if (!e.active || e.dying || e.y < -e.ry * 0.5) continue;
        if (e.id !== b.lastHit && hitsEllipse(b.x, b.y, b.r, e)) {
          this.damageEnemy(e, b.dmg, b.x, b.y);
          if (b.pierce > 0) {
            b.pierce--;
            b.lastHit = e.id;
          } else b.active = false;
          break;
        }
      }
    }

    const p = this.player;
    if (!p.alive) return;
    const hitbox = { x: p.x, y: p.y + 4, rx: 12, ry: 16 };
    for (const b of this.enemyBullets.active) {
      if (b.active && hitsEllipse(b.x, b.y, b.r * 0.7, hitbox)) {
        b.active = false;
        this.hurtPlayer();
      }
    }
    for (const e of this.enemies.active) {
      if (!e.active || e.dying || e.y < -e.ry) continue;
      if (overlapEllipses(e, hitbox)) {
        this.hurtPlayer();
        if (e.isBoss) continue;
        if (e.type === 'heavy') this.damageEnemy(e, 20, e.x, e.y);
        else this.killEnemy(e, false);
      }
    }
  }

  damageEnemy(e, dmg, x, y) {
    e.hp -= dmg;
    e.flash = 1;
    this.fx.hit(x, y, e.isBoss ? 'orange' : 'cyan');
    this.audio.play(e.isBoss ? 'bossHit' : 'hit');
    if (e.hp <= 0) {
      if (e.isBoss) this.beginBossDeath(e);
      else this.killEnemy(e, true);
    }
  }

  killEnemy(e, rewards) {
    e.active = false;
    this.detach(e);
    const def = e.def;
    const big = e.type === 'heavy' ? 1.4 : e.type === 'dart' ? 0.7 : 1;
    this.fx.explosion(e.x, e.y, big);
    this.audio.play('explode', { big });
    if (big > 1) this.fx.addShake(5);
    if (!rewards) return;
    this.kills++;
    this.levelKills++;
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.comboTimer = 2.4;
    this.score += Math.round(def.score * this.comboMultiplier);
    if (Math.random() < def.coinChance) this.dropCoins(e.x, e.y, def.coins);
    if (Math.random() < def.powerChance) this.dropPowerup(e.x, e.y);
  }

  hurtPlayer() {
    const p = this.player;
    if (p.invuln > 0 || !p.alive) return;
    if (this.buffs.shield > 0) {
      p.invuln = 0.4;
      this.fx.spark(p.x, p.y, 'blue', 0, 0.3, 14, P_RING).grow = 90;
      this.audio.play('hit');
      return;
    }
    p.hp--;
    p.invuln = PLAYER.invuln;
    this.combo = 0;
    this.fx.addShake(9);
    this.fx.flash('#ff2a55', 0.4);
    this.audio.play('hurt');
    if (p.hp <= 0) {
      p.alive = false;
      this.fx.explosion(p.x, p.y, 1.8);
      this.fx.addShake(14);
      this.audio.play('explode', { big: 2 });
      this.audio.play('gameover');
      this.deathTimer = 1.5;
    }
  }

  // ---------- boss ----------
  beginBossDeath(b) {
    b.dying = true;
    b.hp = 0;
    this.bossDeathTimer = 2.2;
    this.enemyBullets.clear();
    for (const e of this.enemies.active) if (e !== b && e.active) this.killEnemy(e, false);
    this.audio.play('explode', { big: 2 });
  }

  updateBossDeath(dt) {
    const b = this.boss;
    this.bossDeathTimer -= dt;
    b.flash = 0.5 + 0.5 * Math.sin(this.time * 40);
    if (Math.random() < dt * 14) {
      this.fx.explosion(b.x + rand(-b.rx, b.rx), b.y + rand(-b.ry, b.ry), rand(0.6, 1.3));
      this.fx.addShake(6);
      this.audio.play('explode', { big: 1 });
    }
    if (this.bossDeathTimer <= 0) {
      this.fx.explosion(b.x, b.y, 3);
      this.fx.addShake(14);
      this.fx.flash('#ffffff', 0.7);
      this.audio.play('explode', { big: 3 });
      this.score += Math.round((b.big ? 5000 : 1500) * (1 + this.level / BOSS_EVERY));
      this.kills++;
      this.levelKills++;
      this.dropCoins(b.x, b.y, Math.min(70, (b.big ? 40 : 18) + tierOf(this.level) * 2), 140);
      this.dropPowerup(b.x, b.y);
      b.active = false;
      this.boss = null;
      this.levels.bossDefeated = true;
    }
  }

  // ---------- pickups ----------
  dropCoins(x, y, n, spread = 50) {
    for (let i = 0; i < n; i++) {
      const c = this.pickups.get();
      if (!c) return;
      c.kind = 'coin';
      c.value = 1;
      c.x = x + rand(-8, 8);
      c.y = y + rand(-8, 8);
      c.vx = rand(-spread, spread);
      c.vy = rand(-spread * 1.6, -20);
      c.attract = false;
      c.speed = 0;
      c.t = rand(0, 6);
    }
  }

  dropPowerup(x, y) {
    const keys = this.player.hp >= this.player.maxHp ? POWERUP_KEYS.filter((k) => k !== 'health') : POWERUP_KEYS;
    const c = this.pickups.get();
    if (!c) return;
    c.kind = pick(keys);
    c.value = 0;
    c.x = x;
    c.y = y;
    c.vx = rand(-20, 20);
    c.vy = -30;
    c.attract = false;
    c.speed = 0;
    c.t = 0;
  }

  updatePickups(dt) {
    const p = this.player;
    this.magnetR2 = (100 * this.stats.magnet) ** 2;
    for (const c of this.pickups.active) {
      c.t += dt;
      const isCoin = c.kind === 'coin';
      if (isCoin && p.alive) {
        const dx = p.x - c.x;
        const dy = p.y - c.y;
        const d2 = dx * dx + dy * dy;
        if (!c.attract && (d2 < this.magnetR2 || this.levelDone)) c.attract = true;
        if (c.attract) {
          c.speed = Math.min(1100, c.speed + 2200 * dt);
          const d = Math.sqrt(d2) || 1;
          c.vx = (dx / d) * c.speed;
          c.vy = (dy / d) * c.speed;
        }
        if (d2 < 22 * 22) {
          c.active = false;
          this.collectCoin();
          continue;
        }
      }
      if (!c.attract) {
        c.vx *= 1 - Math.min(1, 2.5 * dt);
        c.vy += ((isCoin ? 75 : 90) - c.vy) * Math.min(1, 3 * dt);
      }
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.x = clamp(c.x, 12, W - 12);

      if (!isCoin && p.alive && (p.x - c.x) ** 2 + (p.y - c.y) ** 2 < 32 * 32) {
        c.active = false;
        this.applyPowerup(c.kind);
        continue;
      }
      if (c.y > H + 30) c.active = false;
    }
  }

  collectCoin() {
    this.coinFrac += this.stats.coinMult * (this.buffs.coinx > 0 ? 2 : 1);
    const v = Math.floor(this.coinFrac);
    this.coinFrac -= v;
    this.coins += v;
    this.levelCoins += v;
    this.coinChain = Math.min(8, this.coinChain + 1);
    this.coinChainTimer = 0.35;
    this.audio.play('coin', { pitch: this.coinChain });
    this.fx.spark(this.player.x, this.player.y - 18, 'gold', 0, 0.18, 14);
  }

  applyPowerup(kind) {
    const def = POWERUPS[kind];
    const p = this.player;
    if (kind === 'health') {
      if (p.hp < p.maxHp) p.hp++;
      else this.score += 300;
    } else this.buffs[kind] = def.duration;
    this.fx.text(p.x, p.y - 40, def.label, '#ffffff', 15);
    this.fx.spark(p.x, p.y, def.color, 0, 0.4, 50);
    this.fx.spark(p.x, p.y, def.color, 0, 0.5, 10, P_RING).grow = 140;
    this.audio.play('powerup');
  }

  updateTimers(dt) {
    for (const k in this.buffs) if (this.buffs[k] > 0) this.buffs[k] = Math.max(0, this.buffs[k] - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.coinChainTimer > 0) {
      this.coinChainTimer -= dt;
      if (this.coinChainTimer <= 0) this.coinChain = 0;
    }
  }

  // ---------- progression ----------
  checkProgress(dt) {
    if (!this.player.alive) {
      this.deathTimer -= dt;
      if (this.deathTimer <= 0 && !this.over) {
        this.over = true;
        this.events.gameOver();
      }
      return;
    }
    if (this.boss && this.boss.dying) this.updateBossDeath(dt);
    if (!this.levelDone && this.levels.isCleared()) {
      this.levelDone = true;
      this.completeTimer = 1.1;
      this.enemyBullets.clear();
    }
    if (this.levelDone && this.completeTimer > 0) {
      this.completeTimer -= dt;
      if (this.completeTimer <= 0) this.events.levelComplete();
    }
  }
}
