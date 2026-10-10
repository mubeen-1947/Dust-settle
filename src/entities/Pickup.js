/** Pooled coin or power-up. */
export class Pickup {
  constructor() {
    this.active = false;
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.kind = 'coin'; // 'coin' or a power-up key
    this.value = 1;
    this.attract = false;
    this.speed = 0;
    this.t = 0;
    this.seed = 0;
  }
}
