import { beforeEach, describe, expect, it, vi } from 'vitest';
import { choose, loadSave, newSave } from '../src/save/save';
const old = { version: 1, money: 450, runs: 3 };
describe('progress through updates', () => {
  it('keeps the newest copy', () => { expect(choose([{ ...newSave(), cash: 5, at: 1 }, { ...newSave(), cash: 9, at: 2 }])!.cash).toBe(9); });
  it('never prefers a blank start over real progress', () => { expect(choose([{ ...newSave(), cash: 700, at: 1 }, { ...newSave(), at: 99, blank: true }])!.cash).toBe(700); });
  it('falls back to the snapshot when both copies are damaged', () => { expect(loadSave(choose([null, 'x'], old)).cash).toBe(450); expect(loadSave(choose([{ ...newSave(), blank: true, at: 9 }], old)).cash).toBe(450); });
  it('uses saves written before copies existed', () => { expect(loadSave(choose([old, null])).runs).toBe(3); });
  it('starts fresh only when there is nothing at all', () => { expect(choose([undefined, null])).toBeNull(); });
});
describe('finding updates', () => {
  beforeEach(() => { vi.stubGlobal('window', {}); vi.stubGlobal('performance', { now: () => 0 }); });
  it('compares versions as numbers', async () => { const { newer } = await import('../src/net/update'); expect(newer('1.10.0', '1.9.9')).toBe(true); expect(newer('1.4.0', '1.4.0')).toBe(false); expect(newer('1.3.9', '1.4.0')).toBe(false); expect(newer('9.9.9-beta', '1.0.0')).toBe(false); expect(newer("1.0.0');x", '0.0.1')).toBe(false); });
  it('downloads on Wi-Fi only, and installs only when asked', async () => {
    const calls: string[] = [], native = { wifi: () => false, download: (v: string) => calls.push('get ' + v), install: () => calls.push('install') }; vi.stubGlobal('window', { RanchNative: native }); vi.resetModules(); const { Updater } = await import('../src/net/update'); vi.stubGlobal('fetch', async () => ({ json: async () => ({ tag_name: 'v99.0.0' }) }));
    const u = new Updater(() => {}); await u.check(); expect(u.now?.state).toBe('found'); expect(calls).toEqual([]); u.go(); expect(calls).toEqual(['get 99.0.0']); (window as any).ranchUpdate('ready', 100); expect(calls.length).toBe(1); u.go(); expect(calls[1]).toBe('install');
  });
  it('is quiet when offline', async () => { vi.stubGlobal('window', { RanchNative: { download() {} } }); vi.resetModules(); const { Updater } = await import('../src/net/update'); vi.stubGlobal('fetch', async () => { throw new Error('offline'); }); const u = new Updater(() => {}); await u.check(); expect(u.text).toBeNull(); });
});
