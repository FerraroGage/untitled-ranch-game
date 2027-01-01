/** Lines in the water, and drinking from the lake. */
import { DRINK, FISHING, GEAR, NOISE } from '../data/balance';
import { POND, shoreEdge, waterDepth } from './layout';
import { Rng, hash } from '../core/rng';
import type { Player, Sim } from './run';
/** One line: where the float is, where its owner stood, and how long until something happens. b: a fish has it right now. */
export interface Line { id: number; x: number; z: number; b: 0 | 1 }
interface Cast extends Line { px: number; pz: number; t: number }
export class Fishing {
  lines: Cast[] = []; private r: Rng; constructor(seed: number) { this.r = new Rng(hash('fish', seed)); }
  private wait(s: Sim) { const [a, b] = FISHING.wait; return (a + this.r.next() * (b - a)) * (s.phase === 'night' ? FISHING.night : 1); }
  cast(s: Sim, p: Player, x: number, z: number) {
    const d = Math.hypot(x - p.x, z - p.z); if (p.lvl || p.gear.rod <= 0 || p.hide >= 0 || p.carry || d < FISHING.near - 0.6 || d > FISHING.far + 1 || shoreEdge(x, z) > 0 || waterDepth(x, z) < 0.25) return;
    if (p.gear.fish >= GEAR.fish.max) { s.say(p.id, 'You cannot carry more fish'); return; } this.drop(s, p.id); this.lines.push({ id: p.id, x, z, b: 0, px: p.x, pz: p.z, t: this.wait(s) }); s.sound('step_water', x, POND.y, z, 0.5, 0); s.rev++;
  }
  reel(s: Sim, p: Player) {
    const l = this.lines.find((q) => q.id === p.id); if (!l) return; this.drop(s, p.id); if (!l.b) { s.sound('cloth', p.x, p.y + 1, p.z, 0.4, 0); return; }
    p.gear.fish = Math.min(GEAR.fish.max, p.gear.fish + 1); s.sound('step_water', l.x, POND.y, l.z, 0.9, 0); s.noise(p.x, p.z, 0, NOISE.search, p.id);
  }
  drop(s: Sim, id: number) { const n = this.lines.length; this.lines = this.lines.filter((q) => q.id !== id); if (this.lines.length !== n) s.rev++; }
  update(s: Sim, dt: number) {
    for (const l of [...this.lines]) { const p = s.players.get(l.id); if (!p || p.state !== 'alive' || p.gone || p.lvl || p.hide >= 0 || p.carry || p.gear.rod <= 0 || Math.hypot(p.x - l.px, p.z - l.pz) > FISHING.walk) { this.drop(s, l.id); continue; }
      if ((l.t -= dt) > 0) continue; l.b = l.b ? 0 : 1; l.t = l.b ? FISHING.bite : this.wait(s); s.rev++; if (l.b) s.sound('step_water', l.x, POND.y, l.z, 0.35, 0); }
  }
}
/** Gives breath back and cools you down. */
export function drink(s: Sim, p: Player) {
  if (p.lvl || p.state !== 'alive' || p.hide >= 0) return; let near = false; for (let i = 0; i < 12 && !near; i++) { const a = i / 12 * 6.2832; near = waterDepth(p.x + Math.cos(a) * 1.7, p.z + Math.sin(a) * 1.7) > 0.03; } if (!near && waterDepth(p.x, p.z) <= 0) return;
  p.stam = Math.min(1, p.stam + DRINK.stam); p.tired = false; p.hot = Math.max(0, p.hot - DRINK.cool); p.warm = Math.max(0, p.warm - DRINK.chill); s.sound('step_water', p.x, p.y + 0.3, p.z, 0.4, 0);
}
