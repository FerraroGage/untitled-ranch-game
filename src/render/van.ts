/** The armored van, and the boxes that come out of it. One draw for the body, one for the lamps. */
import * as THREE from 'three';
import { Builder, type Kit } from './kit';
import { prism } from './places';
import { groundY } from '../sim/layout';
export function makeVan(kit: Kit) {
  const B = new Builder(), side = (s: number, a: number, b: number) => [Math.min(s * a, s * b), Math.max(s * a, s * b)] as const;
  // Drawn nose to the right, then turned so the nose points forward.
  B.m.makeRotationY(Math.PI / 2); const W = 1.05;
  prism(B, 'dirtyplaster', [[-2.8, 0.52], [2.7, 0.52], [2.82, 0.8], [2.74, 1.24], [1.98, 1.42], [1.46, 2.24], [1.24, 2.46], [-2.74, 2.5], [-2.8, 2.42]], -W, W, 0.5);
  B.box('rust', -2.86, 0.4, -W + 0.1, 2.72, 0.56, W - 0.1, { tint: 0.7 }); B.box('rust', 2.74, 0.46, -W - 0.02, 2.96, 0.74, W + 0.02, { tint: 0.8 }); B.box('rust', -2.98, 0.46, -W, -2.8, 0.66, W, { tint: 0.8 });
  for (const y of [0.9, 1.0, 1.1]) B.box('rust', 2.78, y, -0.55, 2.83, y + 0.035, 0.55, { tint: 0.5 });
  // Windshield: thick dark glass behind two bars.
  const gl = (y: number) => 1.98 - (y - 1.42) * 0.634 + 0.012, y0 = 1.5, y1 = 2.14; const pane = [gl(y0) + 0.006, y0, gl(y1) + 0.006, y1];
  for (const z of [-0.36, 0, 0.36]) B.beam('rust', [gl(y0) + 0.02, y0 - 0.03, z], [gl(y1) + 0.02, y1 + 0.03, z], 0.03, 0.03, 4, 0.8);
  for (const s of [-1, 1]) {
    const box = (x0: number, a: number, b: number, yy0: number, x1: number, yy1: number, m = 'plate', tint = 0.8) => { const [z0, z1] = side(s, a, b); B.box(m, x0, yy0, z0, x1, yy1, z1, { tint }); };
    box(0.56, W, W + 0.02, 0.6, 0.6, 2.3, 'rust', 0.5); box(1.5, W, W + 0.02, 0.6, 1.54, 1.6, 'rust', 0.5); box(0.7, W, W + 0.05, 1.2, 0.86, 1.25, 'rust', 0.9);
    for (const y of [0.62, 1.16, 2.34]) box(-2.76, W, W + 0.016, y, 0.5, y + 0.07, 'plate', 0.9); for (const x of [-2.72, -1.6, 0.44]) box(x, W, W + 0.018, 0.62, x + 0.07, 2.4, 'plate', 0.9);
    for (let x = -2.6; x < 0.5; x += 0.26) for (const y of [0.655, 2.375]) box(x, W + 0.014, W + 0.03, y - 0.014, x + 0.028, y + 0.014, 'rust', 1.1);
    for (const x of [-1.78, 1.84]) { B.beam('darkwood', [x, 0.41, s * (W - 0.24)], [x, 0.41, s * (W + 0.03)], 0.82, 0.82, 18, 0.2); B.beam('rusty', [x, 0.41, s * (W + 0.03)], [x, 0.41, s * (W + 0.05)], 0.42, 0.42, 12, 0.8); B.beam('rust', [x, 0.41, s * (W + 0.05)], [x, 0.41, s * (W + 0.075)], 0.14, 0.14, 8, 1); }
    box(1.36, W, W + 0.22, 1.6, 1.42, 1.66, 'rust', 0.7); box(1.34, W + 0.14, W + 0.28, 1.5, 1.4, 1.84, 'plate', 0.3);
  }
  // The slot, its frame, and the small hatch under it that a box fits through.
  const S = -W; B.box('rust', -0.86, 1.33, S - 0.035, -0.14, 1.56, S, { tint: 0.75 }); B.box('darkwood', -0.77, 1.42, S - 0.04, -0.23, 1.47, S - 0.03, { tint: 0.03 }); B.box('rust', -0.9, 0.78, S - 0.03, -0.1, 1.28, S, { tint: 0.55 }); B.box('plate', -0.84, 0.83, S - 0.045, -0.16, 1.23, S - 0.02, { tint: 0.62 }); B.box('rust', -0.58, 0.86, S - 0.09, -0.42, 0.9, S - 0.04, { tint: 1.1 }); B.box('plate', -0.98, 1.62, S - 0.3, -0.02, 1.65, S, { tint: 0.4 });
  // Back doors.
  B.box('rust', -2.83, 0.62, -0.015, -2.79, 2.38, 0.015, { tint: 0.4 }); for (const z of [-0.5, 0.5]) B.box('darkwood', -2.82, 1.72, z - 0.2, -2.79, 1.92, z + 0.2, { tint: 0.1 }); for (const z of [-0.12, 0.12]) B.box('rust', -2.86, 1.0, z - 0.02, -2.8, 1.5, z + 0.02, { tint: 0.9 });
  B.m.identity(); const g = B.group(kit); g.name = 'van';
  // One dark sheet of glass for the front and both doors.
  const P: number[] = [], face = (a: number[], b: number[], c: number[], d: number[]) => P.push(...a, ...b, ...c, ...a, ...c, ...d), [ax, ay, bx, by] = pane, gw = W - 0.14; face([gw, ay, -ax], [-gw, ay, -ax], [-gw, by, -bx], [gw, by, -bx]);
  for (const q of [-1, 1]) { const x = q * (W + 0.014), l = [[x, 1.55, -1.34], [x, 1.55, -0.78], [x, 2.08, -0.78], [x, 2.08, -1.06]]; if (q < 0) face(l[0], l[1], l[2], l[3]); else face(l[3], l[2], l[1], l[0]); }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); gg.computeVertexNormals(); const panes = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ color: 0x0c1014, roughness: 0.16, metalness: 0.2, side: THREE.DoubleSide })); g.add(panes);
  const lamp = new THREE.MeshBasicMaterial({ color: 0xffe2b0, fog: true }), red = new THREE.MeshBasicMaterial({ color: 0x7a1208, fog: true }), L = new THREE.Group();
  for (const s of [-1, 1]) { const a = new THREE.Mesh(new THREE.CircleGeometry(0.11, 14).rotateY(Math.PI), lamp); a.position.set(s * 0.78, 0.98, -2.835); const b = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.22), red); b.position.set(s * 0.93, 1.05, 2.815); L.add(a, b); }
  // A weak light over the slot, so it can be found in the dark.
  const hint = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.42), lamp); hint.position.set(-W - 0.2, 1.6, 0.5); L.add(hint); g.add(L); g.visible = false;
  let has = false, yaw = 0, going = 0;
  return { group: g, /** Glides after what the host says, and tilts with the ground. */
    update(v: readonly [number, number, number, number] | null | undefined, dt: number, t: number, sees: (x: number, y: number, z: number, r: number) => boolean) {
      if (!v) { g.visible = has = false; return; } const p = g.position, k = Math.min(1, dt * 9), far = Math.hypot(p.x - v[0], p.z - v[1]); if (!has || far > 12) { p.x = v[0]; p.z = v[1]; yaw = v[2]; has = true; } else { p.x += (v[0] - p.x) * k; p.z += (v[1] - p.z) * k; yaw += Math.atan2(Math.sin(v[2] - yaw), Math.cos(v[2] - yaw)) * k; }
      going += ((v[3] === 3 ? 1 : 0) - going) * Math.min(1, dt * 2); const s = Math.sin(yaw), c = Math.cos(yaw), F = groundY(p.x - s * 1.8, p.z - c * 1.8), R = groundY(p.x + s * 1.8, p.z + c * 1.8), A = groundY(p.x - c * 0.9, p.z + s * 0.9), D = groundY(p.x + c * 0.9, p.z - s * 0.9);
      p.y = (F + R) / 2 + Math.sin(t * 11) * 0.012 * going; g.rotation.set(Math.atan2(F - R, 3.6), yaw, Math.atan2(D - A, 1.8) + Math.sin(t * 7.3) * 0.008 * going + (v[3] === 2 ? Math.sin(t * 50) * 0.0015 : 0), 'YXZ'); g.visible = sees(p.x, p.y + 1.2, p.z, 3.4);
    } };
}
/** A plain box with tape over it. */
export function parcel(kit: Kit) { const B = new Builder(); B.box('leather', -0.2, 0, -0.15, 0.2, 0.24, 0.15, { tint: 1.5 }); B.box('plaster', -0.03, 0.238, -0.152, 0.03, 0.243, 0.152, { tint: 0.95 }); for (const s of [-1, 1]) B.box('plaster', -0.03, 0.1, s * 0.151 - 0.002, 0.03, 0.242, s * 0.151 + 0.002, { tint: 0.95 }); return B.group(kit, false); }
