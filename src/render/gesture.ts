/** What the free hand and the head do for every small deed: pushing a door, taking something, digging through a drawer, eating, tying a bandage, throwing a shoulder into wood. Plain numbers, nothing drawn here. */
import { lerp } from '../core/rng';
type V3 = [number, number, number];
/** One moment: when, where the hand is before the eye, where its fingers point, where its palm looks, and how far it is closed. */
type Key = [t: number, at: V3, fingers: V3, palm: V3, shut: number];
/** The head at a moment: nod, turn, tilt, down and forward. */
type Nod = [t: number, pitch: number, yaw: number, roll: number, y: number, z: number];
export interface Deed { hand: Key[]; head: Nod[]; /** How far whatever the other hand holds is drawn in. */ tuck: number; /** Goes round for as long as it is kept up, between these two moments. */ loop?: [number, number] }
const AWAY: V3 = [-0.3, -0.46, -0.2], DOWN: V3 = [0.1, -0.35, -0.93];
const away = (t: number): Key => [t, AWAY, DOWN, [0.25, -0.93, 0.25], 0.5];
const still = (t: number): Nod => [t, 0, 0, 0, 0, 0];
export const DEEDS = {
  door: { tuck: 0.25, hand: [away(0), [0.17, [-0.13, -0.17, -0.44], [0.25, 0.55, -0.8], [0.15, -0.6, -0.78], 0.15], [0.36, [-0.09, -0.13, -0.58], [0.2, 0.72, -0.66], [0.1, -0.5, -0.86], 0.05], away(0.68)], head: [still(0), [0.2, -0.012, 0.01, -0.01, -0.008, 0.012], [0.38, 0.006, -0.014, 0.016, -0.004, 0.045], still(0.85)] },
  shove: { tuck: 1, hand: [away(0), [0.07, [-0.13, -0.11, -0.34], [0.5, 0.8, -0.3], [0.2, -0.25, -0.95], 0.1], [0.15, [-0.08, -0.08, -0.47], [0.5, 0.82, -0.25], [0.15, -0.2, -0.97], 0], [0.32, [-0.16, -0.16, -0.38], [0.45, 0.6, -0.65], [0.2, -0.5, -0.84], 0.3], away(0.72)], head: [still(0), [0.06, -0.045, 0.05, 0.05, -0.05, 0.07], [0.16, 0.035, -0.03, -0.035, -0.02, -0.05], [0.4, -0.02, 0.008, 0.014, -0.025, 0.02], still(0.9)] },
  grab: { tuck: 0.15, hand: [away(0), [0.18, [-0.06, -0.19, -0.54], [0.3, 0.22, -0.93], [0.25, -0.95, -0.1], 0.1], [0.28, [-0.05, -0.2, -0.56], [0.3, 0.2, -0.93], [0.25, -0.95, -0.1], 0.95], away(0.62)], head: [still(0), [0.2, -0.03, 0.012, 0.008, -0.02, 0.03], still(0.7)] },
  low: { tuck: 0.3, hand: [away(0), [0.3, [-0.07, -0.23, -0.52], [0.25, 0.08, -0.96], [0.3, -0.95, 0], 0.1], [0.46, [-0.04, -0.25, -0.55], [0.25, 0.04, -0.97], [0.3, -0.95, 0], 1], [0.66, [-0.1, -0.2, -0.42], [0.25, 0.2, -0.94], [0.4, -0.9, 0], 1], away(1)], head: [still(0), [0.34, -0.09, 0.02, 0.022, -0.2, 0.06], [0.52, -0.1, 0.01, 0.015, -0.21, 0.07], still(1.1)] },
  search: { tuck: 0.35, loop: [0.3, 1.9], hand: [away(0), [0.3, [-0.13, -0.2, -0.47], [0.34, 0.16, -0.92], [0.25, -0.95, 0], 0.25], [0.62, [-0.02, -0.215, -0.55], [0.18, 0.08, -0.98], [0.5, -0.86, 0], 0.8], [0.95, [-0.1, -0.18, -0.52], [0.46, 0.24, -0.85], [0, -1, -0.1], 0.15], [1.3, [-0.17, -0.21, -0.56], [0.1, 0.06, -0.99], [-0.25, -0.95, 0], 0.7], [1.62, [-0.05, -0.19, -0.48], [0.4, 0.2, -0.9], [0.5, -0.85, 0], 0.3], [1.9, [-0.13, -0.2, -0.47], [0.34, 0.16, -0.92], [0.25, -0.95, 0], 0.25], away(2.25)], head: [still(0), [0.3, -0.03, 0, 0.006, -0.05, 0.04], [0.7, -0.045, -0.018, 0.016, -0.065, 0.055], [1.1, -0.03, 0.02, -0.012, -0.05, 0.045], [1.5, -0.05, 0.006, 0.01, -0.07, 0.06], [1.9, -0.03, 0, 0.006, -0.05, 0.04], still(2.4)] },
  eat: { tuck: 0.3, hand: [away(0), [0.25, [-0.1, -0.24, -0.38], [0.6, 0.62, -0.5], [0.5, 0.1, 0.85], 0.85], [0.45, [-0.02, -0.19, -0.27], [0.55, 0.82, -0.1], [0.4, -0.1, 0.9], 0.95], [0.75, [-0.07, -0.23, -0.34], [0.6, 0.66, -0.4], [0.5, 0.1, 0.85], 0.85], [1.0, [-0.02, -0.19, -0.27], [0.55, 0.82, -0.1], [0.4, -0.1, 0.9], 0.95], [1.3, [-0.1, -0.26, -0.36], [0.6, 0.5, -0.6], [0.5, 0.1, 0.85], 0.9], away(1.75)], head: [still(0), [0.45, 0.02, 0.004, 0.006, 0, 0], [0.62, -0.01, 0, 0, 0, 0], [0.75, 0.006, 0, 0, 0, 0], [1.0, 0.022, -0.004, -0.006, 0, 0], [1.2, -0.01, 0, 0, 0, 0], [1.4, 0.005, 0, 0, 0, 0], [1.6, -0.006, 0, 0, 0, 0], still(1.9)] },
  drink: { tuck: 0.3, hand: [away(0), [0.3, [-0.06, -0.24, -0.46], [0.35, 0.1, -0.93], [0.2, 0.95, 0.2], 0.3], [0.62, [-0.03, -0.2, -0.29], [0.7, 0.55, -0.45], [-0.2, 0.75, 0.6], 0.42], [1.0, [-0.03, -0.185, -0.28], [0.7, 0.6, -0.4], [-0.2, 0.65, 0.7], 0.42], away(1.4)], head: [still(0), [0.3, -0.14, 0, 0.01, -0.34, 0.08], [0.65, 0.05, 0, 0.005, -0.2, 0.02], [1.0, 0.07, 0, 0, -0.16, 0], still(1.6)] },
  bandage: { tuck: 0.55, hand: [away(0), ...Array.from({ length: 9 }, (_, i): Key => { const a = i * 1.57; return [0.3 + i * 0.16, [0.03 + 0.05 * Math.sin(a), -0.21 + 0.035 * Math.cos(a), -0.36 - 0.01 * i], [0.62, 0.3 + 0.2 * Math.cos(a), -0.7], [0.2, -0.85 * Math.cos(a), 0.5 + 0.4 * Math.sin(a)], 0.85]; }), away(2)], head: [still(0), [0.35, -0.075, -0.02, 0.014, -0.02, 0], [1.0, -0.085, -0.015, 0.02, -0.022, 0], [1.6, -0.075, -0.02, 0.012, -0.02, 0], still(2.1)] },
  climb: { tuck: 0.6, hand: [away(0), [0.18, [-0.15, 0.02, -0.46], [0.12, 0.66, -0.74], [0, -0.55, -0.83], 0.2], [0.3, [-0.15, 0.01, -0.48], [0.12, 0.64, -0.76], [0, -0.55, -0.83], 1], [0.6, [-0.16, -0.24, -0.4], [0.1, 0.5, -0.86], [0, -0.55, -0.83], 1], away(0.9)], head: [still(0), [0.25, 0.03, 0.012, 0.03, 0.03, 0.02], [0.5, -0.02, -0.01, -0.028, -0.05, 0.03], still(1)] },
  /** Hiding, standing up, a blade or a gun put together: only the head moves. */
  duck: { tuck: 0, hand: [], head: [still(0), [0.16, -0.05, 0.015, 0.035, -0.1, 0.05], [0.42, -0.012, 0, -0.01, -0.03, 0], still(0.8)] },
  load: { tuck: 0, hand: [], head: [still(0), [0.3, -0.022, 0.006, 0.018, -0.006, 0], [1.1, -0.018, 0.01, 0.012, -0.006, 0], still(1.6)] },
} satisfies Record<string, Deed>;
export type DeedName = keyof typeof DEEDS;
export const lasts = (d: Deed) => Math.max(d.hand.at(-1)?.[0] ?? 0, d.head.at(-1)![0]);
const sway = (u: number) => u * u * (3 - 2 * u);
const find = (l: { 0: number }[], t: number) => { let i = 0; while (i < l.length - 2 && t >= l[i + 1][0]) i++; return i; };
const three = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
export class Gesture {
  name: DeedName | '' = ''; private t = 0; private kept = false; /** The head, eased, so one deed can cut into another without a jump. */ head = { pitch: 0, yaw: 0, roll: 0, y: 0, z: 0 }; tuck = 0;
  hand: { at: V3; fingers: V3; palm: V3; shut: number } | null = null; private last: Gesture['hand'] = null; private mix = 1;
  start(n: DeedName) { if (this.kept && this.name === n) return; if (this.hand) { this.last = this.hand; this.mix = 0; } else this.mix = 1; this.name = n; this.t = 0; }
  /** Call every frame with what is being held down, or nothing. */
  keep(n: DeedName | '') { if (n) { if (this.name !== n) this.start(n); this.kept = true; } else this.kept = false; }
  step(dt: number, motion: number) {
    const d: Deed | null = this.name ? DEEDS[this.name] : null, h = this.head; let to: Nod = still(0), tuck = 0; this.hand = null;
    if (d) {
      this.t += dt; const L = d.loop; if (L) { if (this.kept) { while (this.t >= L[1]) this.t -= L[1] - L[0]; } else if (this.t < L[1]) this.t = Math.max(this.t, L[0]) === this.t ? L[1] : this.t; }
      if (this.t >= lasts(d)) this.name = ''; else {
        const i = find(d.head, this.t), a = d.head[i], b = d.head[i + 1], k = sway(Math.min(1, (this.t - a[0]) / (b[0] - a[0]))); to = a.map((v, j) => lerp(v, b[j], k)) as Nod;
        if (d.hand.length && this.t < d.hand.at(-1)![0]) { const i = find(d.hand, this.t), a = d.hand[i], b = d.hand[i + 1], k = sway(Math.min(1, (this.t - a[0]) / (b[0] - a[0]))); this.hand = { at: three(a[1], b[1], k), fingers: three(a[2], b[2], k), palm: three(a[3], b[3], k), shut: lerp(a[4], b[4], k) }; tuck = d.tuck; }
      }
    }
    if (this.hand && this.last && this.mix < 1) { this.mix = Math.min(1, this.mix + dt * 7); const k = sway(this.mix), o = this.last; this.hand = { at: three(o.at, this.hand.at, k), fingers: three(o.fingers, this.hand.fingers, k), palm: three(o.palm, this.hand.palm, k), shut: lerp(o.shut, this.hand.shut, k) }; }
    const e = 1 - Math.exp(-dt * 26); h.pitch += (to[1] * motion - h.pitch) * e; h.yaw += (to[2] * motion - h.yaw) * e; h.roll += (to[3] * motion - h.roll) * e; h.y += (to[4] * motion - h.y) * e; h.z += (to[5] * motion - h.z) * e; this.tuck += (tuck - this.tuck) * (1 - Math.exp(-dt * 14));
  }
}
