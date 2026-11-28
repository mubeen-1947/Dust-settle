import { Pool } from '../core/Pool.js';
import { Particle, FloatText, P_GLOW, P_RING, P_DEBRIS } from '../entities/Particle.js';
import { rand, TAU } from '../core/math.js';

/** Particles, floating text, screen shake and screen flash. */
export class Effects {
  constructor() {
    this.particles = new Pool(() => new Particle(), 700);
    this.texts = new Pool(() => new FloatText(), 24);
    this.shake = 0;
    this.shakeEnabled = true;
    this.flashAlpha = 0;
    this.flashColor = '#ff3355';
    this.boom = null;
  }

  clear() {
    this.particles.clear();
    this.texts.clear();
    this.shake = 0;
    this.flashAlpha = 0;
  }

  addShake(a) {
    if (this.shakeEnabled) this.shake = Math.min(14, Math.max(this.shake, a));
  }

  flash(color, a = 0.35) {
    this.flashColor = color;
    this.flashAlpha = a;
  }

  spark(x, y, color, speed, life, size, kind = P_GLOW, angle = rand(0, TAU)) {
    const p = this.particles.get();
    if (!p) return null;
    p.x = x;
    p.y = y;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed;
    p.h = 0.5;
    p.vh = rand(-0.8, 0.8) * speed * 0.03;
    p.life = p.max = life;
    p.size = size;
    p.grow = 0;
    p.drag = 2;
    p.color = color;
    p.kind = kind;
    p.rot = rand(0, TAU);
    p.vr = rand(-8, 8);
    return p;
  }

  hit(x, y, color = 'cyan') {
    for (let i = 0; i < 3; i++) this.spark(x, y, color, rand(60, 180), rand(0.15, 0.3), rand(5, 9), P_GLOW, rand(-Math.PI * 0.95, -Math.PI * 0.05));
    this.spark(x, y, 'white', 0, 0.1, 12);
  }

  engine(x, y, vx, color = 'cyan') {
    const p = this.spark(x + rand(-2, 2), y, color, 0, rand(0.25, 0.4), rand(5, 8), P_GLOW, Math.PI / 2);
    if (p) {
      p.vy = rand(90, 170);
      p.vx = rand(-10, 10) - vx * 0.1;
      p.vh = rand(-0.2, 0.2);
      p.h = 0.25;
      p.drag = 1;
    }
  }

  explosion(x, y, size = 1) {
    this.boom = { x, y, size, t: 0 }; // drives a dynamic light flash in the 3D scene
    const n = Math.floor(10 + size * 10);
    this.spark(x, y, 'white', 0, 0.16, 40 * size + 20);
    this.spark(x, y, 'orange', 0, 0.3, 55 * size + 25);
    const ring = this.spark(x, y, 'orange', 0, 0.45, 8, P_RING);
    if (ring) ring.grow = 120 * size + 60;
    for (let i = 0; i < n; i++) {
      this.spark(x, y, i % 3 === 0 ? 'yellow' : 'orange', rand(40, 260 * (0.6 + size * 0.4)), rand(0.3, 0.8), rand(6, 12) * (0.7 + size * 0.3));
    }
    for (let i = 0; i < 4 + size * 3; i++) {
      this.spark(x, y, 'gray', rand(40, 200), rand(0.5, 1), rand(2, 4.5), P_DEBRIS);
    }
  }

  text(x, y, text, color = '#fff', size = 14) {
    const t = this.texts.get();
    if (!t) return;
    t.x = x;
    t.y = y;
    t.vy = -42;
    t.life = t.max = 0.9;
    t.text = text;
    t.color = color;
    t.size = size;
  }

  update(dt) {
    for (const p of this.particles.active) {
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      const d = 1 - Math.min(1, p.drag * dt);
      p.vx *= d;
      p.vy *= d;
      p.vh *= d;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.h += p.vh * dt;
      p.size += p.grow * dt;
      p.rot += p.vr * dt;
      if (p.kind === P_DEBRIS) p.vy += 120 * dt;
    }
    for (const t of this.texts.active) {
      t.life -= dt;
      if (t.life <= 0) t.active = false;
      t.y += t.vy * dt;
    }
    this.particles.sweep();
    this.texts.sweep();
    this.shake -= this.shake * Math.min(1, 7 * dt) + dt * 2;
    if (this.shake < 0) this.shake = 0;
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.4);
    if (this.boom) {
      this.boom.t += dt;
      if (this.boom.t > 0.5) this.boom = null;
    }
  }
}
