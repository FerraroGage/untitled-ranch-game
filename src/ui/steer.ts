/** Lets the arrow keys and a gamepad walk through any page: it goes to the nearest button in the direction pressed. */
export interface Spot { x: number; y: number; w: number; h: number }
/** The best next one from here, or -1. Straight ahead counts for more than near, and what overlaps sideways counts as straight ahead. */
export function nearest(from: Spot, all: Spot[], dx: number, dy: number): number {
  let best = -1, score = 1e9; all.forEach((q, i) => { const gap = (a: number, aw: number, b: number, bw: number) => Math.max(0, Math.max(a, b) - Math.min(a + aw, b + bw)), cx = q.x + q.w / 2 - from.x - from.w / 2, cy = q.y + q.h / 2 - from.y - from.h / 2, along = dx ? cx * dx : cy * dy, ahead = dx ? (dx > 0 ? q.x - from.x - from.w : from.x - q.x - q.w) : dy > 0 ? q.y - from.y - from.h : from.y - q.y - q.h; if (along < 3 || ahead < -Math.min(dx ? q.w : q.h, dx ? from.w : from.h) * 0.6) return; const off = dx ? gap(q.y, q.h, from.y, from.h) : gap(q.x, q.w, from.x, from.w), v = Math.max(0, ahead) + off * 2.4 + Math.abs(dx ? cy : cx) * 0.12; if (v < score) { score = v; best = i; } }); return best;
}
const PICK = 'button:not(:disabled):not([hidden]),input:not(:disabled),select:not(:disabled),a[href]', FIRST = ['.prime:not(:disabled)', '.nav.main', '.stamp:not(.ink):not(:disabled)', 'button:not(.x):not(:disabled)', PICK];
export class Steer {
  /** Whether a highlight shows at all. The mouse puts it away. */ on = false; private last: { a: string; v: string; at: Spot } | null = null; private held = 0; private dir = '';
  constructor(private root: HTMLElement) { addEventListener('pointerdown', () => this.off(), true); }
  off() { if (!this.on) return; this.on = false; document.body.classList.remove('steer'); }
  /** The page in front. */
  private get page(): HTMLElement | null { return this.root.querySelector<HTMLElement>('.dark:not(.gone)') ?? this.root.querySelector<HTMLElement>('.over') ?? this.root.querySelector<HTMLElement>('.dead-ui:not([hidden])') ?? this.root.querySelector<HTMLElement>('.board'); }
  private spots(p: HTMLElement) { return [...p.querySelectorAll<HTMLElement>(PICK)].map((e) => { const r = e.getBoundingClientRect(); return { e, at: { x: r.left, y: r.top, w: r.width, h: r.height } }; }).filter((q) => q.at.w > 0 && q.at.h > 0); }
  private to(e: HTMLElement) { this.on = true; document.body.classList.add('steer'); e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = e.getBoundingClientRect(); this.last = { a: e.dataset.a ?? '', v: e.dataset.v ?? '', at: { x: r.left, y: r.top, w: r.width, h: r.height } }; }
  /** Pages draw themselves again after every press. This finds the same button in the new one, or whatever is closest to where it was. */
  tick() { if (!this.on) return; const p = this.page, now = document.activeElement as HTMLElement | null; if (!p || (now && now !== p && p.contains(now) && now.matches(PICK))) return; const l = this.last; if (l) { const same = l.a ? p.querySelector<HTMLElement>(`[data-a="${l.a}"][data-v="${l.v}"]:not(:disabled)`) ?? (l.v ? null : p.querySelector<HTMLElement>(`[data-a="${l.a}"]:not(:disabled)`)) : null; if (same) { this.to(same); return; } } this.start(p); }
  start(p = this.page) { if (!p) return; for (const s of FIRST) { const e = [...p.querySelectorAll<HTMLElement>(s)].find((q) => q.offsetParent !== null); if (e) { this.to(e); return; } } }
  /** Returns false when there is nothing to walk through. */
  move(dx: number, dy: number): boolean {
    const p = this.page; if (!p) return false; const now = document.activeElement as HTMLElement | null; if (!this.on || !now || !p.contains(now) || !now.matches(PICK)) { this.start(p); return true; }
    if (dx && now instanceof HTMLInputElement && now.type === 'range') { if (dx > 0) now.stepUp(Math.max(1, Math.round((+now.max - +now.min) / (+now.step || 1) / 20))); else now.stepDown(Math.max(1, Math.round((+now.max - +now.min) / (+now.step || 1) / 20))); now.dispatchEvent(new Event('input', { bubbles: true })); return true; }
    if (dx && now instanceof HTMLSelectElement) { const i = Math.max(0, Math.min(now.options.length - 1, now.selectedIndex + dx)); if (i !== now.selectedIndex) { now.selectedIndex = i; now.dispatchEvent(new Event('input', { bubbles: true })); now.dispatchEvent(new Event('change', { bubbles: true })); } return true; }
    const r = now.getBoundingClientRect(), l = this.spots(p).filter((q) => q.e !== now), i = nearest({ x: r.left, y: r.top, w: r.width, h: r.height }, l.map((q) => q.at), dx, dy); if (i >= 0) this.to(l[i].e); return true;
  }
  press() { const p = this.page, now = document.activeElement as HTMLElement | null; if (!p) return; if (!this.on || !now || !p.contains(now) || !now.matches(PICK)) { this.start(p); return; } now.click(); }
  /** A stick held to one side keeps going, a step at a time. */
  lean(x: number, y: number, dt: number) { const d = Math.abs(x) > Math.abs(y) ? (Math.abs(x) > 0.55 ? (x > 0 ? 'r' : 'l') : '') : Math.abs(y) > 0.55 ? (y > 0 ? 'd' : 'u') : ''; if (d !== this.dir) { this.dir = d; this.held = d ? 0.38 : 0; if (!d) return; } else if (!d || (this.held -= dt) > 0) return; else this.held = 0.13; this.move(d === 'r' ? 1 : d === 'l' ? -1 : 0, d === 'd' ? 1 : d === 'u' ? -1 : 0); }
}
