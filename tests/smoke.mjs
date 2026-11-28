// Headless smoke test: boots the dev server, drives the game through its states
// and fails on any console/page error. Run with: npm test
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shots = process.env.SHOTS_DIR || path.join(root, 'tests', 'shots');
mkdirSync(shots, { recursive: true });

const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(Boolean);

const server = await createServer({ root, logLevel: 'error', server: { port: 5199, strictPort: true } });
await server.listen();
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
let failed = false;
const check = (cond, msg) => {
  if (!cond) {
    failed = true;
    console.error('FAIL:', msg);
  } else console.log('ok  :', msg);
};

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(`console.${m.type()}: ${m.text()}`);
  });
  // software WebGL is slow: use the light graphics path unless a test sets its own save,
  // and keep drawing off except while taking screenshots
  await page.evaluateOnNewDocument(() => {
    window.__noRender = true;
    if (!localStorage.getItem('nova-rift:v1')) localStorage.setItem('nova-rift:v1', JSON.stringify({ settings: { hq: false } }));
  });
  await page.goto('http://localhost:5199/', { waitUntil: 'load' });
  await page.waitForFunction('window.__game', { timeout: 90000 });
  const G = (expr) => page.evaluate(`(() => { const g = window.__game, w = g.world; return ${expr}; })()`);
  const until = async (expr, ms = 25000) => {
    try {
      await page.waitForFunction(`(() => { const g = window.__game, w = g.world; return ${expr}; })()`, { timeout: ms, polling: 100 });
      return true;
    } catch {
      return false;
    }
  };
  const shot = async (n) => {
    await page.evaluate('window.__game.renderEnabled = true');
    await sleep(900);
    await page.screenshot({ path: path.join(shots, n + '.png') });
    await page.evaluate('window.__game.renderEnabled = false');
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  await sleep(600);
  await shot('01-menu');
  check((await G('g.state')) === 'menu', 'starts on menu');

  await page.click('.menu .btn.big');
  await sleep(300);
  check((await G('g.state')) === 'playing', 'Play starts the game');
  // ---- controls
  // 1) mouse never steers or fires
  await sleep(2600);
  const m0 = await G('({ x: w.player.x, y: w.player.y, f: g.input.firing })');
  await page.mouse.move(40, 300);
  await page.mouse.move(350, 200);
  await page.mouse.down();
  await sleep(300);
  const m1 = await G('({ x: w.player.x, y: w.player.y, f: g.input.firing, b: w.bullets.active.length })');
  await page.mouse.up();
  check(m1.x === m0.x && m1.y === m0.y && !m1.f && m1.b === 0, 'mouse cursor does not move or fire the ship ' + JSON.stringify([m0, m1]));
  await shot('02-level1');
  check((await G('w.enemies.active.length')) > 0, 'enemies spawned');

  // 2) SPACE fires only while held
  await page.keyboard.down('Space');
  await sleep(500);
  check((await G('g.input.firing && w.bullets.active.length > 0')), 'holding SPACE fires');
  await page.keyboard.up('Space');
  await sleep(1500);
  check((await G('!g.input.firing && w.bullets.active.length === 0')), 'releasing SPACE stops firing');

  // 3) arrow keys fly the ship in all four directions
  const pos = () => G('({ x: w.player.x, y: w.player.y })');
  const hold = async (key, ms) => {
    await page.keyboard.down(key);
    await sleep(ms);
    await page.keyboard.up(key);
  };
  const k0 = await pos();
  await hold('ArrowRight', 500);
  const k1 = await pos();
  check(k1.x > k0.x + 40 && Math.abs(k1.y - k0.y) < 2, 'ArrowRight moves right');
  await hold('ArrowLeft', 500);
  const k2 = await pos();
  check(k2.x < k1.x - 40, 'ArrowLeft moves left');
  await hold('ArrowUp', 500);
  const k3 = await pos();
  check(k3.y < k2.y - 40, 'ArrowUp flies forward (' + k2.y.toFixed(0) + ' -> ' + k3.y.toFixed(0) + ')');
  await hold('ArrowDown', 600);
  const k4 = await pos();
  check(k4.y > k3.y + 40, 'ArrowDown flies backward');
  await hold('ArrowUp', 2500);
  check((await G('w.player.y')) >= 299, 'forward flight is limited to the play area');

  // 4) touch: touch = fire, drag = move, lift = stop
  await page.evaluate('(() => { const g = window.__game; g.world.player.x = 180; g.world.player.y = 532; })()');
  await sleep(100);
  const cdp = await page.createCDPSession();
  const before = await pos();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 600 }] });
  await sleep(150);
  check((await G('g.input.firing')), 'touching the screen starts firing');
  for (let i = 0; i < 10; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195 - i * 12, y: 600 - i * 6 }] });
    await sleep(40);
  }
  await sleep(300);
  const after = await pos();
  check(after.x < before.x - 30 && after.y < before.y - 15, 'touch drag moves the ship (dx=' + (after.x - before.x).toFixed(0) + ', dy=' + (after.y - before.y).toFixed(0) + ')');
  check((await G('g.input.firing && w.bullets.active.length > 0')), 'still firing while the finger is down');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(1400);
  check((await G('!g.input.firing && w.bullets.active.length === 0')), 'lifting the finger stops firing');

  // pause / resume
  await page.keyboard.press('p');
  check((await G('g.state')) === 'paused', 'P pauses');
  await shot('03-pause');
  await page.click('.panel:not(.hidden) .btn.primary');
  check((await G('g.state')) === 'playing', 'Resume works');

  // play a level with an autopilot that tracks the nearest enemy
  const autopilot = async (ms) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      await page.evaluate(`(() => { const w = window.__game.world; let best = null;
        for (const e of w.enemies.active) if (!best || e.y > best.y) best = e;
        const inp = window.__game.input; inp.axisX = 0; inp.axisY = 0; inp.firing = true; inp.targetX = best ? best.x : 180; inp.targetY = w.player.y; w.player.invuln = 5; })()`);
      await sleep(100);
    }
  };
  await autopilot(9000);
  await shot('04-combat');
  check((await G('w.kills')) > 5, `autopilot kills enemies (kills=${await G('w.kills')})`);
  check((await G('w.coins')) > 0, `coins collected (${await G('w.coins')})`);

  // 5 waves per level: next wave only after the previous is cleared, banner per wave, then boss warning
  await page.evaluate("window.__game.play()");
  const seen = [];
  const banners = [];
  let sawWarningBeforeBoss = false;
  for (let i = 0, still = 0; i < 400; i++) {
    const st = await G("({ cw: w.levels.currentWave, n: w.enemyCount, st: g.state, b: g.banner && g.banner.title, boss: !!w.boss, ws: w.levels.waveIndex })");
    if (st.cw && seen[seen.length - 1] !== st.cw) seen.push(st.cw);
    if (st.b && st.b.startsWith("WAVE") && banners[banners.length - 1] !== st.b) banners.push(st.b);
    if (st.st === "bossIntro") { sawWarningBeforeBoss = !st.boss; break; }
    still = st.n > 0 ? still + 1 : 0;
    if (still >= 3) await page.evaluate("(() => { const w = window.__game.world; w.player.invuln = 99; for (const e of [...w.enemies.active]) w.killEnemy(e, true); })()");
    await sleep(120);
  }
  check(JSON.stringify(seen) === "[1,2,3,4,5]", "waves run 1..5 in order: " + JSON.stringify(seen));
  check(JSON.stringify(banners) === JSON.stringify(["WAVE 1/5","WAVE 2/5","WAVE 3/5","WAVE 4/5"]), "wave banners shown: " + JSON.stringify(banners));
  check(sawWarningBeforeBoss, "boss warning appears before the wave-5 boss");
  await shot("07a-wave5-warning");
  await sleep(3800);
  check((await G("g.state === \"boss\" && !!w.boss")), "wave 5 boss spawns after the warning");
  await shot("07b-wave5-boss");
  await page.evaluate("window.__game.play()");
  await sleep(300);

  // formations: no firing, shielded ship so only spawning is being tested
  await page.evaluate("(() => { const g = window.__game; g.input.firing = false; g.input.targetX = null; g.world.buffs.shield = 999; })()");

  // each formation visual
  for (const k of ['circle', 'arc', 'spiral', 'wave', 'v', 'random', 'line']) {
    await page.evaluate(`(() => { const w = window.__game.world; w.enemies.clear(); w.formations.length = 0; w.levels.waveIndex = 99; w.spawnFormation('${k}', 14); })()`);
    await sleep(2800);
    await shot('f-' + k);
    check((await G('w.enemyCount')) > 3, `formation ${k} spawns`);
  }

  // power-ups
  await page.evaluate(`(() => { const w = window.__game.world; for (const k of ['rapid','double','shield','coinx','damage']) w.applyPowerup(k); w.player.hp = 2; w.applyPowerup('health'); })()`);
  await sleep(500);
  await shot('05-powerups');
  check((await G('w.player.hp')) === 3, 'health power-up works');

  // level completion -> next level screen
  await page.evaluate(`(() => { const w = window.__game.world; w.enemies.clear(); w.formations.length = 0; w.levels.waveIndex = 99; w.levels.bossState = 'active'; w.levels.bossDefeated = true; })()`);
  await until("g.state === 'levelcomplete'");
  check((await G('g.state')) === 'levelcomplete', 'level completes (state=' + (await G('g.state')) + ', boss=' + (await G('!!w.boss')) + ', enemies=' + (await G('w.enemyCount')) + ')');
  await shot('06-levelcomplete');
  await page.click('.panel:not(.hidden) .btn.primary');
  check((await G('w.level')) === 2, 'next level starts');

  // boss stage
  await page.evaluate(`(() => { const g = window.__game; g.world.startLevel(5); g.banner = null; })()`);
  await sleep(500);
  await page.evaluate(`(() => { const w = window.__game.world; w.levels.waveIndex = 99; w.levels.delay = 0; w.player.hp = 5; })()`);
  await until("g.state === 'bossIntro'");
  check((await G('g.state')) === 'bossIntro', 'boss warning state');
  await shot('07-boss-warning');
  await until("g.state === 'boss' && !!w.boss");
  check((await G('g.state')) === 'boss' && (await G('!!w.boss')), 'boss battle begins');
  for (let phase = 0; phase < 3; phase++) {
    await page.evaluate(`(() => { const w = window.__game.world; w.player.invuln = 99; w.player.x = 20; window.__game.input.targetX = 20; if (w.boss) w.boss.hp = w.boss.maxHp * [0.9, 0.5, 0.3][${phase}]; })()`);
    await sleep(3500);
    await shot('08-boss-phase' + (phase + 1));
  }
  await page.evaluate(`(() => { const w = window.__game.world; w.player.invuln = 99; w.damageEnemy(w.boss, 1e9, w.boss.x, w.boss.y); })()`);
  await until("g.state === 'levelcomplete'", 40000);
  check((await G('g.state')) === 'levelcomplete', 'boss defeat completes level');
  await shot('09-boss-defeated');

  // game over
  await page.evaluate(`(() => { const g = window.__game; g.nextLevel(); g.world.buffs.shield = 0; g.world.player.invuln = 0; g.world.player.hp = 1; g.world.hurtPlayer(); })()`);
  await until("g.state === 'gameover'");
  check((await G('g.state')) === 'gameover', 'game over reached');
  await shot('10-gameover');
  await page.click('.panel:not(.hidden) .btn.secondary');
  await sleep(300);
  check((await G('g.state')) === 'menu', 'back to main menu');
  const saved = await page.evaluate('JSON.parse(localStorage.getItem("nova-rift:v1"))');
  check(saved && saved.highScore > 0 && saved.totalCoins > 0 && saved.bestLevel >= 5, `progress saved ${JSON.stringify(saved)}`);

  // ---- stages: every level has different scenery
  const themes = [];
  for (const n of [1, 2, 3, 4, 5]) {
    await page.evaluate("(() => { const g = window.__game; g.beginLevel(" + n + "); })()");
    await sleep(1700);
    themes.push(await G("g.renderer.stageName + '#' + g.renderer.themeIndex"));
    if (n === 3 || n === 4) await shot("14-stage-" + n);
  }
  check(new Set(themes).size === 5, "each level has a different stage: " + themes.join(" | "));
  check((await G("g.banner === null || g.banner.wave === true || g.banner.stage === g.renderer.stageName")), "level banner shows the stage name");
  await page.evaluate("window.__game.toMenu()");
  await sleep(300);

  // ---- hangar: unlock / upgrade / equip
  const clickText = (t) => page.evaluate((t) => {
    const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim().startsWith(t) && !x.closest(".screen.hidden"));
    if (!b) throw new Error("no button " + t);
    b.click();
  }, t);
  await page.evaluate("(() => { const g = window.__game; g.storage.data.totalCoins = 1000; g.ui.setMenuStats(g.storage.data); })()");
  await clickText("Hangar");
  await sleep(400);
  check((await G("g.ui.current")) === "hangar", "menu opens the Hangar");
  await shot("15-hangar-falcon");
  await page.click(".plane-stage .icon-btn[aria-label='Next plane']");
  await sleep(200);
  check((await page.evaluate("document.querySelector('.hangar .btn.primary').textContent")).startsWith("Unlock - 300"), "Viper shows unlock price 300");
  check((await page.evaluate("document.querySelector('.upg-btn').disabled")), "upgrades locked until the plane is bought");
  await shot("16-hangar-locked");
  await clickText("Unlock");
  await sleep(200);
  check((await G("g.storage.data.planes.owned.includes('viper') && g.storage.data.totalCoins === 700")), "buying Viper spends 300 coins");
  await page.click(".upg-btn");
  await sleep(150);
  check((await G("g.storage.data.planes.upgrades.viper.damage === 1 && g.storage.data.totalCoins < 700")), "upgrading damage costs coins and raises level");
  await clickText("Equip");
  check((await G("g.storage.data.planes.selected === 'viper'")), "Viper equipped");
  await shot("17-hangar-viper");
  // cannot afford the Omega plane
  for (let i = 0; i < 9; i++) await page.click(".plane-stage .icon-btn[aria-label='Next plane']");
  check((await page.evaluate("document.querySelector('.hangar .btn.primary').disabled")), "unaffordable plane cannot be unlocked");
  await clickText("Back");
  await sleep(400);
  check((await G("g.ui.current")) === "menu", "Back returns to menu");
  // settings -> hangar -> back -> settings
  await clickText("Settings");
  await sleep(300);
  await clickText("Hangar - Planes");
  await sleep(300);
  check((await G("g.ui.current")) === "hangar", "Settings links to the Hangar");
  await clickText("Back");
  await sleep(300);
  check((await G("g.ui.current")) === "settings", "Hangar returns to Settings");
  await clickText("Back");
  await sleep(300);
  check((await G("g.ui.current")) === "menu", "Settings returns to menu");

  // equipped plane drives gameplay
  await page.evaluate("window.__game.play()");
  await sleep(2800);
  check((await G("w.planeIndex === 1 && w.stats.fireRate > 1.19 && w.stats.damage > 1")), "equipped Viper applies its stats in-game");
  await shot("18-viper-ingame");
  await page.evaluate("window.__game.toMenu()");

  // contact sheet of all 11 plane sprites
  const sheet = await page.evaluate("(() => { const S = window.__game.renderer.previews; const c = document.createElement('canvas'); c.width = 168 * 6; c.height = 192 * 2; const x = c.getContext('2d'); x.fillStyle = '#0a0720'; x.fillRect(0, 0, c.width, c.height); S.forEach((s, i) => x.drawImage(s, (i % 6) * 168, Math.floor(i / 6) * 192, 168, 192)); return c.toDataURL('image/png'); })()");
  (await import("node:fs")).writeFileSync(path.join(shots, "19-all-planes.png"), Buffer.from(sheet.split(",")[1], "base64"));

  // tampered save is sanitised
  await page.evaluateOnNewDocument(() => {
    if (sessionStorage.getItem("tamper")) return;
    sessionStorage.setItem("tamper", "1");
    localStorage.setItem("nova-rift:v1", JSON.stringify({ highScore: 5, planes: { owned: ["hax", "omega", 5], selected: "ghost", upgrades: { omega: { damage: 999, fireRate: -4, evil: 1 } } } }));
  });
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction("window.__game");
  const pl = await G("g.storage.data.planes");
  check(JSON.stringify(pl.owned) === '["falcon","omega"]' && pl.selected === "falcon" && pl.upgrades.omega.damage === 10 && pl.upgrades.omega.fireRate === 0 && !("evil" in pl.upgrades.omega), "tampered save sanitised: " + JSON.stringify(pl));
  await page.evaluate("localStorage.clear()");
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction("window.__game");
  await page.evaluate("(() => { const g = window.__game; g.storage.data.totalCoins = 5000; g.storage.data.bestLevel = 6; g.storage.save(); g.ui.setMenuStats(g.storage.data); })()");

  // continue button + high-level balance
  check((await page.evaluate('document.querySelector(".menu .btn.secondary:not(.gone)").textContent')).startsWith("Continue"), "menu offers Continue from checkpoint");
  await page.evaluate('window.__game.play(5000)');
  await sleep(4200);
  const hi = await G("({ lvl: w.level, hits: Math.ceil(w.enemies.active.filter(e=>!e.isBoss)[0]?.maxHp / Math.ceil((2+w.player.weaponLevel)*(1+(w.hpScale-1)*0.35))), maxHp: Math.max(0,...w.enemies.active.map(e=>e.maxHp)) })");
  check(hi.lvl === 5000 && hi.hits >= 1 && hi.hits <= 8, "level 5000 hits-to-kill sane: " + JSON.stringify(hi));
  await autopilot(5000);
  await shot("13-level5000");
  check((await G("w.kills")) > 0, "level 5000 is killable (kills=" + (await G("w.kills")) + ")");

  // victory screen
  await page.evaluate(`(() => { const g = window.__game; g.play(); g.world.startLevel(10000); g.world.levels.waveIndex = 99; g.world.levels.bossDefeated = true; })()`);
  await until("g.state === 'victory'");
  check((await G('g.state')) === 'victory', 'victory reached');
  await shot('11-victory');

  // settings
  await page.evaluate('window.__game.toMenu()');
  await sleep(400);
  await page.evaluate("[...document.querySelectorAll('.menu button')].find((b) => b.textContent === 'Settings').click()");
  await sleep(400);
  await shot('12-settings');
  check(errors.length === 0, 'no console errors: ' + errors.join(' | '));
} catch (e) {
  failed = true;
  console.error('Test crashed:', e);
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
