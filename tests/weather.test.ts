import { describe, expect, it } from 'vitest';
import { BUILDINGS, HALF, TOWER, groundY, openings } from '../src/sim/layout';
import { Sim } from '../src/sim/run';
import { Lying, calm, roofAt, since, weatherAt } from '../src/sim/weather';
import { NO_GEAR, NO_UPGRADES, TIME } from '../src/data/balance';
const HOUSE = [-20, 60], GATE = [0, 139], NORTH = [-60, -180], PEAK = [186, -190], KEYS = ['rain', 'snow', 'fog', 'wind', 'cloud', 'dx', 'dz', 'temp'] as const;
const all = (days: number, step: number, f: (d: number, p: 'day' | 'night', t: number) => void) => { for (let d = 1; d <= days; d++) for (const p of ['day', 'night'] as const) for (let t = 0; t < TIME[p]; t += step) f(d, p, t); };
describe('weather', () => {
  it('is the same on every device, in whatever order places are asked about', () => {
    const one: number[] = [], two: number[] = []; all(2, 37, (d, p, t) => { for (const [x, z] of [HOUSE, NORTH, PEAK]) { const w = weatherAt(77, d, p, t, x, z); for (const k of KEYS) one.push(w[k]); } });
    weatherAt(5, 9, 'night', 12, 3, 4); all(2, 37, (d, p, t) => { const l = [PEAK, NORTH, HOUSE].map(([x, z]) => weatherAt(77, d, p, t, x, z)).reverse(); for (const w of l) for (const k of KEYS) two.push(w[k]); }); expect(two).toEqual(one);
  });
  it('is what the host uses, for each player where they stand', () => { const s = new Sim(31); for (let i = 0; i < 400; i++) s.update(0.1); const w = { ...s.sky(NORTH[0], NORTH[1]) }; expect(w).toEqual(weatherAt(31, s.night, s.phase, s.phaseT, NORTH[0], NORTH[1])); });
  it('never jumps, not over time, not from day to night, and not while walking', () => {
    const w = calm(); let most = 0; for (let seed = 1; seed <= 12; seed++) for (const [x, z] of [HOUSE, NORTH, PEAK]) { let was: typeof w | null = null; all(3, 2, (d, p, t) => { weatherAt(seed, d, p, t, x, z, w); if (was) for (const k of KEYS) most = Math.max(most, Math.abs(w[k] - was[k]) / (k === 'temp' ? 4 : 1)); was = { ...w }; }); } expect(most).toBeLessThan(0.13);
    most = 0; for (let seed = 1; seed <= 12; seed++) for (let t = 30; t < 480; t += 60) { let was: typeof w | null = null; for (let z = 215; z > -225; z -= 1) { weatherAt(seed, 1, 'day', t, 20, z, w); if (was) for (const k of KEYS) most = Math.max(most, Math.abs(w[k] - was[k]) / (k === 'temp' ? 4 : 1)); was = { ...w }; } } expect(most).toBeLessThan(0.06);
  });
  it('can rain in the south while it snows in the north, and is not the same everywhere', () => {
    let both = 0, only = 0, n = 0, rain = 0, warm = 0; for (let seed = 1; seed <= 20; seed++) all(3, 10, (d, p, t) => { const a = weatherAt(seed, d, p, t, ...HOUSE as [number, number]), b = weatherAt(seed, d, p, t, ...NORTH as [number, number]); n++; if (a.rain > 0.1 && b.snow > 0.1) both++; if ((a.rain + a.snow > 0.2) !== (b.rain + b.snow > 0.2)) only++; if (a.rain > 0.1) rain++; expect(b.rain).toBeLessThan(0.02); expect(a.temp).toBeGreaterThan(b.temp); if (a.snow > 0.3) warm++; });
    expect(both / n).toBeGreaterThan(0.03); expect(only / n).toBeGreaterThan(0.05); expect(rain / n).toBeGreaterThan(0.12); expect(rain / n).toBeLessThan(0.4); expect(warm / n).toBeLessThan(0.02);
  });
  it('has snow that builds up while it falls and melts slowly after, the same whoever looks and whenever they started', () => {
    const L = new Lying(); let up = 0, down = 0, fast = 0; for (let seed = 1; seed <= 6; seed++) { let was = -1, had = 0; all(3, 5, (d, p, t) => { L.at(seed, d, p, t); const s = L.snow(74, -66), w = weatherAt(seed, d, p, t, 74, -66); if (was >= 0) { if (w.snow > 0.3 && s > was) up++; if (w.snow < 0.01 && s < was) down++; fast = Math.max(fast, was - s); } expect(L.fell(74, -66)).toBeGreaterThanOrEqual(had); had = L.fell(74, -66); was = s; }); }
    expect(up).toBeGreaterThan(100); expect(down).toBeGreaterThan(100); expect(fast).toBeLessThan(0.08);
    const late = new Lying().at(6, 3, 'night', 100), early = new Lying(); all(3, 7, (d, p, t) => { if (since(d, p, t) < since(3, 'night', 100)) early.at(6, d, p, t); }); early.at(6, 3, 'night', 100); expect([...late.now]).toEqual([...early.now]); early.at(6, 1, 'day', 0); early.at(6, 3, 'night', 100); expect([...late.now]).toEqual([...early.now]);
    early.at(6, 1, 'day', 0); expect(early.snow(NORTH[0], NORTH[1])).toBeGreaterThan(0.2); expect(early.snow(GATE[0], GATE[1])).toBe(0);
  });
  it('keeps the inside of every building, the porch and the tower dry, and nothing else', () => {
    for (const b of BUILDINGS) for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) expect(roofAt(b.x + b.w * i / 9, b.z + b.d * j / 9)).toBeGreaterThan(b.y + 1.9); expect(roofAt(-31.5, 48.5)).toBeGreaterThan(BUILDINGS[0].y + 2); expect(roofAt(TOWER.x, TOWER.z)).toBeGreaterThan(groundY(TOWER.x, TOWER.z) + 8);
    for (const o of openings) if (!o.inner) expect(roofAt(o.x + o.out[0] * 3, o.z + o.out[1] * 3)).toBe(-99); for (const [x, z] of [HOUSE, GATE, NORTH, PEAK]) expect(roofAt(x, z)).toBe(-99); expect(HALF).toBe(240);
  });
  it('cools you a little more in snow and in the north, and not at all from rain under a roof', () => {
    const cool = (x: number, z: number, phase: 'day' | 'night', f: { rain?: number; snow?: number }) => { const s = new Sim(9), p = s.addPlayer(1, { name: 'A', color: 0, gear: { ...NO_GEAR }, up: { ...NO_UPGRADES } }); s.phase = phase; s.forced = { rain: 0, snow: 0, ...f }; p.warm = 0.9; p.x = x; p.z = z; p.y = Math.max(groundY(x, z), BUILDINGS.find((b) => Math.abs(b.x - x) < b.w / 2 && Math.abs(b.z - z) < b.d / 2)?.y ?? -99); for (let i = 0; i < 100; i++) (s as any).tickPlayer(p, 0.1); return 0.9 - p.warm; };
    const south = cool(-20, 60, 'night', {}), north = cool(-60, -180, 'night', {}), snow = cool(-60, -180, 'night', { snow: 0.9 }), wet = cool(-20, 60, 'night', { rain: 0.9 }); expect(north).toBeGreaterThan(south); expect(snow).toBeGreaterThan(north); expect(snow).toBeLessThan(wet * 1.25); expect(cool(-30, 44, 'night', { rain: 1 })).toBeCloseTo(cool(-30, 44, 'night', {}), 5); expect(cool(-31.5, 48.5, 'night', { rain: 1 })).toBeCloseTo(cool(-31.5, 48.5, 'night', {}), 5); expect(cool(-60, -180, 'day', {})).toBeLessThanOrEqual(0);
  });
});
