/** Time of day and strange events, worked out from the seed alone so every device agrees. The weather is in weather.ts. */
import { TIME } from '../data/balance';
import { Rng, hash, smooth } from '../core/rng';
export type Phase = 'day' | 'night';
export { weatherAt, type Weather } from './weather';
/** How dark it still is when a day begins. The night ends at the same value, so nothing jumps. */
const DAWN = 0.24;
/** 0 = full day, 1 = full night. */
export const darkness = (phase: Phase, t: number) => phase === 'day' ? Math.max(1 - smooth(0, 40, t), smooth(TIME.day - 95, TIME.day, t)) * (t < 60 ? DAWN : 1) : t > TIME.night - 45 ? 1 - (1 - DAWN) * smooth(TIME.night - 45, TIME.night, t) : 1;
/** Clock for the wristwatch: day runs 6:30 to 18:30, night 18:30 to 6:30. */
export function clockAt(phase: Phase, t: number) { const h = phase === 'day' ? 6.5 + (t / TIME.day) * 12 : 18.5 + (t / TIME.night) * 12; return h % 24; }
export type EventKind = 'lights' | 'carcass' | 'radios' | 'silence';
export interface StrangeEvent { kind: EventKind; t: number; x: number; z: number }
export function strangeEvents(seed: number, night: number): StrangeEvent[] {
  const r = new Rng(hash('events', seed, night)), n = r.weighted([40, 42, 18]), kinds = r.shuffle<EventKind>(['lights', 'carcass', 'radios', 'silence']);
  return kinds.slice(0, n).map((kind) => ({ kind, t: r.range(50, TIME.night - 90), x: r.range(-70, 70), z: r.range(-60, 110) })).sort((a, b) => a.t - b.t);
}
