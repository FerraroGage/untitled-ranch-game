/** Everything staged by hand: the fire everyone waits around in the menu, and the short scenes at the gate. */
import * as THREE from 'three';
import { TUNNEL_Y, WELL, groundY } from '../sim/layout';
import { GATE, FENCE } from '../sim/layout';
import { Builder, type Kit, less, unquant } from './kit';
import { firePit } from './details';
import { Person } from './rig';
import type { Look } from '../data/looks';
import { clamp, lerp, smooth } from '../core/rng';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ease = (a: number, b: number, t: number) => smooth(a, b, t);
export interface Cast { id: number; look: Look }
export const FIRE = { x: -1.6, z: 134.6 };
/** Where people wait, from the fire. The one playing on this device is always first. */
const SEATS = [{ x: -1.2, z: 0.65, sit: false, turn: 0.42 }, { x: 0.2, z: 1.65, sit: true, turn: 0 }, { x: 1.4, z: 0.85, sit: true, turn: -0.75 }, { x: -2.15, z: -0.1, sit: true, turn: 1.05 },
  { x: 2.35, z: 0.05, sit: true, turn: -1.2 }, { x: -2.3, z: 1.35, sit: false, turn: 0.75 }, { x: 1.35, z: 2.25, sit: false, turn: -0.35 }, { x: -0.75, z: 2.35, sit: false, turn: 0.2 }];
export type FilmKind = 'in' | 'out' | 'dead' | 'rise' | 'den';
export const FILM: Record<FilmKind, number> = { in: 8.2, out: 9.6, dead: 6.2, rise: 7.4, den: 6.6 };
export interface Shot { at: THREE.Vector3; to: THREE.Vector3; fov: number; gate: number; creature: { x: number; z: number; yaw: number; crouch: boolean; speed: number; /** Height, when it is not on the ground. */ y?: number; state?: number; claw?: boolean } | null; fade: number; /** In the tunnels. */ under?: boolean }
export class Stage {
  group = new THREE.Group(); private people = new Map<number, Person>(); private want = new Map<number, Cast>(); private wait = new Set<number>(); private set = new THREE.Group(); private pose = { a: 0, side: 0 };
  /** Set while the wardrobe is open: the camera comes close. */ close = false; /** Turned round, to see the backpack. */ back = false; private spin = 0; /** How much of the left side the menu covers, 0 to 1. */ cover = 0;
  constructor(private kit: Kit) {
    const B = new Builder(), y = groundY(FIRE.x, FIRE.z); firePit(B, FIRE.x, y, FIRE.z, 91, 1.05); for (const s of SEATS) if (s.sit) { const x = FIRE.x + s.x, z = FIRE.z + s.z, h = groundY(x, z), c = Math.cos(s.turn) * 0.62, q = Math.sin(s.turn) * 0.62; B.beam('bark', [x - c, h + 0.2, z - q + 0.03], [x + c, h + 0.21, z + q + 0.03], 0.42, 0.42, 11, 0.9); }
    this.set.add(B.group(kit)); this.group.add(this.set); this.group.visible = false;
  }
  /** Who should be there. People already standing there keep their place and only change clothes. */
  cast(list: Cast[]) { this.want.clear(); for (const c of list) { this.want.set(c.id, c); const p = this.people.get(c.id); if (p) p.dress(c.look); else if (!this.wait.has(c.id)) { this.wait.add(c.id); void Person.make(this.kit, c.look).then((n) => { this.wait.delete(c.id); const w = this.want.get(c.id); if (!w) return; n.dress(w.look); this.people.set(c.id, n); this.group.add(n.group); }); } } for (const [id, p] of this.people) if (!this.want.has(id)) { this.group.remove(p.group); this.people.delete(id); } }
  /** The menu. Moves the camera and warms the people. */
  camp(cam: THREE.PerspectiveCamera, dt: number, t: number, motion: boolean) {
    this.group.visible = this.set.visible = true; const wide = clamp((cam.aspect - 0.7) / 0.9, 0, 1), many = (this.want.size > 2 ? 1 : 0) * (1 - this.pose.a) * this.pose.side, k = Math.min(1, dt * 2.6); this.pose.a += ((this.close ? 1 : 0) - this.pose.a) * k; this.pose.side += (this.cover - this.pose.side) * k; const a = this.pose.a, m = motion ? 1 : 0, y = groundY(FIRE.x, FIRE.z), me = SEATS[0];
    // Looking toward the gate, the left of the picture is +x. Aiming that way leaves the left side for the words.
    const far = V(FIRE.x + 0.5, y + 1.32 + many * 0.25, FIRE.z - 5.3 - many * 2.6), near = V(FIRE.x + me.x + 0.5, y + 1.28, FIRE.z + me.z - 2.75), at = far.lerp(near, a); at.x += Math.sin(t * 0.13) * 0.09 * m; at.y += Math.sin(t * 0.21) * 0.025 * m; const d = lerp(6.2 + many * 2.6, 2.75, a), to = V(lerp(FIRE.x - 0.1, FIRE.x + me.x, a) + d * wide * (0.1 + lerp(0.29, 0.36, a) * this.pose.side), y + lerp(1.18, 0.98, a), FIRE.z + lerp(0.9, me.z, a)); cam.position.copy(at); cam.lookAt(to); cam.rotateZ(Math.sin(t * 0.17) * 0.003 * m);
    this.spin += ((this.back && this.close ? 2.75 : 0) - this.spin) * k * 1.6; let i = 0; for (const [id] of this.want) { const s = SEATS[i++ % SEATS.length], p = this.people.get(id); if (!p) continue; const x = FIRE.x + s.x, z = FIRE.z + s.z; p.group.visible = true; p.update({ x, y: groundY(x, z), z, yaw: -s.turn + (i === 1 ? lerp(0, 0.3, a) + this.spin : 0) + Math.sin(t * 0.3 + i * 2) * 0.03, pitch: -0.12 + Math.sin(t * 0.23 + i) * 0.07, lvl: 0, crouch: false, down: false, light: false, held: 0, sit: s.sit, warm: i !== 1 || a < 0.5 }, cam.position, dt, t); }
  }
  /** A soft light from beside the camera while choosing clothes, so dark coats can be seen. */
  get fill() { return this.pose.a; }
  /** Where the names go, as parts of the screen from the top left. */
  heads(cam: THREE.PerspectiveCamera) { const out: { id: number; x: number; y: number }[] = []; let i = 0; for (const [id] of this.want) { const s = SEATS[i++ % SEATS.length], x = FIRE.x + s.x, z = FIRE.z + s.z, v = V(x, groundY(x, z) + (s.sit ? 1.5 : 2.04), z).project(cam); out.push({ id, x: v.x * 0.5 + 0.5, y: 0.5 - v.y * 0.5 }); } return out; }
  hide() { this.group.visible = false; }
  /** One moment of a scene at the gate. */
  film(k: FilmKind, t: number, dt: number, time: number, cam: THREE.PerspectiveCamera): Shot {
    this.group.visible = true; this.set.visible = false; const g = (x: number, z: number, h: number) => V(x, groundY(x, z) + h, z), S: Shot = { at: V(), to: V(), fov: 50, gate: 0, creature: null, fade: Math.min(1, t * 1.5) * (1 - ease(FILM[k] - 0.7, FILM[k] - 0.1, t)) }, walk = (z: (i: number) => number, yaw: number, still: boolean) => { let i = 0; for (const [id] of this.want) { const p = this.people.get(id), x = (i % 2 ? -0.95 : 0.75) - Math.floor(i / 2) * 0.25 * (i % 2 ? -1 : 1), q = z(i); i++; if (!p) continue; p.group.visible = q > -900; p.update({ x, y: groundY(x, q), z: q, yaw: yaw + Math.sin(time * 0.7 + i) * 0.05, pitch: Math.sin(time * 0.5 + i) * 0.1, lvl: 0, crouch: false, down: false, light: false, held: 0 }, cam.position, dt, time); } void still; };
    // Nightfall: two hands on the rim of the old well, and then the rest of it.
    if (k === 'rise') {
      walk(() => -999, 0, true); const { x, z } = WELL, y = groundY(x, z), up = ease(1.3, 3.7, t), over = ease(3.6, 4.7, t), on = Math.max(0, t - 5.5), u = ease(0, 7, t); S.at = g(lerp(x + 2.9, x + 2.3, u), lerp(z + 4.9, z + 4.3, u), lerp(1.15, 0.85, u)); S.to = V(x + over * 0.3, y + lerp(0.95, 1.25, up), z + over); S.fov = lerp(46, 38, u);
      if (t > 1.1) S.creature = { x: x + over * 0.15 - on * 1.2, z: z - 0.25 + over * 2 + on * on * 2.6, y: y + lerp(-2.6, -0.35, up) + Math.sin(over * Math.PI) * 0.95 + over * 0.35, yaw: Math.PI + 0.35, crouch: over > 0.05, claw: over < 0.3, state: on > 0 ? 4 : over > 0.05 ? 1 : 2, speed: on > 0 ? 6 : over > 0 && over < 1 ? 1.6 : 0 };
    } else if (k === 'den') {
      walk(() => -999, 0, true); S.under = true; const u = ease(0, 6.4, t), x = 46, z = -41; S.at = V(x + lerp(3.9, 3.2, u), TUNNEL_Y + lerp(1.0, 1.25, u), z + lerp(3.4, 2.9, u)); S.to = V(x, TUNNEL_Y + lerp(0.45, 1.25, ease(1.8, 4.6, t)), z); S.fov = lerp(50, 40, u); S.creature = { x, z, y: TUNNEL_Y, yaw: lerp(0.4, Math.PI + 0.86, ease(2.6, 4.2, t)), crouch: t < 3.4, state: t < 3.4 ? 1 : 2, speed: 0 };
    } else if (k === 'in') {
      walk((i) => Math.max(139.4 + Math.floor(i / 2) * 1.5, 151.6 + i * 0.85 - t * 1.95), 0, t > 6.4); S.gate = 1 - ease(3.3, 5.3, t);
      if (t < 4.5) { const u = ease(0, 4.6, t); S.at = g(lerp(3.3, 1.9, u), lerp(157.6, 153.4, u), lerp(0.75, 1.7, u)); S.to = V(lerp(0.4, -0.2, u), S.at.y + lerp(1.15, 0.35, u), 146); S.fov = 52; }
      else { const u = ease(4.5, 8.2, t); S.at = g(lerp(-2.5, -2.1, u), lerp(136.4, 135.7, u), 1.0); S.to = V(lerp(0.2, 0.1, u), S.at.y + 0.75, 146); S.fov = 46; }
    } else if (k === 'out') {
      walk((i) => Math.min(158, 140.6 - i * 1.0 + Math.max(0, t - 0.9) * 2.0), Math.PI, false); S.gate = ease(0.2, 1.7, t) * (1 - ease(5.4, 7.2, t)); const u = ease(0, 9, t); S.at = g(lerp(3.4, 2.5, u), lerp(153.6, 152.4, u), lerp(1.0, 1.75, u)); S.to = V(lerp(-0.6, -0.45, u), S.at.y + lerp(0.45, 0.02, u), 140); S.fov = lerp(50, 27, ease(6, 9.4, t)); if (t > 5.2) S.creature = { x: -1.7, z: 126.5, yaw: Math.PI, crouch: false, speed: 0 };
    } else { walk(() => -999, 0, true); const u = ease(0, 6, t); S.at = g(lerp(0.9, 0.35, u), lerp(152.6, 150.1, u), 1.5); S.to = V(lerp(-0.2, -0.35, u), S.at.y + 0.02, 144); S.fov = 44; if (t > 1.5) S.creature = { x: -0.55, z: lerp(139.5, 145.6, ease(1.5, 4.1, t)), yaw: Math.PI, crouch: t < 3.4, speed: t < 4.1 ? 2.2 : 0 }; }
    return S;
  }
}
/** The way in: stone pillars, tall timber posts with a crossbeam and a hanging sign, two iron leaves, a chain, and a lamp that never goes out. */
export function makeGate(k: Kit) {
  const group = new THREE.Group(), B = new Builder(), F = FENCE, H = 5.1, px = 4.05; for (const s of [-1, 1]) {
    const x = s * px, y = groundY(x, F); B.beam('barnwood', [x, y - 0.7, F], [x + s * 0.03, y + H + 0.35, F], 0.34, 0.34, 10, 0.75); B.beam('barnwood', [x, y + H - 1.15, F], [x - s * 1.05, y + H - 0.1, F], 0.16, 0.16, 6, 0.7); for (const h of [0.35, 2.2, H - 0.25]) B.beam('rust', [x, y + h, F], [x, y + h + 0.07, F], 0.37, 0.37, 10, 0.8); for (let i = 0; i < 6; i++) { const a = i * 1.05 + s, d = 0.3 + (i % 3) * 0.1; B.lump('rock', [x + Math.cos(a) * d, groundY(x + Math.cos(a) * d, F + Math.sin(a) * d) + 0.03, F + Math.sin(a) * d], 0.17 + (i % 2) * 0.06, 0.13, 0.15, 0.9); }
    // Bolts and hinges on the pillars, and a stone cap that has slipped.
    const q = s * (GATE.w / 2 + 0.25), h = groundY(q, F); for (const v of [0.45, 1.75]) { B.box('rust', q - s * 0.3 - 0.05, h + v, F - 0.09, q - s * 0.3 + 0.05, h + v + 0.12, F + 0.09); B.beam('rust', [q - s * 0.3, h + v - 0.06, F], [q - s * 0.3, h + v + 0.2, F], 0.05, 0.05, 8); }
  }
  const y = groundY(0, F); B.beam('barnwood', [-px - 0.75, y + H, F], [px + 0.7, y + H + 0.1, F], 0.3, 0.26, 9, 0.8); B.beam('barnwood', [-px - 0.2, y + H - 0.62, F], [px + 0.2, y + H - 0.55, F], 0.13, 0.13, 7, 0.65);
  group.add(B.group(k));
  // The sign swings a little. Three boards, and the ranch's brand in bent iron.
  const sign = new THREE.Group(), T = new Builder(); sign.position.set(0, y + H - 0.62, F); for (let i = 0; i < 3; i++) T.box('gray', -1.5 + (i === 1 ? 0.04 : 0), -0.98 + i * 0.225, -0.022, 1.5 - (i === 0 ? 0.12 : 0), -0.765 + i * 0.225, 0.022, { along: 'x', tint: 0.85 }); for (const s of [-1, 1]) { T.box('rust', s * 1.2 - 0.03, -1.0, -0.034, s * 1.2 + 0.03, -0.28, 0.034, { tint: 0.7 }); for (let i = 0; i < 5; i++) T.beam('rust', [s * 1.2 + (i % 2 ? 0.012 : -0.012), -0.29 + i * 0.058, 0], [s * 1.2 - (i % 2 ? 0.012 : -0.012), -0.225 + i * 0.058, 0], 0.02, 0.02, 5, 0.8); }
  for (const z of [-0.036, 0.036]) { const n = 26, P = (a: number, r: number, cx = 0, cy = -0.64): [number, number, number] => [cx + Math.sin(a) * r, cy + Math.cos(a) * r, z]; for (let i = 0; i < n; i++) T.beam('rust', P(i / n * 6.283, 0.235), P((i + 1) / n * 6.283, 0.235), 0.034, 0.022, 4, 0.55); T.beam('rust', [-0.11, -0.8, z], [-0.11, -0.49, z], 0.034, 0.022, 4, 0.55); T.beam('rust', [-0.11, -0.5, z], [0.1, -0.57, z], 0.034, 0.022, 4, 0.55); T.beam('rust', [0.1, -0.57, z], [-0.11, -0.65, z], 0.034, 0.022, 4, 0.55); T.beam('rust', [-0.02, -0.63, z], [0.12, -0.8, z], 0.034, 0.022, 4, 0.55); T.beam('rust', [-0.42, -0.9, z], [0.42, -0.9, z], 0.034, 0.022, 4, 0.55); } sign.add(T.group(k)); group.add(sign);
  const swaps: [THREE.Mesh, THREE.BufferGeometry, THREE.BufferGeometry][] = [], thin = new Map<THREE.BufferGeometry, THREE.BufferGeometry>(), slim = (g: THREE.BufferGeometry) => { let o = thin.get(g); if (!o) thin.set(g, o = less(unquant(g), 0.2)); return o; }; let away = false;
  const leaves: THREE.Group[] = []; for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(s * GATE.w / 2, y - 0.02, F); for (const p of k.parts('large_iron_gate')) { const m = new THREE.Mesh(p.geo, p.mat); swaps.push([m, p.geo, slim(p.geo)]); m.position.x = -s * 1.49; m.scale.set(1, 0.82, 1); m.castShadow = true; g.add(m); } leaves.push(g); group.add(g); }
  // Chain and padlock, there only while it is shut.
  const chain = new THREE.Group(), C = new Builder(), L = 15; for (let i = 0; i < L; i++) { const P = (u: number): [number, number, number] => { const a = u / L * 6.283; return [Math.sin(a) * 0.17, 1.16 - Math.cos(a) * 0.035 - Math.abs(Math.sin(a * 0.5)) * 0.04, Math.cos(a) * 0.075]; }; C.beam('rust', P(i), P(i + 1.12), i % 2 ? 0.034 : 0.016, i % 2 ? 0.016 : 0.034, 5, 1.1); } C.box('plate', -0.045, 0.98, 0.07, 0.045, 1.09, 0.105, { grain: false, tint: 0.7 }); C.beam('plate', [-0.028, 1.08, 0.088], [-0.028, 1.15, 0.088], 0.013, 0.013, 6); C.beam('plate', [0.028, 1.08, 0.088], [0.028, 1.15, 0.088], 0.013, 0.013, 6); C.beam('plate', [-0.03, 1.148, 0.088], [0.03, 1.148, 0.088], 0.013, 0.013, 6); chain.position.set(0, y - 0.02, F); chain.add(C.group(k, false)); group.add(chain);
  // A caged lamp on the right post, wired up long ago.
  const lx = px - 0.32, ly = groundY(px, F) + 2.75, lz = F - 0.12, A = new Builder(); A.beam('rust', [px, ly + 0.3, F], [lx, ly + 0.3, lz], 0.03, 0.03, 6); A.beam('rust', [lx, ly + 0.3, lz], [lx, ly + 0.17, lz], 0.05, 0.05, 8); A.beam('rust', [lx, ly + 0.12, lz], [lx, ly + 0.17, lz], 0.17, 0.17, 12, 0.7); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; A.beam('rust', [lx + Math.cos(a) * 0.068, ly + 0.13, lz + Math.sin(a) * 0.068], [lx + Math.cos(a) * 0.06, ly - 0.09, lz + Math.sin(a) * 0.06], 0.007, 0.007, 3); } A.beam('rust', [lx, ly - 0.1, lz], [lx, ly - 0.085, lz], 0.13, 0.13, 10); group.add(A.group(k, false));
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 9).scale(1, 1.35, 1).translate(lx, ly + 0.03, lz), new THREE.MeshStandardMaterial({ color: 0x2a2015, emissive: 0xffb765, emissiveIntensity: 5, roughness: 0.3 })); group.add(bulb);
  return { /** Simpler bars, and no chain, for when it is only seen from afar. */ far(on: boolean) { if (on !== away) { away = on; for (const [m, a, b] of swaps) m.geometry = on ? b : a; } if (on) chain.visible = false; }, at: { x: 0, y, z: F }, group, leaves, chain, sign, bulb: bulb.material as THREE.MeshStandardMaterial, lamp: { x: lx - 0.12, y: ly - 0.05, z: lz - 0.12 } };
}
