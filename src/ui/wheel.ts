/** The quick wheel: everything you can use straight from the backpack, around one point. Hold the key, lean towards a thing, let go. A short press leaves it open, for a click or a tap. */
import { GEAR, type Gear, type GearId } from '../data/balance';
import { esc } from './text';
export interface Spoke { k: string; name: string; note: string; n: number }
const ORDER = ['heal', 'food', 'light', 'throw'];
/** What goes on it. The gear table says what each thing is used for, so new things turn up here by themselves. */
export function spokes(gear: Gear, cans: number): Spoke[] { const l = (Object.keys(GEAR) as GearId[]).filter((k) => GEAR[k].use && gear[k] > 0).map((k) => ({ k: k as string, name: GEAR[k].name, note: GEAR[k].note, n: gear[k], at: ORDER.indexOf(GEAR[k].use!) })); if (cans > 0) l.push({ k: 'food', name: 'Tin of food', note: 'Takes the edge off', n: cans, at: 1 }); return l.sort((a, b) => a.at - b.at).slice(0, 14).map(({ k, name, note, n }) => ({ k, name, note, n })); }
/** The one a direction points at. Up is the first, then clockwise. */
export const towards = (x: number, y: number, n: number) => n < 1 || Math.hypot(x, y) < 0.32 ? -1 : (Math.round(Math.atan2(x, -y) / (Math.PI * 2) * n) + n) % n;
export class Wheel {
  open = false; list: Spoke[] = []; sel = -1; private x = 0; private y = 0; private el: HTMLElement | null = null; private t = 0;
  constructor(private root: HTMLElement, private pic: (id: string) => string) {}
  show(list: Spoke[]) {
    this.close(); this.open = true; this.list = list; this.sel = -1; this.x = this.y = 0; this.t = performance.now(); const n = list.length, r = Math.max(n > 1 ? 98 : 0, Math.min(150, n * 11.4)), e = this.el = document.createElement('div'); e.className = 'wheel'; e.dataset.a = 'wheelclose';
    e.innerHTML = `<div class="ringed" style="--r:${Math.max(98, r)}"><div class="back"></div>${list.map((s, i) => { const a = i / n * Math.PI * 2; return `<button data-a="wheelpick" data-v="${s.k}" aria-label="${esc(s.name)}, ${s.n}" style="left:${(Math.sin(a) * r).toFixed(1)}px;top:${(-Math.cos(a) * r).toFixed(1)}px">${this.pic(s.k)}<em>${s.n}</em></button>`; }).join('')}<div class="mid"></div></div>`; this.root.append(e); this.name();
  }
  /** How long it has been up, in seconds. */
  get age() { return (performance.now() - this.t) / 1000; }
  /** Leans by this much, from the mouse or a stick. */
  steer(dx: number, dy: number) { if (!this.open || (!dx && !dy)) return; this.x += dx * 5; this.y += dy * 5; const l = Math.hypot(this.x, this.y); if (l > 1) { this.x /= l; this.y /= l; } const s = towards(this.x, this.y, this.list.length); if (s >= 0) this.pick(s); }
  pick(i: number) { if (i === this.sel || !this.list[i]) return; this.sel = i; this.name(); }
  private name() { if (!this.el) return; const s = this.list[this.sel]; this.el.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === this.sel)); this.el.querySelector('.mid')!.innerHTML = s ? `${esc(s.name)}<small>${esc(s.note)}</small>` : this.list.length ? '<small>Pick something to use</small>' : '<small>Nothing to use yet. Make bandages, or search for food.</small>'; }
  close() { this.el?.remove(); this.el = null; this.open = false; }
}
