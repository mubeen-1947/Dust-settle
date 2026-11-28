import { TAU } from '../core/math.js';
import { poly, lin, glowDot, make } from './draw.js';

/**
 * Small 2D sprites still used by the HUD overlay and as textures on 3D power-ups.
 * Everything in the playfield itself is real 3D (see render/three/).
 */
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

export function buildSprites() {
  const S = {};
  S.coin = make(32, 32, drawCoin);
  S.powerup = {};
  for (const k in PU_STYLE) S.powerup[k] = make(40, 40, (g, w, h) => drawPowerup(g, w, h, k));
  S.heart = make(20, 18, (g, w, h) => drawHeart(g, w, h, true));
  S.heartEmpty = make(20, 18, (g, w, h) => drawHeart(g, w, h, false));
  return S;
}
