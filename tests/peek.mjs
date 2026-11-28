// Dev helper: boots the game in headless Chrome (software WebGL), flies the ship and
// saves screenshots to tests/shots. Usage: node tests/peek.mjs   (HQ=1 for bloom)
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shots = path.join(root, 'tests', 'shots');
mkdirSync(shots, { recursive: true });
const hq = !!process.env.HQ;

const server = await createServer({ root, logLevel: 'error', server: { port: 5198, strictPort: true } });
await server.listen();
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const errors = [];
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 780, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) errors.push(`${m.type()}: ${m.text()}`);
  });
  await page.evaluateOnNewDocument((hq) => localStorage.setItem('nova-rift:v1', JSON.stringify({ settings: { hq } })), hq);
  await page.goto('http://localhost:5198/', { waitUntil: 'load' });
  await page.waitForFunction('window.__game', { timeout: 90000 });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const run = (code) => page.evaluate(`(() => { const g = window.__game, w = g.world; ${code} })()`);
  const shot = (n) => page.screenshot({ path: path.join(shots, n + '.png') });

  await sleep(1500);
  await shot('p0-menu');
  await run('g.play(); g.banner = null; w.player.hp = 6;');
  await sleep(500);
  await run("w.buffs.shield = 0; g.input.firing = true; g.input.axisY = -1; setInterval(() => { w.player.hp = 6; }, 100);");
  await sleep(2500);
  await shot('p1-flying-forward');
  await run('g.input.axisY = 0; g.input.axisX = 1;');
  await sleep(900);
  await shot('p2-flying-right');
  await run('g.input.axisX = 0;');
  await run("w.enemies.clear(); w.formations.length = 0; w.spawnFormation('circle', 14);");
  await sleep(4000);
  await shot('p3-circle');
  await run("g.beginLevel(5); g.banner = null; w.levels.waveIndex = 99; w.levels.delay = 0;");
  await page.waitForFunction("window.__game.state === 'boss'", { timeout: 60000 });
  await sleep(3000);
  await shot('p4-boss');
  console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no errors');
} catch (e) {
  console.error('peek crashed:', e);
  console.log(errors.join('\n'));
} finally {
  await browser.close();
  await server.close();
}
