import { W, hpScaleFor, tierOf } from '../config.js';

const HOVER_Y = 165;

export function createBoss(world) {
  const b = world.enemies.get();
  if (!b) return null;
  b.reset();
  b.isBoss = true;
  b.type = 'boss';
  b.def = { score: 0, coinChance: 0, coins: 0, powerChance: 0, shoots: false };
  b.mode = 'boss';
  b.big = world.levels.bigBoss;
  b.scale = b.big ? 1 : 0.8; // visual + hitbox size
  b.rx = 150 * b.scale;
  b.ry = 64 * b.scale;
  b.x = W / 2;
  b.y = -90;
  b.maxHp = b.hp = Math.round(300 * hpScaleFor(world.level) * (b.big ? 5 : 1));
  b.phase = 1;
  b.fireTimer = 2.2;
  b.altTimer = 4;
  b.spin = 0;
  return b;
}

function phaseFor(b) {
  const r = b.hp / b.maxHp;
  return r > 0.66 ? 1 : r > 0.33 ? 2 : 3;
}

export function updateBoss(world, b, dt) {
  if (b.dying) return;
  if (b.y < HOVER_Y) {
    b.y += 70 * dt;
    return;
  }
  const ph = phaseFor(b);
  if (ph !== b.phase) {
    b.phase = ph;
    world.fx.addShake(12);
    world.fx.flash('#ff8a3a', 0.35);
    world.fx.text(b.x, b.y + 60, 'PHASE ' + ph, '#ffb454', 18);
    world.audio.play('bossAttack', { big: 1 });
    world.spawnFormation('boss', 2 + ph * 2, { types: ['dart'], targetY: 190 });
    b.fireTimer = 1.5;
  }

  const speed = ph === 1 ? 0.55 : ph === 2 ? 0.8 : 1.05;
  b.x = W / 2 + Math.sin(b.t * speed) * 70;
  b.y = HOVER_Y + Math.sin(b.t * 1.3) * 8;
  if (!world.player.alive) return;

  b.fireTimer -= dt;
  const aim = world.aimAngle(b.x, b.y + 30);
  const down = Math.PI / 2;
  const L = tierOf(world.level);
  const sp = 150 + L * 3;

  if (ph === 1) {
    if (b.fireTimer <= 0) {
      b.fireTimer = 1.5;
      for (let k = -1; k <= 1; k++) world.spawnEnemyBullet(b.x, b.y + 50, aim + k * 0.2, sp + 30);
      world.spawnEnemyBullet(b.x - b.rx * 0.7, b.y + 20, down, sp);
      world.spawnEnemyBullet(b.x + b.rx * 0.7, b.y + 20, down, sp);
      world.audio.play('bossAttack');
    }
  } else if (ph === 2) {
    if (b.fireTimer <= 0) {
      b.fireTimer = 1.15;
      for (let k = -3; k <= 3; k++) world.spawnEnemyBullet(b.x, b.y + 40, down + k * 0.26, sp);
      world.audio.play('bossAttack');
    }
    b.altTimer -= dt;
    if (b.altTimer <= 0) {
      b.altTimer = 3.2;
      world.spawnEnemyBullet(b.x, b.y + 40, aim, sp + 90, 1);
    }
  } else {
    if (b.fireTimer <= 0) {
      b.fireTimer = 0.1;
      b.spin += 0.42;
      world.spawnEnemyBullet(b.x, b.y + 20, b.spin, sp - 10);
      world.spawnEnemyBullet(b.x, b.y + 20, b.spin + Math.PI, sp - 10);
      if (Math.round(b.spin / 0.42) % 14 === 0) world.audio.play('bossAttack');
    }
    b.altTimer -= dt;
    if (b.altTimer <= 0) {
      b.altTimer = 2.4;
      for (let k = -1; k <= 1; k++) world.spawnEnemyBullet(b.x, b.y + 40, aim + k * 0.16, sp + 80, 1);
    }
  }
}
