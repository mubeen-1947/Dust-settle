/**
 * Minimal object pool. `active` holds live objects; set `obj.active = false`
 * then call `sweep()` to recycle them. Avoids per-frame allocation.
 */
export class Pool {
  constructor(factory, max = Infinity) {
    this.factory = factory;
    this.max = max;
    this.free = [];
    this.active = [];
  }

  get() {
    if (this.active.length >= this.max) return null;
    const o = this.free.pop() || this.factory();
    o.active = true;
    this.active.push(o);
    return o;
  }

  sweep() {
    const a = this.active;
    for (let i = a.length - 1; i >= 0; i--) {
      const o = a[i];
      if (!o.active) {
        const last = a.pop();
        if (last !== o) a[i] = last;
        this.free.push(o);
      }
    }
  }

  clear() {
    for (const o of this.active) {
      o.active = false;
      this.free.push(o);
    }
    this.active.length = 0;
  }
}
