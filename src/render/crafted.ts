/** Weapons put together on the ranch: pipes, wire, string and firewood. They look and handle worse than the real thing, because they are. */
import * as THREE from 'three';
import { clamp, lerp } from '../core/rng';
import type { GunId } from '../data/balance';
import type { Kit } from './kit';
import { Hand, type Pose, mixPose } from './hand';
import { POSES, seat } from './grip';
import { Gun, loft, shell, track } from './guns';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type P3 = [number, number, number];
const HOOK: Pose = { index: [0.9, 1.15, 0.5], middle: [0.95, 1.15, 0.5], ring: [1.0, 1.1, 0.5], pinky: [1.3, 1.3, 0.7], thumb: [-0.35, -0.3, 0, 0.35, 0.4], wrist: [0, 0.1] };
/** A stick, wire or limb through some points, thinner toward its ends if asked. */
export function rod(pts: P3[], r: number, tint = 1, thin = 1, seg = 12, sides = 7): THREE.BufferGeometry {
  const c = new THREE.CatmullRomCurve3(pts.map((q) => V(...q))), g = new THREE.TubeGeometry(c, seg, r, sides), p = g.attributes.position as THREE.BufferAttribute, n = sides + 1; if (thin !== 1) for (let i = 0; i <= seg; i++) { const o = c.getPointAt(i / seg), k = lerp(1, thin, Math.abs(i / seg - 0.5) * 2); for (let j = 0; j < n; j++) { const q = i * n + j; p.setXYZ(q, o.x + (p.getX(q) - o.x) * k, o.y + (p.getY(q) - o.y) * k, o.z + (p.getZ(q) - o.z) * k); } }
  const u = g.attributes.uv as THREE.BufferAttribute, len = c.getLength(); for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i) * r * 6.3 / 0.5, u.getX(i) * len / 0.5); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(p.count * 3).fill(tint), 3)); return g;
}
/** Ends closed off, for things you look at along their length. */
const cap = (at: P3, r: number, tint: number, back = false) => { const g = new THREE.CircleGeometry(r, 9); if (!back) g.rotateY(Math.PI); g.translate(...at); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(tint), 3)); return g; };
const add = (to: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material) => { const q = new THREE.Mesh(g, m); to.add(q); return q; };
/** String, tape and wire wound around something along z. */
const wrap = (z0: number, z1: number, y: number, w: number, h: number, tint: number) => { const n = Math.max(3, Math.round((z1 - z0) / 0.007)), rs: [number, number, number, number, number, number, number][] = []; for (let i = 0; i <= n; i++) { const k = i % 2 ? 1 : 0.94; rs.push([0, y, z0 + (z1 - z0) * i / n, w * k, h * k, 2.4, tint * (i % 2 ? 1 : 0.7)]); } return loft(rs, 10, 0.3); };
/** An arrow lying along z, point first, its nock at the origin. */
export function arrow(kit: Kit): THREE.Group {
  const g = new THREE.Group(); add(g, rod([[0, 0, 0], [0, 0, -0.36], [0, 0, -0.72]], 0.0036, 1.5, 1, 2, 6), kit.mat('wood')); add(g, loft([[0, 0, -0.7, 0.007, 0.007, 2, 0.6], [0, 0, -0.722, 0.026, 0.005, 2, 0.75], [0, 0, -0.775, 0.002, 0.002, 2, 0.95]], 6, 0.3), kit.mat('rock')); add(g, wrap(-0.715, -0.69, 0, 0.0105, 0.0105, 1.4), kit.mat('cloth'));
  const f = new THREE.BufferGeometry(), p: number[] = [], c: number[] = [], u: number[] = []; for (let i = 0; i < 3; i++) { const a = i * 2.094 + 1.571, x = Math.cos(a), y = Math.sin(a), q = (z: number, r: number) => { p.push(x * r, y * r, z); c.push(1.6, 1.55, 1.45); u.push(r * 8, z * 3); }; q(-0.02, 0.003); q(-0.012, 0.021); q(-0.085, 0.012); q(-0.02, 0.003); q(-0.085, 0.012); q(-0.105, 0.003); q(-0.02, 0.003); q(-0.085, 0.012); q(-0.012, 0.021); q(-0.02, 0.003); q(-0.105, 0.003); q(-0.085, 0.012); } f.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); f.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); f.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); f.computeVertexNormals(); add(g, f, kit.mat('cloth')); return g;
}
/** The usual two hands on a long gun. */
function hold(kit: Kit, grip: THREE.Vector3, fore: THREE.Vector3) { const h = new Hand(kit, false); h.pose(POSES.pistol); seat(h, V(-0.9, 0, -0.43), V(0, 0.75, -0.66), V(-0.9, 0.35, 0), grip, V(0, -0.033, -0.07)); const l = new Hand(kit, true); l.pose(POSES.fore); seat(l, V(-0.8, 0, -0.6), V(0, 0, -1), V(0.25, 1, 0), fore, V(0, -0.034, -0.075)); return [h, l] as const; }

/** Two pipes that fit into each other, and a nail at the end of the bigger one. */
export class PipeGun extends Gun {
  protected force: [number, number, number, number, number] = [2.3, 7.4, 3.0, 3.6, -0.5]; private barrel = new THREE.Group(); private hull = shell();
  constructor(kit: Kit) {
    super(); this.stiff = 140; this.damp = 11.5; this.muzzle.set(0, 0.012, -0.6); const s = kit.mat('rust'), w = kit.mat('wood'), n = kit.q.level === 'low' ? 9 : 14, b = this.body;
    add(this.barrel, loft([[0, 0.012, 0.02, 0.0215, 0.0215, 2, 0.05], [0, 0.012, 0.02, 0.026, 0.026, 2, 0.75], [0, 0.012, -0.3, 0.026, 0.026, 2, 0.62], [0, 0.012, -0.6, 0.0262, 0.0262, 2, 0.8], [0, 0.012, -0.602, 0.021, 0.021, 2, 0.08], [0, 0.012, -0.5, 0.0205, 0.0205, 2, 0.02]], n, 0.5, false), s); add(this.barrel, loft([[0, -0.012, -0.12, 0.034, 0.024, 3, 0.95], [0, -0.014, -0.18, 0.04, 0.03, 2.6, 1.15], [0, -0.013, -0.32, 0.038, 0.028, 2.6, 1.05], [0, -0.01, -0.36, 0.03, 0.02, 3, 0.9]], n, 0.7), w); add(this.barrel, wrap(-0.165, -0.135, 0, 0.044, 0.056, 1.1), kit.mat('cloth')); add(this.barrel, wrap(-0.34, -0.315, 0, 0.042, 0.053, 1.1), kit.mat('cloth')); add(this.barrel, loft([[0, 0.027, -0.585, 0.003, 0.004, 3, 1.4], [0, 0.031, -0.58, 0.003, 0.009, 3, 1.4], [0, 0.027, -0.57, 0.003, 0.004, 3, 1.4]], 5, 0.3), s);
    add(b, loft([[0, 0.012, -0.09, 0.029, 0.029, 2, 0.06], [0, 0.012, -0.09, 0.036, 0.036, 2, 0.95], [0, 0.012, 0.06, 0.036, 0.036, 2, 0.85], [0, 0.012, 0.062, 0.044, 0.044, 6, 0.7], [0, 0.012, 0.1, 0.044, 0.044, 6, 0.8], [0, 0.012, 0.102, 0.03, 0.03, 2, 0.6]], n, 0.5), s); for (const z of [-0.055, 0.03]) { add(b, loft([[0, 0.0, z, 0.047, 0.062, 5, 1.1], [0, 0.0, z + 0.013, 0.047, 0.062, 5, 1.1]], 12, 0.4), s); add(b, loft([[0.027, -0.01, z + 0.002, 0.012, 0.012, 6, 1.4], [0.027, -0.01, z + 0.011, 0.012, 0.012, 6, 1.4]], 6, 0.4), s); }
    // One plank, sawn roughly to shape.
    add(b, loft([[0, -0.022, -0.09, 0.032, 0.03, 6, 0.95], [0, -0.024, 0.08, 0.034, 0.036, 6, 1.1], [0, -0.034, 0.15, 0.032, 0.04, 4, 1], [0, -0.052, 0.22, 0.033, 0.05, 4, 1.1], [0, -0.075, 0.3, 0.035, 0.085, 6, 0.95], [0, -0.092, 0.45, 0.036, 0.11, 7, 1.05]], 12, 0.7), w); add(b, wrap(0.13, 0.19, -0.036, 0.038, 0.05, 0.9), kit.mat('cloth')); add(b, rod([[0, -0.036, 0.045], [0, -0.06, 0.05], [0, -0.066, 0.075], [0, -0.05, 0.1], [0, -0.038, 0.11]], 0.0028, 0.8), s); add(b, rod([[0, -0.036, 0.08], [0, -0.05, 0.078], [0, -0.056, 0.072]], 0.0025, 1.2, 1, 5, 5), s);
    this.hull.position.set(0, 0.012, 0.024); this.barrel.add(this.hull); b.add(this.barrel); const [h, l] = hold(kit, V(0, -0.045, 0.17), V(0, -0.02, -0.24)); this.R = this.rest(h, POSES.pistol); this.L = this.rest(l, POSES.fore); this.group.add(b, h.group, l.group);
  }
  protected move(t: number, squeeze: (p: Pose, pull: number) => Pose, pull: number) {
    let out = 0, w = 0; const at = V(-0.14, -0.3, 0.05); this.hull.visible = true; this.hull.position.set(0, 0.012, 0.024);
    if (t >= 0) {
      // The left hand pulls the inner pipe forward, the right hand feeds it, and the left slams it home.
      const K = this.dur / 3.6, u = t / K; out = track(u, [[0.3, 0], [0.62, 1], [2.75, 1], [2.95, 0]]).x; w = track(u, [[0.5, 0], [0.95, 1], [2.25, 1], [2.6, 0]]).x; if (this.at(0.35 * K)) this.hooks.cue('break_open', 0.7); if (this.at(0.8 * K)) this.hooks.eject(V(0, 0.03, -0.12), V(0.9, 1.5, 0.6), 2); if (this.at(2.12 * K)) this.hooks.cue('shell_in', 0.85); if (this.at(2.9 * K)) this.hooks.cue('break_close', 0.95);
      this.offset.add(track(u, [[0, 0, 0, 0], [0.5, -0.04, 0.02, 0.04], [2.6, -0.045, 0.025, 0.04], [2.95, -0.02, 0.0, -0.02], [3.4, 0, 0, 0]])); this.turn.add(track(u, [[0, 0, 0, 0], [0.5, 0.18, 0.28, -0.5], [2.6, 0.2, 0.3, -0.55], [2.95, 0.02, 0.08, -0.1], [3.4, 0, 0, 0]]));
      const q = track(u, [[1.0, 0.05, -0.26, 0.2], [1.55, 0.01, 0.015, 0.14], [1.8, 0, 0.002, 0.09], [2.12, 0, 0, 0]]); this.hull.visible = u < 0.8 || u > 1.1; if (u > 1.1 && u < 2.12) this.hull.position.add(q); const c = V(0, 0.012, 0.024 - out * 0.2).add(u > 1.1 ? q : V(0.05, -0.26, 0.2)); at.copy(c).add(V(0.002, 0.004, 0.012)); if (u > 2.12) at.add(track(u, [[2.12, 0, 0, 0], [2.4, 0.04, -0.02, 0.07]]));
    }
    this.barrel.position.z = -0.2 * out; this.place(this.L, V(0, 0, -0.2 * out), null, POSES.fore, 'rest'); if (w > 0) this.reach(this.R, w, at, V(-0.45, 0.55, -0.7), V(-0.75, -0.6, 0.1), mixPose(POSES.pistol, HOOK, w)); else this.place(this.R, V(), null, squeeze(POSES.pistol, pull), 'p' + Math.random());
  }
}

/** A water pipe, a door bolt and a piece of beam. One round at a time. */
export class BoltGun extends Gun {
  protected force: [number, number, number, number, number] = [2.5, 6.6, 2.2, 2.6, -0.5]; private bolt = new THREE.Group(); private round = new THREE.Group();
  constructor(kit: Kit) {
    super(); this.stiff = 130; this.damp = 11.5; this.muzzle.set(0, 0.014, -0.76); const s = kit.mat('rust'), w = kit.mat('wood'), n = kit.q.level === 'low' ? 8 : 12, b = this.body;
    add(b, loft([[0, 0.014, -0.06, 0.026, 0.026, 2, 0.6], [0, 0.014, -0.2, 0.024, 0.024, 2, 0.6], [0, 0.014, -0.21, 0.0185, 0.0185, 2, 0.75], [0, 0.014, -0.76, 0.0175, 0.0175, 2, 0.8], [0, 0.014, -0.761, 0.009, 0.009, 2, 0.05], [0, 0.014, -0.7, 0.0085, 0.0085, 2, 0.02]], n, 0.5, false), s);
    // The receiver is a square tube, cut open on top.
    add(b, loft([[0, 0.006, -0.065, 0.034, 0.026, 7, 0.7], [0, 0.006, 0.13, 0.034, 0.026, 7, 0.8]], 12, 0.5), s); for (const x of [-0.0145, 0.0145]) add(b, loft([[x, 0.02, -0.06, 0.005, 0.02, 7, 0.95], [x, 0.02, 0.13, 0.005, 0.02, 7, 0.95]], 6, 0.5), s); add(b, loft([[0, 0.034, -0.06, 0.034, 0.005, 7, 0.9], [0, 0.034, -0.02, 0.034, 0.005, 7, 0.9]], 8, 0.5), s); add(b, loft([[0, 0.034, 0.095, 0.034, 0.005, 7, 0.9], [0, 0.034, 0.13, 0.034, 0.005, 7, 0.9]], 8, 0.5), s);
    add(b, loft([[0, 0.041, 0.112, 0.016, 0.01, 7, 1], [0, 0.041, 0.116, 0.016, 0.01, 7, 1]], 6, 0.3), s); add(b, rod([[0, 0.02, -0.745], [0, 0.034, -0.745]], 0.0016, 1.3, 1, 2, 5), s);
    add(this.bolt, loft([[0, 0.02, -0.055, 0.015, 0.015, 2, 1.5], [0, 0.02, 0.125, 0.015, 0.015, 2, 1.6]], 10, 0.5), s); add(this.bolt, rod([[0, 0.02, 0.09], [0.025, 0.014, 0.092], [0.045, -0.002, 0.096]], 0.0042, 1.4, 1, 6, 6), s); { const k = new THREE.SphereGeometry(0.0085, 10, 8); k.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(k.attributes.position.count * 3).fill(1.3), 3)); k.translate(0.047, -0.004, 0.096); add(this.bolt, k, s); }
    add(b, loft([[0, -0.018, -0.42, 0.028, 0.02, 5, 0.9], [0, -0.022, -0.36, 0.038, 0.034, 5, 1.05], [0, -0.022, -0.1, 0.042, 0.036, 5, 0.95], [0, -0.024, 0.09, 0.04, 0.038, 5, 1.05], [0, -0.034, 0.15, 0.033, 0.04, 3, 1], [0, -0.05, 0.21, 0.033, 0.047, 3, 1.1], [0, -0.07, 0.29, 0.037, 0.08, 5, 0.95], [0, -0.09, 0.46, 0.04, 0.115, 6, 1.05]], 12, 0.7), w); add(b, wrap(-0.32, -0.28, -0.004, 0.047, 0.062, 1.05), kit.mat('cloth')); add(b, wrap(-0.13, -0.095, -0.004, 0.049, 0.066, 1.05), kit.mat('cloth'));
    add(b, rod([[0, -0.04, 0.05], [0, -0.064, 0.055], [0, -0.07, 0.08], [0, -0.054, 0.105], [0, -0.042, 0.115]], 0.0028, 0.8), s); add(b, rod([[0, -0.04, 0.085], [0, -0.054, 0.083], [0, -0.06, 0.077]], 0.0025, 1.2, 1, 5, 5), s); b.add(this.bolt); const brass = new THREE.MeshStandardMaterial({ color: 0xb58a3c, metalness: 0.9, roughness: 0.32 }); this.round.add(new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0058, 0.045, 10).rotateX(Math.PI / 2), brass), new THREE.Mesh(new THREE.ConeGeometry(0.0045, 0.022, 10).rotateX(-Math.PI / 2).translate(0, 0, -0.033), new THREE.MeshStandardMaterial({ color: 0x9a5f3a, metalness: 0.9, roughness: 0.35 }))); this.round.visible = false; b.add(this.round);
    const [h, l] = hold(kit, V(0, -0.045, 0.18), V(0, -0.03, -0.26)); this.R = this.rest(h, POSES.pistol); this.L = this.rest(l, POSES.fore); this.group.add(b, h.group, l.group);
  }
  protected move(t: number, squeeze: (p: Pose, pull: number) => Pose, pull: number) {
    let up = 0, back = 0, w = 0, load = 0; const at = V(); this.round.visible = false;
    if (t >= 0) {
      const K = this.dur / 3, u = t / K; up = track(u, [[0.3, 0], [0.45, 1], [2.3, 1], [2.45, 0]]).x; back = track(u, [[0.45, 0], [0.68, 1], [2.05, 1], [2.28, 0]]).x; w = track(u, [[0.05, 0], [0.3, 1], [2.5, 1], [2.85, 0]]).x; load = track(u, [[0.72, 0], [0.95, 1], [1.85, 1], [2.03, 0]]).x;
      if (this.at(0.34 * K)) this.hooks.cue('bolt_open', 0.85); if (this.at(0.62 * K)) this.hooks.eject(V(0.015, 0.04, 0.02), V(1.5, 1.6, 0.6), 3); if (this.at(1.7 * K)) this.hooks.cue('round_in', 0.85); if (this.at(2.1 * K)) this.hooks.cue('bolt_close', 0.9); this.offset.add(track(u, [[0, 0, 0, 0], [0.4, -0.05, 0.02, -0.04], [2.3, -0.05, 0.02, -0.04], [2.85, 0, 0, 0]])); this.turn.add(track(u, [[0, 0, 0, 0], [0.4, 0.12, 0.16, 0.24], [2.3, 0.13, 0.16, 0.26], [2.85, 0, 0, 0]]));
      const d = track(u, [[0.95, 0.09, -0.16, 0.12], [1.4, 0.01, 0.05, 0.02], [1.7, 0, 0, 0], [1.85, 0.02, 0.03, 0.02]]); this.round.visible = u > 1.0 && u < 1.72; this.round.position.set(d.x, 0.03 + d.y, 0.04 + d.z); this.round.rotation.x = -d.y * 3; at.set(d.x + 0.004, 0.042 + d.y, 0.055 + d.z);
    }
    const a = 1.0 * up; this.bolt.rotation.z = 0; this.bolt.position.set(0, 0, 0.1 * back); this.bolt.children.forEach((c) => { c.position.set(0, 0, 0); }); this.bolt.rotation.z = a; const s = Math.sin(a), q = Math.cos(a); this.bolt.position.x = s * 0.02; this.bolt.position.y = 0.02 - q * 0.02; this.place(this.L, V(), null, POSES.fore, 'rest'); if (w <= 0) { this.place(this.R, V(), null, squeeze(POSES.pistol, pull), 'p' + Math.random()); return; }
    const k = V(0.047, -0.024, 0); const knob = V(k.x * q - k.y * s, 0.02 + k.x * s + k.y * q, 0.096 + 0.1 * back).lerp(at, load); this.reach(this.R, w, knob, V(-0.66, 0.35 - 0.1 * load, -0.72), V(-0.5, -0.85, 0.1), mixPose(POSES.pistol, HOOK, w));
  }
}

/** A bent stick and a string. Aiming pulls it back, and it takes a breath to steady. */
export class Bow extends Gun {
  protected force: [number, number, number, number, number] = [-0.35, 0.9, 0.5, 0.8, 0.03]; private arrow: THREE.Group; private string: THREE.BufferGeometry; private limbs = new THREE.Group(); draw = 0; pulled = 0; left = 1; private nock = V();
  constructor(kit: Kit) {
    super(); this.stiff = 150; this.damp = 13; this.muzzle.set(0, 0, -0.6); const w = kit.mat('wood'), b = this.body;
    for (const s of [1, -1]) add(this.limbs, rod([[0, 0, 0], [0, s * 0.2, 0.012], [0, s * 0.42, 0.075], [0, s * 0.6, 0.18]], 0.0125, 0.9, 1, 14, 8).translate(0, 0, 0), w); for (const s of [1, -1]) add(this.limbs, wrapY(s * 0.585, 0.17), kit.mat('cloth')); add(this.limbs, gripWrap(), kit.mat('leather')); b.add(this.limbs);
    this.string = new THREE.BufferGeometry(); this.string.setAttribute('position', new THREE.BufferAttribute(new Float32Array(4 * 4 * 3 * 3), 3)); this.string.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(144), 3)); this.string.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(96), 2)); this.string.setAttribute('color', new THREE.BufferAttribute(new Float32Array(144).fill(1.5), 3)); add(b, this.string, kit.mat('cloth')); this.arrow = arrow(kit); b.add(this.arrow);
    const l = new Hand(kit, true); l.pose(POSES.fore); seat(l, V(-0.85, 0, -0.5), V(0, 1, -0.1), V(0.2, 0, -1), V(0, -0.045, 0.004), V(0, -0.034, -0.072)); const h = new Hand(kit, false); h.pose(HOOK); seat(h, V(-0.95, 0, -0.3), V(0, 1, 0.05), V(-0.25, 0, -1), V(0, 0, 0), V(0, -0.075, -0.098)); this.L = this.rest(l, POSES.fore); this.R = this.rest(h, HOOK); this.group.add(b, h.group, l.group); this.cord(0.17);
  }
  /** The string runs from tip to tip through the fingers. */
  private cord(z: number) { const p = this.string.attributes.position as THREE.BufferAttribute, n = this.string.attributes.normal as THREE.BufferAttribute, r = 0.0016; let i = 0; for (const s of [1, -1]) { const a = V(0, s * 0.592, 0.176 + this.pulled * 0.03), b = V(0, 0, z); for (let k = 0; k < 4; k++) { const c = (q: number) => [Math.cos(q * 1.571) * r, Math.sin(q * 1.571) * r] as const, [x0, z0] = c(k), [x1, z1] = c(k + 1); for (const [o, x, y] of [[a, x0, z0], [b, x0, z0], [b, x1, z1], [a, x0, z0], [b, x1, z1], [a, x1, z1]] as const) { p.setXYZ(i, o.x + x, o.y, o.z + y); n.setXYZ(i, x / r, 0, y / r); i++; } } } p.needsUpdate = n.needsUpdate = true; }
  protected move(t: number, squeeze: (p: Pose, pull: number) => Pose, _pull: number) {
    // At rest the arrow waits on the string. After a shot the hand goes back over the shoulder for the next one.
    const s = this.shot, ready = this.left > 0 && !this.busy; let want = ready ? 0.12 + this.draw * 0.88 : 0; if (s < 0.12) want = 0; this.pulled += (want - this.pulled) * (s < 0.12 ? 1 : 0.16); let fetch = 0, on = ready ? 1 : 0;
    if (t >= 0) { const u = t / this.dur; fetch = track(u, [[0, 0], [0.3, 1], [0.42, 1], [0.8, 0]]).x; on = u > 0.4 ? 1 : 0; this.offset.add(track(u, [[0, 0, 0, 0], [0.4, -0.02, -0.02, 0.02], [0.9, 0, 0, 0]])); this.turn.add(track(u, [[0, 0, 0, 0], [0.4, -0.05, 0.05, -0.12], [0.9, 0, 0, 0]])); if (this.at(0.35 * this.dur)) this.hooks.cue('rustle', 0.35); if (this.at(0.85 * this.dur)) this.hooks.cue('click', 0.25); }
    if (!ready && t < 0) fetch = 0.55; const z = 0.176 + 0.22 * this.pulled + (s < 0.35 ? Math.sin(s * 90) * 0.012 * Math.exp(-s * 14) : 0); this.nock.set(0, 0.012, z); const away = V(0.16, -0.24, 0.16).multiplyScalar(fetch); this.cord(z); this.limbs.rotation.x = 0; this.limbs.children.forEach((c, i) => { if (i < 4) c.rotation.x = (i % 2 ? -1 : 1) * 0.06 * this.pulled; }); this.arrow.visible = on > 0; this.arrow.position.copy(this.nock).add(away); this.arrow.rotation.set(-0.012 * this.pulled + fetch * 0.6, fetch * 0.3, 0); this.arrow.position.x -= 0.011 * (1 - fetch);
    this.place(this.L, V(), null, squeeze(POSES.fore, 0), 'l' + Math.round(this.draw * 8)); this.place(this.R, V(0.004, 0.012, z + 0.004).add(away), V(fetch * 0.5, 0, 0), HOOK, 'h');
  }
}
/** Binding at the tips and the handle of the bow. */
const wrapY = (y: number, z: number) => { const g = rod([[0, y - 0.02, z - 0.014], [0, y, z], [0, y + 0.02, z + 0.013]], 0.0088, 0.9, 1, 4, 7); return g; };
const gripWrap = () => rod([[0, -0.085, 0.002], [0, 0, -0.001], [0, 0.03, 0]], 0.0165, 0.7, 0.92, 8, 9);

/** A plank with a bow across it. Slow, but it holds the string for you. */
export class Crossbow extends Gun {
  protected force: [number, number, number, number, number] = [0.5, 2.2, 0.8, 1.2, -0.08]; private arrow: THREE.Group; private string: THREE.Mesh[] = []; private prod = new THREE.Group(); left = 1; private back = 1;
  constructor(kit: Kit) {
    super(); this.stiff = 170; this.damp = 14; this.muzzle.set(0, 0.03, -0.5); const w = kit.mat('wood'), s = kit.mat('rust'), b = this.body;
    add(b, loft([[0, 0.002, -0.46, 0.036, 0.036, 7, 0.95], [0, 0, -0.1, 0.04, 0.042, 7, 1.05], [0, -0.004, 0.08, 0.04, 0.046, 6, 0.95], [0, -0.026, 0.15, 0.034, 0.042, 3, 1], [0, -0.046, 0.22, 0.034, 0.05, 3, 1.1], [0, -0.068, 0.3, 0.036, 0.085, 6, 0.95], [0, -0.084, 0.43, 0.038, 0.11, 7, 1.05]], 12, 0.7), w); add(b, loft([[0, 0.0205, -0.455, 0.009, 0.004, 5, 0.35], [0, 0.0225, 0.03, 0.009, 0.004, 5, 0.35]], 6, 0.5), s);
    for (const q of [1, -1]) add(this.prod, rod([[0, 0.004, -0.43], [q * 0.1, 0.004, -0.42], [q * 0.22, 0.004, -0.38], [q * 0.31, 0.004, -0.315]], 0.0105, 1.1, 0.75, 12, 8), s); add(this.prod, wrap(-0.45, -0.4, 0.002, 0.056, 0.054, 1), kit.mat('cloth')); b.add(this.prod); for (let i = 0; i < 2; i++) this.string.push(add(b, rod([[0, 0, 0], [0, 0, -0.5], [0, 0, -1]], 0.0018, 1.5, 1, 2, 4), kit.mat('cloth')));
    add(b, loft([[0, 0.028, 0.02, 0.022, 0.014, 5, 1.1], [0, 0.03, 0.05, 0.024, 0.018, 5, 1.1]], 8, 0.4), s); add(b, rod([[0, -0.028, 0.05], [0, -0.052, 0.055], [0, -0.058, 0.085], [0, -0.04, 0.115]], 0.0028, 0.8), s); add(b, rod([[0, -0.028, 0.08], [0, -0.044, 0.078], [0, -0.05, 0.07]], 0.0025, 1.2, 1, 5, 5), s); add(b, rod([[-0.045, -0.005, -0.5], [-0.045, -0.02, -0.53], [0, -0.03, -0.54], [0.045, -0.02, -0.53], [0.045, -0.005, -0.5]], 0.004, 0.8, 1, 12, 6), s);
    this.arrow = arrow(kit); this.arrow.scale.setScalar(0.72); b.add(this.arrow); const [h, l] = hold(kit, V(0, -0.045, 0.17), V(0, -0.02, -0.2)); this.R = this.rest(h, POSES.pistol); this.L = this.rest(l, POSES.fore); this.group.add(b, h.group, l.group); void cap;
  }
  protected move(t: number, squeeze: (p: Pose, pull: number) => Pose, pull: number) {
    let w = 0; const at = V(0, 0.03, 0); if (t < 0) this.back = this.left > 0 ? 1 : 0; this.arrow.visible = this.left > 0 && t < 0; this.arrow.position.set(0, 0.0275, 0.012); this.arrow.rotation.set(0, 0, 0);
    if (t >= 0) {
      const K = this.dur / 3.3, u = t / K; this.back = track(u, [[0.6, 0], [1.35, 1]]).x; w = track(u, [[0.15, 0], [0.55, 1], [2.55, 1], [2.95, 0]]).x; if (this.at(0.75 * K)) this.hooks.cue('fiddle', 0.6); if (this.at(1.36 * K)) this.hooks.cue('bolt_open', 0.5); if (this.at(2.4 * K)) this.hooks.cue('click', 0.5);
      this.offset.add(track(u, [[0, 0, 0, 0], [0.5, -0.03, -0.05, 0.05], [1.35, -0.03, -0.06, 0.09], [2.5, -0.03, 0.0, 0.04], [3, 0, 0, 0]])); this.turn.add(track(u, [[0, 0, 0, 0], [0.5, -0.3, 0.12, 0.1], [1.35, -0.38, 0.12, 0.1], [1.7, 0.1, 0.16, 0.12], [2.5, 0.1, 0.16, 0.12], [3, 0, 0, 0]]));
      const d = track(u, [[1.6, 0.12, -0.2, 0.2], [2.05, 0.0, 0.04, 0.06], [2.4, 0, 0, 0]]); this.arrow.visible = u > 1.75; this.arrow.position.add(d); at.set(0.01, 0.03, -0.31 + this.back * 0.325); if (u > 1.4) at.lerp(V(0.01, 0.034, 0.0).add(d), clamp((u - 1.4) / 0.25, 0, 1));
    }
    const z = -0.315 + this.back * 0.335, k = this.shot < 0.4 && this.left <= 0 ? Math.sin(this.shot * 80) * 0.01 * Math.exp(-this.shot * 12) : 0; this.string.forEach((m, i) => { const q = i ? -1 : 1, a = V(q * (0.305 - this.back * 0.02), 0.01, -0.315 + this.back * 0.03), e = V(0, 0.026, z + k), l = a.distanceTo(e); m.position.copy(a); m.quaternion.setFromUnitVectors(V(0, 0, -1), e.sub(a).normalize()); m.scale.set(1, 1, l); }); this.prod.scale.z = 1; this.place(this.L, V(), null, POSES.fore, 'rest'); if (w > 0) this.reach(this.R, w, at, V(-0.5, 0.2, -0.8), V(-0.4, -0.9, 0), mixPose(POSES.pistol, HOOK, w)); else this.place(this.R, V(), null, squeeze(POSES.pistol, pull), 'p' + Math.random());
  }
}

/** A straight branch with a split stone. Keeps things at arm's length. */
export class Spear extends Gun {
  protected force: [number, number, number, number, number] = [0, 0.3, 0.2, 0.3, 0];
  constructor(kit: Kit) {
    super(); this.muzzle.set(0, 0, -1.2); const b = this.body; add(b, spearShape(), kit.mat('bark')); add(b, loft([[0, 0.01, -1.02, 0.02, 0.014, 2, 0.9], [0, 0.012, -1.06, 0.056, 0.014, 2, 1.1], [0, 0.012, -1.12, 0.046, 0.012, 2, 1.3], [0, 0.012, -1.22, 0.003, 0.003, 2, 1.7]], 8, 0.4), kit.mat('rock')); add(b, wrap(-1.05, -0.96, 0.008, 0.036, 0.034, 1.1), kit.mat('cloth')); add(b, wrap(-0.32, -0.2, 0.002, 0.033, 0.033, 0.8), kit.mat('cloth')); b.rotation.set(0.05, 0.12, 0);
    const h = new Hand(kit, false); h.pose(POSES.fore); seat(h, V(-0.8, 0, -0.6), V(0, 0, -1), V(-0.9, 0.4, 0), V(0.02, 0, 0.12), V(0, -0.034, -0.075)); const l = new Hand(kit, true); l.pose(POSES.fore); seat(l, V(-0.8, 0, -0.6), V(0, 0, -1), V(0.35, 1, 0), V(-0.03, -0.012, -0.28), V(0, -0.034, -0.075)); this.R = this.rest(h, POSES.fore); this.L = this.rest(l, POSES.fore); this.group.add(b, h.group, l.group);
  }
  protected move(_t: number, squeeze: (p: Pose, pull: number) => Pose, pull: number) { const s = this.shot, k = track(s, [[0, 0, 0, 0.05], [0.1, 0, 0, 0.08], [0.19, -0.05, 0.03, -0.46], [0.27, -0.05, 0.03, -0.48], [0.62, 0, 0, 0.02], [0.9, 0, 0, 0]]); this.offset.add(s < 0.9 ? k : V()); if (s < 0.9) this.turn.add(track(s, [[0, 0, 0, 0], [0.1, 0.04, 0.05, 0], [0.2, -0.05, -0.06, 0.05], [0.6, 0, 0, 0]])); this.place(this.L, V(), null, squeeze(POSES.fore, 0), 'l' + pull.toFixed(1)); this.place(this.R, V(), null, squeeze(POSES.fore, 0), 'r' + pull.toFixed(1)); }
}
const spearShape = () => rod([[0.004, -0.004, 0.62], [-0.004, 0.003, 0.2], [0.004, 0, -0.2], [-0.002, 0.004, -0.6], [0, 0.01, -1.03]], 0.0145, 1.3, 0.86, 18, 8);

export const craftedGuns = (kit: Kit): Record<4 | 5 | 6 | 7 | 8, Gun> => ({ 4: new PipeGun(kit), 5: new BoltGun(kit), 6: new Bow(kit), 7: new Crossbow(kit), 8: new Spear(kit) });
/** Where each one sits: held low, and lined up with the eye. */
export const CRAFTED_HOLD: Record<4 | 5 | 6 | 7 | 8, { at: P3; aim: P3; flash: number }> = { 4: { at: [0.1, -0.125, -0.36], aim: [0, -0.053, -0.31], flash: 0.5 }, 5: { at: [0.1, -0.125, -0.34], aim: [0, -0.0505, -0.32], flash: 0.42 }, 6: { at: [0.12, -0.14, -0.62], aim: [0.045, -0.135, -0.69], flash: 0 }, 7: { at: [0.09, -0.13, -0.4], aim: [0, -0.06, -0.34], flash: 0 }, 8: { at: [0.17, -0.2, -0.32], aim: [0.12, -0.14, -0.3], flash: 0 } };
/** How loaded each one looks, told once a frame. */
export function tellCrafted(g: Gun, id: GunId, mag: number, aimed: number) { if (g instanceof Bow || g instanceof Crossbow) { if (!g.busy || mag > 0) g.left = mag; } if (g instanceof Bow) g.draw = aimed; void id; }
