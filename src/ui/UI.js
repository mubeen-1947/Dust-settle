/**
 * DOM overlay screens. Every string goes through textContent (never innerHTML),
 * and elements are built once and updated in place.
 */
import { HangarScreen } from './HangarScreen.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function h(tag, cls, text, attrs) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined && text !== null) el.textContent = text;
  if (attrs) for (const k in attrs) el.setAttribute(k, attrs[k]);
  return el;
}

function icon(paths) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'icon');
  for (const d of paths) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  }
  return svg;
}

const ICON_SOUND_ON = ['M4 9v6h4l5 4V5L8 9H4z', 'M16 8.5a5 5 0 0 1 0 7', 'M18.5 6a8.5 8.5 0 0 1 0 12'];
const ICON_SOUND_OFF = ['M4 9v6h4l5 4V5L8 9H4z', 'M17 9l5 6', 'M22 9l-5 6'];
const ICON_PAUSE = ['M8 5v14', 'M16 5v14'];

function button(label, cls, onClick) {
  const b = h('button', 'btn ' + cls, label, { type: 'button' });
  b.addEventListener('click', onClick);
  return b;
}

function statRow(label) {
  const row = h('div', 'stat-row');
  row.appendChild(h('span', 'stat-label', label));
  const v = h('span', 'stat-value', '0');
  row.appendChild(v);
  return { row, v };
}

export class UI {
  constructor(stage, handlers) {
    this.stage = stage;
    this.hd = handlers;
    this.screens = {};
    this.current = null;
    this.prev = null;
    this.resetArmed = false;
    this.stack = []; // screen history so Settings and Hangar can open each other

    this.buildHudButtons();
    this.buildMenu();
    this.buildPause();
    this.buildSettings();
    this.hangar = new HangarScreen({ ...handlers, back: () => this.closeHangar() });
    this.mount('hangar', this.hangar.el);
    this.buildLevelComplete();
    this.buildEnd('gameover', 'GAME OVER', 'Restart', 'Main Menu');
    this.buildEnd('victory', 'VICTORY!', 'Play Again', 'Main Menu');
  }

  mount(name, el) {
    el.classList.add('screen', 'hidden');
    el.setAttribute('aria-hidden', 'true');
    this.stage.appendChild(el);
    this.screens[name] = el;
    return el;
  }

  // ------------------------------------------------------------ HUD buttons
  buildHudButtons() {
    const wrap = h('div', 'hud-buttons hidden');
    this.muteBtn = h('button', 'icon-btn', null, { type: 'button', 'aria-label': 'Toggle sound' });
    this.muteBtn.addEventListener('click', () => this.hd.toggleMute());
    this.pauseBtn = h('button', 'icon-btn', null, { type: 'button', 'aria-label': 'Pause game' });
    this.pauseBtn.appendChild(icon(ICON_PAUSE));
    this.pauseBtn.addEventListener('click', () => this.hd.pause());
    wrap.append(this.muteBtn, this.pauseBtn);
    this.stage.appendChild(wrap);
    this.hudButtons = wrap;
  }

  setHudButtons(visible) {
    this.hudButtons.classList.toggle('hidden', !visible);
  }

  // ------------------------------------------------------------ screens
  buildMenu() {
    const el = h('section', 'menu');
    const logo = h('div', 'logo');
    logo.append(h('div', 'logo-top', 'NOVA'), h('div', 'logo-bottom', 'RIFT'), h('div', 'logo-sub', 'DEFEND THE VOID'));
    const stats = h('div', 'card stats');
    this.menuStats = {
      score: statRow('High Score'),
      level: statRow('Best Level'),
      coins: statRow('Total Coins'),
    };
    for (const k in this.menuStats) stats.appendChild(this.menuStats[k].row);
    const play = button('PLAY', 'primary big', () => this.hd.play());
    this.continueBtn = button('', 'secondary', () => this.hd.continueRun());
    const row = h('div', 'btn-row');
    this.menuMute = button("", "secondary square", () => this.hd.toggleMute());
    row.append(button("Hangar", "secondary", () => this.openHangar()), button("Settings", "secondary", () => this.openSettings()), this.menuMute);
    el.append(logo, stats, play, this.continueBtn, row);
    this.mount('menu', el);
    this.menuPlay = play;
  }

  buildPause() {
    const el = h('section', 'panel');
    const card = h('div', 'card');
    card.append(
      h('h2', 'title', 'PAUSED'),
      button('Resume', 'primary', () => this.hd.resume()),
      button('Restart', 'secondary', () => this.hd.restart()),
      button('Settings', 'secondary', () => this.openSettings()),
      button('Main Menu', 'secondary', () => this.hd.menu()),
    );
    el.appendChild(card);
    this.mount('pause', el);
  }

  buildSettings() {
    const el = h('section', 'panel');
    const card = h('div', 'card');
    card.appendChild(h('h2', 'title', 'SETTINGS'));
    this.switches = {};
    for (const [key, label] of [['music', 'Music'], ['sfx', 'Sound Effects'], ['shake', 'Screen Shake'], ['hq', 'High Quality Graphics']]) {
      const row = h('div', 'toggle-row');
      row.appendChild(h('span', 'toggle-label', label));
      const sw = h('button', 'switch', null, { type: 'button', role: 'switch', 'aria-checked': 'true', 'aria-label': label });
      sw.appendChild(h('span', 'knob'));
      sw.addEventListener('click', () => this.hd.setting(key, sw.getAttribute('aria-checked') !== 'true'));
      row.appendChild(sw);
      card.appendChild(row);
      this.switches[key] = sw;
    }
    this.resetBtn = button('Reset Progress', 'danger', () => {
      if (!this.resetArmed) {
        this.resetArmed = true;
        this.resetBtn.textContent = 'Tap again to confirm';
      } else {
        this.hd.resetProgress();
        this.disarmReset();
        this.resetBtn.textContent = 'Progress reset';
      }
    });
    this.hangarLink = button("Hangar - Planes & Upgrades", "secondary", () => this.openHangar());
    this.installBtn = button("Install App", "secondary gone", () => this.hd.install());
    card.append(this.hangarLink, this.installBtn, this.resetBtn, button("Back", "primary", () => this.closeSettings()));
    el.appendChild(card);
    this.mount('settings', el);
  }

  setInstallAvailable(on) {
    this.installBtn.classList.toggle('gone', !on);
  }

  disarmReset() {
    this.resetArmed = false;
    this.resetBtn.textContent = 'Reset Progress';
  }

  buildLevelComplete() {
    const el = h('section', 'panel');
    const card = h('div', 'card');
    this.lcTitle = h('h2', 'title', 'LEVEL COMPLETE');
    this.lc = { kills: statRow('Enemies destroyed'), coins: statRow('Coins collected'), bonus: statRow('Level bonus'), score: statRow('Score') };
    card.appendChild(this.lcTitle);
    for (const k in this.lc) card.appendChild(this.lc[k].row);
    this.lcNext = button('Next Level', 'primary', () => this.hd.next());
    card.appendChild(this.lcNext);
    el.appendChild(card);
    this.mount('levelcomplete', el);
  }

  buildEnd(name, title, primaryLabel, secondaryLabel) {
    const el = h('section', 'panel');
    const card = h('div', 'card');
    const t = h('h2', 'title', title);
    const big = h('div', 'big-score', '0');
    const best = h('div', 'new-best', 'NEW HIGH SCORE!');
    const rows = {
      level: statRow('Level reached'),
      kills: statRow('Enemies destroyed'),
      coins: statRow('Coins collected'),
      best: statRow('Best score'),
    };
    card.append(t, h('div', 'stat-label center', 'Final score'), big, best);
    for (const k in rows) card.appendChild(rows[k].row);
    card.append(button(primaryLabel, 'primary', () => this.hd.restart()), button(secondaryLabel, 'secondary', () => this.hd.menu()));
    el.appendChild(card);
    this.mount(name, el);
    this[name] = { title: t, big, best, rows };
  }

  // ------------------------------------------------------------ data
  setMenuStats(d) {
    this.menuStats.score.v.textContent = d.highScore.toLocaleString('en-US');
    this.menuStats.level.v.textContent = d.bestLevel.toLocaleString('en-US') + ' / 10,000';
    const cp = Math.floor((d.bestLevel - 1) / 5) * 5 + 1;
    this.continueBtn.textContent = `Continue from Level ${cp.toLocaleString('en-US')}`;
    this.continueBtn.classList.toggle('gone', cp <= 1);
    this.menuStats.coins.v.textContent = d.totalCoins.toLocaleString('en-US');
  }

  setLevelComplete(d) {
    this.lcTitle.textContent = `LEVEL ${d.level} COMPLETE`;
    this.lc.kills.v.textContent = String(d.kills);
    this.lc.coins.v.textContent = String(d.coins);
    this.lc.bonus.v.textContent = '+' + d.bonus.toLocaleString('en-US');
    this.lc.score.v.textContent = d.score.toLocaleString('en-US');
    this.lcNext.textContent = (d.level + 1) % 5 === 0 ? 'Next: BOSS' : `Next Level ${d.level + 1}`;
  }

  setEnd(name, d) {
    const s = this[name];
    s.big.textContent = d.score.toLocaleString('en-US');
    s.best.classList.toggle('show', d.newBest);
    s.rows.level.v.textContent = String(d.level);
    s.rows.kills.v.textContent = String(d.kills);
    s.rows.coins.v.textContent = String(d.coins);
    s.rows.best.v.textContent = d.best.toLocaleString('en-US');
  }

  syncSettings(s) {
    for (const k in this.switches) this.switches[k].setAttribute('aria-checked', String(!!s[k]));
    const muted = !s.music && !s.sfx;
    const mk = (btn, withText) => {
      btn.replaceChildren(icon(muted ? ICON_SOUND_OFF : ICON_SOUND_ON));
      if (withText) btn.append(muted ? 'Sound: Off' : 'Sound: On');
      btn.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
    };
    mk(this.muteBtn, false);
    mk(this.menuMute, false);
  }

  // ------------------------------------------------------------ navigation
  show(name) {
    if (this.current && this.current !== name) this.hideScreen(this.current);
    this.current = name;
    if (!name) return;
    const el = this.screens[name];
    el.classList.remove('hidden');
    el.removeAttribute('aria-hidden');
    const focus = el.querySelector('.primary');
    if (focus) setTimeout(() => focus.focus({ preventScroll: true }), 60);
  }

  hideScreen(name) {
    const el = this.screens[name];
    if (!el) return;
    el.classList.add('hidden');
    el.setAttribute('aria-hidden', 'true');
  }

  hide() {
    if (this.current) this.hideScreen(this.current);
    this.current = null;
  }

  openSettings() {
    this.stack.push(this.current);
    this.disarmReset();
    this.hangarLink.classList.toggle("gone", this.current === "pause"); // plane changes apply to the next run
    this.show("settings");
  }

  closeSettings() {
    this.show(this.stack.pop() || "menu");
  }

  openHangar() {
    this.stack.push(this.current);
    this.hangar.open();
    this.show("hangar");
  }

  closeHangar() {
    this.show(this.stack.pop() || "menu");
  }

  /** Re-render the hangar if it is open (e.g. after a purchase elsewhere). */
  refreshHangar() {
    this.hangar.refresh();
  }
}
