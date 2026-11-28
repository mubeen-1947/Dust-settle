import { PLAYER, W } from '../config.js';

export class Player {
  constructor() {
    this.reset();
  }

  reset() {
    this.x = W / 2;
    this.y = PLAYER.y;
    this.vx = 0;
    this.vy = 0;
    this.firing = false;
    this.glow = 'p0';
    this.rx = PLAYER.rx;
    this.ry = PLAYER.ry;
    this.hp = PLAYER.startHp;
    this.maxHp = PLAYER.maxHp;
    this.invuln = 1.2;
    this.fireTimer = 0;
    this.engineTimer = 0;
    this.muzzle = 0; // shooting animation
    this.alive = true;
    this.weaponLevel = 1;
    this.t = 0;
  }
}
