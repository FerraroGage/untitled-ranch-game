/** The quick wheel: everything you can use straight from the backpack, around one point. Hold the key, lean towards a thing, let go. A short press leaves it open, for a click or a tap. */
import { GEAR, type Gear, type GearId } from '../data/balance';
import { esc } from './text';
export interface Spoke { k: string; name: string; note: string; n: number }
const ORDER = ['heal', 'eat', 'light', 'throw', 'boost', 'hunt'];
/** What goes on it. The gear table says what each thing is used for, so new things turn up here by themselves. */
export function spokes(gear: Gear): Spoke[] { return (Object.keys(GEAR) as GearId[]).filter((k) => gear[k] > 0 && ORDER.includes(GEAR[k].kind) && !['meat', 'seeds', 'knife', 'rod', 'fish'].includes(k)).map((k) => ({ k: k as string, name: GEAR[k].name, note: GEAR[k].note, n: gear[k], at: ORDER.indexOf(GEAR[k].kind) })).sort((a, b) => a.at - b.at).slice(0, 14).map(({ k, name, note, n }) => ({ k, name, note, n })); }
/** The one a direction points at. Up is the first, then clockwise. */
export const towards = (x: number, y: number, n: number) => n < 1 || Math.hypot(x, y) < 0.32 ? -1 : (Math.round(Math.atan2(x, -y) / (Math.PI * 2) * n) + n) % n;
/** What you can tell the others about a place. */
export const PINGWHEEL: Spoke[] = [['go', 'Go here', 'Meet at this spot'], ['danger', 'Danger', 'Stay away from this spot'], ['clear', 'Take away', 'Removes all your marks'], ['help', 'Need help', 'Shows where you are'], ['loot', 'Loot here', 'Something worth taking']].map(([k, name, note]) => ({ k: 'ping:' + k, name, note, n: 0 }));
export class Wheel {
  open = false; list: Spoke[] = []; sel = -1; private x = 0; private y = 0; private el: HTMLElement | null = null; private t = 0; private title = '';
  constructor(private root: HTMLElement, private pic: (id: string) => string) {}
  show(list: Spoke[], /** What the middle says until something is picked. */ title = '') {
    this.close(); this.open = true; this.title = title; this.list = list; this.sel = -1; this.x = this.y = 0; this.t = performance.now(); const n = list.length, r = Math.max(n > 1 ? title ? 138 : 98 : 0, Math.min(150, n * 11.4)), e = this.el = document.createElement('div'); e.className = title ? 'wheel pieces' : 'wheel'; e.dataset.a = 'wheelclose';
    e.innerHTML = `<div class="ringed" style="--r:${Math.max(98, r)}"><div class="back"></div>${list.map((s, i) => { const a = i / n * Math.PI * 2; return `<button data-a="wheelpick" data-v="${s.k}" aria-label="${esc(s.name)}${s.n ? `, ${s.n}` : ''}" style="left:${(Math.sin(a) * r).toFixed(1)}px;top:${(-Math.cos(a) * r).toFixed(1)}px">${this.pic(s.k)}${s.n ? `<em>${s.n}</em>` : `<i>${esc(s.name)}</i>`}</button>`; }).join('')}<div class="mid"></div></div>`; this.root.append(e); this.name();
  }
  /** How long it has been up, in seconds. */
  get age() { return (performance.now() - this.t) / 1000; }
  /** Leans by this much, from the mouse or a stick. */
  steer(dx: number, dy: number) { if (!this.open || (!dx && !dy)) return; this.x += dx * 5; this.y += dy * 5; const l = Math.hypot(this.x, this.y); if (l > 1) { this.x /= l; this.y /= l; } const s = towards(this.x, this.y, this.list.length); if (s >= 0) this.pick(s); }
  pick(i: number) { if (i === this.sel || !this.list[i]) return; this.sel = i; this.name(); }
  private name() { if (!this.el) return; const s = this.list[this.sel]; this.el.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === this.sel)); this.el.querySelector('.mid')!.innerHTML = s ? `${this.title ? `<small>${this.title}</small>` : ''}${esc(s.name)}<small>${esc(s.note)}</small>` : this.list.length ? `<small>${this.title ? this.title : this.list === PINGWHEEL ? 'What is there?' : 'Pick something to use'}</small>` : '<small>Nothing to use yet. Make bandages, or search for food.</small>'; }
  close() { this.el?.remove(); this.el = null; this.open = false; }
}
