import { describe, expect, it } from 'vitest';
import { cueFor, unease, type Mood } from '../src/audio/music';
import { TIME } from '../src/data/balance';
const m = (o: Partial<Mood> = {}): Mood => ({ phase: 'day', t: 100, rake: 99, rakeState: 0, hiding: false, dead: false, under: false, hush: false, hurt: 0, rain: 0, ...o });
describe('music', () => {
  it('is friendly in the morning and wrong by evening', () => { expect(cueFor(m())).toBe('day'); expect(unease(m())).toBe(0); expect(unease(m({ t: TIME.day - 100 }))).toBe(1); expect(cueFor(m({ t: TIME.day - 10 }))).toBe('dusk'); expect(cueFor(m({ phase: 'night' }))).toBe('night'); });
  it('stops when the Rake is close, before it attacks', () => { for (const s of [1, 2, 3, 6]) expect(cueFor(m({ phase: 'night', rake: 30, rakeState: s }))).toBe('cut'); expect(cueFor(m({ phase: 'night', hush: true }))).toBe('cut'); });
  it('plays the chase only while you run from it', () => { const h = { phase: 'night' as const, rake: 20, rakeState: 4 }; expect(cueFor(m(h))).toBe('hunt'); expect(cueFor(m({ ...h, hiding: true }))).toBe('cut'); expect(cueFor(m({ ...h, rake: 80 }))).toBe('night'); expect(cueFor(m({ ...h, dead: true }))).toBe('none'); });
});
