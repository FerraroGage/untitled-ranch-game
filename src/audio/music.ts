/** The band. Friendly by day, sour as the light goes, nearly absent at night. When the Rake is near the music stops dead, and that silence is the warning. */
import { smooth } from '../core/rng';
import { TIME } from '../data/balance';
import { glide } from './glide';
export interface Mood { menu?: boolean; phase: 'day' | 'night'; t: number; rake: number; rakeState: number; hiding: boolean; dead: boolean; under: boolean; hush: boolean; hurt: number; rain: number }
export type Cue = 'menu' | 'day' | 'dusk' | 'night' | 'hunt' | 'cut' | 'none';
/** What should be playing. States 4 and 5 are the Rake hunting and attacking. Hiding from it is done in silence. */
export function cueFor(m: Mood): Cue {
  if (m.menu) return 'menu'; if (m.dead) return 'none'; const near = m.rakeState > 0 && m.rakeState !== 8 && m.rake < (m.rakeState === 9 ? 26 : 46);
  if (near && (m.rakeState === 4 || m.rakeState === 5)) return m.hiding ? 'cut' : 'hunt';
  if (near || m.hush) return 'cut'; if (m.under) return 'none'; return m.phase === 'night' ? 'night' : m.t > TIME.day - 75 ? 'dusk' : 'day';
}
/** 0 is the friendly version of a tune and 1 the wrong one. Both run together, so the change can come in the middle of a phrase. */
export const unease = (m: Mood) => Math.max(smooth(TIME.day * 0.5, TIME.day - 120, m.t), smooth(0.35, 0.8, m.hurt), m.rain * 0.4);
const HUNT_LOOP = 64 * 60 / 132, FILES = ['fence', 'fence_off', 'water', 'water_off', 'dusk', 'night', 'dawn', 'hunt'], LEVEL: Record<string, number> = { night: 0.75, hunt: 0.9, dusk: 0.8 };
interface Voice { cue: Cue | 'dawn'; parts: { src: AudioBufferSourceNode; g: GainNode }[]; end: number; next: number; pair: boolean }
export class Music {
  private raw = new Map<string, ArrayBuffer>(); private buf = new Map<string, AudioBuffer>(); private busy = false; private cur: Voice | null = null; private rest = 0; private huntAt = 0; private cue: Cue = 'none'; private phase = ''; private tune = 0; private started = 0; private fading: { p: Voice['parts'][0]; end: number }[] = []; private chased = -9; low = false; playing = '';
  constructor(private c: AudioContext, private out: AudioNode) { void this.fetchAll(); }
  /** Comes in quietly after the game has opened, so nobody waits for it. */
  private async fetchAll() { for (const n of FILES) await this.file(n); }
  private async file(n: string) { const h = this.raw.get(n); if (h) return h; try { const r = await fetch(`music/${n}.mp3`); if (!r.ok) return null; const b = await r.arrayBuffer(); this.raw.set(n, b); return b; } catch { return null; } }
  /** Unpacked music is large, so only what is playing is kept. Phones get it at a lower rate. */
  private async get(n: string) { const h = this.buf.get(n); if (h) return h; const r = await this.file(n); if (!r) return null; try { const b = await (this.low ? new OfflineAudioContext(2, 1, 24000) : this.c).decodeAudioData(r.slice(0)); this.buf.set(n, b); return b; } catch { return null; } }
  private async start(cue: Voice['cue'], names: string[], gains: number[], fade: number) {
    if (this.busy) return; this.busy = true; const id = ++this.started, b = await Promise.all(names.map((n) => this.get(n))); this.busy = false; if (id !== this.started || !b.every(Boolean)) { this.rest = Math.max(this.rest, this.c.currentTime + 6); return; }
    const at = this.c.currentTime + 0.06, v: Voice = { cue, parts: [], end: at + b[0]!.duration, next: at + HUNT_LOOP, pair: names.length > 1 }; b.forEach((x, i) => v.parts.push(this.part(x!, at, gains[i] * (LEVEL[names[i]] ?? 1), fade))); this.cur = v; this.playing = names[0]; for (const k of [...this.buf.keys()]) if (!names.includes(k) && k !== 'hunt') this.buf.delete(k);
  }
  private part(b: AudioBuffer, at: number, v: number, fade: number) { const src = this.c.createBufferSource(), g = this.c.createGain(); src.buffer = b; g.gain.setValueAtTime(fade ? 0 : v, at); if (fade) g.gain.setTargetAtTime(v, at, fade); src.connect(g).connect(this.out); src.onended = () => g.disconnect(); src.start(at); return { src, g }; }
  /** Fades out. A tiny time is a dead stop, and also cuts off anything still fading from before. */
  stop(tau = 0.6) { this.started++; const v = this.cur, t = this.c.currentTime; this.cur = null; this.playing = ''; this.fading = this.fading.filter((f) => f.end > t); for (const f of this.fading) if (t + tau * 7 < f.end) { f.end = t + tau * 7; this.fade(f.p, tau); } for (const p of v?.parts ?? []) { this.fading.push({ p, end: t + tau * 7 }); this.fade(p, tau); } }
  private fade(p: Voice['parts'][0], tau: number) { const t = this.c.currentTime, g = p.g.gain, now = g.value; g.cancelScheduledValues(t); g.setValueAtTime(now, t); g.setTargetAtTime(0, t, tau); try { p.src.stop(t + tau * 7); } catch { /* already over */ } }
  update(m: Mood) {
    if (this.c.state !== 'running') return; const t = this.c.currentTime, was = this.cue, R = Math.random; let cue = cueFor(m); if (cue === 'hunt') this.chased = t; else if (was === 'hunt' && !m.hiding && !m.dead && !m.menu && t - this.chased < 3) cue = 'hunt'; // it often hesitates for a moment in a chase
    if (this.cur && t > this.cur.end && this.cur.cue !== 'hunt') { this.cur = null; this.playing = ''; this.rest = t + ({ menu: 10, day: 30 + R() * 45, dusk: 999, night: 75 + R() * 90 } as Record<string, number>)[was]! || t + 30; }
    if (cue !== was) {
      this.cue = cue;
      if (cue === 'cut') { this.stop(0.05); this.rest = t + 30 + R() * 25; } else if (cue === 'hunt') { this.stop(0.05); this.huntAt = t + (was === 'cut' ? 0.35 : 1.3); void this.get('hunt'); }
      else if (was === 'hunt') { this.stop(0.9); this.rest = t + 35 + R() * 20; } else if (cue === 'none') { this.stop(0.5); this.rest = t + 20; } else if (was === 'menu' || cue === 'menu') { this.stop(1); this.rest = t + (cue === 'menu' ? 2 : 5); }
      else if (cue === 'dusk') { this.stop(2.2); this.rest = Math.max(was === 'day' ? 0 : this.rest, t + 5); } else if (cue === 'night') { this.stop(3); this.rest = t + 45 + R() * 30; void this.file('hunt'); }
      else if (cue === 'day' && was === 'night') this.stop(0.8);
    }
    if (!m.menu && m.phase !== this.phase) { const dawn = this.phase === 'night' && m.phase === 'day' && cue === 'day'; this.phase = m.phase; if (dawn) { this.stop(0.4); this.busy = false; this.rest = t + 45; void this.start('dawn', ['dawn'], [1], 0); return; } } if (m.menu) this.phase = '';
    const v = this.cur; if (v?.pair) { const u = unease(m) * Math.PI / 2; glide(v.parts[0].g.gain, Math.cos(u), t, 1.5); glide(v.parts[1].g.gain, Math.max(0.0001, Math.sin(u)), t, 1.5); }
    if (cue === 'hunt') { const loud = LEVEL.hunt * (0.4 + 0.6 * smooth(44, 12, m.rake)); if (v?.cue === 'hunt') { for (const p of v.parts) glide(p.g.gain, loud, t, 0.4); const b = this.buf.get('hunt'); if (b && t > v.next - 1) { v.parts = [v.parts[v.parts.length - 1], this.part(b, v.next, loud, 0)]; v.next += HUNT_LOOP; } } else if (t > this.huntAt && this.chased === t) void this.start('hunt', ['hunt'], [loud], 0); return; }
    if (v || t < this.rest || cue === 'cut' || cue === 'none') return;
    if (cue === 'day') { const n = this.tune++ % 2 ? 'water' : 'fence', u = unease(m) * Math.PI / 2; void this.start('day', [n, n + '_off'], [Math.cos(u), Math.sin(u)], 0); } else void this.start(cue, [cue === 'menu' ? 'dusk' : cue], [1], 0);
  }
}
