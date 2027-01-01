/** What the body does to the eyes: heavy steps in the ground, landings, leaning, breath, and fear. Everything moves smoothly, and all of it goes away with the motion setting. */
import { clamp, noise2, smooth } from '../core/rng';
export interface Feel { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; fov: number; /** 0 to 1: how close it is while it hunts. */ fear: number; /** Color pulled apart at the edges of the eye after a blow. */ split: number }
export interface Body { dt: number; speed: number; side: number; ground: boolean; vy: number; stam: number; hp: number; sprint: boolean; crouch: boolean; /** Meters to the Rake if it is hunting, or a large number. */ hunter: number; /** 0 to 1: how much of all this the player wants. */ motion: number; /** How fast they look round, in radians a second. */ turn?: number }
export class CameraFeel {
  /** How far the knees have given. */ get sag() { return this.dip; } private pace = 0; private surge = 0; private bank = 0; private squat = 0; private wasLow = 0;
  out: Feel = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 0, fear: 0, split: 0 };
  private trauma = 0; private t = 0; private dip = 0; private dipV = 0; private lean = 0; private fall = 0; private air = false; private puff = 0; private spent = 0; /** How hard they are breathing, 0 to 1. */ get winded() { return this.puff; } private breath = 0; private run = 0; private fear = 0; private split = 0; private heart = 0;
  /** Something heavy happened. n: 0 to 1 right beside you. d: how far off, r: how far it can be felt. */
  jolt(n: number, d = 0, r = 1) { const k = n * (d <= 0 ? 1 : Math.pow(clamp(1 - d / r, 0, 1), 1.5)); this.trauma = Math.min(1, Math.max(this.trauma, k) + Math.min(this.trauma, k) * 0.35); }
  /** A blow to the body. */
  blow(n: number) { this.jolt(0.55 + n * 0.4); this.split = Math.min(1, 0.6 + n); this.dipV -= 1.1 * n; }
  /** One footstep of something big. */
  step(d: number, speed: number) { if (d < 13) { const k = (1 - d / 13) * clamp(speed / 5, 0.25, 1); this.jolt(0.34 * k); this.dipV -= 0.18 * k; } }
  update(b: Body): Feel {
    const dt = Math.min(b.dt, 0.05), o = this.out; this.t += dt; const t = this.t, ease = (a: number, z: number, k: number) => a + (z - a) * (1 - Math.exp(-dt * k));
    // Landing: knees give, then push back.
    if (!b.ground) { this.fall = Math.min(this.fall, b.vy); this.air = true; } else if (this.air) { const v = -this.fall; if (v > 2.2) { this.dipV -= Math.min(2.4, v * 0.26); if (v > 6) this.jolt(0.3); } this.air = false; this.fall = 0; }
    for (let i = 0; i < 2; i++) { const h = dt / 2; this.dipV += (-150 * this.dip - 17 * this.dipV) * h; this.dip += this.dipV * h; } this.dip = clamp(this.dip, -0.3, 0.12);
    this.lean = ease(this.lean, clamp(b.side / 4.7, -1, 1), 7); this.run = ease(this.run, b.sprint && b.speed > 3.4 ? 1 : 0, 4);
    // The weight of a body: it tips into a start, rocks back at a stop, leans through a turn at a run, and tilts a little as the knees fold.
    const pace = ease(this.pace, b.ground ? b.speed : this.pace, 9), gain = dt > 0 ? (pace - this.pace) / dt : 0; this.pace = pace; this.surge = ease(this.surge, clamp(gain / 14, -1, 1), 8); this.bank = ease(this.bank, clamp((b.turn ?? 0) * Math.min(b.speed, 5) / 14, -1, 1), 6);
    const low = b.crouch ? 1 : 0; if (low !== this.wasLow) { this.squat = low ? 1 : -1; this.wasLow = low; } this.squat *= Math.exp(-dt * 6);
    // Out of breath, or hurt.
    this.spent = clamp(this.spent + dt * (b.sprint && b.speed > 3.4 ? 0.16 : -0.11), 0, 1); const tired = Math.max(smooth(0.45, 0.05, b.stam), smooth(0.25, 1, this.spent) * 0.55), weak = smooth(45, 12, b.hp); this.puff = ease(this.puff, Math.max(tired, weak * 0.55), tired > this.puff ? 1.4 : 0.35); this.breath += dt * (1.7 + this.puff * 4.4);
    this.fear = ease(this.fear, smooth(24, 5, b.hunter), b.hunter < 24 ? 2.2 : 0.55); this.heart += dt * (6 + this.fear * 6); const beat = Math.pow(Math.max(0, Math.sin(this.heart)), 6);
    this.trauma = Math.max(0, this.trauma - dt * (0.75 + this.trauma * 0.9)); this.split = Math.max(0, this.split - dt * 1.3);
    const M = b.motion; if (M <= 0) { Object.assign(o, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 0, fear: this.fear * 0.5, split: 0 }); return o; }
    const n = (k: number, f: number) => (noise2(t * f, k * 17.3, 5) - 0.5) * 2, s = this.trauma * this.trauma, hand = 0.0022 + this.fear * 0.0042 + this.puff * 0.0025, br = Math.sin(this.breath) * this.puff;
    o.x = n(1, 19) * s * 0.045; o.y = this.dip + n(2, 21) * s * 0.05 + br * 0.011; o.z = n(3, 18) * s * 0.03;
    o.pitch = n(4, 17) * s * 0.06 + n(5, 0.7) * hand + br * 0.0085 + this.dip * 0.16 - this.surge * 0.016 - Math.abs(this.squat) * 0.014 * (1 - Math.abs(this.squat)) * 4; o.yaw = n(6, 16) * s * 0.05 + n(7, 0.6) * hand; o.roll = n(8, 14) * s * 0.075 - this.lean * 0.017 + this.bank * 0.026 + this.squat * (1 - Math.abs(this.squat)) * 0.05 + n(9, 0.45) * hand * 0.8 + br * 0.003;
    o.fov = this.run * 4.5 - this.fear * (4 + beat * 0.7) + s * n(10, 12) * 1.4; o.fear = this.fear * (0.82 + 0.18 * beat); o.split = Math.max(this.split, s * 0.35) * M; if (M < 1) { for (const k of ['x', 'y', 'z', 'yaw', 'pitch', 'roll', 'fov'] as const) o[k] *= M; o.fear *= 0.5 + 0.5 * M; } return o;
  }
}
