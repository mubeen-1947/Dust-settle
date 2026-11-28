// Generates every app icon / splash image from code (no design files needed).
// Usage: node scripts/make-icons.mjs   (needs Chrome or Edge installed)
import puppeteer from 'puppeteer-core';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => p && existsSync(p));
if (!CHROME) throw new Error('Chrome/Edge not found - set CHROME_PATH');

mkdirSync(path.join(root, 'public', 'icons'), { recursive: true });
mkdirSync(path.join(root, 'assets'), { recursive: true });

/** Runs in the browser: draws the artwork at `size` px. mode: full | foreground | background | splash */
function draw(size, mode) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const s = size;

  if (mode !== 'foreground') {
    const bg = g.createRadialGradient(s * 0.5, s * 0.35, s * 0.05, s * 0.5, s * 0.5, s * 0.8);
    bg.addColorStop(0, '#3a2a9a');
    bg.addColorStop(0.5, '#150f46');
    bg.addColorStop(1, '#06041a');
    g.fillStyle = bg;
    g.fillRect(0, 0, s, s);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(255,255,255,${0.2 + rnd() * 0.7})`;
      const r = rnd() < 0.1 ? s * 0.004 : s * 0.0018;
      g.beginPath();
      g.arc(rnd() * s, rnd() * s, r, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (mode === 'background') return c.toDataURL('image/png');

  // the fighter, scaled so it sits inside the maskable "safe zone" (~66%)
  const k = mode === 'splash' ? s * 0.0007 : s * 0.0011;
  const cx = s / 2;
  const cy = mode === 'splash' ? s * 0.42 : s * 0.5;
  g.save();
  g.translate(cx, cy);
  g.scale(k, k);

  // engine fire
  for (const dx of [-70, 70]) {
    const f = g.createLinearGradient(0, 150, 0, 420);
    f.addColorStop(0, 'rgba(255,240,170,0.95)');
    f.addColorStop(0.35, 'rgba(255,140,30,0.8)');
    f.addColorStop(1, 'rgba(255,60,0,0)');
    g.fillStyle = f;
    g.beginPath();
    g.moveTo(dx - 34, 150);
    g.lineTo(dx, 420);
    g.lineTo(dx + 34, 150);
    g.closePath();
    g.fill();
  }
  // wings
  for (const m of [-1, 1]) {
    g.save();
    g.scale(m, 1);
    const w = g.createLinearGradient(0, -40, 330, 190);
    w.addColorStop(0, '#6f86c4');
    w.addColorStop(1, '#1b2a5e');
    g.fillStyle = w;
    g.strokeStyle = '#5fd0ff';
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(40, -20);
    g.lineTo(330, 170);
    g.lineTo(330, 215);
    g.lineTo(60, 160);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }
  // fuselage
  const body = g.createLinearGradient(-60, 0, 60, 0);
  body.addColorStop(0, '#8f9ec0');
  body.addColorStop(0.5, '#f4f7ff');
  body.addColorStop(1, '#8f9ec0');
  g.fillStyle = body;
  g.beginPath();
  g.moveTo(0, -300);
  g.bezierCurveTo(70, -150, 78, 20, 70, 175);
  g.lineTo(-70, 175);
  g.bezierCurveTo(-78, 20, -70, -150, 0, -300);
  g.closePath();
  g.fill();
  // canopy / energy core
  const core = g.createRadialGradient(0, -100, 5, 0, -100, 70);
  core.addColorStop(0, '#ffffff');
  core.addColorStop(0.4, '#42b6ff');
  core.addColorStop(1, 'rgba(30,90,255,0)');
  g.fillStyle = core;
  g.beginPath();
  g.arc(0, -100, 70, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#0b2a66';
  g.beginPath();
  g.ellipse(0, -100, 24, 52, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();

  if (mode === 'splash') {
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.font = `900 ${s * 0.075}px Arial, sans-serif`;
    g.fillText('NOVA RIFT', s / 2, s * 0.8);
    g.fillStyle = 'rgba(190,205,255,0.85)';
    g.font = `700 ${s * 0.022}px Arial, sans-serif`;
    g.fillText('D E F E N D   T H E   V O I D', s / 2, s * 0.85);
  }
  return c.toDataURL('image/png');
}

const jobs = [
  ['public/icons/icon-192.png', 192, 'full'],
  ['public/icons/icon-512.png', 512, 'full'],
  ['public/icons/icon-maskable-512.png', 512, 'full'],
  ['public/icons/apple-touch-icon.png', 180, 'full'],
  ['public/icons/favicon-32.png', 32, 'full'],
  ['assets/icon-only.png', 1024, 'full'],
  ['assets/icon-foreground.png', 1024, 'foreground'],
  ['assets/icon-background.png', 1024, 'background'],
  ['assets/splash.png', 2732, 'splash'],
  ['assets/splash-dark.png', 2732, 'splash'],
];

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
try {
  const page = await browser.newPage();
  await page.setContent('<body></body>');
  await page.evaluate(`window.draw = ${draw.toString()}`);
  for (const [file, size, mode] of jobs) {
    const url = await page.evaluate((s, m) => window.draw(s, m), size, mode);
    writeFileSync(path.join(root, file), Buffer.from(url.split(',')[1], 'base64'));
    console.log('wrote', file);
  }
} finally {
  await browser.close();
}
