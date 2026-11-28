import * as THREE from 'three';
import { PLANES } from '../../config.js';
import { clamp } from '../../core/math.js';
import { P_GLOW, P_RING, P_DEBRIS } from '../../entities/Particle.js';
import { toWorldX, toWorldZ, K } from './Scene3D.js';
import { materials, buildEnemyGeometries, buildBoss, buildPlayerShip, buildCoinGeometries, buildBulletGeometries, buildPowerupGeometry } from './models.js';
import { coinFaceTexture, ringTexture } from './textures.js';

const PU_COLOR = { rapid: 0xffb347, double: 0x6fe3ff, shield: 0x7da8ff, health: 0x7dff9d, coinx: 0xffe36b, damage: 0xff7a8a };
const MAX_PARTICLES = 700;
const MAX_DEBRIS = 150;
const MAX_RINGS = 14;
const ENEMY_CAP = { drone: 70, dart: 70, heavy: 40 };

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const WHITE = new THREE.Color(1, 1, 1);

const PARTICLE_RGB = {
  white: [1, 1, 1],
  cyan: [0.35, 0.8, 1],
  blue: [0.28, 0.5, 1],
  orange: [1, 0.55, 0.2],
  yellow: [1, 0.86, 0.35],
  gold: [1, 0.78, 0.24],
  green: [0.35, 1, 0.55],
  red: [1, 0.28, 0.36],
  purple: [0.7, 0.4, 1],
  gray: [0.6, 0.64, 0.68],
};

const SHIELD_VERT = `
varying vec3 vN; varying vec3 vV;
void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const SHIELD_FRAG = `
uniform vec3 uColor; uniform float uOpacity; varying vec3 vN; varying vec3 vV;
void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4); gl_FragColor = vec4(uColor * (0.5 + f * 2.2), (f * 0.85 + 0.06) * uOpacity); }`;

const PARTICLE_VERT = `
attribute vec4 aColor; attribute float aSize; uniform float uScale; varying vec4 vColor;
void main(){ vColor = aColor; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = max(1.0, aSize * uScale / -mv.z); }`;
const PARTICLE_FRAG = `
uniform sampler2D uMap; varying vec4 vColor;
void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(vColor.rgb * t.rgb, t.a * vColor.a);
#include <colorspace_fragment>
}`;

/** Instanced mesh whose per-instance colour is initialised so it can be tinted for hit flashes. */
function instanced(geo, mat, max) {
  const m = new THREE.InstancedMesh(geo, mat, max);
  m.frustumCulled = false;
  m.count = 0;
  for (let i = 0; i < max; i++) m.setColorAt(i, WHITE);
  m.instanceColor.needsUpdate = true;
  return m;
}

/** Mirrors the simulation state into 3D objects. Nothing here mutates gameplay. */
export class EntityViews {
  constructor(s3, sprites) {
    this.s3 = s3;
    this.scene = s3.scene;
    this.sprites = sprites;
    this.M = materials();
    this.t = 0;
    this.buildEnemies();
    this.buildBosses();
    this.buildProjectiles();
    this.buildPickups();
    this.buildParticles();
    this.players = [];
    this.playerIndex = -1;
    this.player = null;
    this.shield = this.buildShield();
    this.scene.add(this.shield);
  }

  // ------------------------------------------------------------ builders
  buildEnemies() {
    const geos = buildEnemyGeometries();
    this.enemies = {};
    for (const type in geos) {
      const hull = instanced(geos[type].hull, this.M.hull, ENEMY_CAP[type]);
      const glow = instanced(geos[type].glow, this.M.glow, ENEMY_CAP[type]);
      this.scene.add(hull, glow);
      this.enemies[type] = { hull, glow };
    }
  }

  buildBosses() {
    this.bosses = { big: buildBoss(true), mini: buildBoss(false) };
    for (const k in this.bosses) {
      this.bosses[k].visible = false;
      this.scene.add(this.bosses[k]);
    }
  }

  buildProjectiles() {
    const g = buildBulletGeometries();
    this.pCore = instanced(g.core, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 2.5, 2.5), toneMapped: false }), 260);
    this.pGlow = instanced(g.glow, new THREE.MeshBasicMaterial({ color: 0x3aa8ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 260);
    const orb = new THREE.IcosahedronGeometry(0.17, 1);
    const halo = new THREE.SphereGeometry(0.4, 12, 8);
    this.eCore = instanced(orb, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.2, 2.2), toneMapped: false }), 160);
    this.eGlow = instanced(halo, new THREE.MeshBasicMaterial({ color: 0xff3a5a, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 160);
    this.scene.add(this.pCore, this.pGlow, this.eCore, this.eGlow);
  }

  buildPickups() {
    const { body, face } = buildCoinGeometries();
    const tex = coinFaceTexture();
    this.coinBody = instanced(body, new THREE.MeshStandardMaterial({ color: 0xffc233, metalness: 0.95, roughness: 0.28, emissive: 0x6a3a00, emissiveIntensity: 0.6 }), 140);
    this.coinFace = instanced(face, new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.45, metalness: 0.6, roughness: 0.35 }), 140);
    this.scene.add(this.coinBody, this.coinFace);

    // power-ups: a glowing crate with the icon on every face
    const geo = buildPowerupGeometry();
    this.puMats = {};
    for (const k in this.sprites.powerup) {
      const t = new THREE.CanvasTexture(this.sprites.powerup[k]);
      t.colorSpace = THREE.SRGBColorSpace;
      this.puMats[k] = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.85, metalness: 0.25, roughness: 0.4 });
    }
    this.puPool = Array.from({ length: 10 }, () => {
      const g = new THREE.Group();
      const mesh = new THREE.Mesh(geo, this.puMats.rapid);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.s3.glowTex, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7, toneMapped: false }));
      halo.scale.setScalar(2.2);
      g.add(halo, mesh);
      g.userData = { mesh, halo };
      g.visible = false;
      this.scene.add(g);
      return g;
    });
  }

  buildParticles() {
    const geo = new THREE.BufferGeometry();
    this.pPos = new Float32Array(MAX_PARTICLES * 3);
    this.pCol = new Float32Array(MAX_PARTICLES * 4);
    this.pSize = new Float32Array(MAX_PARTICLES);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.pCol, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.pSize, 1).setUsage(THREE.DynamicDrawUsage));
    this.pMat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: this.s3.glowTex }, uScale: { value: 400 } },
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.points = new THREE.Points(geo, this.pMat);
    this.points.frustumCulled = false;
    this.scene.add(this.points);

    const rtex = ringTexture();
    this.rings = Array.from({ length: MAX_RINGS }, () => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: rtex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
      );
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      this.scene.add(m);
      return m;
    });

    this.debris = instanced(new THREE.BoxGeometry(1, 0.55, 0.8), new THREE.MeshStandardMaterial({ color: 0x7a838a, metalness: 0.8, roughness: 0.5 }), MAX_DEBRIS);
    this.scene.add(this.debris);
  }

  buildShield() {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(1.25, 32, 20),
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(0.35, 0.65, 1) }, uOpacity: { value: 1 } },
        vertexShader: SHIELD_VERT,
        fragmentShader: SHIELD_FRAG,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    m.visible = false;
    return m;
  }

  // ------------------------------------------------------------ per frame
  sync(world, dt, mode) {
    this.t += dt;
    this.pMat.uniforms.uScale.value = this.s3.pointScale || 400;
    this.syncPlayer(world, mode === 'menu');
    if (mode === 'menu') this.hideWorldObjects();
    else {
      this.syncEnemies(world);
      this.syncProjectiles(world);
      this.syncPickups(world);
    }
    this.syncParticles(world.fx);
    this.s3.setBoom(world.fx.boom);
  }

  hideWorldObjects() {
    for (const k in this.enemies) this.enemies[k].hull.count = this.enemies[k].glow.count = 0;
    for (const k in this.bosses) this.bosses[k].visible = false;
    this.pCore.count = this.pGlow.count = this.eCore.count = this.eGlow.count = 0;
    this.coinBody.count = this.coinFace.count = 0;
    for (const g of this.puPool) g.visible = false;
  }

  // ---- player
  getPlayerModel(index) {
    if (!this.players[index]) {
      const g = buildPlayerShip(index);
      g.visible = false;
      this.scene.add(g);
      this.players[index] = g;
    }
    return this.players[index];
  }

  syncPlayer(world, menu) {
    const p = world.player;
    if (this.playerIndex !== world.planeIndex) {
      if (this.player) this.player.visible = false;
      this.playerIndex = world.planeIndex;
      this.player = this.getPlayerModel(this.playerIndex);
      this.pGlow.material.color.set(PLANES[this.playerIndex].accent).multiplyScalar(1.4);
    }
    const ship = this.player;
    if (!p.alive) {
      ship.visible = false;
      this.shield.visible = false;
      return;
    }
    const blink = !menu && p.invuln > 0 && world.buffs.shield <= 0 && Math.floor(p.invuln * 14) % 2 === 0;
    ship.visible = !blink;
    const bob = Math.sin(this.t * 2.4) * 0.07;
    const x = toWorldX(p.x);
    const z = toWorldZ(p.y);
    ship.position.set(menu ? 0 : x, bob + (menu ? 0.4 : 0), menu ? 3.6 : z);
    ship.scale.setScalar(menu ? 1.6 : 1.25);
    if (menu) ship.rotation.set(0.12, Math.sin(this.t * 0.7) * 0.6 + 0.35, Math.sin(this.t * 0.9) * 0.08);
    else ship.rotation.set(clamp(p.vy / 1500, -0.18, 0.18), 0, clamp(-p.vx / 900, -0.5, 0.5) + Math.sin(this.t * 1.7) * 0.02);

    const flick = 0.82 + 0.18 * Math.sin(this.t * 55) + Math.random() * 0.12;
    const thrust = menu ? 0.8 : clamp(1 - p.vy / 350, 0.5, 1.7);
    const { flames, glows, nozzleZ } = ship.userData;
    flames.forEach((f, i) => {
      const wobble = 1 + 0.12 * Math.sin(this.t * 38 + i * 1.7);
      f.scale.set(wobble, flick * thrust * (1 + 0.1 * Math.sin(this.t * 23 + i)), wobble);
      f.position.z = nozzleZ + (f.geometry.parameters.height * f.scale.y) / 2;
    });
    glows.forEach((gl) => gl.scale.setScalar(0.8 * flick * (0.9 + thrust * 0.3)));
    ship.userData.core.scale.setScalar(1 + (p.muzzle > 0 ? 0.6 * p.muzzle : 0) + 0.15 * Math.sin(this.t * 6));

    this.shield.visible = world.buffs.shield > 0 && !menu;
    if (this.shield.visible) {
      this.shield.position.set(x, bob, z);
      const low = world.buffs.shield < 2 && Math.floor(this.t * 8) % 2 === 0;
      this.shield.material.uniforms.uOpacity.value = low ? 0.3 : 1;
      this.shield.rotation.y += 0.02;
    }
  }

  // ---- enemies / boss
  syncEnemies(world) {
    const counts = { drone: 0, dart: 0, heavy: 0 };
    let boss = null;
    for (const e of world.enemies.active) {
      if (!e.active) continue;
      if (e.isBoss) {
        boss = e;
        continue;
      }
      const set = this.enemies[e.type];
      const i = counts[e.type]++;
      if (i >= ENEMY_CAP[e.type]) continue;
      const bob = Math.sin(e.t * 2 + e.seed) * 0.12;
      const yaw = e.mode === 'dive' ? Math.atan2(e.vx * K, e.vy * K) : Math.sin(e.t * 0.8 + e.seed) * 0.12;
      const roll = e.mode === 'dive' ? Math.sin(e.t * 9) * 0.5 : Math.sin(e.t * 1.6 + e.seed) * 0.14;
      _e.set(0, yaw, roll);
      _q.setFromEuler(_e);
      _p.set(toWorldX(e.x), 0.55 + bob, toWorldZ(e.y));
      _s.setScalar(1.35);
      _m.compose(_p, _q, _s);
      set.hull.setMatrixAt(i, _m);
      set.glow.setMatrixAt(i, _m);
      const f = 1 + e.flash * 2.6;
      _c.setRGB(f, f, f);
      set.hull.setColorAt(i, _c);
      set.glow.setColorAt(i, _c);
    }
    for (const type in this.enemies) {
      const set = this.enemies[type];
      set.hull.count = set.glow.count = Math.min(counts[type], ENEMY_CAP[type]);
      set.hull.instanceMatrix.needsUpdate = set.glow.instanceMatrix.needsUpdate = true;
      set.hull.instanceColor.needsUpdate = set.glow.instanceColor.needsUpdate = true;
    }
    this.syncBoss(boss);
  }

  syncBoss(e) {
    this.bosses.big.visible = this.bosses.mini.visible = false;
    if (!e) return;
    const g = e.big ? this.bosses.big : this.bosses.mini;
    g.visible = true;
    const { core, halo, bodyMat, accent } = g.userData;
    g.position.set(toWorldX(e.x), 0.2 + Math.sin(e.t * 1.3) * 0.12, toWorldZ(e.y));
    g.rotation.set(0, 0, Math.sin(e.t * 0.9) * 0.05 + (e.dying ? Math.sin(this.t * 40) * 0.04 : 0));
    g.scale.setScalar(e.rx / 100);
    const phaseCol = e.phase === 3 ? 0xff2a4a : e.phase === 2 ? 0xffa030 : accent;
    core.material.color.set(phaseCol).multiplyScalar(2.5);
    halo.material.color.set(phaseCol);
    const pulse = 1 + 0.12 * Math.sin(this.t * 6) * e.phase;
    core.scale.setScalar(pulse);
    halo.scale.setScalar(pulse * 1.1);
    bodyMat.emissive.setRGB(1, 0.55, 0.3).multiplyScalar(e.flash * 0.22);
  }

  // ---- bullets
  syncProjectiles(world) {
    let n = 0;
    for (const b of world.bullets.active) {
      if (n >= 260) break;
      const boosted = b.kind === 1;
      _e.set(0, Math.atan2(b.vx, b.vy), 0);
      _q.setFromEuler(_e);
      _p.set(toWorldX(b.x), 0.45, toWorldZ(b.y));
      _s.set(boosted ? 1.9 : 1, boosted ? 1.9 : 1, 1);
      _m.compose(_p, _q, _s);
      this.pCore.setMatrixAt(n, _m);
      this.pGlow.setMatrixAt(n, _m);
      if (boosted) _c.setRGB(1.6, 0.85, 0.5);
      else _c.setRGB(1, 1, 1);
      this.pGlow.setColorAt(n, _c);
      n++;
    }
    this.pCore.count = this.pGlow.count = n;
    this.pCore.instanceMatrix.needsUpdate = this.pGlow.instanceMatrix.needsUpdate = true;
    this.pGlow.instanceColor.needsUpdate = true;

    n = 0;
    for (const b of world.enemyBullets.active) {
      if (n >= 160) break;
      const big = b.kind === 1;
      _q.identity();
      _p.set(toWorldX(b.x), 0.45, toWorldZ(b.y));
      _s.setScalar(big ? 1.7 : 1);
      _m.compose(_p, _q, _s);
      this.eCore.setMatrixAt(n, _m);
      this.eGlow.setMatrixAt(n, _m);
      if (big) _c.setRGB(1.5, 0.8, 0.3);
      else _c.setRGB(1, 1, 1);
      this.eGlow.setColorAt(n, _c);
      n++;
    }
    this.eCore.count = this.eGlow.count = n;
    this.eCore.instanceMatrix.needsUpdate = this.eGlow.instanceMatrix.needsUpdate = true;
    this.eGlow.instanceColor.needsUpdate = true;
  }

  // ---- coins / power-ups
  syncPickups(world) {
    let nc = 0;
    let np = 0;
    for (const c of world.pickups.active) {
      if (c.kind === 'coin') {
        if (nc >= 140) continue;
        _e.set(0.25, c.t * 5 + c.seed, 0);
        _q.setFromEuler(_e);
        _p.set(toWorldX(c.x), 0.5 + Math.sin(c.t * 3) * 0.06, toWorldZ(c.y));
        _s.setScalar(1.15);
        _m.compose(_p, _q, _s);
        this.coinBody.setMatrixAt(nc, _m);
        this.coinFace.setMatrixAt(nc, _m);
        nc++;
      } else if (np < this.puPool.length) {
        const g = this.puPool[np++];
        g.visible = true;
        g.userData.mesh.material = this.puMats[c.kind];
        g.userData.halo.material.color.setHex(PU_COLOR[c.kind]);
        g.position.set(toWorldX(c.x), 0.7 + Math.sin(c.t * 3) * 0.1, toWorldZ(c.y));
        g.userData.mesh.rotation.set(0.4, c.t * 2.2, 0.15);
        g.userData.mesh.scale.setScalar((1 + Math.sin(c.t * 5) * 0.06) * 1.25);
      }
    }
    for (let i = np; i < this.puPool.length; i++) this.puPool[i].visible = false;
    this.coinBody.count = this.coinFace.count = nc;
    this.coinBody.instanceMatrix.needsUpdate = this.coinFace.instanceMatrix.needsUpdate = true;
  }

  // ---- particles
  syncParticles(fx) {
    let n = 0;
    let nr = 0;
    let nd = 0;
    for (const p of fx.particles.active) {
      const a = clamp(p.life / p.max, 0, 1);
      const x = toWorldX(p.x);
      const z = toWorldZ(p.y);
      if (p.kind === P_GLOW) {
        if (n >= MAX_PARTICLES) continue;
        const rgb = PARTICLE_RGB[p.color] || PARTICLE_RGB.white;
        const i3 = n * 3;
        const i4 = n * 4;
        this.pPos[i3] = x;
        this.pPos[i3 + 1] = p.h;
        this.pPos[i3 + 2] = z;
        this.pCol[i4] = rgb[0] * 1.9;
        this.pCol[i4 + 1] = rgb[1] * 1.9;
        this.pCol[i4 + 2] = rgb[2] * 1.9;
        this.pCol[i4 + 3] = a;
        this.pSize[n] = p.size * (0.4 + 0.6 * a) * 2 * K;
        n++;
      } else if (p.kind === P_RING) {
        if (nr >= MAX_RINGS) continue;
        const m = this.rings[nr++];
        m.visible = true;
        m.position.set(x, 0.3, z);
        m.scale.setScalar(Math.max(0.1, p.size * K * 2.4));
        const rgb = p.color === 'blue' ? [0.45, 0.7, 1] : [1, 0.62, 0.3];
        m.material.color.setRGB(rgb[0] * 2, rgb[1] * 2, rgb[2] * 2);
        m.material.opacity = a;
      } else if (p.kind === P_DEBRIS) {
        if (nd >= MAX_DEBRIS) continue;
        _e.set(p.rot, p.rot * 0.7, p.rot * 1.3);
        _q.setFromEuler(_e);
        _p.set(x, p.h, z);
        _s.setScalar(p.size * K * 1.4 * (0.4 + 0.6 * a));
        _m.compose(_p, _q, _s);
        this.debris.setMatrixAt(nd++, _m);
      }
    }
    for (let i = nr; i < this.rings.length; i++) this.rings[i].visible = false;
    const g = this.points.geometry;
    g.setDrawRange(0, n);
    g.attributes.position.needsUpdate = true;
    g.attributes.aColor.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
    this.debris.count = nd;
    this.debris.instanceMatrix.needsUpdate = true;
  }
}
