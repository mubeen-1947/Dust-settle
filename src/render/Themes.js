import { W, H } from '../config.js';
import { TAU } from '../core/math.js';

/**
 * Stage themes. Level N uses theme (N-1) % THEMES.length, so the scenery
 * changes every level. `sky` = 4 gradient stops top->bottom, `blobs` = nebula
 * clouds [x, y, radius, colour], `feature` = a large static body in the distance.
 */
export const THEMES = [
  { name: 'Deep Space', sky: ['#0a0720', '#1a0e46', '#14246b', '#0b1a52'], tint: '#ffffff', blobs: [[70, 110, 190, 'rgba(150,70,255,0.30)'], [300, 250, 210, 'rgba(60,120,255,0.26)'], [120, 420, 200, 'rgba(210,70,200,0.20)'], [290, 560, 190, 'rgba(60,200,255,0.20)']] },
  { name: 'Crimson Nebula', sky: ['#1a0510', '#4a0f2a', '#6b1a3a', '#2a0818'], tint: '#ffd6dc', blobs: [[90, 130, 200, 'rgba(255,60,100,0.30)'], [290, 300, 200, 'rgba(255,120,60,0.22)'], [110, 480, 190, 'rgba(200,40,140,0.26)']], feature: { type: 'sun', x: 300, y: 90, r: 70, c: ['#ffe0b0', '#ff7a4a', '#a01a2a'] } },
  { name: 'Emerald Rift', sky: ['#031612', '#073a30', '#0b5a48', '#041f1c'], tint: '#d6fff0', blobs: [[260, 120, 200, 'rgba(60,255,160,0.26)'], [80, 330, 210, 'rgba(40,200,200,0.22)'], [250, 540, 190, 'rgba(120,255,120,0.18)']], feature: { type: 'ring', x: 80, y: 150, r: 46, c: ['#b8ffd8', '#2fa878', '#0c4a38'], ring: 'rgba(190,255,230,0.55)' } },
  { name: 'Solar Flare', sky: ['#1c0a02', '#5a2208', '#8a3a0c', '#2a0e04'], tint: '#fff0c0', blobs: [[100, 100, 200, 'rgba(255,170,50,0.30)'], [300, 280, 200, 'rgba(255,90,30,0.24)'], [160, 500, 200, 'rgba(255,210,90,0.18)']], feature: { type: 'sun', x: 60, y: 120, r: 90, c: ['#ffffff', '#ffc040', '#e05a10'] } },
  { name: 'Frozen Void', sky: ['#06142a', '#10345a', '#1c5a88', '#0a2440'], tint: '#e8fbff', blobs: [[260, 140, 200, 'rgba(120,220,255,0.28)'], [80, 360, 200, 'rgba(180,240,255,0.22)'], [270, 560, 180, 'rgba(90,160,255,0.22)']], feature: { type: 'planet', x: 270, y: 120, r: 52, c: ['#ffffff', '#8fd0ff', '#2a5a8a'] } },
  { name: 'Violet Storm', sky: ['#120622', '#341060', '#5a1a90', '#1c0a3a'], tint: '#f0e0ff', blobs: [[100, 120, 200, 'rgba(190,90,255,0.32)'], [290, 330, 200, 'rgba(255,90,200,0.24)'], [110, 520, 190, 'rgba(120,80,255,0.26)']] },
  { name: 'Toxic Cloud', sky: ['#0a1204', '#223a08', '#3a5a0c', '#101e04'], tint: '#f0ffc8', blobs: [[260, 130, 200, 'rgba(160,255,50,0.26)'], [90, 320, 200, 'rgba(100,200,40,0.24)'], [250, 520, 200, 'rgba(220,255,90,0.16)']], feature: { type: 'planet', x: 70, y: 140, r: 58, c: ['#e8ffa8', '#7ac02a', '#2a4a0a'] } },
  { name: 'The Abyss', sky: ['#010208', '#050a22', '#0a1240', '#02040f'], tint: '#bfd0ff', blobs: [[90, 160, 190, 'rgba(40,70,200,0.28)'], [290, 380, 200, 'rgba(20,40,140,0.30)'], [140, 560, 190, 'rgba(60,40,160,0.24)']] },
  { name: 'Aurora Belt', sky: ['#04101e', '#0a2a48', '#1a4a68', '#0a1a30'], tint: '#e0fff8', blobs: [[80, 100, 210, 'rgba(60,255,190,0.30)'], [290, 210, 210, 'rgba(200,80,255,0.28)'], [100, 420, 200, 'rgba(60,220,255,0.24)'], [280, 560, 190, 'rgba(100,255,160,0.20)']], feature: { type: 'ring', x: 285, y: 520, r: 40, c: ['#ffe8ff', '#c070e8', '#40206a'], ring: 'rgba(255,200,255,0.5)' } },
  { name: 'Inferno', sky: ['#140202', '#4a0a08', '#7a1a0a', '#240404'], tint: '#ffd0a0', blobs: [[260, 120, 200, 'rgba(255,60,20,0.32)'], [80, 320, 200, 'rgba(255,140,30,0.26)'], [250, 540, 200, 'rgba(200,30,30,0.28)']], feature: { type: 'planet', x: 90, y: 110, r: 60, c: ['#ffb070', '#c8401a', '#3a0c06'] } },
  { name: 'Cosmic Dawn', sky: ['#1a0a30', '#5a2a70', '#b04a7a', '#3a1a50'], tint: '#fff0e0', blobs: [[90, 120, 200, 'rgba(255,150,120,0.30)'], [290, 300, 200, 'rgba(255,200,100,0.22)'], [110, 500, 200, 'rgba(120,120,255,0.26)']], feature: { type: 'sun', x: 280, y: 560, r: 80, c: ['#fff8d0', '#ffb070', '#b04a7a'] } },
  { name: 'Void Gate', sky: ['#05051a', '#14145a', '#2a2a9a', '#0a0a34'], tint: '#e8e8ff', blobs: [[180, 150, 220, 'rgba(120,120,255,0.30)'], [80, 400, 190, 'rgba(255,255,255,0.10)'], [290, 480, 200, 'rgba(160,90,255,0.26)']], feature: { type: 'ring', x: 180, y: 110, r: 36, c: ['#ffffff', '#9a9aff', '#2a2a8a'], ring: 'rgba(255,255,255,0.6)' } },
];

function drawFeature(g, f) {
  g.save();
  if (f.type === 'sun') {
    const halo = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 3);
    halo.addColorStop(0, f.c[1] + 'cc');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, W, H);
    const body = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
    body.addColorStop(0, f.c[0]);
    body.addColorStop(0.6, f.c[1]);
    body.addColorStop(1, f.c[2]);
    g.fillStyle = body;
    g.beginPath();
    g.arc(f.x, f.y, f.r, 0, TAU);
    g.fill();
  } else {
    if (f.type === 'ring') {
      g.translate(f.x, f.y);
      g.rotate(-0.35);
      g.translate(-f.x, -f.y);
      g.strokeStyle = f.ring;
      g.lineWidth = 5;
      g.beginPath();
      g.ellipse(f.x, f.y, f.r * 1.9, f.r * 0.5, 0, Math.PI, TAU); // back half
      g.stroke();
    }
    const atm = g.createRadialGradient(f.x, f.y, f.r * 0.9, f.x, f.y, f.r * 1.5);
    atm.addColorStop(0, f.c[1] + '66');
    atm.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = atm;
    g.beginPath();
    g.arc(f.x, f.y, f.r * 1.5, 0, TAU);
    g.fill();
    const body = g.createRadialGradient(f.x - f.r * 0.4, f.y - f.r * 0.4, f.r * 0.1, f.x, f.y, f.r);
    body.addColorStop(0, f.c[0]);
    body.addColorStop(0.55, f.c[1]);
    body.addColorStop(1, f.c[2]);
    g.fillStyle = body;
    g.beginPath();
    g.arc(f.x, f.y, f.r, 0, TAU);
    g.fill();
    if (f.type === 'ring') {
      g.strokeStyle = f.ring;
      g.lineWidth = 5;
      g.beginPath();
      g.ellipse(f.x, f.y, f.r * 1.9, f.r * 0.5, 0, 0, Math.PI); // front half
      g.stroke();
    }
  }
  g.restore();
}

/** Renders a theme to two offscreen canvases: static sky (+feature) and a tileable nebula. */
export function buildTheme(theme) {
  const base = document.createElement('canvas');
  base.width = W * 2;
  base.height = H * 2;
  let g = base.getContext('2d');
  g.scale(2, 2);
  const lg = g.createLinearGradient(0, 0, 0, H);
  theme.sky.forEach((c, i) => lg.addColorStop(i / (theme.sky.length - 1), c));
  g.fillStyle = lg;
  g.fillRect(0, 0, W, H);
  if (theme.feature) drawFeature(g, theme.feature);

  const nebula = document.createElement('canvas');
  nebula.width = W;
  nebula.height = H;
  g = nebula.getContext('2d');
  for (const [x, y, r, col] of theme.blobs) {
    for (const dy of [-H, 0, H]) {
      const gr = g.createRadialGradient(x, y + dy, 0, x, y + dy, r);
      gr.addColorStop(0, col);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    }
  }
  return { base, nebula, tint: theme.tint, name: theme.name };
}

export const themeForLevel = (level) => (Math.max(1, level) - 1) % THEMES.length;
