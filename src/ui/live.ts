/** Everything that moves on the map: you, friends, the box, the ways out, and marks. The compass, both maps and the signs in the world all read this one list, so they can never disagree. */
import type { Client } from '../net/client';
import { DROPBOX, EXITS } from '../sim/layout';
import { GOLD, type Glyph } from './chart';
export interface Live { k: Glyph; id: number; x: number; y: number; z: number; lvl: number; color: string; /** What it says beside it, if anything. */ w: string; /** Whose it is. */ p: number; /** Meters away, and the direction. */ far: number; a: number; hurt: boolean }
export class LiveMarks {
  /** The same few objects are used again every frame. */
  list: Live[] = []; n = 0; private pool: Live[] = [];
  private put(k: Glyph, id: number, x: number, y: number, z: number, lvl: number, color: string, w = '', p = 0, hurt = false) { const m = this.pool[this.n] ??= { k, id, x, y, z, lvl, color, w, p, far: 0, a: 0, hurt }; m.k = k; m.id = id; m.x = x; m.y = y; m.z = z; m.lvl = lvl; m.color = color; m.w = w; m.p = p; m.hurt = hurt; const dx = x - this.x, dz = z - this.z; m.far = Math.hypot(dx, dz); m.a = Math.atan2(dx, -dz); this.list[this.n++] = m; }
  private x = 0; private z = 0;
  update(c: Client, colors: string[]) {
    const f = c.fast; this.n = 0; this.x = c.self.x; this.z = c.self.z; if (!f) { this.list.length = 0; return this.list; } const open = true;
    this.put('box', 0, DROPBOX.x, 1, DROPBOX.z, 0, GOLD); for (let i = 0; i < EXITS.length; i++) this.put(open ? 'out' : 'shut', i, EXITS[i].x, 1, EXITS[i].z, 0, open ? '#4caf5a' : '#c2402f');
    if (f.van) this.put('shop', 0, f.van[0], 1, f.van[1], 0, '#4aa3d8', 'Shop');
    for (const p of f.players) if (p.id !== c.id && (p.st === 'alive' || p.st === 'down')) this.put('pal', p.id, p.x, p.y, p.z, p.lvl, colors[p.color] ?? '#fff', p.name, p.id, p.st === 'down');
    for (const m of c.slow?.marks ?? []) { const q = f.players.find((p) => p.id === m.p); this.put(m.k, m.id, m.x, m.y, m.z, m.lvl, m.k === 'caught' ? '#e8823a' : q ? colors[q.color] ?? '#fff' : '#fff', m.w, m.p); }
    this.list.length = this.n; return this.list;
  }
}
