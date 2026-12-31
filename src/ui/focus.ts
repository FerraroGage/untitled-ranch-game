/** Moves through any page with arrow keys, a d-pad or a stick: always to the nearest thing in that direction. */
const WHAT = 'button:not(:disabled),input:not(:disabled),select:not(:disabled),a[href]';
interface R { left: number; right: number; top: number; bottom: number }
/** Which of these boxes to go to from here. dx, dy: one of them is 1 or -1. Things in the same row or column win over things that are only close. */
export function nearest(from: R, list: readonly R[], dx: number, dy: number): number {
  let best = -1, score = 1e9; const fx = (from.left + from.right) / 2, fy = (from.top + from.bottom) / 2; list.forEach((r, i) => { const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2, go = dx ? (cx - fx) * dx : (cy - fy) * dy, gap = dx ? (dx > 0 ? r.left - from.right : from.left - r.right) : dy > 0 ? r.top - from.bottom : from.top - r.bottom; if (go < 3 || gap < -Math.min(12, go)) return; const aside = dx ? Math.max(0, r.top - from.bottom, from.top - r.bottom) + Math.abs(cy - fy) * 0.12 : Math.max(0, r.left - from.right, from.left - r.right) + Math.abs(cx - fx) * 0.12, q = Math.max(0, gap) + aside * 2.4; if (q < score) { score = q; best = i; } }); return best;
}
const page = () => document.querySelector<HTMLElement>('.dark:not(.gone)') ?? document.querySelector<HTMLElement>('.over') ?? document.querySelector<HTMLElement>('.board');
const things = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(WHAT)].filter((e) => e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.chart'));
const key = (e: Element) => { const d = (e as HTMLElement).dataset; return d.a || d.set ? `${d.a ?? ''}|${d.v ?? ''}|${d.set ?? ''}` : ''; };
let last = '', wait = -1;
const take = (e: HTMLElement | undefined) => { if (!e) return; e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); last = key(e); };
/** What is chosen now. Pages are often drawn anew, and then the same button is found again. */
function now(root: HTMLElement): HTMLElement | null { const a = document.activeElement as HTMLElement | null; if (a && a !== root && root.contains(a) && a.matches(WHAT)) return a; const again = last ? things(root).find((e) => key(e) === last) : undefined; if (again) { again.focus({ preventScroll: true }); return again; } return null; }
export function move(dx: number, dy: number): boolean {
  const root = page(); if (!root) return false; const e = now(root), l = things(root); if (!l.length) return false; if (!e) { take(l.find((q) => q.classList.contains('main')) ?? l.find((q) => !q.matches('.x,.back')) ?? l[0]); return true; }
  // Sliders and lists change from side to side.
  if (dx && e instanceof HTMLInputElement && e.type === 'range') { if (dx > 0) e.stepUp(Math.max(1, Math.round((+e.max - +e.min) / +e.step / 20))); else e.stepDown(Math.max(1, Math.round((+e.max - +e.min) / +e.step / 20))); e.dispatchEvent(new Event('input', { bubbles: true })); return true; }
  if (dx && e instanceof HTMLSelectElement) { const n = Math.max(0, Math.min(e.options.length - 1, e.selectedIndex + dx)); if (n !== e.selectedIndex) { e.selectedIndex = n; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } return true; }
  const o = l.filter((q) => q !== e), i = nearest(e.getBoundingClientRect(), o.map((q) => q.getBoundingClientRect()), dx, dy); if (i >= 0) take(o[i]); return true;
}
/** Presses what is chosen. False if nothing is. */
export function press(): boolean { const root = page(), e = root && now(root); if (!e) return false; last = key(e); e.click(); return true; }
/** One page back, if there is a way back on it. */
export function back(): boolean { const b = page()?.querySelector<HTMLElement>('.back'); if (!b || b.offsetParent === null) return false; b.click(); return true; }
/** The left stick, one step at a time while it is held. */
export function stick(x: number, y: number, dt: number) { if (Math.max(Math.abs(x), Math.abs(y)) < 0.5) { wait = -1; return; } const first = wait === -1; if (!first && (wait = Math.max(-0.5, wait - dt)) > 0) return; wait = first ? 0.38 : 0.13; if (Math.abs(x) > Math.abs(y)) move(Math.sign(x), 0); else move(0, Math.sign(y)); }
/** Arrow keys do the same as a d-pad, except where they already mean something. */
export function arrows() { addEventListener('keydown', (e) => { const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code]; if (!d || !page()) return; const t = e.target as HTMLElement; if (t.closest?.('.chart') || (t instanceof HTMLInputElement && (t.type === 'text' || (t.type === 'range' && d[0]))) || (t instanceof HTMLSelectElement)) return; if (move(d[0], d[1])) e.preventDefault(); }); }
