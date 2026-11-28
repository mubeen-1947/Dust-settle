// Verifies the production build works as an installable, offline-capable web app.
// Usage: npm run build && node tests/pwa.mjs
import { preview } from 'vite';
import puppeteer from 'puppeteer-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = await preview({ root, logLevel: 'error', preview: { port: 5196, strictPort: true } });
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
let failed = false;
const check = (c, m) => {
  if (!c) failed = true;
  console.log(c ? 'ok  :' : 'FAIL:', m);
};
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewport({ width: 390, height: 780 });
  await page.goto('http://localhost:5196/', { waitUntil: 'load' });

  const manifest = await page.evaluate(async () => {
    const href = document.querySelector('link[rel=manifest]').href;
    return (await fetch(href)).json();
  });
  check(manifest.name === 'Nova Rift' && manifest.display === 'standalone' && manifest.orientation === 'portrait', 'manifest is valid');
  const icons = await Promise.all(manifest.icons.map((i) => page.evaluate((u) => fetch(u).then((r) => r.ok), new URL(i.src, 'http://localhost:5196/').href)));
  check(icons.every(Boolean), 'all manifest icons load');

  await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller === null ? false : true, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload({ waitUntil: 'load' });
  const controlled = await page.evaluate(() => !!navigator.serviceWorker.controller);
  check(controlled, 'service worker controls the page');

  // go offline and reload: the game must still start
  await page.setOfflineMode(true);
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.menu .btn.big', { timeout: 30000 });
  const menuText = await page.evaluate(() => document.querySelector('.logo-bottom').textContent);
  check(menuText === 'RIFT', 'game loads offline (menu visible)');
  check(errors.length === 0, 'no page errors: ' + errors.join(' | '));
} catch (e) {
  failed = true;
  console.error('pwa test crashed:', e);
} finally {
  await browser.close();
  await new Promise((r) => server.httpServer.close(r));
}
process.exit(failed ? 1 : 0);
