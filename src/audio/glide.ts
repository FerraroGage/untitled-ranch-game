/** Slides a value toward a new one, but only when it really changed. Each new instruction makes the sound thread work harder, and too many of them make sound break up on phones. */
const told = new WeakMap<AudioParam, number>();
export function glide(p: AudioParam, v: number, t: number, tau: number) { const was = told.get(p); if (was !== undefined && (was === v || (v !== 0 && Math.abs(v - was) < 0.03 * Math.max(Math.abs(v), Math.abs(was))))) return; told.set(p, v); p.setTargetAtTime(v, t, tau); }
