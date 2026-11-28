import { W, H, PLANES } from '../config.js';
import { clamp, fmt } from '../core/math.js';
import { buildSprites } from './Sprites.js';
import { Hud, outlinedText } from './Hud.js';
import { THEMES } from './Themes.js';
import { Scene3D } from './three/Scene3D.js';
import { EntityViews } from './three/EntityViews.js';

const MAX_DPR = 2;
export const PREVIEW_W = 168;
export const PREVIEW_H = 192;

/**
 * Two stacked canvases: a WebGL canvas for the real-time 3D scene and a 2D
 * overlay for the HUD, enemy HP numbers, floating text and screen flashes.
 */
export class Renderer {
  constructor(glCanvas, hudCanvas, stage) {
    this.stage = stage;
    this.hudCanvas = hudCanvas;
    this.ctx = hudCanvas.getContext('2d');
    this.sprites = buildSprites();
    this.s3 = new Scene3D(glCanvas);
    this.views = new EntityViews(this.s3, this.sprites);
    this.hud = new Hud(this.sprites);
    this.scale = 1;
    this.ratio = 1;
    this.time = 0;
    this.themeIndex = 0;
    this._pt = { x: 0, y: 0, visible: true };

    // Hangar thumbnails: real 3D renders of every plane
    this.previews = PLANES.map((_, i) => this.s3.renderPlanePreview(i, PREVIEW_W, PREVIEW_H));
    this.resize();
  }

  planePreview(i) {
    return this.previews[i];
  }

  get stageName() {
    return THEMES[this.themeIndex].name;
  }

  setTheme(i, instant = false) {
    this.themeIndex = i;
    this.s3.setTheme(i, instant);
  }

  setQuality(hq) {
    this.s3.setQuality(hq);
  }

  /** Fit the 9:16 playfield into the window and size both backing stores for DPR. */
  resize() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const scale = Math.min(vw / W, vh / H);
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    this.scale = scale;
    const cssW = Math.floor(W * scale);
    const cssH = Math.floor(H * scale);
    this.stage.style.width = cssW + 'px';
    this.stage.style.height = cssH + 'px';
    this.stage.style.setProperty('--u', scale + 'px');
    this.hudCanvas.width = Math.round(cssW * dpr);
    this.hudCanvas.height = Math.round(cssH * dpr);
    this.ratio = this.hudCanvas.width / W;
    this.s3.resize(cssW, cssH, dpr);
  }

  update(dt) {
    this.time += dt;
    this.s3.update(dt);
  }

  /** @param view { world, mode: 'menu'|'play', dt, banner, warning } */
  render(view) {
    const world = view.world;
    const p = world.player;
    const menu = view.mode === 'menu';
    this.s3.placeCamera(menu ? 0 : (p.x - W / 2) * 0.03, menu ? 0 : (p.y - 532) * 0.03, menu ? 0 : p.vx, world.fx.shake);
    this.views.sync(world, view.dt || 1 / 60, view.mode);
    this.s3.render();
    this.drawOverlay(view);
  }

  drawOverlay(view) {
    const ctx = this.ctx;
    const world = view.world;
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (view.mode !== 'play') return;

    this.drawEnemyNumbers(ctx, world);
    for (const t of world.fx.texts.active) {
      this.s3.project(t.x, t.y, 1.2, this._pt);
      ctx.globalAlpha = clamp((t.life / t.max) * 1.5, 0, 1);
      outlinedText(ctx, t.text, this._pt.x, this._pt.y, t.size, t.color, 800);
    }
    ctx.globalAlpha = 1;

    if (world.fx.flashAlpha > 0.01) {
      ctx.globalAlpha = world.fx.flashAlpha;
      ctx.fillStyle = world.fx.flashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }

    this.hud.draw(ctx, world, this.time);
    if (view.banner) this.hud.banner(ctx, view.banner.title, view.banner.sub, view.banner.k, view.banner.stage);
    if (view.warning) this.hud.bossWarning(ctx, this.time, world.levels.bigBoss, 5);
  }

  /** HP numbers float above each enemy; size follows distance from the camera. */
  drawEnemyNumbers(ctx, world) {
    const cam = this.s3.camera.position;
    const pt = this._pt;
    for (const e of world.enemies.active) {
      if (!e.active || e.isBoss) continue;
      this.s3.project(e.x, e.y, e.type === 'heavy' ? 1.9 : 1.4, pt);
      if (!pt.visible || pt.y < 0 || pt.y > H) continue;
      const dx = (e.x - W / 2) * 0.03 - cam.x;
      const dz = (e.y - 532) * 0.03 - cam.z;
      const dist = Math.hypot(dx, cam.y, dz);
      const base = e.type === 'heavy' ? 19 : 15;
      let size = clamp(base * Math.pow(21 / dist, 0.6), 9, 21);
      const hp = fmt(e.hp);
      size *= hp.length >= 5 ? 0.62 : hp.length === 4 ? 0.74 : hp.length === 3 ? 0.88 : 1;
      outlinedText(ctx, hp, pt.x, pt.y, size, '#ffffff', 800);
    }
  }
}
