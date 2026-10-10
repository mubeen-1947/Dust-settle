import { BOSS_EVERY, WAVES_PER_LEVEL } from '../config.js';
import { rand, pick } from '../core/math.js';
import { availableFormations } from './Formations.js';

const FORMATION_NAMES = {
  line: 'Line formation',
  circle: 'Ring formation',
  arc: 'Arc formation',
  v: 'V formation',
  wave: 'Wave formation',
  spiral: 'Spiral formation',
  random: 'Scattered swarm',
};

/**
 * Every level has WAVES_PER_LEVEL waves. Waves 1..4 are enemy formations; each
 * starts only once the previous one is wiped out. Wave 5 is a boss, announced
 * by a warning. Every BOSS_EVERY-th level has the "big" boss.
 */
export class LevelManager {
  constructor(world) {
    this.world = world;
    this.level = 1;
    this.plan = [];
    this.waveIndex = 0; // formation waves spawned so far
    this.currentWave = 0; // 1..WAVES_PER_LEVEL, for the HUD
    this.bigBoss = false;
    this.bossState = 'none'; // none | warning | active
    this.bossDefeated = false;
    this.delay = 0;
    this.sinceWave = 0;
    this.wasCleared = false;
  }

  start(level) {
    this.level = level;
    this.bigBoss = level % BOSS_EVERY === 0;
    this.bossState = 'none';
    this.bossDefeated = false;
    this.waveIndex = 0;
    this.currentWave = 0;
    this.delay = 2.4;
    this.sinceWave = 0;
    this.wasCleared = false;
    this.plan = this.buildPlan(level);
  }

  buildPlan(level) {
    const kinds = availableFormations(level);
    const prev = availableFormations(level - 1);
    const fresh = kinds.filter((k) => !prev.includes(k));
    const plan = [];
    let last = '';
    for (let i = 0; i < WAVES_PER_LEVEL - 1; i++) {
      let kind = i === 0 && fresh.length ? pick(fresh) : pick(kinds);
      if (kind === last && kinds.length > 1) kind = pick(kinds.filter((k) => k !== last));
      last = kind;
      // later waves are a little bigger
      plan.push({ kind, count: Math.round(5 + level * 0.5 + i * 1.2 + rand(0, 2.5)) });
    }
    return plan;
  }

  update(dt) {
    const w = this.world;
    if (this.bossState !== 'none' || !w.player.alive) return;
    this.delay -= dt;
    this.sinceWave += dt;

    const cleared = w.enemyCount === 0;
    if (cleared && !this.wasCleared) this.delay = Math.max(this.delay, 1.3); // breather between waves
    this.wasCleared = cleared;
    if (this.delay > 0) return;

    if (this.waveIndex < this.plan.length) {
      if (cleared || this.sinceWave > 45) {
        const wave = this.plan[this.waveIndex++];
        this.currentWave = this.waveIndex;
        w.spawnFormation(wave.kind, wave.count);
        this.sinceWave = 0;
        this.delay = 1;
        w.events.wave(this.currentWave, WAVES_PER_LEVEL, FORMATION_NAMES[wave.kind]);
      }
    } else if (cleared) {
      this.currentWave = WAVES_PER_LEVEL;
      this.bossState = 'warning';
      w.events.bossWarning(this.bigBoss);
    }
  }

  /** Called by the game once the boss warning has played out. */
  beginBoss() {
    this.bossState = 'active';
    this.world.spawnBoss();
    this.world.events.wave(WAVES_PER_LEVEL, WAVES_PER_LEVEL, this.bigBoss ? 'Dreadnought boss' : 'Warden boss');
  }

  isCleared() {
    const w = this.world;
    return w.player.alive && this.bossDefeated && w.enemyCount === 0 && !w.boss;
  }
}
