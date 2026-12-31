/** New versions of the installed apps. They download quietly, and only install from the menu or when the game closes, never in the middle of a night. */
import { VERSION } from '../config';
export interface Update { v: string; state: 'found' | 'loading' | 'ready' | 'failed'; pct: number }
interface Desk { on(cb: (u: Update) => void): void; check(): void; install(): void }
interface Native { version?(): string; wifi?(): boolean; download?(v: string): void; install?(): void }
const W = window as unknown as { RanchApp?: Desk; RanchNative?: Native; ranchUpdate?: (state: string, pct: number) => void };
const LATEST = 'https://api.github.com/repos/FerraroGage/untitled-ranch-game/releases/latest';
/** True when version a is later than version b. Anything that is not a plain version is never later. */
export function newer(a: string, b: string): boolean { const p = (v: string) => /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(v) ? v.split('.').map(Number) : null, x = p(a), y = p(b); if (!x || !y) return false; for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; }
export class Updater {
  now: Update | null = null; private last = -1e9;
  constructor(private changed: () => void) {
    W.RanchApp?.on((u) => { if (newer(u.v, VERSION)) { this.now = u; changed(); } });
    W.ranchUpdate = (state, pct) => { if (!this.now) return; this.now = { ...this.now, state: state as Update['state'], pct }; changed(); };
  }
  /** Asks at most once every half hour. Being offline is fine. */
  async check(now = false) {
    if (!now && performance.now() - this.last < 18e5) return; this.last = performance.now(); if (W.RanchApp) { W.RanchApp.check(); return; } const n = W.RanchNative; if (!n?.download) return;
    try { const j = await (await fetch(LATEST, { headers: { accept: 'application/vnd.github+json' } })).json() as { tag_name?: string }, v = String(j.tag_name ?? '').replace(/^v/, ''); if (!newer(v, VERSION) || this.now?.v === v) return; this.now = { v, state: 'found', pct: 0 }; if (n.wifi?.()) this.go(); this.changed(); } catch { /* offline */ }
  }
  /** The button in the menu: download if needed, then install. */
  go() { const u = this.now; if (!u) return; if (u.state === 'ready') { if (W.RanchApp) W.RanchApp.install(); else W.RanchNative?.install?.(); } else if (u.state !== 'loading' && !W.RanchApp) { this.now = { ...u, state: 'loading', pct: 0 }; W.RanchNative?.download?.(u.v); this.changed(); } }
  /** Two short lines for the menu, or nothing. */
  get text(): [string, string] | null { const u = this.now; if (!u) return null; const desk = !!W.RanchApp; if (u.state === 'ready') return [`Update to ${u.v}`, desk ? 'Ready. Restarts the game, and your progress stays' : 'Ready. Closes the game to finish, and your progress stays']; if (u.state === 'loading') return [`Getting version ${u.v}`, `${Math.round(u.pct)}%. You can keep playing`]; if (u.state === 'failed') return desk ? null : ['The update did not finish', 'Tap to try again']; return [`Version ${u.v} is out`, desk ? 'Downloading soon' : 'Tap to download about 45 MB']; }
}
