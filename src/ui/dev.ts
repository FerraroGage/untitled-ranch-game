/** The developer screen: F3, or Settings. Everything it can show is off until somebody asks for it, and costs nothing while it is off. */
import { esc } from './text';
export type Tool = 'info' | 'stages' | 'squares' | 'fly' | 'wire';
export const TOOLS: { k: Tool; name: string; key: string; code: string; note: string }[] = [
  { k: 'info', name: 'Information screen', key: 'F3', code: '', note: 'Frame rate, where you are, and what is being drawn.' },
  { k: 'stages', name: 'Color trees by detail', key: 'F3 + L', code: 'KeyL', note: 'Green is the full tree, purple the flat picture far away.' },
  { k: 'squares', name: 'Show squares of forest', key: 'F3 + G', code: 'KeyG', note: 'Green is drawn, red is hidden behind a hill, gray is out of view.' },
  { k: 'fly', name: 'Free camera', key: 'F3 + V', code: 'KeyV', note: 'Fly around while the game keeps drawing only what you would see from where you stand. You stay in place, and nothing waits for you.' },
  { k: 'wire', name: 'Wireframe', key: 'F3 + B', code: 'KeyB', note: 'Shows the triangles everything is made of.' },
];
const h = (html: string) => { const d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild as HTMLElement; };
/** Lines of the screen. A line that starts with a color gets a small square in it. */
export interface Lines { left: string[]; right: (string | [string, string])[] }
export class Dev {
  on: Record<Tool, boolean> = { info: false, stages: false, squares: false, fly: false, wire: false }; private el: HTMLElement; private times = new Float32Array(240); private at = 0; private n = 0; private held = false; private used = false; private t = 0; private ctx: CanvasRenderingContext2D | null;
  constructor(root: HTMLElement, private change: (k: Tool, on: boolean) => void, busy: () => boolean) {
    this.el = h('<div class="dev" aria-hidden="true" hidden><div class="l"></div><div class="r"></div><div class="g"><canvas width="240" height="48"></canvas><span></span></div></div>'); root.append(this.el); this.ctx = this.el.querySelector('canvas')!.getContext('2d');
    // Caught before the game sees them, so F3 and a letter never also uses an item.
    addEventListener('keydown', (e) => { if (busy()) return; if (e.code === 'F3') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) { this.held = true; this.used = false; } return; } if (!this.held) return; const t = TOOLS.find((q) => q.code && q.code === e.code); if (!t) return; e.preventDefault(); e.stopImmediatePropagation(); this.used = true; if (!e.repeat) this.set(t.k); }, true);
    addEventListener('keyup', (e) => { if (e.code !== 'F3' || !this.held) return; e.preventDefault(); e.stopImmediatePropagation(); this.held = false; if (!this.used) this.set('info'); }, true); addEventListener('blur', () => { this.held = false; });
  }
  set(k: Tool, on = !this.on[k]) { if (this.on[k] === on) return; this.on[k] = on; if (k === 'info') this.t = 0; this.change(k, on); }
  /** Once a frame. The text only changes four times a second, so it can be read. */
  frame(gap: number, covered: boolean, lines: () => Lines) {
    this.el.hidden = !this.on.info || covered;
    this.times[this.at] = gap; this.at = (this.at + 1) % 240; this.n = Math.min(240, this.n + 1); if (this.el.hidden || (this.t -= gap) > 0) return; this.t = 250; const q = lines(), [l, r] = [this.el.children[0], this.el.children[1]];
    l.innerHTML = q.left.map((s) => `<p>${esc(s)}</p>`).join(''); r.innerHTML = q.right.map((s) => typeof s === 'string' ? `<p>${esc(s)}</p>` : `<p><i style="background:${s[0]}"></i>${esc(s[1])}</p>`).join(''); this.draw();
  }
  /** Average, and how slow the slowest one in a hundred frames are, as frames a second. */
  rate() { const l = Array.from(this.times.subarray(0, this.n)).sort((a, b) => b - a); if (!l.length) return { avg: 0, low: 0 }; const k = Math.ceil(l.length / 100); return { avg: 1000 * l.length / l.reduce((a, b) => a + b, 0), low: 1000 * k / l.slice(0, k).reduce((a, b) => a + b, 0) }; }
  private draw() { const c = this.ctx; if (!c) return; c.clearRect(0, 0, 240, 48); let most = 0; for (let i = 0; i < this.n; i++) { const v = this.times[(this.at - this.n + i + 480) % 240], y = Math.min(48, v * 1.44); most = Math.max(most, v); c.fillStyle = v < 17.5 ? '#4ade5a' : v < 34 ? '#f5e04a' : '#ff4a3d'; c.fillRect(i, 48 - y, 1, y); } c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(0, 48 - 24, 240, 1); this.el.querySelector('span')!.textContent = `Last 240 frames, slowest ${most.toFixed(0)} ms. The line is 60 fps.`; }
}
