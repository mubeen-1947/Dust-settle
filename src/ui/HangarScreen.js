import { PLANES, UPGRADES, UPGRADE_KEYS, MAX_UPGRADE } from '../config.js';
import { isOwned, upgradeLevel, upgradeCost, planeStats } from '../core/Hangar.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function h(tag, cls, text, attrs) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined && text !== null) el.textContent = text;
  if (attrs) for (const k in attrs) el.setAttribute(k, attrs[k]);
  return el;
}

function chevron(d) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'icon');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', d);
  svg.appendChild(p);
  return svg;
}

function button(label, cls, onClick) {
  const b = h('button', 'btn ' + cls, label, { type: 'button' });
  b.addEventListener('click', onClick);
  return b;
}

/**
 * Plane shop + upgrade screen. All state lives in the saved data; this class
 * only renders it (text/attributes, never HTML strings) and forwards actions.
 *
 * host: { data(), planeSprite(i), buyPlane(id), selectPlane(id), buyUpgrade(id,key), click(), back() }
 */
export class HangarScreen {
  constructor(host) {
    this.host = host;
    this.index = 0;
    this.el = h('section', 'panel hangar');
    const card = h('div', 'card');

    const top = h('div', 'hangar-top');
    this.coins = h('div', 'coin-badge', '0');
    top.append(h('h2', 'title', 'HANGAR'), this.coins);

    const stage = h('div', 'plane-stage');
    const prev = h('button', 'icon-btn', null, { type: 'button', 'aria-label': 'Previous plane' });
    prev.appendChild(chevron('M15 5l-7 7 7 7'));
    prev.addEventListener('click', () => this.step(-1));
    const next = h('button', 'icon-btn', null, { type: 'button', 'aria-label': 'Next plane' });
    next.appendChild(chevron('M9 5l7 7-7 7'));
    next.addEventListener('click', () => this.step(1));
    const view = h('div', 'plane-view');
    this.canvas = h('canvas', 'plane-canvas', null, { width: 336, height: 384, 'aria-hidden': 'true' });
    this.lock = h('div', 'lock-badge', 'LOCKED');
    view.append(this.canvas, this.lock);
    stage.append(prev, view, next);

    this.name = h('div', 'plane-name');
    this.trait = h('div', 'plane-trait');
    this.stats = h('div', 'plane-stats');
    this.action = button('', 'primary', () => this.onAction());

    this.rows = {};
    const list = h('div', 'upg-list');
    for (const key of UPGRADE_KEYS) {
      const row = h('div', 'upg-row', null, { title: UPGRADES[key].desc });
      const label = h('div', 'upg-label');
      const pips = h('div', 'pips');
      const dots = [];
      for (let i = 0; i < MAX_UPGRADE; i++) {
        const d = h('span', 'pip');
        pips.appendChild(d);
        dots.push(d);
      }
      label.append(h('span', 'upg-name', UPGRADES[key].label), pips);
      const btn = button('', 'secondary upg-btn', () => {
        this.host.buyUpgrade(PLANES[this.index].id, key);
        this.refresh();
      });
      row.append(label, btn);
      list.appendChild(row);
      this.rows[key] = { dots, btn };
    }

    card.append(top, stage, this.name, this.trait, this.stats, this.action, list, button('Back', 'secondary', () => this.host.back()));
    this.el.appendChild(card);
  }

  /** Called when the screen opens: jump to the currently equipped plane. */
  open() {
    const sel = this.host.data().planes.selected;
    this.index = Math.max(0, PLANES.findIndex((p) => p.id === sel));
    this.refresh();
  }

  step(d) {
    this.index = (this.index + d + PLANES.length) % PLANES.length;
    this.host.click();
    this.refresh();
  }

  onAction() {
    const plane = PLANES[this.index];
    if (isOwned(this.host.data(), plane.id)) this.host.selectPlane(plane.id);
    else this.host.buyPlane(plane.id);
    this.refresh();
  }

  refresh() {
    const data = this.host.data();
    const plane = PLANES[this.index];
    const owned = isOwned(data, plane.id);
    this.coins.textContent = data.totalCoins.toLocaleString('en-US');
    this.name.textContent = `${plane.name}   ${this.index + 1}/${PLANES.length}`;
    this.name.style.color = plane.accent;
    this.trait.textContent = plane.trait;
    const st = planeStats(data, plane.id);
    this.stats.textContent = `DMG x${st.damage.toFixed(2)}  -  RATE x${st.fireRate.toFixed(2)}  -  HP ${st.startHp}`;

    const g = this.canvas.getContext('2d');
    const { width, height } = this.canvas;
    g.clearRect(0, 0, width, height);
    g.imageSmoothingQuality = 'high';
    g.drawImage(this.host.planeSprite(this.index), 0, 0, width, height);
    if (!owned) {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(6,6,24,0.8)';
      g.fillRect(0, 0, width, height);
      g.globalCompositeOperation = 'source-over';
    }
    this.lock.classList.toggle('show', !owned);

    if (owned) {
      const equipped = data.planes.selected === plane.id;
      this.action.textContent = equipped ? 'Equipped' : 'Equip';
      this.action.disabled = equipped;
    } else {
      this.action.textContent = `Unlock - ${plane.cost.toLocaleString('en-US')} coins`;
      this.action.disabled = data.totalCoins < plane.cost;
    }

    for (const key of UPGRADE_KEYS) {
      const lvl = upgradeLevel(data, plane.id, key);
      const row = this.rows[key];
      row.dots.forEach((d, i) => d.classList.toggle('on', i < lvl));
      const cost = upgradeCost(data, plane.id, key);
      if (!owned) {
        row.btn.textContent = 'Locked';
        row.btn.disabled = true;
      } else if (cost === null) {
        row.btn.textContent = 'MAX';
        row.btn.disabled = true;
      } else {
        row.btn.textContent = `+ ${cost.toLocaleString('en-US')}`;
        row.btn.disabled = data.totalCoins < cost;
      }
    }
  }
}
