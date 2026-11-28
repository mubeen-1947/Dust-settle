let nextId = 1;

/** Pooled enemy (also used for the boss, flagged by `isBoss`). */
export class Enemy {
  constructor() {
    this.active = false;
    this.reset();
  }

  reset() {
    this.id = nextId++;
    this.type = 'drone';
    this.def = null;
    this.x = 0;
    this.y = -100;
    this.vx = 0;
    this.vy = 0;
    this.rx = 18;
    this.ry = 18;
    this.hp = 1;
    this.maxHp = 1;
    this.flash = 0;
    this.formation = null;
    this.ox = 0;
    this.oy = 0;
    this.mode = 'formation'; // formation | dive | boss
    this.t = 0;
    this.fireTimer = 3;
    this.diveTimer = 0;
    this.isBoss = false;
    this.big = false;
    this.phase = 1;
    this.dying = false;
    this.scale = 1;
    this.seed = Math.random() * 6.28;
  }
}
