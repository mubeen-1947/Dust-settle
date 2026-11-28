import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PLANES } from '../../config.js';
import { panelTextures, glowTexture } from './textures.js';

/**
 * Procedural 3D models. Everything is generated from primitives and merged into
 * a few geometries (hull with vertex colours + an emissive "glow" layer) so the
 * game stays at a handful of draw calls per object type.
 * Conventions: player nose points to -Z (away from the camera); enemies face +Z.
 */
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/** Seeded random for stable greebles. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

class Builder {
  constructor() {
    this.parts = [];
  }

  add(geo, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], color = 0xffffff, hdr = 1 } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    const n = g.attributes.position.count;
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    g.clearGroups();
    _e.set(rot[0], rot[1], rot[2]);
    _q.setFromEuler(_e);
    _p.set(pos[0], pos[1], pos[2]);
    _s.set(scale[0], scale[1], scale[2]);
    g.applyMatrix4(_m.compose(_p, _q, _s));
    const c = new THREE.Color(color);
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = c.r * hdr;
      arr[i * 3 + 1] = c.g * hdr;
      arr[i * 3 + 2] = c.b * hdr;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    this.parts.push(g);
    return this;
  }

  /** Thin glowing strip between two points on the XZ plane. */
  strip(x0, z0, x1, z1, y, color, hdr = 3, w = 0.03) {
    const dx = x1 - x0;
    const dz = z1 - z0;
    return this.add(new THREE.BoxGeometry(Math.hypot(dx, dz), w, w), {
      pos: [(x0 + x1) / 2, y, (z0 + z1) / 2],
      rot: [0, -Math.atan2(dz, dx), 0],
      color,
      hdr,
    });
  }

  build() {
    const g = mergeGeometries(this.parts, false);
    this.parts.forEach((p) => p.dispose());
    g.computeBoundingSphere();
    return g;
  }
}

/** Flat extruded plate from XZ points (z>0 = towards the tail/camera). */
function flat(pts, t = 0.06, bevel = 0.012) {
  const s = new THREE.Shape();
  pts.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)));
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, -t / 2, 0);
  return g;
}

const mirror = (pts) => pts.map(([x, z]) => [-x, z]);

// ------------------------------------------------------------------ materials
let MATS = null;
export function materials() {
  if (MATS) return MATS;
  const panel = panelTextures();
  const hull = new THREE.MeshStandardMaterial({ vertexColors: true, map: panel.map, bumpMap: panel.bump, bumpScale: 0.7, metalness: 0.72, roughness: 0.4, envMapIntensity: 1.35 });
  MATS = {
    hull,
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0a1428, metalness: 0.95, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 2.2, emissive: 0x0a2a60, emissiveIntensity: 0.4 }),
    additive: (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  };
  return MATS;
}

// ------------------------------------------------------------------ player planes
/** Per-plane body proportions and paint. Accent colours come from config PLANES. */
const PLANE3D = [
  { wing: 'swept', len: 2.3, r: 0.2, span: 0.85, fins: 0, hull: 0xdde4f2, dark: 0x30405f, wc: 0x3a5088 }, // falcon
  { wing: 'delta', len: 2.5, r: 0.17, span: 0.9, fins: 2, hull: 0xcfe8d8, dark: 0x1e3a2a, wc: 0x2f8a55 }, // viper
  { wing: 'bi', len: 2.2, r: 0.26, span: 0.8, fins: 0, hull: 0xe8c08a, dark: 0x4a2c12, wc: 0x9a6428, pods: true }, // titan
  { wing: 'broad', len: 2.4, r: 0.18, span: 0.95, fins: 2, hull: 0x9a82c8, dark: 0x1c1030, wc: 0x44207a }, // phantom
  { wing: 'forward', len: 2.2, r: 0.19, span: 0.88, fins: 0, hull: 0xf4d4ea, dark: 0x5a2a4a, wc: 0xb040a0, pods: true }, // nova
  { wing: 'swept', len: 2.3, r: 0.23, span: 0.82, fins: 2, hull: 0xd0f4ef, dark: 0x174a48, wc: 0x2aa898 }, // aegis
  { wing: 'bi', len: 2.3, r: 0.21, span: 0.85, fins: 0, hull: 0xf2dc8a, dark: 0x5a4208, wc: 0xc8961c }, // magnus
  { wing: 'delta', len: 2.4, r: 0.22, span: 0.92, fins: 2, hull: 0xe8a4aa, dark: 0x4a0e18, wc: 0xb02838 }, // striker
  { wing: 'forward', len: 2.5, r: 0.16, span: 0.9, fins: 2, hull: 0xe4f6ff, dark: 0x2a5870, wc: 0x5ab8d8, pods: true }, // comet
  { wing: 'broad', len: 2.4, r: 0.21, span: 0.95, fins: 0, hull: 0x59504e, dark: 0x120e10, wc: 0xc85a1a }, // eclipse
  { wing: 'broad', len: 2.6, r: 0.22, span: 1.0, fins: 2, hull: 0xf0e4b0, dark: 0x1a1e3a, wc: 0x182050, pods: true }, // omega
];

const WINGS = {
  swept: [[[0.15, -0.2], [0.85, 0.55], [0.88, 0.85], [0.2, 0.75]]],
  delta: [[[0.15, -0.5], [0.9, 0.85], [0.15, 0.85]]],
  forward: [[[0.15, 0.15], [0.88, -0.3], [0.9, -0.1], [0.2, 0.75]]],
  bi: [
    [[0.15, -0.3], [0.8, 0.15], [0.8, 0.3], [0.15, 0.2]],
    [[0.15, 0.3], [0.9, 0.7], [0.9, 0.9], [0.15, 0.85]],
  ],
  broad: [[[0.15, -0.1], [0.7, 0.2], [0.95, 0.85], [0.2, 0.85]]],
};

export function buildPlayerShip(index) {
  const st = PLANE3D[index];
  const accent = new THREE.Color(PLANES[index].accent);
  const M = materials();
  const hull = new Builder();
  const glow = new Builder();
  const { len, r } = st;

  // fuselage: lathe profile nose -> tail
  const prof = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const rad = t < 0.4 ? Math.pow(Math.sin((t / 0.4) * Math.PI * 0.5), 0.8) : 1 - 0.32 * Math.pow((t - 0.4) / 0.6, 1.4);
    prof.push(new THREE.Vector2(Math.max(0.001, r * rad), t * len));
  }
  hull.add(new THREE.LatheGeometry(prof, 24), { pos: [0, 0, -len / 2], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.78], color: st.hull });
  hull.add(new THREE.BoxGeometry(0.1, 0.07, len * 0.5), { pos: [0, r * 0.7, len * 0.12], color: st.dark });
  for (const s of [-1, 1]) {
    hull.add(new THREE.BoxGeometry(0.11, 0.1, 0.34), { pos: [s * (r + 0.02), -0.02, -len * 0.05], color: st.dark });
    glow.add(new THREE.BoxGeometry(0.025, 0.025, len * 0.55), { pos: [s * (r * 0.95), 0.03, len * 0.08], color: accent, hdr: 3 });
  }

  // wings
  for (const poly of WINGS[st.wing]) {
    const yOff = st.wing === 'bi' ? (poly[0][1] < 0 ? 0.1 : -0.05) : 0;
    const sp = st.span;
    const pts = poly.map(([x, z]) => [x * sp, z * (len / 2.3)]);
    for (const side of [1, -1]) {
      const p = side === 1 ? pts : mirror(pts);
      hull.add(flat(p, 0.055), { pos: [0, yOff, 0], color: st.wc });
      glow.strip(p[0][0], p[0][1], p[1][0], p[1][1], yOff + 0.035, accent, 3);
      glow.add(new THREE.SphereGeometry(0.035, 8, 6), { pos: [p[1][0], yOff, p[1][1]], color: accent, hdr: 4 });
    }
  }
  if (st.wing === 'bi') {
    for (const s of [-1, 1]) hull.add(new THREE.BoxGeometry(0.03, 0.2, 0.05), { pos: [s * 0.55, 0.03, 0.45], color: st.dark });
  }
  if (st.fins) {
    for (const s of [-1, 1]) {
      hull.add(new THREE.BoxGeometry(0.035, 0.42, 0.42), { pos: [s * (r + 0.1), 0.2, len * 0.32], rot: [0.25, 0, s * 0.3], color: st.wc });
      glow.add(new THREE.BoxGeometry(0.02, 0.02, 0.3), { pos: [s * (r + 0.16), 0.38, len * 0.34], color: accent, hdr: 3 });
    }
  }
  if (st.pods) {
    for (const s of [-1, 1]) {
      hull.add(new THREE.CylinderGeometry(0.07, 0.07, 0.75, 10), { pos: [s * st.span * 0.62, 0, 0.1], rot: [Math.PI / 2, 0, 0], color: st.dark });
      glow.add(new THREE.SphereGeometry(0.05, 8, 6), { pos: [s * st.span * 0.62, 0, -0.3], color: accent, hdr: 4 });
    }
  }
  // engines + animated flames
  const engineZ = len / 2 - 0.05;
  const flames = [];
  const glows = [];
  const flameGroup = new THREE.Group();
  const nozzleZ = engineZ + 0.26;
  const glowTex = glowTexture();
  for (const s of [-1, 1]) {
    hull.add(new THREE.CylinderGeometry(0.11, 0.13, 0.5, 14), { pos: [s * 0.15, -0.01, engineZ], rot: [Math.PI / 2, 0, 0], color: st.dark });
    glow.add(new THREE.TorusGeometry(0.1, 0.022, 8, 20), { pos: [s * 0.15, -0.01, engineZ + 0.26], color: accent, hdr: 4 });
    // three nested cones = a real fire plume: orange outside, yellow middle, white-hot core
    const layers = [
      [0.2, 2.2, new THREE.Color(1, 0.22, 0.02).multiplyScalar(1.3), 0.7],
      [0.12, 1.5, new THREE.Color(1, 0.55, 0.08).multiplyScalar(1.2), 0.6],
      [0.06, 0.85, new THREE.Color(1, 0.9, 0.55), 0.8],
    ];
    for (const [rad, length, color, opacity] of layers) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(rad, length, 16, 1, true), M.additive(color, opacity));
      f.rotation.x = Math.PI / 2; // tip points to +Z (behind the ship)
      f.position.set(s * 0.15, -0.01, nozzleZ + length / 2);
      flameGroup.add(f);
      flames.push(f);
    }
    const nozzleGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(1, 0.4, 0.08), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7, toneMapped: false }));
    nozzleGlow.scale.setScalar(0.95);
    nozzleGlow.position.set(s * 0.15, -0.01, nozzleZ + 0.1);
    flameGroup.add(nozzleGlow);
    glows.push(nozzleGlow);
  }

  const group = new THREE.Group();
  group.add(new THREE.Mesh(hull.build(), M.hull), new THREE.Mesh(glow.build(), M.glow), flameGroup);

  // canopy with a glowing energy core
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), M.glass);
  canopy.scale.set(r * 0.62, r * 0.55, len * 0.17);
  canopy.position.set(0, r * 0.62, -len * 0.16);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), M.additive(accent.clone().multiplyScalar(2), 0.9));
  core.position.set(0, r * 0.6, -len * 0.14);
  group.add(canopy, core);

  group.userData = { flames, glows, core, len, nozzleZ, accent: PLANES[index].accent };
  return group;
}

// ------------------------------------------------------------------ enemies
const GRAY = 0x8a949b;
const DARK = 0x2a3137;
const GREEN = 0x3dff86;

function droneGeo() {
  const b = new Builder();
  const g = new Builder();
  b.add(new THREE.CylinderGeometry(0.42, 0.64, 0.3, 6), { color: GRAY });
  b.add(new THREE.CylinderGeometry(0.28, 0.4, 0.14, 6), { pos: [0, 0.2, 0], color: DARK });
  b.add(new THREE.CylinderGeometry(0.1, 0.18, 0.12, 8), { pos: [0, 0.3, 0], color: GRAY });
  b.add(new THREE.CylinderGeometry(0.62, 0.34, 0.14, 6), { pos: [0, -0.2, 0], color: DARK });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    b.add(new THREE.BoxGeometry(0.2, 0.1, 0.34), { pos: [Math.cos(a) * 0.56, 0.04, Math.sin(a) * 0.56], rot: [0, -a + Math.PI / 2, 0], color: 0x5c666d });
  }
  for (const s of [-1, 1]) {
    b.add(new THREE.CylinderGeometry(0.095, 0.095, 0.75, 10), { pos: [s * 0.74, 0, 0.02], rot: [Math.PI / 2, 0, 0], color: GRAY });
    b.add(new THREE.ConeGeometry(0.095, 0.24, 10), { pos: [s * 0.74, 0, 0.55], rot: [Math.PI / 2, 0, 0], color: DARK });
    b.add(new THREE.BoxGeometry(0.4, 0.05, 0.06), { pos: [s * 0.5, 0, 0.0], color: DARK });
    g.add(new THREE.SphereGeometry(0.075, 8, 6), { pos: [s * 0.74, 0, -0.38], color: GREEN, hdr: 3.5 });
  }
  g.add(new THREE.TorusGeometry(0.53, 0.026, 6, 24), { pos: [0, 0.01, 0], rot: [Math.PI / 2, 0, 0], color: GREEN, hdr: 2.6 });
  g.add(new THREE.SphereGeometry(0.15, 12, 8), { pos: [0, 0.04, 0.5], scale: [1.4, 0.8, 1], color: GREEN, hdr: 4 });
  g.add(new THREE.TorusGeometry(0.16, 0.02, 6, 16), { pos: [0, 0.3, 0], rot: [Math.PI / 2, 0, 0], color: GREEN, hdr: 3 });
  return { hull: b.build(), glow: g.build() };
}

function dartGeo() {
  const b = new Builder();
  const g = new Builder();
  b.add(new THREE.ConeGeometry(0.2, 1.3, 4), { rot: [Math.PI / 2, Math.PI / 4, 0], pos: [0, 0, 0.1], color: 0x7d9086 });
  b.add(new THREE.BoxGeometry(0.2, 0.12, 0.5), { pos: [0, 0.06, -0.25], color: DARK });
  for (const side of [1, -1]) {
    const pts = [[0.1, 0.25], [0.78, -0.35], [0.74, -0.5], [0.1, -0.15]];
    const p = side === 1 ? pts : mirror(pts);
    b.add(flat(p, 0.045), { color: 0x4f6a5a });
    g.strip(p[0][0], p[0][1], p[1][0], p[1][1], 0.03, GREEN, 3);
    g.add(new THREE.SphereGeometry(0.045, 8, 6), { pos: [p[1][0], 0, p[1][1]], color: GREEN, hdr: 4 });
  }
  g.add(new THREE.BoxGeometry(0.035, 0.035, 0.6), { pos: [0, 0.14, 0.2], color: GREEN, hdr: 3 });
  g.add(new THREE.SphereGeometry(0.11, 10, 8), { pos: [0, 0, -0.5], color: 0x7dffb0, hdr: 4 });
  return { hull: b.build(), glow: g.build() };
}

function heavyGeo() {
  const b = new Builder();
  const g = new Builder();
  b.add(new THREE.CylinderGeometry(0.85, 1.05, 0.5, 8), { scale: [1.1, 1, 0.9], color: GRAY });
  b.add(new THREE.CylinderGeometry(0.6, 0.8, 0.22, 8), { pos: [0, 0.34, 0], scale: [1.1, 1, 0.9], color: DARK });
  b.add(new THREE.CylinderGeometry(0.22, 0.34, 0.2, 8), { pos: [0, 0.52, 0.05], color: GRAY });
  b.add(new THREE.BoxGeometry(0.9, 0.34, 0.6), { pos: [0, 0, 0.78], color: 0x5a646b });
  for (const s of [-1, 1]) {
    b.add(new THREE.CylinderGeometry(0.1, 0.12, 1.0, 12), { pos: [s * 0.52, 0.05, 1.0], rot: [Math.PI / 2, 0, 0], color: DARK });
    b.add(new THREE.CylinderGeometry(0.14, 0.14, 0.18, 12), { pos: [s * 0.52, 0.05, 1.45], rot: [Math.PI / 2, 0, 0], color: GRAY });
    g.add(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 10), { pos: [s * 0.52, 0.05, 1.55], rot: [Math.PI / 2, 0, 0], color: GREEN, hdr: 4 });
    b.add(new THREE.BoxGeometry(0.1, 0.5, 0.9), { pos: [s * 1.05, 0.05, -0.1], rot: [0, s * 0.18, 0], color: 0x3e474d });
    b.add(new THREE.CylinderGeometry(0.17, 0.2, 0.55, 12), { pos: [s * 0.62, 0, -0.78], rot: [Math.PI / 2, 0, 0], color: DARK });
    g.add(new THREE.CircleGeometry(0.14, 14), { pos: [s * 0.62, 0, -1.07], rot: [0, Math.PI, 0], color: GREEN, hdr: 3.5 });
    for (let i = 0; i < 3; i++) g.add(new THREE.BoxGeometry(0.4, 0.025, 0.07), { pos: [s * 0.32, 0.46, -0.1 + i * 0.16], color: GREEN, hdr: 3 });
  }
  g.add(new THREE.BoxGeometry(0.8, 0.07, 0.07), { pos: [0, 0.04, 1.08], color: GREEN, hdr: 4 });
  g.add(new THREE.TorusGeometry(0.93, 0.025, 6, 32), { pos: [0, 0.26, 0], rot: [Math.PI / 2, 0, 0], scale: [1.1, 0.9, 1], color: GREEN, hdr: 2.2 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.add(new THREE.BoxGeometry(0.1, 0.1, 0.1), { pos: [Math.cos(a) * 0.86 * 1.1, 0.27, Math.sin(a) * 0.86 * 0.9], color: 0xc4ccd0 });
  }
  return { hull: b.build(), glow: g.build() };
}

export function buildEnemyGeometries() {
  return { drone: droneGeo(), dart: dartGeo(), heavy: heavyGeo() };
}

// ------------------------------------------------------------------ boss
/** Capital ship. `big` = Dreadnought (red), otherwise Warden (green). Faces +Z. Scaled by the caller. */
export function buildBoss(big) {
  const accent = big ? 0xff4a3a : 0x3dff86;
  const base = big ? 0x6a7078 : 0x707a70;
  const darkc = big ? 0x22262c : 0x1f2a22;
  const M = materials();
  const hull = new Builder();
  const glow = new Builder();
  const r = rng(big ? 11 : 23);

  const deck = [[0, 3.4], [1.3, 1.7], [3.9, -0.8], [4.1, -1.9], [2.2, -2.7], [0.9, -3.0], [-0.9, -3.0], [-2.2, -2.7], [-4.1, -1.9], [-3.9, -0.8], [-1.3, 1.7]];
  hull.add(flat(deck, 0.7, 0.05), { color: base });
  hull.add(flat(deck.map(([x, z]) => [x * 0.66, z * 0.7 - 0.1]), 0.5, 0.04), { pos: [0, 0.5, 0], color: darkc });
  hull.add(flat(deck.map(([x, z]) => [x * 0.36, z * 0.5 - 0.5]), 0.4, 0.04), { pos: [0, 0.88, 0], color: base });
  hull.add(flat(deck.map(([x, z]) => [x * 0.8, z * 0.85]), 0.5, 0.04), { pos: [0, -0.5, 0], color: darkc });

  hull.add(new THREE.BoxGeometry(0.9, 0.7, 1.1), { pos: [0, 1.4, -1.5], color: base });
  hull.add(new THREE.BoxGeometry(1.3, 0.16, 1.5), { pos: [0, 1.82, -1.5], color: darkc });
  glow.add(new THREE.BoxGeometry(0.8, 0.07, 0.05), { pos: [0, 1.5, -0.95], color: accent, hdr: 3 });

  for (const x of [-2.6, -1.4, 1.4, 2.6]) {
    hull.add(new THREE.CylinderGeometry(0.45, 0.55, 1.0, 16), { pos: [x, 0.05, -3.0], rot: [Math.PI / 2, 0, 0], color: darkc });
    glow.add(new THREE.CircleGeometry(0.4, 18), { pos: [x, 0.05, -3.52], rot: [0, Math.PI, 0], color: 0x9fd8ff, hdr: 4 });
    glow.add(new THREE.TorusGeometry(0.46, 0.04, 8, 24), { pos: [x, 0.05, -3.5], color: accent, hdr: 3 });
  }
  const turrets = [[-3.0, 0.55, -0.1], [3.0, 0.55, -0.1], [-1.9, 0.78, 1.0], [1.9, 0.78, 1.0], [-1.0, 1.35, -0.2], [1.0, 1.35, -0.2]];
  for (const [x, y, z] of turrets) {
    hull.add(new THREE.SphereGeometry(0.42, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), { pos: [x, y, z], color: darkc });
    for (const o of [-0.13, 0.13]) {
      hull.add(new THREE.CylinderGeometry(0.06, 0.07, 1.0, 8), { pos: [x + o, y + 0.2, z + 0.65], rot: [Math.PI / 2, 0, 0], color: base });
      glow.add(new THREE.CircleGeometry(0.045, 8), { pos: [x + o, y + 0.2, z + 1.16], color: accent, hdr: 4 });
    }
  }
  hull.add(new THREE.CylinderGeometry(0.3, 0.38, 2.0, 16), { pos: [0, 0.2, 2.2], rot: [Math.PI / 2, 0, 0], color: darkc });
  hull.add(new THREE.TorusGeometry(0.34, 0.07, 8, 16), { pos: [0, 0.2, 2.9], color: base });
  glow.add(new THREE.CircleGeometry(0.24, 16), { pos: [0, 0.2, 3.21], color: accent, hdr: 4 });
  for (let i = 0; i < deck.length; i++) {
    const a = deck[i];
    const b2 = deck[(i + 1) % deck.length];
    glow.strip(a[0], a[1], b2[0], b2[1], 0.36, accent, 2.2, 0.035);
  }
  for (const s of [-1, 1]) {
    glow.strip(s * 0.6, 1.4, s * 3.4, -1.2, 0.93, accent, 1.8, 0.03);
    glow.strip(s * 0.4, 2.4, s * 0.9, 0.4, 0.45, accent, 2.0, 0.03);
  }
  for (let i = 0; i < 90; i++) {
    const x = (r() - 0.5) * 6.4;
    const z = -2.4 + r() * 4.8;
    const lim = 3.9 * (1 - Math.max(0, z) / 3.4) * 0.88;
    if (Math.abs(x) > lim) continue;
    const sx = 0.12 + r() * 0.34;
    const sz = 0.12 + r() * 0.34;
    const sy = 0.05 + r() * 0.22;
    const lift = Math.abs(x) < 1.4 ? 0.5 : 0;
    hull.add(new THREE.BoxGeometry(sx, sy, sz), { pos: [x, 0.38 + sy / 2 + lift, z], color: r() < 0.5 ? base : darkc });
    if (r() < 0.12) glow.add(new THREE.BoxGeometry(sx * 0.5, 0.03, 0.03), { pos: [x, 0.42 + sy + lift, z], color: accent, hdr: 2.5 });
  }
  for (const s of [-1, 1]) {
    glow.add(new THREE.SphereGeometry(0.07, 8, 6), { pos: [s * 4.05, 0, -1.9], color: 0xff3040, hdr: 4 });
    glow.add(new THREE.SphereGeometry(0.07, 8, 6), { pos: [s * 3.9, 0, -0.8], color: 0xffffff, hdr: 4 });
  }

  const bodyMat = M.hull.clone(); // own material so hit flashes do not tint other ships
  const group = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 16), new THREE.MeshBasicMaterial({ color: accent, toneMapped: false }));
  core.position.set(0, 1.25, 0.55);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 14), M.additive(accent, 0.16));
  halo.position.copy(core.position);
  group.add(new THREE.Mesh(hull.build(), bodyMat), new THREE.Mesh(glow.build(), M.glow), core, halo);
  group.userData = { core, halo, bodyMat, accent };
  return group;
}

// ------------------------------------------------------------------ small props
export function buildCoinGeometries() {
  const body = new THREE.CylinderGeometry(0.27, 0.27, 0.07, 28);
  body.rotateX(Math.PI / 2);
  const front = new THREE.CircleGeometry(0.255, 28);
  front.translate(0, 0, 0.037);
  const back = new THREE.CircleGeometry(0.255, 28);
  back.rotateY(Math.PI);
  back.translate(0, 0, -0.037);
  return { body, face: mergeGeometries([front, back], false) };
}

export function buildBulletGeometries() {
  const core = new THREE.CylinderGeometry(0.045, 0.045, 1.0, 8);
  core.rotateX(Math.PI / 2);
  const glow = new THREE.CylinderGeometry(0.15, 0.15, 1.5, 10);
  glow.rotateX(Math.PI / 2);
  return { core, glow };
}

export function buildPowerupGeometry() {
  return new RoundedBoxGeometry(0.62, 0.62, 0.62, 3, 0.12);
}

/** Lumpy asteroid. */
export function buildRockGeometry(seed = 1) {
  const g = new THREE.IcosahedronGeometry(1, 2);
  const r = rng(seed * 313);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const offsets = new Map();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    if (!offsets.has(key)) offsets.set(key, 0.72 + r() * 0.5);
    v.multiplyScalar(offsets.get(key));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
