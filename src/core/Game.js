import { MAX_LEVEL, BOSS_EVERY } from '../config.js';
import { Storage } from './Storage.js';
import { Effects } from '../systems/Effects.js';
import { World } from '../systems/World.js';
import { Renderer } from '../render/Renderer.js';
import { InputController } from '../input/InputController.js';
import { AudioManager } from '../audio/AudioManager.js';
import { UI } from '../ui/UI.js';
import { themeForLevel } from '../render/Themes.js';
import * as Hangar from './Hangar.js';

const PLAY_STATES = new Set(['playing', 'bossIntro', 'boss']);
const MAX_FRAME = 0.25; // longest real frame we simulate (slower frames just run slower)
const STEP = 1 / 30; // simulation sub-step: keeps physics stable at any frame rate

/** Orchestrates the state machine, the game loop and all subsystems. */
export class Game {
  constructor(glCanvas, hudCanvas, stage) {
    this.ac = new AbortController();
    this.storage = new Storage();
    this.audio = new AudioManager(this.storage.settings);
    this.fx = new Effects();
    this.fx.shakeEnabled = this.storage.settings.shake;
    this.world = new World(this.fx, this.audio);
    this.renderer = new Renderer(glCanvas, hudCanvas, stage);
    this.renderer.setQuality(this.storage.settings.hq);
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.input = new InputController(hudCanvas, () => this.world.player, {
      gesture: () => this.onGesture(),
      isPlaying: () => PLAY_STATES.has(this.state),
      pause: () => (this.state === 'paused' ? this.resume() : this.pause()),
    });
    this.ui = new UI(stage, {
      play: () => this.play(),
      continueRun: () => this.play(this.checkpoint()),
      resume: () => this.resume(),
      pause: () => this.pause(),
      restart: () => this.restart(),
      menu: () => this.toMenu(),
      next: () => this.nextLevel(),
      toggleMute: () => this.toggleMute(),
      setting: (k, v) => this.setSetting(k, v),
      resetProgress: () => this.resetProgress(),
      data: () => this.storage.data,
      planeSprite: (i) => this.renderer.planePreview(i),
      buyPlane: (id) => this.hangarAction(Hangar.buyPlane(this.storage.data, id), 'powerup'),
      selectPlane: (id) => this.hangarAction(Hangar.selectPlane(this.storage.data, id), 'click'),
      buyUpgrade: (id, key) => this.hangarAction(Hangar.buyUpgrade(this.storage.data, id, key), 'coin'),
      click: () => this.audio.play('click'),
      install: () => this.installApp(),
    });

    this.state = 'menu';
    this.prevState = 'menu';
    this.banner = null;
    this.introTimer = 0;
    this.runBanked = true;
    this.audioReady = false;
    this.raf = 0;
    this.last = 0;
    this.renderEnabled = true; // tests switch drawing off to simulate quickly in software WebGL
    this.frame = this.frame.bind(this);

    const w = this.world;
    w.events.levelComplete = () => this.onLevelComplete();
    w.events.gameOver = () => this.onGameOver();
    w.events.bossWarning = () => this.onBossWarning();
    w.events.wave = (n, total, name) => this.onWave(n, total, name);

    const opt = { signal: this.ac.signal };
    window.addEventListener('resize', () => this.renderer.resize(), opt);
    window.addEventListener('orientationchange', () => setTimeout(() => this.renderer.resize(), 120), opt);
    window.addEventListener('blur', () => this.pause(), opt);
    window.addEventListener('pagehide', () => this.bankProgress(), opt);
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) {
          this.pause();
          this.audio.suspend();
          this.storage.save();
        } else if (this.state !== 'paused') this.audio.resume();
      },
      opt,
    );

    this.applyLoadout();
    this.ui.syncSettings(this.storage.settings);
    this.ui.setMenuStats(this.storage.data);
    this.ui.show('menu');
  }

  start() {
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.ac.abort();
    this.input.destroy();
    this.audio.destroy();
  }

  // ------------------------------------------------------------ loop
  frame(now) {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(MAX_FRAME, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const steps = Math.max(1, Math.ceil(dt / STEP));
    for (let i = 0; i < steps; i++) this.update(dt / steps);
    if (this.renderEnabled) this.render(dt);
  }

  update(dt) {
    const s = this.state;
    if (s === 'paused') return;
    this.renderer.update(dt);
    if (PLAY_STATES.has(s)) {
      this.world.update(dt, this.input);
      if (this.banner) {
        this.banner.t += dt;
        if (this.banner.t >= this.banner.dur) this.banner = null;
      }
      if (s === 'bossIntro') {
        this.introTimer -= dt;
        if (this.introTimer <= 0) {
          this.world.levels.beginBoss();
          this.state = 'boss';
        }
      }
    } else {
      this.world.updateIdle(dt);
    }
  }

  render(dt = 1 / 60) {
    const s = this.state;
    this.renderer.render({
      dt,
      world: this.world,
      mode: s === 'menu' ? 'menu' : 'play',
      banner: this.banner && { title: this.banner.title, sub: this.banner.sub, stage: this.banner.stage, k: this.banner.t / this.banner.dur },
      warning: s === 'bossIntro',
    });
  }

  // ------------------------------------------------------------ audio / settings
  onGesture() {
    if (!this.audioReady) {
      this.audioReady = this.audio.unlock();
      if (this.audioReady) this.audio.startMusic();
    } else if (this.state !== 'paused') this.audio.resume();
  }

  toggleMute() {
    const s = this.storage.settings;
    const on = !s.music && !s.sfx;
    this.setSetting('music', on);
    this.setSetting('sfx', on);
  }

  setSetting(key, value) {
    const s = this.storage.settings;
    if (!(key in s) || typeof value !== 'boolean') return;
    s[key] = value;
    if (key === 'music') this.audio.setMusic(value);
    else if (key === 'sfx') this.audio.setSfx(value);
    else if (key === 'shake') this.fx.shakeEnabled = value;
    else if (key === 'hq') this.renderer.setQuality(value);
    this.storage.save();
    this.ui.syncSettings(s);
    this.audio.play('click');
  }

  resetProgress() {
    this.storage.reset();
    this.audio.settings = this.storage.settings;
    this.audio.setMusic(true);
    this.audio.setSfx(true);
    this.fx.shakeEnabled = true;
    this.renderer.setQuality(this.storage.settings.hq);
    this.applyLoadout();
    this.ui.syncSettings(this.storage.settings);
    this.ui.setMenuStats(this.storage.data);
    this.ui.refreshHangar();
  }

  // ------------------------------------------------------------ install (PWA)
  setInstallPrompt(evt) {
    this.installEvt = evt;
    this.ui.setInstallAvailable(!!evt);
  }

  async installApp() {
    const evt = this.installEvt;
    if (!evt) return;
    evt.prompt();
    try {
      await evt.userChoice;
    } catch {
      /* dismissed */
    }
    this.setInstallPrompt(null); // a prompt can only be used once
  }

  // ------------------------------------------------------------ hangar
  /** Push the equipped plane's traits + upgrades into the world. */
  applyLoadout() {
    const id = this.storage.data.planes.selected;
    this.world.setLoadout(Hangar.planeIndex(id), Hangar.planeStats(this.storage.data, id));
    if (this.state === 'menu') this.world.startRun(); // refresh the menu ship
  }

  applyLoadoutOnly() {
    const id = this.storage.data.planes.selected;
    this.world.setLoadout(Hangar.planeIndex(id), Hangar.planeStats(this.storage.data, id));
  }

  hangarAction(ok, sound) {
    if (!ok) return false;
    this.storage.save();
    this.audio.play(sound, { pitch: 4 });
    this.applyLoadout();
    this.ui.setMenuStats(this.storage.data);
    return true;
  }

  // ------------------------------------------------------------ transitions
  /** Start a run at `level` (checkpoints are every BOSS_EVERY levels). */
  play(level = 1) {
    this.onGesture();
    this.audio.play('click');
    this.bankProgress();
    this.applyLoadoutOnly();
    this.world.startRun();
    this.runBanked = false;
    this.beginLevel(level);
  }

  checkpoint() {
    return Math.floor((this.storage.data.bestLevel - 1) / BOSS_EVERY) * BOSS_EVERY + 1;
  }

  restart() {
    this.play();
  }

  beginLevel(n) {
    this.world.startLevel(n);
    this.renderer.setTheme(themeForLevel(n));
    const d = this.storage.data;
    if (n > d.bestLevel) {
      d.bestLevel = n;
      this.storage.save();
    }
    const bigBoss = n % BOSS_EVERY === 0;
    this.audio.setIntense(false);
    this.banner = {
      title: bigBoss ? `LEVEL ${n} - BOSS STAGE` : `LEVEL ${n}`,
      sub: n === 1 ? (this.touch ? 'Touch & hold to fire - drag to fly' : 'Arrow keys to fly - hold SPACE to fire') : '5 waves - a boss awaits at the end',
      stage: this.renderer.stageName,
      t: 0,
      dur: 2.4,
    };
    this.state = 'playing';
    this.ui.hide();
    this.ui.setHudButtons(true);
  }

  nextLevel() {
    this.audio.play('click');
    this.beginLevel(this.world.level + 1);
  }

  onBossWarning() {
    this.state = 'bossIntro';
    this.introTimer = 3.2;
    this.banner = null;
    this.audio.play('bossWarning');
    this.audio.setIntense(true);
    this.fx.addShake(4);
  }

  onWave(n, total, name) {
    this.banner = { title: `WAVE ${n}/${total}`, sub: name, t: 0, dur: 1.8, wave: true };
    this.audio.play(n === total ? 'bossAttack' : 'wave');
  }

  onLevelComplete() {
    const w = this.world;
    const bonus = w.level * 250 + w.player.hp * 100;
    w.score += bonus;
    this.bankProgress();
    this.ui.setHudButtons(false);
    if (w.level >= MAX_LEVEL) {
      this.state = 'victory';
      this.audio.play('victory');
      this.ui.setEnd('victory', this.endStats());
      this.ui.show('victory');
      return;
    }
    this.state = 'levelcomplete';
    this.banner = null;
    this.audio.play('levelup');
    this.ui.setLevelComplete({ level: w.level, kills: w.levelKills, coins: w.levelCoins, bonus, score: Math.floor(w.score) });
    this.ui.show('levelcomplete');
  }

  onGameOver() {
    this.state = 'gameover';
    this.banner = null;
    const prevBest = this.storage.data.highScore;
    this.bankProgress();
    this.ui.setHudButtons(false);
    this.ui.setEnd('gameover', this.endStats(prevBest));
    this.ui.show('gameover');
  }

  endStats(prevBest = this.storage.data.highScore) {
    const w = this.world;
    const score = Math.floor(w.score);
    return { score, level: w.level, kills: w.kills, coins: w.coins, best: Math.max(prevBest, score), newBest: score > prevBest };
  }

  /** Persist run results exactly once per run (run coins join the saved total). */
  bankProgress() {
    if (this.runBanked) return;
    const w = this.world;
    const d = this.storage.data;
    d.totalCoins = Math.min(1e9, d.totalCoins + w.coins);
    d.highScore = Math.max(d.highScore, Math.floor(w.score));
    this.runBanked = true;
    this.storage.save();
    this.ui.setMenuStats(d);
  }

  pause() {
    if (!PLAY_STATES.has(this.state)) return;
    this.prevState = this.state;
    this.state = 'paused';
    this.input.reset();
    this.ui.setHudButtons(false);
    this.ui.show('pause');
    this.audio.suspend();
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = this.prevState;
    this.ui.hide();
    this.ui.setHudButtons(true);
    this.audio.resume();
  }

  toMenu() {
    this.audio.play('click');
    this.bankProgress();
    this.state = 'menu';
    this.applyLoadout();
    this.renderer.setTheme(0);
    this.banner = null;
    this.audio.setIntense(false);
    this.audio.resume();
    this.ui.setHudButtons(false);
    this.ui.setMenuStats(this.storage.data);
    this.ui.show('menu');
  }
}
