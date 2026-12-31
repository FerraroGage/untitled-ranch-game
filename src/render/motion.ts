/** What walking does to your own eyes and hands. One count of footfalls moves the view, the hands and the sound of your steps, so they always agree. */
import { clamp, lerp, smooth } from '../core/rng';
import { Spring, StepClock } from './gait';
export interface Tread { /** Added to the eyes: sideways, up, and rolled. */ x: number; y: number; roll: number; /** Height of the eyes over the ground. */ eye: number; /** A foot landed this frame. */ step: boolean; /** Added to the hands. They trail the eyes a little. */ hx: number; hy: number; hz: number; hr: number; /** 0 to 1, eased. */ run: number; low: number; go: number }
export class Walk {
  clock = new StepClock(); out: Tread = { x: 0, y: 0, roll: 0, eye: 1.66, step: false, hx: 0, hy: 0, hz: 0, hr: 0, run: 0, low: 0, go: 0 }; private eye = new Spring(150, 21); private thud = new Spring(330, 24); private hand = new Spring(170, 17); private drop = new Spring(120, 15); private first = true; private air = false; private fall = 0;
  /** eye: how high the eyes should be. motion: 0 to 1, how much of this the player wants. Height always changes, however little that is. */
  update(dt: number, o: { speed: number; run: boolean; crouch: boolean; ground: boolean; vy: number; free: boolean; eye: number; motion: number }): Tread {
    dt = Math.min(dt, 0.1); const q = this.out, k = (r: number) => 1 - Math.exp(-dt * r), sp = o.free ? o.speed : 0, m = clamp(o.motion, 0, 1), was = q.low; q.step = this.clock.tick(dt, sp, o.crouch, o.ground); q.go += (smooth(0.25, 1.4, sp) * (o.ground ? 1 : 0.15) - q.go) * k(7); q.run += ((o.run && sp > 3.4 ? 1 : 0) - q.run) * k(6.5); q.low += ((o.crouch ? 1 : 0) - q.low) * k(9); void was;
    // Going down the knees fold quickly and catch the weight. With motion off it settles without going past.
    if (this.first) { this.first = false; this.eye.reset(o.eye); } this.eye.damp = lerp(26, 18.5, m); q.eye = this.eye.step(dt, o.eye);
    const c = this.clock.cyc * Math.PI * 2, amp = q.go * m, rise = lerp(lerp(0.019, 0.034, q.run), 0.013, q.low), side = lerp(lerp(0.013, 0.011, q.run), 0.019, q.low), late = lerp(0.35, 0.75, q.run);
    if (q.step) this.thud.push(-(0.1 + 0.16 * q.run) * (1 - q.low * 0.7) * m); if (!o.ground) { this.fall = Math.min(this.fall, o.vy); this.air = true; } else if (this.air) { this.hand.push(clamp(this.fall, -7, 0) * 0.11 * m); this.fall = 0; this.air = false; }
    const thud = this.thud.step(dt); q.y = (-Math.cos(2 * c - late) * rise * amp) + thud; q.x = Math.sin(c) * side * amp; q.roll = -Math.sin(c - 0.2) * lerp(0.0032, 0.005, q.run) * amp;
    // Hands: the same steps, a moment later, wider and rounder in a run.
    if (q.step) this.hand.push(-(0.05 + 0.13 * q.run) * m * (1 - q.low * 0.6)); const lag = this.hand.step(dt), hm = q.go * (0.25 + 0.75 * m), float = this.drop.step(dt, o.ground ? 0 : clamp(-o.vy * 0.006, -0.02, 0.05) * m);
    q.hx = Math.sin(c - 0.5) * lerp(lerp(0.0085, 0.024, q.run), 0.006, q.low) * hm; q.hy = -Math.cos(2 * c - late - 0.7) * lerp(lerp(0.0055, 0.0135, q.run), 0.004, q.low) * hm + lag + float; q.hz = Math.sin(2 * c - 0.4) * lerp(0.0025, 0.012, q.run) * hm; q.hr = Math.sin(c - 0.6) * lerp(0.012, 0.05, q.run) * hm; return q;
  }
}
