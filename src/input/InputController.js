import { W, H } from '../config.js';
import { clamp } from '../core/math.js';

const DRAG_GAIN = 1.35;
const DIRS = { ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r', ArrowUp: 'u', w: 'u', W: 'u', ArrowDown: 'd', s: 'd', S: 'd' };

/**
 * Controls
 *  Keyboard: Arrow keys (or WASD) fly the ship (Up = forward, Down = back),
 *            hold SPACE to fire.
 *  Touch   : touching the screen starts firing, lifting the finger stops it,
 *            dragging moves the ship (relative drag, so the finger never hides it).
 *  Mouse   : intentionally does NOT steer or fire; it only operates the menus.
 * All listeners are removed in destroy().
 */
export class InputController {
  constructor(canvas, getPlayer, callbacks) {
    this.canvas = canvas;
    this.getPlayer = getPlayer;
    this.cb = callbacks;
    this.targetX = null;
    this.targetY = null;
    this.axisX = 0;
    this.axisY = 0;
    this.firing = false;
    this.keys = new Set();
    this.touches = new Map(); // pointerId -> drag state
    this.leadId = null;
    this.ac = new AbortController();
    const opt = { signal: this.ac.signal };

    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => this.down(e), opt);
    canvas.addEventListener('pointermove', (e) => this.move(e), opt);
    canvas.addEventListener('pointerup', (e) => this.up(e), opt);
    canvas.addEventListener('pointercancel', (e) => this.up(e), opt);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), opt);
    window.addEventListener('keydown', (e) => this.key(e, true), opt);
    window.addEventListener('keyup', (e) => this.key(e, false), opt);
    window.addEventListener('blur', () => this.reset(), opt);
  }

  reset() {
    this.keys.clear();
    this.touches.clear();
    this.leadId = null;
    this.axisX = 0;
    this.axisY = 0;
    this.firing = false;
    this.targetX = null;
    this.targetY = null;
  }

  toLogical(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  }

  updateFiring() {
    this.firing = this.keys.has('fire') || this.touches.size > 0;
  }

  // ------------------------------------------------------------ touch
  down(e) {
    this.cb.gesture();
    if (e.pointerType === 'mouse') return; // mouse never controls the ship
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* pointer already gone */
    }
    const p = this.toLogical(e);
    const ship = this.getPlayer();
    this.touches.set(e.pointerId, { sx: p.x, sy: p.y, lastX: p.x, lastY: p.y, shipX: ship.x, shipY: ship.y });
    if (this.leadId === null) {
      this.leadId = e.pointerId;
      this.targetX = ship.x;
      this.targetY = ship.y;
    }
    this.updateFiring(); // touch = fire
  }

  move(e) {
    const t = this.touches.get(e.pointerId);
    if (!t) return;
    const p = this.toLogical(e);
    t.lastX = p.x;
    t.lastY = p.y;
    if (e.pointerId !== this.leadId) return;
    this.targetX = clamp(t.shipX + (p.x - t.sx) * DRAG_GAIN, 0, W);
    this.targetY = clamp(t.shipY + (p.y - t.sy) * DRAG_GAIN, 0, H);
  }

  up(e) {
    if (!this.touches.delete(e.pointerId)) return;
    if (e.pointerId === this.leadId) {
      this.leadId = null;
      this.targetX = null;
      this.targetY = null;
      // hand the drag over to another finger that is still down
      const next = this.touches.entries().next();
      if (!next.done) {
        const [id, t] = next.value;
        const ship = this.getPlayer();
        t.shipX = ship.x;
        t.shipY = ship.y;
        t.sx = t.lastX;
        t.sy = t.lastY;
        this.leadId = id;
        this.targetX = ship.x;
        this.targetY = ship.y;
      }
    }
    this.updateFiring(); // lifting the last finger stops firing
  }

  // ------------------------------------------------------------ keyboard
  key(e, down) {
    const k = e.key;
    const playing = this.cb.isPlaying();
    const isSpace = k === ' ' || k === 'Spacebar';
    const dir = DIRS[k];

    if (down) this.cb.gesture();

    // menu buttons keep their normal keyboard behaviour; during play the keys belong to the ship
    if (!playing && e.target instanceof HTMLButtonElement && (isSpace || k === 'Enter')) return;

    if (dir) {
      if (down) this.keys.add(dir);
      else this.keys.delete(dir);
      this.axisX = (this.keys.has('r') ? 1 : 0) - (this.keys.has('l') ? 1 : 0);
      this.axisY = (this.keys.has('d') ? 1 : 0) - (this.keys.has('u') ? 1 : 0);
      if (this.axisX !== 0 || this.axisY !== 0) {
        this.targetX = null;
        this.targetY = null;
      }
      e.preventDefault();
    } else if (isSpace) {
      if (playing) {
        e.preventDefault();
        // never let SPACE "click" a focused HUD button while flying
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      }
      if (down) this.keys.add('fire');
      else this.keys.delete('fire');
      this.updateFiring();
    } else if (down && !e.repeat && (k === 'p' || k === 'P' || k === 'Escape')) {
      this.cb.pause();
    }
  }

  destroy() {
    this.ac.abort();
  }
}
