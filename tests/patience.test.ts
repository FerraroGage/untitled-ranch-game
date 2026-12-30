import { expect, it } from 'vitest';
import { patience } from '../src/net/peer';
const wait = (n: number) => new Promise((r) => setTimeout(r, n));
const busy = (n: number) => { const e = performance.now() + n; while (performance.now() < e); };
it('gives up after the time has passed', async () => { let gone = false; patience(0.5, () => { gone = true; }); await wait(300); expect(gone).toBe(false); await wait(900); expect(gone).toBe(true); });
it('lets an answer in first when the device froze past the limit', async () => { let gone = false; const stop = patience(0.5, () => { gone = true; }); setTimeout(stop, 300); busy(1500); await wait(1200); expect(gone).toBe(false); });
