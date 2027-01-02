/** Dragging things out of the backpack: onto a quick slot, into the scrap box, or off the page to drop them. On a touch screen a short hold picks a thing up, so a swipe still scrolls. */
import { partsText } from './pack';
export class Drag {
  on = false; private from: HTMLElement | null = null; private t = ''; private x = 0; private y = 0; private id = -1; private held = 0; private ghost: HTMLElement | null = null; private quiet = 0;
  /** done: what was dragged, and where to: "slot:0", "scrap" or "drop". */
  constructor(private root: HTMLElement, private done: (t: string, to: string) => void) {
    root.addEventListener('pointerdown', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('.bagp [data-t]'); if (!b || e.button || this.on) return; this.from = b; this.t = b.dataset.t!; this.x = e.clientX; this.y = e.clientY; this.id = e.pointerId; clearTimeout(this.held); if (e.pointerType === 'touch') this.held = window.setTimeout(() => this.start(this.x, this.y), 210); });
    addEventListener('pointermove', (e) => { if (e.pointerId !== this.id || !this.from) return; const far = Math.hypot(e.clientX - this.x, e.clientY - this.y); if (!this.on) { if (e.pointerType === 'touch') { if (far > 9) this.stop(); return; } if (far < 7) return; this.start(e.clientX, e.clientY); } this.move(e.clientX, e.clientY); });
    addEventListener('pointerup', (e) => { if (e.pointerId !== this.id) return; if (this.on) { const to = this.over(e.clientX, e.clientY), t = this.t; this.quiet = performance.now(); this.stop(); if (to) this.done(t, to); } else this.stop(); }); addEventListener('pointercancel', (e) => { if (e.pointerId === this.id) this.stop(); });
    addEventListener('touchmove', (e) => { if (this.on && e.cancelable) e.preventDefault(); }, { passive: false }); addEventListener('contextmenu', (e) => { if (this.on) e.preventDefault(); });
    /* Letting go is not also a click. */ root.addEventListener('click', (e) => { if (performance.now() - this.quiet < 120) { e.stopPropagation(); e.preventDefault(); } }, true);
  }
  private over(x: number, y: number) { const q = document.elementFromPoint(x, y) as HTMLElement | null; if (!q || !q.closest('.inv')) return 'drop'; if (q.closest('[data-scrap]')) return 'scrap'; if (q.closest('.bagp footer')) return 'drop'; const s = q.closest<HTMLElement>('[data-slot]'); return s ? 'slot:' + s.dataset.slot : ''; }
  private start(x: number, y: number) { const pic = this.from?.querySelector('img,.pic'); if (!pic || !this.from!.isConnected) { this.stop(); return; } this.on = true; const g = this.ghost = document.createElement('div'); g.className = 'dragged'; g.append(pic.cloneNode(true)); g.append(document.createElement('b')); this.root.append(g); this.from!.classList.add('lifted'); this.root.querySelector('.bagp')?.classList.add('dragging'); this.move(x, y); }
  private move(x: number, y: number) {
    const g = this.ghost; if (!g) return; g.style.transform = `translate(${x}px,${y}px)`; const to = this.over(x, y), [w, k] = this.t.split(':'), parts = w === 'mat' || k === 'torch' || k === 'fuel' ? '' : partsText(w as 'gear', k, +(this.from?.dataset.n ?? 1)), fixed = k === 'torch' || k === 'fuel';
    g.lastElementChild!.textContent = to === 'drop' ? fixed ? 'This stays with you' : 'Let go to drop' : to === 'scrap' ? parts || 'Nothing useful in it' : to ? 'Put in this slot' : ''; g.classList.toggle('bad', (to === 'drop' && fixed) || (to === 'scrap' && !parts));
    this.root.querySelector('.bagp')?.classList.toggle('off', to === 'drop');
    for (const e of this.root.querySelectorAll<HTMLElement>('.bagp [data-slot],.bagp [data-scrap]')) e.classList.toggle('hover', to === 'scrap' ? 'scrap' in e.dataset : !!to && to === 'slot:' + e.dataset.slot);
  }
  stop() { clearTimeout(this.held); this.ghost?.remove(); this.ghost = null; this.from?.classList.remove('lifted'); this.from = null; this.id = -1; this.on = false; this.root.querySelector('.bagp')?.classList.remove('dragging'); for (const e of this.root.querySelectorAll('.bagp .hover')) e.classList.remove('hover'); }
}
