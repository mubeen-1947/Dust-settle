import { W, H } from '../config.js';

/**
 * Uniform spatial hash. Enemies (ellipses) register in every cell their
 * bounding box touches; bullets then only test enemies in their own cell.
 */
export class Grid {
  constructor(cell = 48) {
    this.cell = cell;
    this.cols = Math.ceil(W / cell) + 2;
    this.rows = Math.ceil((H + 200) / cell) + 2;
    this.cells = Array.from({ length: this.cols * this.rows }, () => []);
    this.used = [];
  }

  clear() {
    for (const c of this.used) c.length = 0;
    this.used.length = 0;
  }

  _idx(cx, cy) {
    return cy * this.cols + cx;
  }

  insert(e) {
    const c = this.cell;
    const x0 = Math.max(0, Math.floor((e.x - e.rx) / c) + 1);
    const x1 = Math.min(this.cols - 1, Math.floor((e.x + e.rx) / c) + 1);
    const y0 = Math.max(0, Math.floor((e.y - e.ry + 100) / c) + 1);
    const y1 = Math.min(this.rows - 1, Math.floor((e.y + e.ry + 100) / c) + 1);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const cell = this.cells[this._idx(cx, cy)];
        if (cell.length === 0) this.used.push(cell);
        cell.push(e);
      }
    }
  }

  at(x, y) {
    const cx = Math.floor(x / this.cell) + 1;
    const cy = Math.floor((y + 100) / this.cell) + 1;
    if (cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows) return null;
    return this.cells[this._idx(cx, cy)];
  }
}

/** Point (with radius) vs ellipse test. */
export function hitsEllipse(px, py, pr, e) {
  const dx = (px - e.x) / (e.rx + pr);
  const dy = (py - e.y) / (e.ry + pr);
  return dx * dx + dy * dy <= 1;
}

export function overlapEllipses(a, b) {
  const dx = (a.x - b.x) / (a.rx + b.rx);
  const dy = (a.y - b.y) / (a.ry + b.ry);
  return dx * dx + dy * dy <= 1;
}
