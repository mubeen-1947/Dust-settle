import { TAU } from '../core/math.js';
import { poly, lin, glowDot } from './draw.js';

/**
 * Procedural fighter art. Eleven planes are produced from five wing layouts,
 * a palette each and a few extras (tail fins, wing pods, fuselage width).
 * Wing polygons are given for the RIGHT wing as [x offset from centre, y].
 */
const WINGS = [
  // 0: swept
  { polys: [[[5, 26], [24, 46], [26, 56], [18, 54], [4, 60], [3, 46]]], stripe: [[7, 34], [20, 46], [18, 49], [6, 41]] },
  // 1: delta
  { polys: [[[8, 30], [27, 57], [27, 61], [5, 59], [2, 50]]], stripe: [[8, 44], [21, 56], [7, 56]] },
  // 2: forward swept with pod
  { polys: [[[7, 22], [27, 32], [27, 50], [12, 56], [2, 46]]], stripe: [[9, 30], [22, 36], [22, 40], [8, 36]], pod: [22, 38, 6, 20] },
  // 3: biplane
  { polys: [[[6, 22], [26, 30], [26, 38], [10, 38]], [[3, 44], [27, 48], [27, 58], [2, 58]]], stripe: [[5, 50], [22, 52], [22, 54], [5, 54]] },
  // 4: broad swept-back
  { polys: [[[5, 24], [27, 50], [28, 62], [14, 56], [2, 62], [2, 40]]], stripe: [[7, 36], [22, 52], [14, 52], [5, 44]] },
];

export const PLANE_STYLES = [
  { wing: 0, bw: 10, hull: ['#8e9bb5', '#f2f6ff', '#6c7894'], wc: ['#7f93bd', '#33466f', '#18223d'] }, // falcon
  { wing: 1, bw: 8, fins: true, hull: ['#5c7a68', '#d9f2e2', '#38503f'], wc: ['#4caf74', '#1f6a43', '#0d2f1d'] }, // viper
  { wing: 3, bw: 12, hull: ['#9c6a3a', '#ffd9a8', '#6a4220'], wc: ['#c98a45', '#7a4a1f', '#3a210c'] }, // titan
  { wing: 4, bw: 9, fins: true, hull: ['#3a2a58', '#a98bd8', '#1c1230'], wc: ['#6b3fb0', '#341a64', '#140a2a'] }, // phantom
  { wing: 2, bw: 9, hull: ['#b88aa6', '#fff0f8', '#8a5a7a'], wc: ['#e063b8', '#8a2a70', '#41113a'] }, // nova
  { wing: 0, bw: 11, fins: true, hull: ['#5aa8a8', '#e6fffb', '#2f6a6a'], wc: ['#35c9b8', '#17776e', '#0a3a35'] }, // aegis
  { wing: 3, bw: 10, hull: ['#b8962a', '#fff0b0', '#7a5f10'], wc: ['#e8bd34', '#a07a0c', '#4d3a04'] }, // magnus
  { wing: 1, bw: 11, hull: ['#8a2a34', '#ffc9ce', '#561018'], wc: ['#d83a4a', '#8a1424', '#3d0610'] }, // striker
  { wing: 2, bw: 8, fins: true, hull: ['#8ab8cc', '#f4fdff', '#5a8398'], wc: ['#7cd8f2', '#3a8aa8', '#173f52'] }, // comet
  { wing: 4, bw: 10, hull: ['#242028', '#8a7a78', '#0c0a0e'], wc: ['#ff7a2a', '#8a3a10', '#2a1006'] }, // eclipse
  { wing: 4, bw: 11, fins: true, hull: ['#c9b46a', '#fffbe8', '#7a6a2a'], wc: ['#1d2a5a', '#0e1634', '#05081a'] }, // omega
];

export function drawPlane(g, w, h, st, accent) {
  const cx = w / 2;
  const wing = WINGS[st.wing];
  const bw = st.bw;

  // wings (mirrored)
  for (const s of [-1, 1]) {
    g.save();
    g.translate(cx, 0);
    g.scale(s, 1);
    for (const pts of wing.polys) {
      poly(g, pts);
      g.fillStyle = lin(g, 0, 22, 27, 62, [[0, st.wc[0]], [0.6, st.wc[1]], [1, st.wc[2]]]);
      g.fill();
      g.strokeStyle = accent;
      g.lineWidth = 1;
      g.stroke();
    }
    poly(g, wing.stripe);
    g.fillStyle = accent;
    g.globalAlpha = 0.6;
    g.fill();
    g.globalAlpha = 1;
    if (wing.pod) {
      const [x, y, pw, ph] = wing.pod;
      g.beginPath();
      g.roundRect(x, y, pw, ph, 3);
      g.fillStyle = lin(g, x, 0, x + pw, 0, [[0, st.hull[1]], [1, st.hull[2]]]);
      g.fill();
      g.strokeStyle = accent;
      g.stroke();
    }
    if (st.fins) {
      poly(g, [[bw - 1, 38], [bw + 7, 54], [bw - 1, 55]]);
      g.fillStyle = st.wc[1];
      g.fill();
      g.strokeStyle = accent;
      g.lineWidth = 0.8;
      g.stroke();
    }
    g.restore();
  }

  // engine nozzles
  g.fillStyle = '#1a2036';
  g.fillRect(cx - 9, 50, 7, 8);
  g.fillRect(cx + 2, 50, 7, 8);
  g.fillStyle = st.wc[0];
  g.fillRect(cx - 9, 50, 7, 2);
  g.fillRect(cx + 2, 50, 7, 2);

  // fuselage
  poly(g, [[cx, 1], [cx + bw * 0.7, 18], [cx + bw, 40], [cx + bw * 0.7, 53], [cx - bw * 0.7, 53], [cx - bw, 40], [cx - bw * 0.7, 18]]);
  g.fillStyle = lin(g, cx - bw, 0, cx + bw, 0, [[0, st.hull[0]], [0.35, st.hull[1]], [0.65, st.hull[1]], [1, st.hull[2]]]);
  g.fill();
  g.strokeStyle = 'rgba(15,20,40,0.8)';
  g.lineWidth = 0.8;
  g.stroke();
  g.strokeStyle = 'rgba(20,30,60,0.5)';
  g.beginPath();
  g.moveTo(cx - bw * 0.7, 36);
  g.lineTo(cx + bw * 0.7, 36);
  g.moveTo(cx, 36);
  g.lineTo(cx, 52);
  g.stroke();

  // energy stripes
  g.fillStyle = accent;
  g.fillRect(cx - bw + 1.4, 38, 1.6, 12);
  g.fillRect(cx + bw - 3, 38, 1.6, 12);

  // cockpit / core
  g.beginPath();
  g.ellipse(cx, 25, 4.6, 8.5, 0, 0, TAU);
  g.fillStyle = lin(g, cx, 16, cx, 34, [[0, '#ffffff'], [0.5, accent], [1, '#0a1a40']]);
  g.fill();
  g.strokeStyle = 'rgba(10,20,50,0.9)';
  g.lineWidth = 0.8;
  g.stroke();
  glowDot(g, cx, 25, 11, accent);
  glowDot(g, cx, 5, 4, accent);

  // wing tip lights at the outermost wing point
  let tip = [0, 0];
  for (const pts of wing.polys) for (const p of pts) if (p[0] >= tip[0]) tip = p;
  glowDot(g, cx - tip[0], tip[1], 4, accent);
  glowDot(g, cx + tip[0], tip[1], 4, accent);
}
