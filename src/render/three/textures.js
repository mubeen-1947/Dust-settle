import * as THREE from 'three';
import { TAU } from '../../core/math.js';

/** Procedural canvas textures - the game ships with no image assets. */
const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

const tex = (c, { srgb = true, repeat = false } = {}) => {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

/** Seeded PRNG so every build looks identical. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Hull plating: subtle panel seams, rivets, scratches. Colour map (multiplies vertex colours) + bump map. */
export function panelTextures() {
  const size = 256;
  const col = canvas(size, size);
  const bump = canvas(size, size);
  const g = col.getContext('2d');
  const b = bump.getContext('2d');
  const r = rng(7);
  g.fillStyle = '#e6e9ec';
  g.fillRect(0, 0, size, size);
  b.fillStyle = '#808080';
  b.fillRect(0, 0, size, size);
  for (let i = 0; i < 26; i++) {
    const x = r() * size;
    const y = r() * size;
    const w = 24 + r() * 80;
    const h = 16 + r() * 60;
    const shade = 232 + ((r() * 23) | 0);
    g.fillStyle = `rgb(${shade},${shade},${shade + 3})`;
    g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(20,24,30,0.28)';
    g.lineWidth = 1;
    g.strokeRect(x, y, w, h);
    const hv = 122 + ((r() * 14) | 0);
    b.fillStyle = `rgb(${hv},${hv},${hv})`;
    b.fillRect(x, y, w, h);
    b.strokeStyle = '#303030';
    b.lineWidth = 2;
    b.strokeRect(x, y, w, h);
  }
  for (let i = 0; i < 6; i++) {
    const y = (i + 0.5) * (size / 6);
    g.strokeStyle = 'rgba(10,14,20,0.3)';
    b.strokeStyle = '#505050';
    for (const ctx of [g, b]) {
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
  }
  for (let i = 0; i < 160; i++) {
    const x = r() * size;
    const y = r() * size;
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.fillRect(x, y, 1.6, 1.6);
    b.fillStyle = '#f0f0f0';
    b.fillRect(x, y, 2, 2);
  }
  for (let i = 0; i < 40; i++) {
    g.strokeStyle = `rgba(0,0,0,${0.06 + r() * 0.1})`;
    g.lineWidth = 0.8;
    g.beginPath();
    const x = r() * size;
    const y = r() * size;
    g.moveTo(x, y);
    g.lineTo(x + (r() - 0.5) * 50, y + (r() - 0.5) * 50);
    g.stroke();
  }
  return { map: tex(col, { repeat: true }), bump: tex(bump, { srgb: false, repeat: true }) };
}

/** Soft round glow used for sprites / halos. */
export function glowTexture() {
  const c = canvas(64, 64);
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.2, 'rgba(255,255,255,0.75)');
  gr.addColorStop(0.55, 'rgba(255,255,255,0.18)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return tex(c);
}

/** Thin ring for shockwaves. */
export function ringTexture() {
  const c = canvas(128, 128);
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 34, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,0)');
  gr.addColorStop(0.6, 'rgba(255,255,255,0.9)');
  gr.addColorStop(0.75, 'rgba(255,255,255,0.35)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return tex(c);
}

/** Embossed "$" coin face. */
export function coinFaceTexture() {
  const c = canvas(128, 128);
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(44, 40, 4, 64, 64, 64);
  gr.addColorStop(0, '#fff3a6');
  gr.addColorStop(0.5, '#ffc933');
  gr.addColorStop(1, '#b8700a');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(64, 64, 63, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.8)';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(64, 64, 52, 0, TAU);
  g.stroke();
  g.fillStyle = '#8f5206';
  g.font = '900 78px Inter, system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('$', 64, 70);
  return tex(c);
}

/** Banded / cloudy planet surface. `colors` = [light, mid, dark]. */
export function planetTexture(colors, seed = 1) {
  const w = 512;
  const h = 256;
  const c = canvas(w, h);
  const g = c.getContext('2d');
  const r = rng(seed * 977);
  const lg = g.createLinearGradient(0, 0, 0, h);
  lg.addColorStop(0, colors[2]);
  lg.addColorStop(0.5, colors[1]);
  lg.addColorStop(1, colors[2]);
  g.fillStyle = lg;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 160; i++) {
    g.fillStyle = r() < 0.5 ? colors[0] : colors[2];
    g.globalAlpha = 0.05 + r() * 0.16;
    g.beginPath();
    g.ellipse(r() * w, r() * h, 30 + r() * 120, 2 + r() * 14, 0, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
  return tex(c);
}

/** Equirectangular deep-space backdrop painted from a theme. */
export function skyTexture(theme) {
  const w = 1024;
  const h = 512;
  const c = canvas(w, h);
  const g = c.getContext('2d');
  const lg = g.createLinearGradient(0, 0, 0, h);
  theme.sky.forEach((col, i) => lg.addColorStop(i / (theme.sky.length - 1), col));
  g.fillStyle = lg;
  g.fillRect(0, 0, w, h);
  const r = rng(theme.name.length * 131);
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.8;
  for (let i = 0; i < Math.round(theme.blobs.length * 1.5); i++) {
    const [, , rad, colr] = theme.blobs[i % theme.blobs.length];
    const x = r() * w;
    const y = h * (0.2 + r() * 0.65);
    const rr = rad * (0.6 + r() * 0.8);
    for (const dx of [-w, 0, w]) {
      const gr = g.createRadialGradient(x + dx, y, 0, x + dx, y, rr);
      gr.addColorStop(0, colr);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(x + dx - rr, y - rr, rr * 2, rr * 2);
    }
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = `rgba(255,255,255,${0.25 + r() * 0.75})`;
    const s = r() < 0.04 ? 1.8 : 0.9;
    g.fillRect(r() * w, r() * h, s, s);
  }
  return tex(c);
}

/** Rocky surface for asteroids. */
export function rockTexture() {
  const c = canvas(256, 256);
  const g = c.getContext('2d');
  const r = rng(99);
  g.fillStyle = '#6b6258';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 400; i++) {
    const v = 70 + ((r() * 80) | 0);
    g.fillStyle = `rgba(${v},${v - 6},${v - 14},${0.12 + r() * 0.2})`;
    g.beginPath();
    g.arc(r() * 256, r() * 256, 3 + r() * 22, 0, TAU);
    g.fill();
  }
  for (let i = 0; i < 40; i++) {
    const x = r() * 256;
    const y = r() * 256;
    const s = 4 + r() * 14;
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath();
    g.arc(x, y, s, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.1)';
    g.beginPath();
    g.arc(x - s * 0.2, y - s * 0.2, s * 0.8, 0, TAU);
    g.fill();
  }
  return tex(c, { repeat: true });
}
