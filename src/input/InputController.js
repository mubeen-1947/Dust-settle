import { W } from '../config.js';
import { clamp } from '../core/math.js';

/**
 * Keyboard + mouse + touch. Mouse follows the cursor absolutely; touch uses
 * relative dragging so the finger never hides the ship. All listeners are
 * removed in destroy().
 */
export class InputController {
  constructor(canvas, getPlayerX, callbacks) {
    this.canvas = canvas;
    this.getPlayerX = getPlayerX;
    this.cb = callbacks;
    this.targetX = null;
    this.axis = 0;
    this.keys = new Set();
    this.drag = null;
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
    this.axis = 0;
    this.drag = null;
    this.targetX = null;
  }

  toLogical(clientX) {
    const r = this.canvas.getBoundingClientRect();
    return ((clientX - r.left) / r.width) * W;
  }

  down(e) {
    this.cb.gesture();
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* pointer already gone */
    }
    if (e.pointerType === 'mouse') {
      this.targetX = this.toLogical(e.clientX);
    } else {
      this.drag = { id: e.pointerId, startX: this.toLogical(e.clientX), shipX: this.getPlayerX() };
      this.targetX = this.drag.shipX;
    }
  }

  move(e) {
    if (e.pointerType === 'mouse') {
      this.targetX = this.toLogical(e.clientX);
    } else if (this.drag && this.drag.id === e.pointerId) {
      this.targetX = clamp(this.drag.shipX + (this.toLogical(e.clientX) - this.drag.startX) * 1.35, 0, W);
    }
  }

  up(e) {
    if (this.drag && this.drag.id === e.pointerId) this.drag = null;
  }

  key(e, down) {
    if (e.target instanceof HTMLButtonElement && (e.key === ' ' || e.key === 'Enter')) return;
    const k = e.key;
    const left = k === 'ArrowLeft' || k === 'a' || k === 'A';
    const right = k === 'ArrowRight' || k === 'd' || k === 'D';
    if (left || right) {
      if (down) this.cb.gesture();
      if (down) this.keys.add(left ? 'l' : 'r');
      else this.keys.delete(left ? 'l' : 'r');
      this.axis = (this.keys.has('r') ? 1 : 0) - (this.keys.has('l') ? 1 : 0);
      if (this.axis !== 0) this.targetX = null;
      e.preventDefault();
    } else if (down && !e.repeat && (k === 'p' || k === 'P' || k === 'Escape')) {
      this.cb.pause();
    } else if (k === ' ' || k === 'ArrowUp' || k === 'ArrowDown') {
      e.preventDefault(); // auto-fire is always on; stop the page from scrolling
    }
    if (down) this.cb.gesture();
  }

  destroy() {
    this.ac.abort();
  }
}
