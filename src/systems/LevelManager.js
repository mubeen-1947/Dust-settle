import { BOSS_EVERY } from '../config.js';
import { rand, pick } from '../core/math.js';
import { availableFormations } from './Formations.js';

/** Builds each level's wave plan and decides when to spawn waves / the boss. */
export class LevelManager {
  constructor(world) {
    this.world = world;
    this.level = 1;
    this.plan = [];
    this.waveIndex = 0;
    this.isBossLevel = false;
    this.bossState = 'none'; // none | warning | active
    this.bossDefeated = false;
    this.delay = 0;
    this.sinceWave = 0;
    this.lastWaveSize = 0;
  }

  start(level) {
    this.level = level;
    this.isBossLevel = level % BOSS_EVERY === 0;
    this.bossState = 'none';
    this.bossDefeated = false;
    this.waveIndex = 0;
    this.delay = 2;
    this.sinceWave = 0;
    this.lastWaveSize = 0;
    this.plan = this.buildPlan(level);
  }

  buildPlan(level) {
    const kinds = availableFormations(level);
    const prev = availableFormations(level - 1);
    const fresh = kinds.filter((k) => !prev.includes(k));
    const waves = this.isBossLevel ? 2 : Math.min(7, 3 + Math.floor(level / 3));
    const plan = [];
    let last = '';
    for (let i = 0; i < waves; i++) {
      let kind = i === 0 && fresh.length ? pick(fresh) : pick(kinds);
      if (kind === last && kinds.length > 1) kind = pick(kinds.filter((k) => k !== last));
      last = kind;
      plan.push({ kind, count: Math.round(6 + level * 0.55 + rand(0, 3)) });
    }
    return plan;
  }

  update(dt) {
    const w = this.world;
    if (this.bossState === 'warning' || !w.player.alive) return;
    this.delay -= dt;
    this.sinceWave += dt;
    if (this.waveIndex < this.plan.length) {
      const clear = w.enemyCount <= Math.max(1, this.lastWaveSize * 0.25);
      if (this.delay <= 0 && (clear || this.sinceWave > 18)) {
        const wave = this.plan[this.waveIndex++];
        const f = w.spawnFormation(wave.kind, wave.count);
        this.lastWaveSize = f.alive;
        this.sinceWave = 0;
        this.delay = 1.2;
      }
    } else if (this.isBossLevel && this.bossState === 'none' && this.delay <= 0 && w.enemyCount <= 1) {
      this.bossState = 'warning';
      w.events.bossWarning();
    }
  }

  /** Called by the game once the boss warning has played out. */
  beginBoss() {
    this.bossState = 'active';
    this.world.spawnBoss();
  }

  isCleared() {
    const w = this.world;
    if (!w.player.alive || this.waveIndex < this.plan.length || w.enemyCount > 0) return false;
    return this.isBossLevel ? this.bossDefeated : true;
  }
}

