/** How other people carry and use what is in their hands. A new weapon or tool needs one line in HOLDS and, for a tool, a stroke in STROKES. */
import { clamp, lerp, smooth } from '../core/rng';
type P3 = readonly [number, number, number];
/** pistol: two hands out in front. long: butt in the shoulder. bow: left hand holds it out, the right one draws. pole: both hands on a shaft at the hip, pushed forward to strike. tool: carried in one hand, swung with two. All places are in the space of the thing itself, barrel along -z, or a handle along y. */
export interface Hold { kind: 'pistol' | 'long' | 'bow' | 'pole' | 'tool'; /** Right hand, left hand, and the end that sits in the shoulder. */ grip: P3; fore: P3; butt: P3; /** Seconds the arms need to come back after a shot, and how hard it shoves. */ kick: number; /** A bolt or a pump is worked after each shot. */ work?: 'bolt' | 'pump'; /** The stroke of a tool. */ stroke?: 1 | 2 | 3; /** Which way a tool's head points when it hangs from one hand: 1 up along y, -1 down. */ head?: 1 | -1; /** Where along a handle one hand carries it. */ mid?: number; /** Turns the cutting edge down. */ edge?: number }
/** The numbers are the ones in PlayerView.held. */
export const HOLDS: Record<number, Hold> = {
  1: { kind: 'pistol', grip: [0, -0.05, 0.036], fore: [0, -0.066, 0.02], butt: [0, 0, 0.05], kick: 0.6 },
  2: { kind: 'long', grip: [0, -0.03, 0.19], fore: [0, -0.014, -0.17], butt: [0, -0.096, 0.49], kick: 1.35 },
  3: { kind: 'long', grip: [0, -0.045, 0.19], fore: [0, -0.02, -0.2], butt: [0, -0.1, 0.47], kick: 1.15, work: 'bolt' },
  4: { kind: 'tool', grip: [0, 0.17, 0], fore: [0, -0.24, 0], butt: [0, 0, 0], kick: 1, stroke: 1, head: 1, mid: 0.12, edge: Math.PI / 2 },
  5: { kind: 'tool', grip: [0, -0.05, 0], fore: [0, 0.45, 0], butt: [0, 0, 0], kick: 0.4, stroke: 2, head: -1, mid: 0.12, edge: 0 },
  6: { kind: 'tool', grip: [0, 0.19, 0], fore: [0, -0.25, 0], butt: [0, 0, 0], kick: 1.1, stroke: 3, head: 1, mid: 0.13, edge: Math.PI / 2 },
  // Put together by hand: a pipe shotgun, a one-shot rifle, a bow, a crossbow and a spear.
  7: { kind: 'long', grip: [0, -0.045, 0.17], fore: [0, -0.02, -0.24], butt: [0, -0.09, 0.43], kick: 1.35 },
  8: { kind: 'long', grip: [0, -0.045, 0.18], fore: [0, -0.03, -0.26], butt: [0, -0.09, 0.45], kick: 1.15, work: 'bolt' },
  9: { kind: 'bow', grip: [0, 0, 0.12], fore: [0, 0, 0], butt: [0, 0, 0], kick: 0.2 },
  10: { kind: 'long', grip: [0, -0.045, 0.17], fore: [0, -0.02, -0.2], butt: [0, -0.084, 0.43], kick: 0.3 },
  11: { kind: 'pole', grip: [0.02, 0, 0.12], fore: [-0.03, -0.012, -0.28], butt: [0, 0, 0.5], kick: 1 },
};
/** One moment of a stroke, seen from the body: the low hand, the way the handle points to its head, the turn and tilt of the chest, how far the knees give, and how far the upper hand has slid to the head. */
export interface Beat { t: number; h: P3; d: P3; turn: number; tilt: number; dip: number; slide: number }
/** 0 and 1 are the moment the head lands. The way back up takes the longest, the way down the shortest. */
export const STROKES: Record<1 | 2 | 3, Beat[]> = {
  1: [{ t: 0, h: [0.02, 0.98, -0.44], d: [-0.42, 0.02, -0.9], turn: 0.42, tilt: 0.34, dip: 0.07, slide: 0 }, { t: 0.1, h: [0.03, 0.99, -0.42], d: [-0.36, 0.06, -0.93], turn: 0.38, tilt: 0.32, dip: 0.07, slide: 0 }, { t: 0.36, h: [0.12, 1.08, -0.34], d: [0.42, 0.36, -0.72], turn: -0.1, tilt: 0.14, dip: 0.03, slide: 0.8 }, { t: 0.62, h: [0.2, 1.24, -0.2], d: [0.5, 0.74, 0.42], turn: -0.62, tilt: 0, dip: 0.02, slide: 1 }, { t: 0.74, h: [0.21, 1.27, -0.18], d: [0.46, 0.7, 0.55], turn: -0.7, tilt: -0.03, dip: 0.02, slide: 1 }, { t: 1, h: [0.02, 0.98, -0.44], d: [-0.42, 0.02, -0.9], turn: 0.42, tilt: 0.34, dip: 0.07, slide: 0 }],
  2: [{ t: 0, h: [0.16, 0.88, -0.24], d: [-0.12, -0.78, -0.62], turn: -0.2, tilt: 0.62, dip: 0.12, slide: 0 }, { t: 0.14, h: [0.16, 0.84, -0.22], d: [-0.12, -0.72, -0.69], turn: -0.2, tilt: 0.64, dip: 0.13, slide: 0 }, { t: 0.36, h: [0.2, 0.86, -0.12], d: [-0.16, -0.24, -0.95], turn: -0.1, tilt: 0.42, dip: 0.06, slide: 0.3 }, { t: 0.54, h: [0.16, 0.98, -0.12], d: [-0.72, -0.16, -0.66], turn: 0.5, tilt: 0.2, dip: 0.02, slide: 0.3 }, { t: 0.78, h: [0.16, 1.1, -0.2], d: [-0.1, -0.84, -0.52], turn: -0.15, tilt: 0.28, dip: 0.02, slide: 0 }, { t: 1, h: [0.16, 0.88, -0.24], d: [-0.12, -0.78, -0.62], turn: -0.2, tilt: 0.62, dip: 0.12, slide: 0 }],
  3: [{ t: 0, h: [0.03, 0.72, -0.42], d: [-0.03, -0.16, -0.98], turn: 0.05, tilt: 0.86, dip: 0.14, slide: 0 }, { t: 0.12, h: [0.03, 0.75, -0.42], d: [-0.02, -0.08, -0.99], turn: 0.04, tilt: 0.82, dip: 0.14, slide: 0 }, { t: 0.4, h: [0.08, 1.08, -0.4], d: [0.12, 0.5, -0.86], turn: -0.12, tilt: 0.3, dip: 0.05, slide: 0.8 }, { t: 0.64, h: [0.09, 1.52, -0.24], d: [0.16, 0.86, 0.48], turn: -0.2, tilt: -0.1, dip: 0, slide: 1 }, { t: 0.74, h: [0.09, 1.56, -0.2], d: [0.16, 0.74, 0.65], turn: -0.22, tilt: -0.15, dip: 0, slide: 1 }, { t: 1, h: [0.03, 0.72, -0.42], d: [-0.03, -0.16, -0.98], turn: 0.05, tilt: 0.86, dip: 0.14, slide: 0 }],
};
const out: { h: [number, number, number]; d: [number, number, number]; turn: number; tilt: number; dip: number; slide: number } = { h: [0, 0, 0], d: [0, 0, 0], turn: 0, tilt: 0, dip: 0, slide: 0 };
/** Where everything is at a moment of a stroke. Hands back the same object every time. */
export function beat(id: 1 | 2 | 3, t: number) { const K = STROKES[id]; t = clamp(t, 0, 1); let i = 0; while (i < K.length - 2 && t > K[i + 1].t) i++; const a = K[i], b = K[i + 1], u = clamp((t - a.t) / (b.t - a.t), 0, 1), k = i === K.length - 2 ? u * u * (0.35 + 0.65 * u) : smooth(0, 1, u); for (let j = 0; j < 3; j++) { out.h[j] = lerp(a.h[j], b.h[j], k); out.d[j] = lerp(a.d[j], b.d[j], k); } out.turn = lerp(a.turn, b.turn, k); out.tilt = lerp(a.tilt, b.tilt, k); out.dip = lerp(a.dip, b.dip, k); out.slide = lerp(a.slide, b.slide, k); return out; }
