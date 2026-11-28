import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { W, H } from '../../config.js';
import { THEMES } from '../Themes.js';
import { skyTexture, planetTexture, glowTexture, rockTexture } from './textures.js';
import { buildRockGeometry, buildPlayerShip } from './models.js';

/** Logic (2D pixel) -> world units. One logic pixel = K world units. */
export const K = 0.03;
export const toWorldX = (x) => (x - W / 2) * K;
export const toWorldZ = (y) => (y - 532) * K;

const FOV = 60;
const STAR_COUNT = 1500;
const STREAK_COUNT = 110;
const ROCK_COUNT = 18;

const rand = (a, b) => a + Math.random() * (b - a);

const STAR_VERT = `
attribute vec3 color; uniform float uScale; varying vec3 vC;
void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(0.18 * uScale / -mv.z, 1.5, 7.0); }`;
const STAR_FRAG = `
uniform vec3 uTint; varying vec3 vC;
void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 1.6); gl_FragColor = vec4(uTint * vC, a); }`;

/**
 * Owns the WebGL renderer, camera, lights, post-processing and the space
 * environment (sky, planets, stars, asteroids). Gameplay objects live in EntityViews.
 */
export class Scene3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setClearColor(0x000000, 1);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, W / H, 0.1, 1800);
    this.camera.position.set(0, 6.6, 13.2);
    this.glowTex = glowTexture();
    this.pmrem = new THREE.PMREMGenerator(this.renderer);

    this.hq = true;
    this.composer = null;
    this.bloom = null;
    this.cssW = W;
    this.cssH = H;
    this.dpr = 1;
    this.time = 0;
    this.pointScale = 600;
    this.tmp = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), pos: new THREE.Vector3(), sc: new THREE.Vector3() };

    this.buildLights();
    this.buildSky();
    this.buildStars();
    this.buildRocks();

    this.themeIndex = -1;
    this.themeCache = new Map();
    this.stage = null;
    this.oldFeature = null;
    this.fade = 1;
    this.setTheme(0, true);
  }

  // ------------------------------------------------------------ setup
  buildLights() {
    this.key = new THREE.DirectionalLight(0xffffff, 2.6);
    this.key.position.set(-6, 12, 9);
    this.rim = new THREE.DirectionalLight(0x6a9aff, 1.6);
    this.rim.position.set(5, 4, -10);
    this.hemi = new THREE.HemisphereLight(0x7080ff, 0x180a30, 0.55);
    this.boom = new THREE.PointLight(0xff9a50, 0, 22, 1.6);
    this.scene.add(this.key, this.rim, this.hemi, this.boom);
  }

  buildSky() {
    const geo = new THREE.SphereGeometry(900, 48, 32);
    const mk = (opacity) => {
      const m = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false, transparent: true, opacity, toneMapped: false, fog: false, color: new THREE.Color(0.62, 0.62, 0.66) }),
      );
      m.renderOrder = -10;
      m.frustumCulled = false;
      this.scene.add(m);
      return m;
    };
    this.skyA = mk(1);
    this.skyB = mk(0);
  }

  buildStars() {
    const pos = new Float32Array(STAR_COUNT * 3);
    const col = new Float32Array(STAR_COUNT * 3);
    for (let i = 0; i < STAR_COUNT; i++) {
      pos[i * 3] = rand(-140, 140);
      pos[i * 3 + 1] = rand(-110, 60);
      pos[i * 3 + 2] = rand(-420, 2);
      const b = rand(0.5, 1.4);
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = b;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.starMat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 }, uTint: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.stars = new THREE.Points(g, this.starMat);
    this.stars.frustumCulled = false;
    this.scene.add(this.stars);

    // speed streaks close to the flight path
    const sp = new Float32Array(STREAK_COUNT * 6);
    this.streakLen = new Float32Array(STREAK_COUNT);
    for (let i = 0; i < STREAK_COUNT; i++) this.resetStreak(sp, i, true);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.streaks = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: 0xbcd4ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.streaks.frustumCulled = false;
    this.scene.add(this.streaks);
  }

  resetStreak(a, i, scatter) {
    const x = rand(-16, 16);
    const y = rand(-7, 9);
    const z = scatter ? rand(-90, 30) : -90;
    const len = rand(1.5, 4.5);
    this.streakLen[i] = len;
    a[i * 6] = x;
    a[i * 6 + 1] = y;
    a[i * 6 + 2] = z;
    a[i * 6 + 3] = x;
    a[i * 6 + 4] = y;
    a[i * 6 + 5] = z - len;
  }

  buildRocks() {
    const tex = rockTexture();
    this.rocks = new THREE.InstancedMesh(
      buildRockGeometry(3),
      new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 4, roughness: 1, metalness: 0.05, color: 0xb8aea0 }),
      ROCK_COUNT,
    );
    this.rocks.frustumCulled = false;
    this.rockData = Array.from({ length: ROCK_COUNT }, () => this.newRock(true));
    this.scene.add(this.rocks);
  }

  newRock(scatter) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const big = Math.random() < 0.25;
    return {
      x: side * rand(big ? 22 : 8, big ? 70 : 34),
      y: rand(-28, 10),
      z: scatter ? rand(-300, 30) : rand(-320, -250),
      v: rand(5, 12),
      s: big ? rand(5, 14) : rand(0.5, 3),
      rx: rand(0, 6),
      ry: rand(0, 6),
      sx: rand(-0.6, 0.6),
      sy: rand(-0.6, 0.6),
    };
  }

  // ------------------------------------------------------------ themes
  buildStage(i) {
    const theme = THEMES[i];
    const sky = skyTexture(theme);
    let feature = null;
    const f = theme.feature;
    if (f) {
      feature = new THREE.Group();
      const D = 400;
      const elev = -(1 + (f.y / 640) * 26) * (Math.PI / 180);
      feature.position.set((f.x - W / 2) * 1.5, 6.6 + Math.tan(elev) * D, -D);
      const radius = f.r * (f.type === 'sun' ? 1.5 : 1.9);
      if (f.type === 'sun') {
        const body = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(f.c[1]).multiplyScalar(2.2), toneMapped: false }));
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: new THREE.Color(f.c[1]), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9, toneMapped: false }));
        halo.scale.setScalar(radius * 7);
        feature.add(body, halo);
      } else {
        const body = new THREE.Mesh(
          new THREE.SphereGeometry(radius, 56, 40),
          new THREE.MeshStandardMaterial({ map: planetTexture(f.c, i + 1), roughness: 0.9, metalness: 0, emissive: new THREE.Color(f.c[2]), emissiveIntensity: 0.35 }),
        );
        const atmo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: new THREE.Color(f.c[1]), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55, toneMapped: false }));
        atmo.scale.setScalar(radius * 3.3);
        feature.add(atmo, body);
        feature.userData.body = body;
        if (f.type === 'ring') {
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(radius * 1.35, radius * 2.2, 96),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(f.c[0]), transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
          );
          ring.rotation.x = Math.PI / 2 - 0.35;
          ring.rotation.y = 0.2;
          feature.add(ring);
        }
      }
      feature.scale.setScalar(0.001);
    }
    // reflections: a small environment scene so metal picks up the nebula colours
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, toneMapped: false })));
    const panel = (x, y, z, s, c, hdr) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(hdr), side: THREE.DoubleSide, toneMapped: false }));
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      envScene.add(m);
    };
    panel(-18, 30, 22, 26, theme.tint, 6);
    panel(24, 8, -30, 22, theme.sky[2], 4);
    panel(0, -26, 12, 30, theme.sky[1], 2);
    const env = this.pmrem.fromScene(envScene, 0.03).texture;
    envScene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    return { sky, feature, env, theme };
  }

  /** Switch the scenery (cross-fades the sky, grows the new planet/sun in). */
  setTheme(i, instant = false) {
    if (i === this.themeIndex) return;
    const old = this.themeIndex;
    let stage = this.themeCache.get(i);
    if (!stage) {
      stage = this.buildStage(i);
      this.themeCache.set(i, stage);
    }
    if (this.stage && this.stage.feature) this.oldFeature = this.stage.feature;
    this.themeIndex = i;
    this.stage = stage;
    this.skyB.material.map = stage.sky;
    this.skyB.material.needsUpdate = true;
    this.skyB.material.opacity = instant ? 1 : 0;
    this.fade = instant ? 1 : 0;
    if (stage.feature) this.scene.add(stage.feature);
    if (instant) this.finishFade();
    this.scene.environment = stage.env;
    this.applyLights(stage.theme);
    // keep only the current and previous stage in memory
    for (const [k, s] of [...this.themeCache.entries()]) {
      if (k === i || k === old) continue;
      s.sky.dispose();
      if (s.feature) {
        this.scene.remove(s.feature);
        s.feature.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
        });
      }
      s.env.dispose();
      this.themeCache.delete(k);
    }
  }

  applyLights(theme) {
    this.key.color.set(theme.tint).lerp(new THREE.Color(0xffffff), 0.45);
    this.hemi.color.set(theme.sky[2]).lerp(new THREE.Color(0xffffff), 0.35);
    this.hemi.groundColor.set(theme.sky[3]);
    this.rim.color.set(theme.sky[2]).lerp(new THREE.Color(0xffffff), 0.5);
    const tint = new THREE.Color(theme.tint);
    this.starMat.uniforms.uTint.value.copy(tint);
    this.streaks.material.color.copy(tint).lerp(new THREE.Color(0x9ab8ff), 0.5);
  }

  finishFade() {
    this.skyA.material.map = this.skyB.material.map;
    this.skyA.material.needsUpdate = true;
    this.skyB.material.opacity = 0;
    if (this.oldFeature && this.oldFeature !== this.stage.feature) this.scene.remove(this.oldFeature);
    this.oldFeature = null;
    this.fade = 1;
    if (this.stage.feature) this.stage.feature.scale.setScalar(1);
  }

  // ------------------------------------------------------------ sizing / quality
  resize(cssW, cssH, dpr) {
    this.cssW = cssW;
    this.cssH = cssH;
    this.dpr = dpr;
    this.applyQuality();
  }

  setQuality(hq) {
    this.hq = hq;
    this.applyQuality();
  }

  applyQuality() {
    const ratio = this.hq ? Math.min(this.dpr, 2) : Math.min(this.dpr, 1.25);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.cssW, this.cssH, false);
    this.camera.aspect = this.cssW / this.cssH;
    this.camera.updateProjectionMatrix();
    if (this.hq) {
      if (!this.composer) {
        const rt = new THREE.WebGLRenderTarget(this.cssW, this.cssH, { type: THREE.HalfFloatType, samples: 4 });
        this.composer = new EffectComposer(this.renderer, rt);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.bloom = new UnrealBloomPass(new THREE.Vector2(this.cssW, this.cssH), 0.75, 0.55, 0.92);
        this.composer.addPass(this.bloom);
        this.composer.addPass(new OutputPass());
      }
      this.composer.setPixelRatio(ratio);
      this.composer.setSize(this.cssW, this.cssH);
    }
    // pixel scale for point-sprite shaders
    this.pointScale = (this.cssH * ratio) / (2 * Math.tan((FOV * Math.PI) / 360));
    this.starMat.uniforms.uScale.value = this.pointScale;
  }

  // ------------------------------------------------------------ frame
  update(dt) {
    this.time += dt;
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / 1.1);
      this.skyB.material.opacity = this.fade;
      if (this.stage.feature) this.stage.feature.scale.setScalar(Math.max(0.001, this.fade * this.fade));
      if (this.oldFeature) this.oldFeature.scale.setScalar(Math.max(0.001, 1 - this.fade));
      if (this.fade >= 1) this.finishFade();
    }
    const f = this.stage.feature;
    if (f && f.userData.body) f.userData.body.rotation.y += dt * 0.02;

    // stars flow towards the camera
    const p = this.stars.geometry.attributes.position;
    for (let i = 0; i < STAR_COUNT; i++) {
      let z = p.array[i * 3 + 2] + 16 * dt;
      if (z > 2) z -= 422;
      p.array[i * 3 + 2] = z;
    }
    p.needsUpdate = true;

    const s = this.streaks.geometry.attributes.position;
    for (let i = 0; i < STREAK_COUNT; i++) {
      const dz = 46 * dt;
      s.array[i * 6 + 2] += dz;
      s.array[i * 6 + 5] += dz;
      if (s.array[i * 6 + 5] > 34) this.resetStreak(s.array, i, false);
    }
    s.needsUpdate = true;

    // drifting asteroids
    const { m, q, e, pos, sc } = this.tmp;
    this.rockData.forEach((r, i) => {
      r.z += r.v * dt;
      r.rx += r.sx * dt;
      r.ry += r.sy * dt;
      if (r.z > 40) Object.assign(r, this.newRock(false));
      e.set(r.rx, r.ry, 0);
      q.setFromEuler(e);
      pos.set(r.x, r.y, r.z);
      sc.setScalar(r.s);
      this.rocks.setMatrixAt(i, m.compose(pos, q, sc));
    });
    this.rocks.instanceMatrix.needsUpdate = true;
  }

  /** Chase camera: follows the ship loosely, leans into turns, shakes on impacts. */
  placeCamera(px, pz, vx, shake) {
    const c = this.camera;
    const sx = shake > 0.05 ? (Math.random() - 0.5) * shake * 0.09 : 0;
    const sy = shake > 0.05 ? (Math.random() - 0.5) * shake * 0.09 : 0;
    c.position.set(px * 0.3 + sx, 6.6 + pz * 0.1 + sy, 13.2 + pz * 0.5);
    c.lookAt(px * 0.18, 0.6, -9 + pz * 0.3);
    c.rotation.z += -vx * 0.00006;
  }

  /** Projects a logic-space point (x, y + height) to logic screen coords (W x H). */
  project(x, y, h, out) {
    this._v = this._v || new THREE.Vector3();
    this._v.set(toWorldX(x), h, toWorldZ(y)).project(this.camera);
    out.x = ((this._v.x + 1) / 2) * W;
    out.y = ((1 - this._v.y) / 2) * H;
    out.visible = this._v.z < 1;
    return out;
  }

  /** Dynamic light kick for explosions. */
  setBoom(boom) {
    if (boom) {
      this.boom.position.set(toWorldX(boom.x), 2.2, toWorldZ(boom.y));
      this.boom.intensity = (1 - boom.t / 0.5) * (22 + boom.size * 30);
    } else this.boom.intensity = 0;
  }

  render() {
    if (this.hq && this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  // ------------------------------------------------------------ previews
  /** Renders a plane model to a 2D canvas (used by the Hangar). */
  renderPlanePreview(index, width = 168, height = 192) {
    const r = this.renderer;
    const prevRatio = r.getPixelRatio();
    const prevSize = r.getSize(new THREE.Vector2());
    r.setPixelRatio(2);
    r.setSize(width, height, false);
    r.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    scene.environment = this.scene.environment;
    const light = new THREE.DirectionalLight(0xffffff, 3);
    light.position.set(-3, 5, -3);
    const fill = new THREE.DirectionalLight(0x88aaff, 1.2);
    fill.position.set(4, 1, 4);
    scene.add(light, fill, new THREE.HemisphereLight(0x8899ff, 0x201030, 0.7));
    const ship = buildPlayerShip(index);
    ship.userData.flames.forEach((fl) => (fl.visible = false));
    ship.userData.glows.forEach((gl) => (gl.visible = false));
    scene.add(ship);
    const cam = new THREE.PerspectiveCamera(32, width / height, 0.1, 50);
    cam.position.set(2.6, 1.7, -2.7);
    cam.lookAt(0, -0.05, 0.1);
    r.render(scene, cam);

    const out = document.createElement('canvas');
    out.width = width * 2;
    out.height = height * 2;
    out.getContext('2d').drawImage(this.canvas, 0, 0);
    ship.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
    r.setClearColor(0x000000, 1);
    r.setPixelRatio(prevRatio);
    r.setSize(prevSize.x, prevSize.y, false);
    return out;
  }
}
