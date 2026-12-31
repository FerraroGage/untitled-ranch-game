/** How people walk, run and creep: plain numbers from speed, with nothing drawn here. The same step length drives the feet others see, your own view and the sound of your steps. */
import { clamp, lerp, smooth } from '../core/rng';
export interface Gait { /** Meters from one footfall to the next. */ step: number; /** Part of the cycle a foot is on the ground. */ duty: number; /** Height of the hips over the ground. */ hip: number; /** Rise and fall. Walking is highest over the standing leg, running is lowest there. */ bob: number; /** How far ahead of the hips a foot lands. */ front: number; lift: number; /** Toes up at landing, heel up at the end. */ heel: number; off: number; /** Forward tilt of the hips and of the chest. */ lean: number; bend: number; run: number; low: number; /** Half the distance between the feet. */ wide: number }
export const newGait = (): Gait => ({ step: 0.6, duty: 0.6, hip: 0.89, bob: 0, front: 0.2, lift: 0.05, heel: 0.2, off: 0.5, lean: 0, bend: 0, run: 0, low: 0, wide: 0.1 });
/** Meters of one step. */
export const stepLength = (v: number, low: number, run = smooth(3, 4.2, v)) => lerp(lerp(0.4 + 0.19 * Math.min(v, 3), 0.62 + 0.198 * Math.min(v, 6), run), 0.4 + 0.18 * Math.min(v, 2), low);
export function gaitAt(v: number, low: number, g: Gait): Gait {
  const run = smooth(3, 4.2, v) * (1 - low), go = smooth(0.1, 1.2, v), m = (still: number, walk: number, fast: number, creep: number, creepStill = creep) => lerp(lerp(lerp(still, walk, go), fast, run), lerp(creepStill, creep, go), low);
  g.run = run; g.low = low; g.step = stepLength(v, low, run); g.duty = clamp(m(0.7, 0.53, 0.35, 0.66), 0.3, 0.75); g.hip = m(0.924, 0.892, 0.862, 0.555, 0.51); g.bob = m(0, 0.017, -0.032, 0.008); g.front = Math.min(g.step * 2 * g.duty * lerp(0.42, 0.36, run), 0.42); g.lift = m(0.03, 0.075, 0.34, 0.11); g.heel = m(0, 0.34, 0.1, 0.12); g.off = m(0, 0.72, 1.0, 0.5); g.lean = m(0.0, 0.05, 0.16, 0.3, 0.24); g.bend = m(0.0, 0.07, 0.27, 0.55, 0.52); g.wide = m(0.105, 0.075, 0.05, 0.13, 0.15); return g;
}
/** Height of the hips over the middle, for a moment of the cycle, 0 to 1. The right foot lands at 0 and the left at a half. */
export const rise = (cyc: number, g: Gait) => g.bob * Math.cos((cyc - g.duty / 2) * 4 * Math.PI);
/** Which way a foot tips while it stands: toes up at landing, flat, then the heel comes up. s: 0 landing, 1 leaving. */
export function roll(s: number, g: Gait): number { const land = 1 - smooth(0, 0.16, s), from = lerp(lerp(0.5, 0.42, g.run), 0.66, g.low), push = clamp((s - from) / (1 - from), 0, 1); return g.heel * land - g.off * push * push * (1.6 - 0.6 * push); }
/** And while it is in the air. */
export const airRoll = (u: number, g: Gait) => { const a = 1 - smooth(0.1, lerp(0.62, 0.8, g.run), u); return -(g.off + 0.35 * g.run * Math.sin(Math.min(1, u * 3) * Math.PI)) * a + g.heel * smooth(0.6, 0.95, u); };
/** How far along its way a foot is, and how high, through the air. It leaves fast and slows down before it lands. */
export const airAlong = (u: number) => { const s = u * u * (3 - 2 * u); return lerp(u, s, 0.7); };
export const airUp = (u: number, g: Gait) => g.lift * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, lerp(1, 0.86, g.run)))), 1.2);
/** Where the ankle is over a planted foot that has tipped by a: rocking on the heel, or on the ball. x is forward. */
export const HEEL = 0.075, BALL = 0.105, ANKLE = 0.095;
export function ankle(a: number, o: { x: number; y: number }) { const c = Math.cos(a), s = Math.sin(a); if (a > 0) { o.x = -HEEL + HEEL * c - ANKLE * s; o.y = HEEL * s + ANKLE * c; } else { o.x = BALL - BALL * c - ANKLE * s; o.y = -BALL * s + ANKLE * c; } return o; }

/** Counts footfalls by distance, so the sound, the dip of your view and the sway of your hands all fall together. */
export class StepClock {
  /** 0 to 1 over two steps. A foot lands at 0 and at a half. */ cyc = 0; /** Counts up at every footfall. */ n = 0; private still = 0;
  /** Returns true on the frame a foot lands. */
  tick(dt: number, speed: number, low: boolean, ground: boolean): boolean {
    if (speed < 0.35 || !ground) { this.still += dt; if (this.still > 0.25 && this.cyc % 0.5) this.cyc = (this.cyc < 0.5 ? 0.25 : 0.75) % 1; return false; } this.still = 0;
    const was = Math.floor(this.cyc * 2); this.cyc += speed * dt / (2 * stepLength(speed, low ? 1 : 0)); const now = Math.floor(this.cyc * 2); this.cyc %= 1; if (now === was) return false; this.n++; return true;
  }
}
/** A weight on a spring. Steady at any frame rate. */
export class Spring {
  x = 0; v = 0; constructor(public stiff: number, public damp: number) {}
  step(dt: number, to = 0) { const n = Math.min(8, Math.max(1, Math.ceil(dt * 120))), h = Math.min(dt, 0.1) / n; for (let i = 0; i < n; i++) { this.v = (this.v + (to - this.x) * this.stiff * h) / (1 + this.damp * h); this.x += this.v * h; } return this.x; }
  push(v: number) { this.v += v; } reset(x = 0) { this.x = x; this.v = 0; }
}
