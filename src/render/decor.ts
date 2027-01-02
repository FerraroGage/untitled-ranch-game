/** Beds, things for a room and things for a roof. On the ground the middle of the square is 0, 0. On a wall or a roof edge the line runs along x and +z is the front. */
import * as THREE from 'three';
import { WALL_H, type PieceKind } from '../data/balance';
import { Rng } from '../core/rng';
import { type Builder, patch } from './kit';
type P3 = [number, number, number];
const H = WALL_H;
/** A soft surface given as a function of two numbers from 0 to 1. Its top is up when u runs along x and v runs toward -z. */
function skin(B: Builder, mat: string, nu: number, nv: number, P: (u: number, v: number) => P3, tint: (u: number, v: number) => number, both = false) {
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = P(i / nu, j / nv), b = P((i + 1) / nu, j / nv), c = P((i + 1) / nu, (j + 1) / nv), d = P(i / nu, (j + 1) / nv), t = tint((i + 0.5) / nu, (j + 0.5) / nv), uv: [number, number][] = [[i * 0.11, j * 0.11], [i * 0.11 + 0.11, j * 0.11], [i * 0.11 + 0.11, j * 0.11 + 0.11], [i * 0.11, j * 0.11 + 0.11]]; B.quad(mat, a, b, c, d, uv, t); if (both) B.quad(mat, d, c, b, a, [uv[3], uv[2], uv[1], uv[0]], t * 0.75); }
}
/** A wooden bed with its head at -x. w: half its width. */
function bed(B: Builder, w: number) {
  for (const s of [-1, 1]) { B.box('wood', -0.97, 0, s * w - 0.04, -0.89, 0.86, s * w + 0.04, { along: 'y', tint: 0.8 }); B.box('wood', 0.89, 0, s * w - 0.04, 0.97, 0.52, s * w + 0.04, { along: 'y', tint: 0.8 }); B.box('wood', -0.89, 0.2, s * w - 0.025, 0.89, 0.34, s * w + 0.015, { along: 'x', tint: 0.9 }); }
  for (const [y0, y1] of [[0.34, 0.53], [0.56, 0.76]]) B.box('wood', -0.95, y0, -w + 0.04, -0.91, y1, w - 0.04, { along: 'z', tint: 0.95 }); B.box('wood', -0.96, 0.78, -w + 0.04, -0.9, 0.83, w - 0.04, { along: 'z', tint: 0.75 }); B.box('wood', 0.91, 0.2, -w + 0.04, 0.95, 0.44, w - 0.04, { along: 'z' });
  B.box('cloth', -0.89, 0.27, -w + 0.02, 0.89, 0.45, w - 0.02, { tint: 1.25 });
  // The blanket lies over the mattress and hangs down both sides and the foot.
  const E = w + 0.025, at = (v: number): [number, number] => v < 0.14 ? [E, 0.28 + v / 0.14 * 0.19] : v > 0.86 ? [-E, 0.28 + (1 - v) / 0.14 * 0.19] : [E - (v - 0.14) / 0.72 * 2 * E, 0.47 + 0.02 * Math.sin((v - 0.14) / 0.72 * Math.PI)];
  skin(B, 'leather', 7, 8, (u, v) => { const [z, y] = at(v); return [-0.4 + u * 1.29, y + (v > 0.1 && v < 0.9 ? 0.008 * Math.sin(u * 17 + v * 11) : 0.012 * Math.sin(u * 9)), z]; }, () => 0.62);
  skin(B, 'leather', 1, 6, (u, v) => [0.89 + u * 0.012, 0.47 - u * 0.17, E - v * 2 * E], () => 0.55);
  skin(B, 'cloth', 1, 6, (u, v) => [-0.47 + u * 0.13, 0.475 + Math.sin(u * Math.PI) * 0.018 + 0.006, E - 0.02 - v * (2 * E - 0.04)], () => 1.8);
  for (const z of w > 0.6 ? [-0.36, 0.36] : [0]) { const pw = w > 0.6 ? 0.3 : 0.34; skin(B, 'cloth', 4, 4, (u, v) => [-0.86 + u * 0.36, 0.448 + 0.12 * Math.sin(u * Math.PI) ** 0.45 * Math.sin(v * Math.PI) ** 0.45, z + pw - v * 2 * pw], () => 1.75); }
}
export function decorShape(B: Builder, k: PieceKind, on = 0): boolean {
  const r = new Rng(k.length * 131 + 3);
  const leg = (x: number, z: number, h: number, w = 0.022) => B.box('wood', x - w, 0, z - w, x + w, h, z + w, { along: 'y', tint: 0.85 });
  switch (k) {
    case 'bed': bed(B, 0.46); return true;
    case 'bigbed': bed(B, 0.71); return true;
    case 'rug': {
      // Woven bands: a dark hem, a pale line, then the middle.
      const xs = [-0.8, -0.72, -0.66, -0.4, 0, 0.4, 0.66, 0.72, 0.8], zs = [-0.6, -0.52, -0.46, -0.2, 0.2, 0.46, 0.52, 0.6];
      for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) { const ring = Math.min(i, xs.length - 2 - i, j, zs.length - 2 - j), P = (x: number, z: number): P3 => [x, 0.012 + 0.002 * Math.sin(x * 7 + z * 5), z], mid = ring > 1; B.quad(ring === 0 || (mid && i > 2 && i < 5 && j === 3) ? 'leather' : 'cloth', P(xs[i], zs[j + 1]), P(xs[i + 1], zs[j + 1]), P(xs[i + 1], zs[j]), P(xs[i], zs[j]), [[xs[i], zs[j + 1]], [xs[i + 1], zs[j + 1]], [xs[i + 1], zs[j]], [xs[i], zs[j]]], ring === 0 ? 0.9 : ring === 1 ? 1.5 : r.range(0.5, 0.62)); }
      for (const s of [-1, 1]) for (let i = 0; i < 17; i++) { const z = -0.57 + i * 0.071; B.quad('hay', [s * 0.8, 0.012, z - 0.008], [s * 0.8, 0.012, z + 0.008], [s * 0.87, 0.004, z + 0.012], [s * 0.87, 0.004, z - 0.004], [[0, 0], [0.02, 0], [0.02, 0.07], [0, 0.07]], 1.5); if (s < 0) B.quad('hay', [s * 0.87, 0.004, z - 0.004], [s * 0.87, 0.004, z + 0.012], [s * 0.8, 0.012, z + 0.008], [s * 0.8, 0.012, z - 0.008], [[0, 0], [0.02, 0], [0.02, 0.07], [0, 0.07]], 1.5); }
      return true;
    }
    case 'chair': {
      for (const x of [-0.19, 0.19]) { leg(x, 0.18, 0.44); B.box('wood', x - 0.022, 0, -0.21, x + 0.022, 0.92, -0.165, { along: 'y', tint: 0.85 }); B.box('wood', x - 0.014, 0.14, -0.17, x + 0.014, 0.17, 0.16, { along: 'z', tint: 0.8 }); }
      for (let i = 0; i < 3; i++) B.box('wood', -0.225, 0.43, -0.17 + i * 0.134, 0.225, 0.465, -0.04 + i * 0.134, { along: 'x' }); for (const y of [0.62, 0.78]) B.box('wood', -0.17, y, -0.2, 0.17, y + 0.07, -0.182, { along: 'x', tint: 1.05 }); B.box('wood', -0.22, 0.9, -0.215, 0.22, 0.94, -0.16, { along: 'x', tint: 0.75 }); return true;
    }
    case 'table': {
      for (const x of [-0.55, 0.55]) for (const z of [-0.32, 0.32]) leg(x, z, 0.72, 0.035); for (const z of [-0.33, 0.33]) B.box('wood', -0.52, 0.64, z - 0.012, 0.52, 0.72, z + 0.012, { along: 'x', tint: 0.8 }); for (const x of [-0.56, 0.56]) B.box('wood', x - 0.012, 0.64, -0.3, x + 0.012, 0.72, 0.3, { along: 'z', tint: 0.8 });
      for (let i = 0; i < 4; i++) B.box('wood', -0.65, 0.72, -0.4 + i * 0.2, 0.65, 0.755 + (i % 2) * 0.004, -0.204 + i * 0.2, { along: 'x' });
      B.beam('plate', [0.3, 0.757, 0.08], [0.3, 0.86, 0.08], 0.085, 0.085, 10, 0.7); B.beam('rust', [0.3, 0.857, 0.08], [0.3, 0.862, 0.08], 0.07, 0.07, 10, 0.25); B.beam('plate', [-0.18, 0.757, -0.06], [-0.18, 0.772, -0.06], 0.24, 0.24, 12, 0.9); B.beam('rust', [-0.02, 0.765, -0.14], [-0.02, 0.765, 0.04], 0.012, 0.012, 4, 1); return true;
    }
    case 'shelf': {
      for (const x of [-0.52, 0.52]) B.box('wood', x - 0.025, 0, -0.91, x + 0.025, 1.52, -0.62, { along: 'y', tint: 0.85 }); B.box('wood', -0.5, 0.06, -0.93, 0.5, 1.5, -0.905, { along: 'x', tint: 0.55 });
      const ys = [0.1, 0.55, 1.0, 1.45]; for (const y of ys) B.box('wood', -0.55, y, -0.91, 0.55, y + 0.04, -0.61, { along: 'x' });
      for (let i = 0; i < 6; i++) { const x = -0.4 + i * 0.075, h = r.range(0.22, 0.31), w = r.range(0.028, 0.034); B.box(i % 2 ? 'leather' : 'cloth', x - w, 0.59, -0.86, x + w, 0.59 + h, -0.68, { tint: r.range(0.5, 1.4) }); }
      for (const [x, y, rad, h, m] of [[0.2, 0.59, 0.06, 0.16, 'plate'], [0.36, 0.59, 0.05, 0.12, 'rusty'], [-0.3, 1.04, 0.07, 0.18, 'rusty'], [-0.1, 1.04, 0.05, 0.22, 'plate'], [0.3, 1.04, 0.08, 0.1, 'darkwood']] as [number, number, number, number, string][]) { B.beam(m, [x, y, -0.76], [x, y + h, -0.76], rad * 2, rad * 2, 6, 0.9); B.beam('rust', [x, y + h, -0.76], [x, y + h + 0.018, -0.76], rad * 1.5, rad * 1.5, 6, 0.8); }
      B.box('wood', -0.42, 0.14, -0.85, -0.02, 0.38, -0.66, { along: 'x', tint: 1.1 }); B.box('cloth', 0.1, 0.14, -0.85, 0.44, 0.24, -0.66, { tint: 1.3 }); return true;
    }
    case 'plant': {
      // A clay pot on a saucer. The leaves are added on their own.
      B.beam('barnwood', [0, 0, 0], [0, 0.03, 0], 0.32, 0.32, 14, 0.8); const n = 12, P = (i: number, y: number, q: number): P3 => [Math.cos(i / n * 6.2832) * q, y, Math.sin(i / n * 6.2832) * q];
      for (let i = 0; i < n; i++) { for (const [y0, y1, a, b, t] of [[0.03, 0.27, 0.11, 0.165, 1], [0.27, 0.32, 0.18, 0.18, 1.25]]) B.quad('barnwood', P(i + 1, y0, a), P(i, y0, a), P(i, y1, b), P(i + 1, y1, b), [[0.05, 0], [0, 0], [0, 0.05], [0.05, 0.05]], t); B.quad('barnwood', P(i + 1, 0.27, 0.165), P(i, 0.27, 0.165), P(i, 0.27, 0.18), P(i + 1, 0.27, 0.18), [[0, 0], [0.05, 0], [0.05, 0.02], [0, 0.02]], 0.6); B.quad('barnwood', P(i + 1, 0.32, 0.18), P(i, 0.32, 0.18), P(i, 0.32, 0.155), P(i + 1, 0.32, 0.155), [[0, 0], [0.05, 0], [0.05, 0.02], [0, 0.02]], 1.2); B.tri('dirt', P(i + 1, 0.3, 0.157), P(i, 0.3, 0.157), [0, 0.31, 0], [[0, 0], [0.1, 0], [0.05, 0.1]], 0.7); }
      for (let i = 0; i < 4; i++) { const a = i * 1.7; B.beam('bark', [0, 0.29, 0], [Math.cos(a) * 0.07, 0.52 + i * 0.05, Math.sin(a) * 0.07], 0.018, 0.01, 4, 0.9); } return true;
    }
    case 'lamp': {
      for (let i = 0; i < 3; i++) { const a = i * 2.094; B.beam('wood', [Math.cos(a) * 0.17, 0, Math.sin(a) * 0.17], [Math.cos(a) * 0.1, 0.46, Math.sin(a) * 0.1], 0.045, 0.045, 4, 0.85); } B.beam('wood', [0, 0.45, 0], [0, 0.5, 0], 0.36, 0.36, 10, 1);
      B.beam('rust', [0, 0.5, 0], [0, 0.53, 0], 0.15, 0.15, 8, 0.8); B.beam('rust', [0, 0.53, 0], [0, 0.61, 0], 0.11, 0.09, 8, 1); B.beam('rust', [0, 0.61, 0], [0, 0.64, 0], 0.05, 0.05, 8, 0.7); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.78, c = Math.cos(a), s = Math.sin(a); B.beam('rust', [c * 0.05, 0.61, s * 0.05], [c * 0.065, 0.7, s * 0.065], 0.008, 0.008, 4, 0.9); B.beam('rust', [c * 0.065, 0.7, s * 0.065], [c * 0.035, 0.79, s * 0.035], 0.008, 0.008, 4, 0.9); } B.beam('rust', [0, 0.79, 0], [0, 0.82, 0], 0.1, 0.1, 8, 0.7); B.beam('rust', [0, 0.82, 0], [0, 0.85, 0], 0.045, 0.045, 6, 0.6); return true;
    }
    case 'curtains': {
      B.beam('rust', [-0.72, 2.1, 0.1], [0.72, 2.1, 0.1], 0.028, 0.028, 8, 0.8); for (const x of [-0.66, 0.66]) B.box('rust', x - 0.015, 2.08, 0.035, x + 0.015, 2.12, 0.105, { tint: 0.6 }); for (const s of [-1, 1]) B.beam('rust', [s * 0.72, 2.1, 0.1], [s * 0.755, 2.1, 0.1], 0.055, 0.055, 6, 0.9);
      // Each half is gathered in folds and tied back below the middle.
      for (const s of [-1, 1]) { const pinch = (v: number) => 1 - 0.5 * Math.exp(-((v - 0.68) ** 2) / 0.02); skin(B, 'cloth', 6, 5, (u, v) => { const x = s * (0.64 - (u * 0.4 - 0.02) * pinch(v)); return [x, 2.11 - v * 1.35, 0.095 + 0.028 * Math.sin(u * 9.4248) * (0.5 + v * 0.5)]; }, (u) => 0.75 + 0.22 * Math.sin(u * 9.4248), true); B.beam('leather', [s * 0.65, 1.19, 0.11], [s * 0.42, 1.19, 0.13], 0.035, 0.05, 4, 0.9); }
      return true;
    }
    case 'picture': {
      const Q = (m: string, pts: [number, number][], z: number, t: number) => B.quad(m, [pts[0][0], pts[0][1], z], [pts[1][0], pts[1][1], z], [pts[2][0], pts[2][1], z], [pts[3][0], pts[3][1], z], pts.map(([x, y]) => [x, y]) as [number, number][], t);
      for (const y of [1.28, 1.76]) B.box('wood', -0.38, y, 0.052, 0.38, y + 0.05, 0.095, { along: 'x', tint: 0.6 }); for (const x of [-0.38, 0.33]) B.box('wood', x, 1.33, 0.052, x + 0.05, 1.76, 0.092, { along: 'y', tint: 0.6 });
      // A painted evening: sky, two hills, a field, a barn.
      Q('plaster', [[-0.33, 1.33], [0.33, 1.33], [0.33, 1.76], [-0.33, 1.76]], 0.062, 0.95); Q('hay', [[-0.33, 1.47], [0.05, 1.47], [-0.1, 1.61], [-0.33, 1.56]], 0.0635, 0.55); Q('rock', [[-0.12, 1.47], [0.33, 1.47], [0.33, 1.55], [0.14, 1.64]], 0.064, 0.9); Q('hay', [[-0.33, 1.33], [0.33, 1.33], [0.33, 1.47], [-0.33, 1.49]], 0.065, 0.85); Q('barnwood', [[0.04, 1.43], [0.17, 1.43], [0.17, 1.51], [0.04, 1.51]], 0.066, 1); Q('darkwood', [[0.03, 1.51], [0.18, 1.51], [0.105, 1.56], [0.105, 1.56]], 0.067, 0.8);
      B.beam('rust', [-0.2, 1.8, 0.06], [0, 1.9, 0.05], 0.007, 0.007, 4, 1); B.beam('rust', [0.2, 1.8, 0.06], [0, 1.9, 0.05], 0.007, 0.007, 4, 1); B.box('rust', -0.012, 1.885, 0.04, 0.012, 1.915, 0.065, { tint: 0.5 }); return true;
    }
    case 'antlers': {
      B.box('wood', -0.13, 1.5, 0.045, 0.13, 1.74, 0.08, { along: 'x', tint: 0.5 }); B.box('wood', -0.085, 1.4, 0.046, 0.085, 1.5, 0.076, { along: 'x', tint: 0.5 }); B.lump('trim', [0, 1.62, 0.09], 0.055, 0.075, 0.04, 1); B.lump('trim', [0, 1.545, 0.095], 0.03, 0.05, 0.028, 0.9);
      for (const s of [-1, 1]) { const pts: P3[] = [[s * 0.035, 1.67, 0.1], [s * 0.17, 1.74, 0.15], [s * 0.31, 1.8, 0.18], [s * 0.4, 1.9, 0.19], [s * 0.42, 2.02, 0.17]]; for (let i = 0; i + 1 < pts.length; i++) B.beam('trim', pts[i], pts[i + 1], 0.042 - i * 0.008, 0.042 - i * 0.008, 5, 0.9); for (const [i, dx, dy] of [[1, -0.01, 0.17], [2, -0.03, 0.18], [3, 0.05, 0.08]]) { const a = pts[i]; B.beam('trim', a, [a[0] + s * dx, a[1] + dy, a[2] + 0.015], 0.024, 0.01, 5, 1.05); } }
      return true;
    }
    case 'chimney': {
      const x = 0.5, z = -0.5; B.box('stone', x - 0.22, H - 0.06, z - 0.22, x + 0.22, H + 0.8, z + 0.22, { grain: false }); B.box('concrete', x - 0.26, H - 0.02, z - 0.26, x + 0.26, H + 0.06, z + 0.26, { grain: false, tint: 0.55 }); B.box('stone', x - 0.26, H + 0.8, z - 0.26, x + 0.26, H + 0.88, z + 0.26, { grain: false, tint: 0.75 });
      B.box('concrete', x - 0.12, H + 0.88, z - 0.12, x + 0.12, H + 0.883, z + 0.12, { grain: false, tint: 0.06 }); for (const s of [-1, 1]) { B.box('stone', x + s * 0.13 - 0.025, H + 0.88, z - 0.15, x + s * 0.13 + 0.025, H + 0.95, z + 0.15, { grain: false, tint: 0.8 }); } B.box('rust', x - 0.2, H + 0.95, z - 0.18, x + 0.2, H + 0.975, z + 0.18, { tint: 0.8 }); return true;
    }
    case 'vane': {
      B.box('rust', -0.11, H - 0.03, -0.11, 0.11, H + 0.02, 0.11, { tint: 0.8 }); B.beam('rust', [0, H, 0], [0, H + 0.82, 0], 0.03, 0.022, 8, 0.9); for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.4, c = Math.cos(a), s = Math.sin(a); B.beam('rust', [0, H + 0.42, 0], [c * 0.22, H + 0.42, s * 0.22], 0.014, 0.014, 4, 1); B.box('rust', c * 0.23 - 0.02, H + 0.4, s * 0.23 - 0.02, c * 0.23 + 0.02, H + 0.44, s * 0.23 + 0.02, { tint: 1.2 }); }
      B.lump('rust', [0, H + 0.58, 0], 0.045, 0.045, 0.045, 0.9);
      // The arrow, with a rooster standing on it. Flat iron, seen from both sides.
      const F = (p: P3[], t = 0.75) => { const q = p.length === 3 ? [...p, p[2]] : p, uv: [number, number][] = [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]]; B.quad('rusty', q[0], q[1], q[2], q[3], uv, t); B.quad('rusty', q[3], q[2], q[1], q[0], uv, t); }, y = H + 0.72;
      B.beam('rust', [-0.36, y, 0], [0.34, y, 0], 0.016, 0.016, 5, 1); F([[0.3, y - 0.055, 0], [0.43, y, 0], [0.3, y + 0.055, 0]]); F([[-0.44, y - 0.08, 0], [-0.3, y - 0.012, 0], [-0.3, y + 0.012, 0], [-0.44, y + 0.08, 0]]);
      const Y = H + 0.82; B.beam('rust', [0, y, 0], [0, Y + 0.04, 0], 0.018, 0.018, 4, 1); F([[-0.1, Y + 0.08, 0], [0, Y + 0.02, 0], [0.09, Y + 0.08, 0], [-0.02, Y + 0.13, 0]]); F([[0.04, Y + 0.08, 0], [0.09, Y + 0.08, 0], [0.12, Y + 0.2, 0], [0.07, Y + 0.2, 0]]); F([[0.07, Y + 0.18, 0], [0.16, Y + 0.18, 0], [0.09, Y + 0.24, 0]]); F([[-0.1, Y + 0.08, 0], [-0.04, Y + 0.12, 0], [-0.16, Y + 0.25, 0], [-0.2, Y + 0.16, 0]]); return true;
    }
    case 'eaves': {
      // Boards sticking out past the roof, on the ends of its rafters. on: 1 reach round the corner at -x, 2 at +x.
      const O = 0.32, x0 = on & 1 ? -1 - O : -1, x1 = on & 2 ? 1 + O : 1, T = (x: number, z: number, y: number): P3 => [x, y, z], top = H + 0.012, low = H - 0.045;
      const uv: [number, number][] = [[0, 0], [2, 0], [2, 0.34], [0, 0.34]];
      B.quad('wood', T(x0, O, low), T(x1, O, low), T(1, -0.02, top), T(-1, -0.02, top), uv, 0.7); B.quad('wood', T(-1, -0.02, top - 0.035), T(1, -0.02, top - 0.035), T(x1, O, low - 0.035), T(x0, O, low - 0.035), uv, 0.55);
      B.quad('wood', T(x0, O, low - 0.07), T(x1, O, low - 0.07), T(x1, O, low), T(x0, O, low), [[0, 0], [2, 0], [2, 0.07], [0, 0.07]], 0.95);
      for (const x of [-0.9, -0.45, 0, 0.45, 0.9]) B.beam('wood', [x, H - 0.11, 0.02], [x, low - 0.07, O - 0.02], 0.06, 0.07, 4, 0.75); return true;
    }
    case 'lights': {
      for (const x of [-0.98, 0, 0.98]) B.box('rust', x - 0.012, H - 0.13, 0.03, x + 0.012, H - 0.09, 0.11, { tint: 0.6 });
      for (let i = 0; i < 12; i++) { const P = (n: number): P3 => [-0.98 + n / 12 * 1.96, H - 0.115 - 0.09 * Math.sin((n % 6) / 6 * Math.PI), 0.095]; B.beam('rust', P(i), P(i + 1), 0.008, 0.008, 3, 0.35); }
      for (const [x, y] of BULBS) B.beam('rust', [x, y + 0.028, 0.095], [x, y + 0.062, 0.095], 0.022, 0.022, 5, 0.5); return true;
    }
  }
  return false;
}
const BULBS: [number, number][] = [1, 3, 5, 7, 9, 11].map((n) => [-0.98 + n / 12 * 1.96, H - 0.115 - 0.09 * Math.sin((n % 6) / 6 * Math.PI) - 0.06]);
let BULB: THREE.BufferGeometry | undefined;
/** The little glass bulbs, all in one shape. */
export function bulbs(glow: THREE.Material) {
  if (!BULB) { const one = new THREE.SphereGeometry(0.03, 5, 3).toNonIndexed().scale(1, 1.25, 1), p: number[] = [], n: number[] = []; for (const [x, y] of BULBS) { const g = one.clone().translate(x, y, 0.095); p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); } BULB = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); }
  return new THREE.Mesh(BULB, glow);
}
let GREEN: THREE.Material | undefined;
/** The leaves of the potted plant. */
export function leaves() {
  const r = new Rng(41), v: number[] = [], nn: number[] = [], cc: number[] = [];
  for (let j = 0; j < 60; j++) { const a = j * 2.4, up = r.range(0, 1), l = r.range(0.09, 0.15), w = l * 0.45, out = 0.03 + 0.07 * (1 - Math.abs(up - 0.4)), x = Math.cos(a) * out, z = Math.sin(a) * out, y = 0.35 + up * 0.34, d = [Math.cos(a), r.range(-0.2, 0.7), Math.sin(a)], s = [-Math.sin(a), 0, Math.cos(a)], tip = [x + d[0] * l, y + d[1] * l, z + d[2] * l], mid = (k: number) => [x + d[0] * l * 0.5 + s[0] * w * k, y + d[1] * l * 0.5 + 0.015, z + d[2] * l * 0.5 + s[2] * w * k], c = new THREE.Color(0x44622a).multiplyScalar(r.range(0.6, 1.15)); for (const t of [[[x, y, z], mid(-1), tip], [[x, y, z], tip, mid(1)]]) for (const q of t) { v.push(...q); nn.push(d[0] * 0.4, 0.9, d[2] * 0.4); cc.push(c.r, c.g, c.b); } }
  const q = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)).setAttribute('color', new THREE.Float32BufferAttribute(cc, 3)); q.userData.own = true;
  const m = new THREE.Mesh(q, GREEN ??= patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }))); m.castShadow = m.receiveShadow = true; return m;
}
