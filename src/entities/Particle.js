export const P_GLOW = 0;
export const P_RING = 1;
export const P_DEBRIS = 2;

export class Particle {
  constructor() {
    this.active = false;
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.h = 0.5; // height above the play plane (world units, 3D only)
    this.vh = 0;
    this.life = 0;
    this.max = 1;
    this.size = 4;
    this.grow = 0;
    this.drag = 0;
    this.color = 'white';
    this.kind = P_GLOW;
    this.rot = 0;
    this.vr = 0;
  }
}

export class FloatText {
  constructor() {
    this.active = false;
    this.x = 0;
    this.y = 0;
    this.vy = -40;
    this.life = 0;
    this.max = 1;
    this.text = '';
    this.color = '#fff';
    this.size = 14;
  }
}
