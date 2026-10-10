import { TAU } from '../core/math.js';

/**
 * All art is generated procedurally on offscreen canvases at startup, so the
 * game ships with zero external image assets. Sprites render at SS x for crisp
 * output on high-DPI screens.
 */
const SS = 2;

function make(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * SS);
  c.height = Math.ceil(h * SS);
  const g = c.getContext('2d');
  g.scale(SS, SS);
  draw(g, w, h);
  c.logicalW = w;
  c.logicalH = h;
  return c;
}

const poly = (g, pts) => {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
};

function lin(g, x0, y0, x1, y1, stops) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([o, c]) => gr.addColorStop(o, c));
  return gr;
}

function glowDot(g, x, y, r, color) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(0.3, color);
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.globalCompositeOperation = 'lighter';
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  g.globalCompositeOperation = 'source-over';
}

const GLOW_COLORS = {
  white: [255, 255, 255],
  cyan: [90, 200, 255],
  blue: [70, 130, 255],
  orange: [255, 140, 50],
  yellow: [255, 220, 90],
  gold: [255, 200, 60],
  green: [90, 255, 140],
  red: [255, 70, 90],
  purple: [180, 100, 255],
  gray: [150, 160, 170],
};

function glowSprite(rgb) {
  const [r, gc, b] = rgb;
  return make(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `rgba(255,255,255,1)`);
    gr.addColorStop(0.18, `rgba(${r},${gc},${b},0.95)`);
    gr.addColorStop(0.55, `rgba(${r},${gc},${b},0.28)`);
    gr.addColorStop(1, `rgba(${r},${gc},${b},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
  });
}

// ---------------------------------------------------------------- player
function drawPlayer(g, w, h) {
  const cx = w / 2;
  // wings (mirrored)
  for (const s of [-1, 1]) {
    g.save();
    g.translate(cx, 0);
    g.scale(s, 1);
    poly(g, [[5, 26], [24, 46], [26, 56], [18, 54], [4, 60], [3, 46]]);
    g.fillStyle = lin(g, 0, 26, 26, 60, [[0, '#7f93bd'], [0.6, '#33466f'], [1, '#18223d']]);
    g.fill();
    g.strokeStyle = '#6fd6ff';
    g.lineWidth = 1;
    g.stroke();
    // wing stripe
    poly(g, [[7, 34], [20, 46], [18, 49], [6, 41]]);
    g.fillStyle = 'rgba(111,214,255,0.55)';
    g.fill();
    g.restore();
  }
  // engine nozzles
  g.fillStyle = '#1a2036';
  g.fillRect(cx - 9, 50, 7, 8);
  g.fillRect(cx + 2, 50, 7, 8);
  g.fillStyle = '#3a4a78';
  g.fillRect(cx - 9, 50, 7, 2);
  g.fillRect(cx + 2, 50, 7, 2);
  // fuselage
  poly(g, [[cx, 1], [cx + 7, 18], [cx + 10, 40], [cx + 7, 53], [cx - 7, 53], [cx - 10, 40], [cx - 7, 18]]);
  g.fillStyle = lin(g, cx - 10, 0, cx + 10, 0, [[0, '#8e9bb5'], [0.35, '#f2f6ff'], [0.65, '#c3cde3'], [1, '#6c7894']]);
  g.fill();
  g.strokeStyle = 'rgba(30,45,90,0.8)';
  g.lineWidth = 0.8;
  g.stroke();
  // panel lines
  g.strokeStyle = 'rgba(60,80,130,0.55)';
  g.beginPath();
  g.moveTo(cx - 7, 36);
  g.lineTo(cx + 7, 36);
  g.moveTo(cx, 36);
  g.lineTo(cx, 52);
  g.stroke();
  // blue energy stripes
  g.fillStyle = '#3aa8ff';
  g.fillRect(cx - 8.6, 38, 1.6, 12);
  g.fillRect(cx + 7, 38, 1.6, 12);
  // cockpit / energy core
  g.beginPath();
  g.ellipse(cx, 25, 4.6, 8.5, 0, 0, TAU);
  g.fillStyle = lin(g, cx, 16, cx, 34, [[0, '#d8f4ff'], [0.5, '#2aa7ff'], [1, '#0a3fa0']]);
  g.fill();
  g.strokeStyle = '#0b2a66';
  g.lineWidth = 0.8;
  g.stroke();
  glowDot(g, cx, 25, 11, '#3aa8ff');
  // nose tip
  glowDot(g, cx, 5, 4, '#6fd6ff');
  // wing tip lights
  glowDot(g, cx - 28 + 25.5, 59, 4, '#3aa8ff');
  glowDot(g, cx + 28 - 25.5, 59, 4, '#3aa8ff');
}

// ---------------------------------------------------------------- enemies
function metal(g, x0, y0, x1, y1) {
  return lin(g, x0, y0, x1, y1, [[0, '#b4bcc2'], [0.45, '#7a848b'], [1, '#383f45']]);
}

function drawDrone(g, w, h) {
  const cx = w / 2;
  const cy = h / 2;
  // side pods
  for (const s of [-1, 1]) {
    g.fillStyle = '#4b5359';
    g.beginPath();
    g.roundRect(cx + s * 19 - 4, cy - 7, 8, 16, 3);
    g.fill();
    glowDot(g, cx + s * 19, cy + 9, 5, '#58ff8f');
  }
  const hex = (r) => {
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = TAU * (i / 6) + TAU / 12;
      g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    g.closePath();
  };
  hex(19);
  g.fillStyle = metal(g, cx - 19, cy - 19, cx + 19, cy + 19);
  g.fill();
  g.strokeStyle = '#1c2226';
  g.lineWidth = 1.2;
  g.stroke();
  hex(13);
  g.fillStyle = lin(g, cx, cy - 13, cx, cy + 13, [[0, '#2b3338'], [1, '#14191c']]);
  g.fill();
  g.strokeStyle = '#4fdc7e';
  g.lineWidth = 1;
  g.stroke();
  // green eye slit
  g.fillStyle = '#7dffa8';
  g.beginPath();
  g.roundRect(cx - 8, cy + 6, 16, 3.2, 1.6);
  g.fill();
  glowDot(g, cx, cy + 7.6, 9, '#3cff80');
  // rivets
  g.fillStyle = '#e1e6e9';
  for (let i = 0; i < 6; i++) {
    const a = TAU * (i / 6) + TAU / 12;
    g.beginPath();
    g.arc(cx + Math.cos(a) * 16.5, cy + Math.sin(a) * 16.5, 1, 0, TAU);
    g.fill();
  }
}

function drawDart(g, w, h) {
  const cx = w / 2;
  poly(g, [[cx, h - 2], [w - 2, 7], [cx + 4, 14], [cx, 11], [cx - 4, 14], [2, 7]]);
  g.fillStyle = lin(g, 0, 0, w, h, [[0, '#a9b9ae'], [0.5, '#5e7568'], [1, '#27352d']]);
  g.fill();
  g.strokeStyle = '#142019';
  g.lineWidth = 1;
  g.stroke();
  // spine
  poly(g, [[cx, 12], [cx + 4, 20], [cx, h - 6], [cx - 4, 20]]);
  g.fillStyle = '#1b2620';
  g.fill();
  g.strokeStyle = '#59ff93';
  g.lineWidth = 0.9;
  g.stroke();
  glowDot(g, cx, 22, 8, '#3cff80');
  glowDot(g, 7, 9, 5, '#3cff80');
  glowDot(g, w - 7, 9, 5, '#3cff80');
}

function drawHeavy(g, w, h) {
  const cx = w / 2;
  const cy = h / 2 - 2;
  // cannons
  for (const s of [-1, 1]) {
    g.fillStyle = '#2f373c';
    g.beginPath();
    g.roundRect(cx + s * 22 - 4, cy + 10, 8, 20, 3);
    g.fill();
    glowDot(g, cx + s * 22, cy + 31, 5, '#58ff8f');
  }
  // outer octagon
  const oct = (rx, ry) => {
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = TAU * (i / 8) + TAU / 16;
      g.lineTo(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
    }
    g.closePath();
  };
  oct(32, 27);
  g.fillStyle = metal(g, cx - 32, cy - 27, cx + 32, cy + 27);
  g.fill();
  g.strokeStyle = '#161c20';
  g.lineWidth = 1.6;
  g.stroke();
  oct(23, 19);
  g.fillStyle = lin(g, cx, cy - 20, cx, cy + 20, [[0, '#4c565c'], [1, '#232a2f']]);
  g.fill();
  g.strokeStyle = '#59ff93';
  g.lineWidth = 1.1;
  g.stroke();
  // vents
  g.fillStyle = '#74ffa5';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.roundRect(cx + s * 26 - 3, cy - 10, 6, 3, 1.5);
    g.roundRect(cx + s * 26 - 3, cy - 3, 6, 3, 1.5);
    g.roundRect(cx + s * 26 - 3, cy + 4, 6, 3, 1.5);
    g.fill();
  }
  glowDot(g, cx, cy + 13, 11, '#3cff80');
  g.fillStyle = '#d9ffe6';
  g.beginPath();
  g.roundRect(cx - 9, cy + 11, 18, 3.4, 1.7);
  g.fill();
  g.fillStyle = '#e1e6e9';
  for (let i = 0; i < 8; i++) {
    const a = TAU * (i / 8) + TAU / 16;
    g.beginPath();
    g.arc(cx + Math.cos(a) * 29, cy + Math.sin(a) * 24, 1.2, 0, TAU);
    g.fill();
  }
}

function drawBoss(g, w, h) {
  const cx = w / 2;
  // side turrets
  for (const s of [-1, 1]) {
    g.fillStyle = '#2c343a';
    g.beginPath();
    g.roundRect(cx + s * 62 - 6, 52, 12, 34, 4);
    g.fill();
    glowDot(g, cx + s * 62, 88, 8, '#ff8a3a');
  }
  const pts = [[10, 34], [42, 12], [72, 20], [cx, 16], [w - 72, 20], [w - 42, 12], [w - 10, 34], [w - 22, 66], [w - 52, 84], [cx + 26, 106], [cx - 26, 106], [52, 84], [22, 66]];
  poly(g, pts);
  g.fillStyle = lin(g, 0, 10, 0, 106, [[0, '#8d979e'], [0.4, '#5c666d'], [1, '#232a2f']]);
  g.fill();
  g.strokeStyle = '#12171a';
  g.lineWidth = 2;
  g.stroke();
  // inner plating
  poly(g, [[44, 34], [cx, 26], [w - 44, 34], [w - 56, 64], [cx, 94], [56, 64]]);
  g.fillStyle = lin(g, 0, 26, 0, 94, [[0, '#3c464c'], [1, '#161c20']]);
  g.fill();
  g.strokeStyle = '#59ff93';
  g.lineWidth = 1.4;
  g.stroke();
  // glowing seams
  g.strokeStyle = 'rgba(89,255,147,0.7)';
  g.lineWidth = 1.2;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(cx + s * 30, 30);
    g.lineTo(cx + s * 74, 44);
    g.lineTo(cx + s * 70, 66);
    g.stroke();
  }
  // core housing
  g.beginPath();
  g.arc(cx, 54, 20, 0, TAU);
  g.fillStyle = '#0d1114';
  g.fill();
  g.strokeStyle = '#c9d2d6';
  g.lineWidth = 2;
  g.stroke();
  // central cannon
  g.fillStyle = '#2c343a';
  g.beginPath();
  g.roundRect(cx - 7, 82, 14, 30, 4);
  g.fill();
  glowDot(g, cx, 112, 9, '#ff8a3a');
  // rivets
  g.fillStyle = '#e1e6e9';
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    g.arc(26 + i * ((w - 52) / 8), 36 + Math.abs(i - 4) * 4, 1.4, 0, TAU);
    g.fill();
  }
}

/** Animated boss core glow is drawn at runtime; this is the static plate. */
function drawBossCore(g, w, h) {
  const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(0.25, '#7dffa8');
  gr.addColorStop(1, 'rgba(60,255,128,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
}

// ---------------------------------------------------------------- projectiles
function drawPlayerBullet(g, w, h) {
  const cx = w / 2;
  // trail
  g.fillStyle = lin(g, 0, h * 0.35, 0, h, [[0, 'rgba(60,160,255,0.9)'], [1, 'rgba(60,160,255,0)']]);
  g.beginPath();
  g.moveTo(cx - 2.6, h * 0.35);
  g.lineTo(cx + 2.6, h * 0.35);
  g.lineTo(cx + 0.6, h);
  g.lineTo(cx - 0.6, h);
  g.fill();
  // glow + core
  glowDot(g, cx, h * 0.25, 9, '#3aa8ff');
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.roundRect(cx - 1.8, 2, 3.6, h * 0.4, 1.8);
  g.fill();
}

function drawEnemyBullet(g, w, h, color) {
  glowDot(g, w / 2, h / 2, w / 2, color);
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(w / 2, h / 2, w * 0.16, 0, TAU);
  g.fill();
}

// ---------------------------------------------------------------- pickups
function drawCoin(g, w, h) {
  const cx = w / 2;
  const cy = h / 2;
  glowDot(g, cx, cy, w / 2, '#ffbf2f');
  g.beginPath();
  g.arc(cx, cy, 11.5, 0, TAU);
  g.fillStyle = lin(g, cx - 11, cy - 11, cx + 11, cy + 11, [[0, '#fff3a6'], [0.45, '#ffc933'], [1, '#c77a0a']]);
  g.fill();
  g.strokeStyle = '#8f5206';
  g.lineWidth = 1.2;
  g.stroke();
  g.beginPath();
  g.arc(cx, cy, 8.4, 0, TAU);
  g.strokeStyle = 'rgba(255,255,255,0.7)';
  g.lineWidth = 1;
  g.stroke();
  g.fillStyle = '#8f5206';
  g.font = '800 13px Inter, system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('$', cx, cy + 0.8);
}

const PU_STYLE = {
  rapid: ['#ffb347', '#c25a00'],
  double: ['#6fe3ff', '#0a6fa6'],
  shield: ['#7da8ff', '#2144b8'],
  health: ['#7dff9d', '#0f8a3a'],
  coinx: ['#ffe36b', '#b87a00'],
  damage: ['#ff7a8a', '#a3122b'],
};

function drawPowerup(g, w, h, kind) {
  const cx = w / 2;
  const cy = h / 2;
  const [c1, c2] = PU_STYLE[kind];
  glowDot(g, cx, cy, w / 2, c1);
  g.beginPath();
  g.roundRect(cx - 13, cy - 13, 26, 26, 8);
  g.fillStyle = lin(g, cx, cy - 13, cx, cy + 13, [[0, c1], [1, c2]]);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 1.5;
  g.stroke();
  g.fillStyle = '#fff';
  g.strokeStyle = '#fff';
  g.lineWidth = 2.4;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  switch (kind) {
    case 'rapid':
      for (const dy of [-5, 3]) {
        g.beginPath();
        g.moveTo(cx - 6, cy + dy - 1);
        g.lineTo(cx, cy + dy - 6);
        g.lineTo(cx + 6, cy + dy - 1);
        g.stroke();
      }
      break;
    case 'double':
      for (const dx of [-4.5, 4.5]) {
        g.beginPath();
        g.roundRect(cx + dx - 1.8, cy - 8, 3.6, 16, 1.8);
        g.fill();
      }
      break;
    case 'shield':
      poly(g, [[cx, cy - 8], [cx + 7, cy - 5], [cx + 6, cy + 3], [cx, cy + 9], [cx - 6, cy + 3], [cx - 7, cy - 5]]);
      g.stroke();
      break;
    case 'health':
      g.fillRect(cx - 2.4, cy - 8, 4.8, 16);
      g.fillRect(cx - 8, cy - 2.4, 16, 4.8);
      break;
    case 'coinx':
      g.font = '900 13px Inter, system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('x2', cx, cy + 1);
      break;
    case 'damage':
      poly(g, [[cx, cy - 9], [cx + 8, cy + 1], [cx + 3, cy + 1], [cx + 3, cy + 8], [cx - 3, cy + 8], [cx - 3, cy + 1], [cx - 8, cy + 1]]);
      g.fill();
      break;
  }
}

function drawRock(g, w, h, seed) {
  const cx = w / 2;
  const cy = h / 2;
  g.beginPath();
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const r = (w / 2 - 2) * (0.62 + 0.38 * Math.abs(Math.sin(seed * 7 + i * 2.3)));
    g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.closePath();
  g.fillStyle = lin(g, 0, 0, w, h, [[0, '#4a3f6e'], [1, '#120d24']]);
  g.fill();
  g.strokeStyle = 'rgba(140,120,230,0.45)';
  g.lineWidth = 1;
  g.stroke();
}

function drawHeart(g, w, h, filled) {
  const cx = w / 2;
  g.beginPath();
  g.moveTo(cx, h - 3);
  g.bezierCurveTo(-2, h * 0.5, 2, 1, cx, h * 0.3);
  g.bezierCurveTo(w - 2, 1, w + 2, h * 0.5, cx, h - 3);
  g.closePath();
  if (filled) {
    g.fillStyle = lin(g, 0, 0, 0, h, [[0, '#ff8aa6'], [1, '#e0173f']]);
    g.fill();
    g.strokeStyle = '#fff';
  } else {
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.35)';
  }
  g.lineWidth = 1.4;
  g.stroke();
}

function tint(src, color) {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  c.logicalW = src.logicalW;
  c.logicalH = src.logicalH;
  return c;
}

export function buildSprites() {
  const S = {};
  S.glow = {};
  for (const k in GLOW_COLORS) S.glow[k] = glowSprite(GLOW_COLORS[k]);
  S.player = make(56, 64, drawPlayer);
  S.enemy = {
    drone: make(46, 46, drawDrone),
    dart: make(38, 42, drawDart),
    heavy: make(72, 66, drawHeavy),
    boss: make(180, 122, drawBoss),
  };
  S.enemyFlash = {};
  for (const k in S.enemy) S.enemyFlash[k] = tint(S.enemy[k], '#ffffff');
  S.bossCore = make(64, 64, drawBossCore);
  S.bullet = make(26, 40, drawPlayerBullet);
  S.bulletHot = make(26, 40, (g, w, h) => {
    drawPlayerBullet(g, w, h);
    glowDot(g, w / 2, h * 0.25, 11, '#7ee8ff');
  });
  S.enemyOrb = make(18, 18, (g, w, h) => drawEnemyBullet(g, w, h, '#ff4a6a'));
  S.enemyOrbBig = make(26, 26, (g, w, h) => drawEnemyBullet(g, w, h, '#ff9a3a'));
  S.coin = make(32, 32, drawCoin);
  S.powerup = {};
  for (const k in PU_STYLE) S.powerup[k] = make(40, 40, (g, w, h) => drawPowerup(g, w, h, k));
  S.rocks = [1, 2, 3].map((s) => make(40, 40, (g, w, h) => drawRock(g, w, h, s)));
  S.heart = make(20, 18, (g, w, h) => drawHeart(g, w, h, true));
  S.heartEmpty = make(20, 18, (g, w, h) => drawHeart(g, w, h, false));
  return S;
}
