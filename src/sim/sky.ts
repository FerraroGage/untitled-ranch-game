/** Time of day and weather, worked out from the seed alone so every device agrees. */
import { TIME } from '../data/balance';
import { Rng, clamp, hash, smooth } from '../core/rng';
export type Phase = 'day' | 'night';
export interface Weather { rain: number; fog: number; wind: number; cloud: number; storm: boolean }
export function weatherAt(seed: number, day: number, phase: Phase, t: number): Weather {
  const n = phase === 'day' ? day * 2 : day * 2 + 1, get = (k: number) => { const r = new Rng(hash('weather', seed, k)); const roll = r.next(), start = r.range(0.05, 0.6), len = r.range(0.25, 0.7), wind = r.range(0.2, 0.9); return { roll, start, len, wind }; };
  const w = get(n), f = t / (phase === 'day' ? TIME.day : TIME.night), inRain = w.roll < 0.4 ? smooth(w.start, w.start + 0.06, f) * (1 - smooth(w.start + w.len, w.start + w.len + 0.08, f)) : 0, edge = smooth(0, 0.08, f) * (1 - smooth(0.92, 1, f)), prev = get(n - 1).wind;
  const rain = inRain * edge * (0.45 + w.roll * 1.3), // Most days are clear. About one in six is thick with fog, and one in eight starts with some that burns off.
    fog = clamp((w.roll > 0.83 ? 0.86 * smooth(0, 0.1, f) * (1 - smooth(0.86, 1, f)) : w.roll > 0.7 ? 0.55 * (phase === 'day' ? 1 - smooth(0.12, 0.3, f) : smooth(0.6, 0.85, f)) * edge : 0) + 0.03 + rain * 0.22, 0, 1);
  return { rain, fog, wind: prev + (w.wind - prev) * smooth(0, 0.15, f) + rain * 0.2, cloud: clamp(0.35 + w.roll * 0.3 + rain * 0.5, 0, 1), storm: rain > 0.25 && w.roll < 0.16 };
}
/** 0 = full day, 1 = full night. */
export const darkness = (phase: Phase, t: number) => phase === 'day' ? Math.max(1 - smooth(0, 40, t), smooth(TIME.day - 95, TIME.day, t)) * (t < 60 ? 0.5 : 1) : t > TIME.night - 45 ? 1 - 0.5 * smooth(TIME.night - 45, TIME.night, t) : 1;
/** Clock for the wristwatch: day runs 6:30 to 18:30, night 18:30 to 6:30. */
export function clockAt(phase: Phase, t: number) { const h = phase === 'day' ? 6.5 + (t / TIME.day) * 12 : 18.5 + (t / TIME.night) * 12; return h % 24; }
export type EventKind = 'lights' | 'carcass' | 'radios' | 'silence';
export interface StrangeEvent { kind: EventKind; t: number; x: number; z: number }
export function strangeEvents(seed: number, night: number): StrangeEvent[] {
  const r = new Rng(hash('events', seed, night)), n = r.weighted([40, 42, 18]), kinds = r.shuffle<EventKind>(['lights', 'carcass', 'radios', 'silence']);
  return kinds.slice(0, n).map((kind) => ({ kind, t: r.range(50, TIME.night - 90), x: r.range(-70, 70), z: r.range(-60, 110) })).sort((a, b) => a.t - b.t);
}
