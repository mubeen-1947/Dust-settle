/** Pooled bullet. `friendly` = fired by the player. */
export class Projectile {
  constructor() {
    this.active = false;
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.dmg = 1;
    this.r = 4;
    this.friendly = true;
    this.kind = 0; // player: 0 normal, 1 boosted | enemy: 0 orb, 1 big orb
  }
}
