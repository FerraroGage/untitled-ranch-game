/** The weather, worked out from the seed, the time and the place alone, so every device in a group sees the same without a word being sent. Fronts cross the valley: rain in the south can be snow in the north. */
import { TIME, WEATHER } from '../data/balance';
import { Rng, clamp, hash, noise2, smooth } from '../core/rng';
import { CAVES, BUILDINGS, HALF, TOWER, WELL, buildingAt, groundY } from './layout';
import type { Phase } from './sky';
/** rain and snow: how hard each is falling. dx, dz: which way the wind blows. temp: in Celsius. */
export interface Weather { rain: number; snow: number; fog: number; wind: number; dx: number; dz: number; cloud: number; storm: boolean; temp: number }
export const calm = (): Weather => ({ rain: 0, snow: 0, fog: 0.12, wind: 0.4, dx: 0.882, dz: 0.471, cloud: 0.35, storm: false, temp: 5 });
const LONG = TIME.day + TIME.night, SLOT = 230, ACROSS = 340;
/** Seconds since the first morning. */
export const since = (day: number, phase: Phase, t: number) => (day - 1) * LONG + (phase === 'day' ? 0 : TIME.day) + t;
/** One front. It passes the middle of the valley at `mid`, moving along (cx, cz). half is how deep it is, wide how broad, side how far off the middle it goes. */
interface Front { k: number; mid: number; a: number; cx: number; cz: number; v: number; half: number; side: number; wide: number; hard: number; storm: boolean }
interface Roll { n: number; roll: number; wind: number }
/** Everything that is the same all over the valley at one moment. Kept between calls, because many places are asked about in the same instant. */
let seed = NaN, at = NaN; const fronts: Front[] = [], rolls: Roll[] = [], near: Front[] = []; let warm = 0, blow = 0, turn = 0, mist = 0, gray = 0;
function front(k: number): Front {
  const i = k & 15, have = fronts[i]; if (have && have.k === k) return have; const r = new Rng(hash('front', seed, k)), roll = r.next(), a = 0.49 + r.range(-0.8, 0.8);
  return fronts[i] = { k, mid: (k + r.range(0, 0.6)) * SLOT, a, cx: Math.cos(a), cz: Math.sin(a), v: r.range(1.5, 2.8), half: r.range(110, 210), side: r.range(-150, 150), wide: r.range(180, 340), hard: roll < WEATHER.wet ? r.range(0.5, 1) * (k < 1 ? 0.5 : 1) : 0, storm: roll < 0.14 };
}
function phaseRoll(n: number): Roll { const i = n & 3, have = rolls[i]; if (have && have.n === n) return have; const r = new Rng(hash('weather', seed, n)), roll = r.next(); return rolls[i] = { n, roll, wind: r.range(0.2, 0.8) }; }
function moment(s: number, T: number) {
  if (s !== seed) { seed = s; fronts.length = rolls.length = 0; } else if (T === at) return; at = T;
  near.length = 0; for (let k = Math.floor((T - 380) / SLOT) - 1, e = Math.floor((T + 380) / SLOT); k <= e; k++) { const f = front(k); if (Math.abs(T - f.mid) * f.v < ACROSS + f.half * 1.5) near.push(f); }
  const day = Math.floor(T / LONG), c = T - day * LONG, night = c >= TIME.day, n = day * 2 + (night ? 1 : 0), f = night ? (c - TIME.day) / TIME.night : c / TIME.day, w = phaseRoll(n), was = phaseRoll(n - 1), on = smooth(0, 0.15, f), edge = smooth(0, 0.08, f) * (1 - smooth(0.92, 1, f)), z = (s % 997) * 0.71;
  // Most days are clear. About one in six is thick with fog, and one in eight starts or ends with some.
  mist = w.roll > 0.83 ? 0.86 * smooth(0, 0.1, f) * (1 - smooth(0.86, 1, f)) : w.roll > 0.7 ? 0.55 * (night ? smooth(0.6, 0.85, f) : 1 - smooth(0.12, 0.3, f)) * edge : 0;
  blow = was.wind + (w.wind - was.wind) * on; gray = 0.35 + (was.roll + (w.roll - was.roll) * on) * 0.3; turn = 0.49 + (noise2(T / 420, z, 33) - 0.5) * 1.1;
  warm = (noise2(T / 900, z, 34) - 0.5) * 2.4 - WEATHER.night * (smooth(TIME.day - 70, TIME.day + 40, c) - smooth(LONG - 40, LONG, c));
}
/** Heights and distances of a coarse grid over the valley. The snow that lies is kept on the same one. */
export const GRID = 17; const CELL = HALF * 2 / (GRID - 1); let high: Float32Array | null = null;
const heights = () => { if (!high) { high = new Float32Array(GRID * GRID); for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) high[j * GRID + i] = groundY(i * CELL - HALF, j * CELL - HALF); } return high; };
/** Reads the grid between its points. `every` numbers belong to one point and `k` picks one of them. */
export function onGrid(g: Float32Array, x: number, z: number, every = 1, k = 0) { const u = clamp((x + HALF) / CELL, 0, GRID - 1.001), v = clamp((z + HALF) / CELL, 0, GRID - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = (j * GRID + i) * every + k, q = p + GRID * every; return (g[p] * (1 - a) + g[p + every] * a) * (1 - b) + (g[q] * (1 - a) + g[q + every] * a) * b; }
let gust = 0, wx = 0, wz = 0, thunder = 0;
/** How hard it comes down here, and what the fronts do to the wind. */
function falling(x: number, z: number, T: number) {
  let dry = 1, pull = 0, off = 0; gust = 0; thunder = 0; if (!near.length) { wx = turn; return 0; } const wob = (noise2(x / 80 + T / 260, z / 80, 35) - 0.5) * 70;
  for (let i = 0; i < near.length; i++) { const f = near[i], along = Math.abs(x * f.cx + z * f.cz - f.v * (T - f.mid) + wob), over = Math.abs(z * f.cx - x * f.cz - f.side + wob), wide = 1 - smooth(f.wide * 0.45, f.wide, over), p = (1 - smooth(f.half * 0.15, f.half, along)) * wide * f.hard, q = (1 - smooth(f.half * 0.3, f.half * 1.5, along)) * wide; dry *= 1 - p; if (f.storm) thunder += p; pull += q; off += q * (f.a - turn); gust = Math.max(gust, q * (0.12 + f.hard * 0.2)); }
  wx = turn + off / Math.max(1, pull); return 1 - dry;
}
/** Colder to the north and higher up. */
const degrees = (z: number, h: number, fall: number) => WEATHER.south - WEATHER.drop * smooth(60, -215, z) - Math.max(0, h - 5) * WEATHER.high + warm - fall * 0.8;
/** The share of it that comes down as snow. In between it is sleet. */
export const frozen = (temp: number) => 1 - smooth(-0.6, 1.6, temp);
/** The weather at one place. Pass `out` to have it written there instead of making a new one. */
export function weatherAt(s: number, day: number, phase: Phase, t: number, x = 0, z = 0, out: Weather = calm()): Weather {
  const T = since(day, phase, t); moment(s, T); const h = onGrid(heights(), x, z), fall = falling(x, z, T), temp = degrees(z, h, fall), ice = frozen(temp), bank = 0.62 + 0.42 * smooth(0.3, 0.7, noise2((x - T * 1.3) / 130, (z - T * 0.7) / 130, 36));
  out.rain = fall * (1 - ice); out.snow = fall * ice; out.fog = clamp(mist * bank + 0.03 + out.rain * 0.22 + out.snow * 0.33, 0, 1); out.wind = clamp(blow + gust + smooth(12, 36, h) * 0.2, 0, 1.2); out.dx = Math.cos(wx); out.dz = Math.sin(wx); out.cloud = clamp(gray + fall * 0.5, 0, 1); out.storm = thunder > 0.2 && ice < 0.4; out.temp = temp; return out;
}
/** What the weather has left lying: snow, and how wet things are. It is counted up in steps from a little before the first morning, always the same ones, so it does not matter when anyone starts to look. */
const STEP = 10, START = -40;
export class Lying {
  /** For every point of the grid: snow, wetness, and all the snow that ever fell there. The state one step ago and the next one. */
  private a = new Float32Array(GRID * GRID * 3); private b = new Float32Array(GRID * GRID * 3); now = new Float32Array(GRID * GRID * 3); private seed = NaN; private n = 0; /** Goes up every time it is counted from the start again. */ fresh = 0;
  /** Works out where things stand at one moment. */
  at(s: number, day: number, phase: Phase, t: number) { const T = since(day, phase, t), want = Math.max(START + 1, Math.floor(T / STEP) + 1); /* The clock of a guest may slip back a little. That is no reason to count everything again. */ if (s !== this.seed || want < this.n - 1) this.begin(s); while (this.n < want) this.step(); const f = clamp(T / STEP - (this.n - 1), 0, 1), { a, b, now } = this; for (let i = 0; i < now.length; i++) now[i] = a[i] + (b[i] - a[i]) * f; return this; }
  /** For checks: the same everywhere, until it is worked out again. */ force(snow?: number, wet?: number) { for (let i = 0; i < this.now.length; i += 3) { if (snow !== undefined) this.now[i] = snow; if (wet !== undefined) this.now[i + 1] = wet; } }
  private begin(s: number) { this.seed = s; this.n = START; this.fresh++; const h = heights(); moment(s, START * STEP); for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const k = j * GRID + i, x = i * CELL - HALF, z = j * CELL - HALF; /* Old snow lies in the coldest places from the start. */ this.b[k * 3] = WEATHER.old * smooth(0.4, -2.6, degrees(z, h[k], 0) - warm + (noise2(x / 60, z / 60, 37) - 0.5) * 2.5); this.b[k * 3 + 1] = 0.28; this.b[k * 3 + 2] = 0; } this.step(); }
  private step() {
    const p = this.a; this.a = this.b; this.b = p; const { a, b } = this, T = ++this.n * STEP, h = heights(); moment(this.seed, T);
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const k = j * GRID + i, x = i * CELL - HALF, z = j * CELL - HALF, fall = falling(x, z, T), temp = degrees(z, h[k], fall), ice = frozen(temp), snow = fall * ice, rain = fall - snow, melt = WEATHER.settle + Math.max(0, temp + 0.4) * WEATHER.melt * (1 + rain * 1.5), had = a[k * 3];
      const lies = b[k * 3] = clamp(had + (snow * WEATHER.pile - melt) * STEP, 0, 1), wet = clamp(0.28 + rain * 1.5 + (had > lies ? Math.min(0.3, (had - lies) * 6) : 0), 0, 1), w = a[k * 3 + 1]; b[k * 3 + 1] = w + (wet - w) * (wet > w ? 0.75 : 0.22); b[k * 3 + 2] = a[k * 3 + 2] + snow * WEATHER.pile * STEP; }
  }
  /** How much snow lies here, 0 to 1. */ snow(x: number, z: number) { return onGrid(this.now, x, z, 3); }
  wet(x: number, z: number) { return onGrid(this.now, x, z, 3, 1); }
  /** All the snow that has fallen here so far. It only ever grows, which is how a trail knows how far it has filled. */ fell(x: number, z: number) { return onGrid(this.now, x, z, 3, 2); }
}
/** Roofs with nothing under them but posts: the farmhouse porch, the well and the water tower. y is the lowest point overhead. */
export const LIDS: { x0: number; x1: number; z0: number; z1: number; y: number; /** A cave: which way its mouth looks. */ cave?: [number, number] }[] = (() => { const h = BUILDINGS[0]; return [{ x0: h.x - 3.8, x1: h.x + 0.8, z0: h.z + h.d / 2, z1: h.z + h.d / 2 + 2.2, y: h.y + 2.3 }, { x0: WELL.x - 1.5, x1: WELL.x + 1.5, z0: WELL.z - 0.85, z1: WELL.z + 0.85, y: groundY(WELL.x, WELL.z) + 1.75 }, { x0: TOWER.x - 2.5, x1: TOWER.x + 2.5, z0: TOWER.z - 2.5, z1: TOWER.z + 2.5, y: groundY(TOWER.x, TOWER.z) + 8.8 }, ...CAVES.map((c) => ({ x0: c.x - (c.mx ? (c.mx > 0 ? 6.5 : 2.6) : 5), x1: c.x + (c.mx ? (c.mx > 0 ? 2.6 : 6.5) : 5), z0: c.z - (c.mz ? (c.mz > 0 ? 6.5 : 2.6) : 5), z1: c.z + (c.mz ? (c.mz > 0 ? 2.6 : 6.5) : 5), y: groundY(c.x, c.z) + 2.5, cave: [c.mx, c.mz] as [number, number] }))]; })();
/** How far a roof reaches out over the walls. */
const EAVE = 0.65;
/** Below this height it is dry here, whatever falls. -99 is open sky. */
export function roofAt(x: number, z: number) { const b = buildingAt(x, z, EAVE); if (b && (b.style !== 'cellar' || buildingAt(x, z))) return b.y + b.h - (buildingAt(x, z) ? 0 : 0.75); for (const l of LIDS) if (x > l.x0 && x < l.x1 && z > l.z0 && z < l.z1) return l.y; return -99; }
