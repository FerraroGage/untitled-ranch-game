/** Finds other devices by code through PeerJS, then talks to them directly over WebRTC. */
import { Peer, type DataConnection } from 'peerjs';
import { PEER_PREFIX } from '../config';
import { makeCode } from './protocol';
import type { Host, Link } from './host';
import type { Client, Uplink } from './client';

const OPTIONS = { debug: 0, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] } };
export const BLOCKED = 'This network is blocking the connection. School and guest Wi-Fi often do. Try a phone hotspot or home Wi-Fi.';
const NO_SERVER = 'Could not reach the meeting server. Check your internet connection.';
/** Gives up after this many seconds, counted in short steps. On a device too slow to keep up, each step takes longer, so an answer that has already arrived still gets its turn. */
export function patience(seconds: number, giveUp: () => void) { let left = Math.ceil(seconds * 4), t: ReturnType<typeof setTimeout>; const step = () => { if (--left < 0) giveUp(); else t = setTimeout(step, 250); }; t = setTimeout(step, 250); return () => clearTimeout(t); }
const reached = (peer: Peer) => new Promise<'open' | 'taken' | 'fail'>((done) => { const stop = patience(15, () => done('fail')); peer.once('open', () => { stop(); done('open'); }); peer.once('error', (e) => { stop(); done(e.type === 'unavailable-id' ? 'taken' : 'fail'); }); });
/** Two channels: one that must arrive in order, one where only the newest matters. */
export async function openRoom(getHost: () => Host, onState: (s: string) => void, wanted?: string): Promise<{ code: string; close(): void }> {
  let fails = 0; for (let tries = 0; tries < 6; tries++) {
    const code = wanted && tries === 0 ? wanted : makeCode(); const peer = new Peer(PEER_PREFIX + code, OPTIONS);
    const ok = await reached(peer);
    if (ok === 'taken') { peer.destroy(); continue; } if (ok === 'fail') { peer.destroy(); if (++fails > 2) throw new Error(NO_SERVER); if (wanted) tries = -1; await new Promise((r) => setTimeout(r, 900 * fails)); continue; }
    const pair = new Map<string, { main: DataConnection; quick?: DataConnection; end?: ReturnType<Host['connect']> }>();
    peer.on('connection', (c) => {
      const key = String((c.metadata as { k?: unknown } | undefined)?.k ?? '').slice(0, 40); if (!key) { c.close(); return; }
      if (c.label === 'quick') { c.on('open', () => { const p = pair.get(key); if (p) p.quick = c; }); c.on('data', (d) => pair.get(key)?.end?.receive(d)); return; }
      c.on('open', () => { const p: { main: DataConnection; quick?: DataConnection; end?: ReturnType<Host['connect']> } = { main: c }; pair.set(key, p); const link: Link = { send: (m, fast) => { const q = fast && p.quick?.open ? p.quick : c; if (q.open) { if (fast && (q.dataChannel?.bufferedAmount ?? 0) > 60000) return; q.send(m); } }, close: () => setTimeout(() => c.close(), 300) }; p.end = getHost().connect(link); });
      c.on('data', (d) => pair.get(key)?.end?.receive(d)); const gone = () => { const p = pair.get(key); if (p?.main === c) { p.end?.dropped(); pair.delete(key); } }; c.on('close', gone); c.on('error', gone); c.on('iceStateChanged', (s) => { if (s === 'failed' || s === 'closed') gone(); });
    });
    peer.on('disconnected', () => { onState('reconnecting'); if (!peer.destroyed) setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 1500); }); peer.on('open', () => onState('open'));
    return { code, close: () => peer.destroy() };
  }
  throw new Error('Could not find a free code. Try again.');
}
/** Joins a room. Resolves once messages can flow. */
export async function joinRoom(code: string, client: () => Client, onLost: () => void): Promise<Uplink> {
  const key = Math.random().toString(36).slice(2) + Date.now().toString(36); let peer!: Peer;
  // Phones drop a connection now and then, so one failure is not the end.
  for (let go = 0; ; go++) { peer = new Peer(OPTIONS); if (await reached(peer) === 'open') break; peer.destroy(); if (go >= 2) throw new Error(NO_SERVER); await new Promise((r) => setTimeout(r, 900 * (go + 1))); }
  const main = peer.connect(PEER_PREFIX + code, { reliable: true, label: 'main', metadata: { k: key } });
  await new Promise<void>((ok, no) => { const stop = patience(20, () => no(new Error(BLOCKED))); main.once('open', () => { stop(); ok(); }); peer.on('error', (e) => { stop(); no(new Error(e.type === 'peer-unavailable' ? `Nobody is using the code ${code}. Check the letters.` : BLOCKED)); }); }).catch((e) => { peer.destroy(); throw e; });
  const quick = peer.connect(PEER_PREFIX + code, { reliable: false, label: 'quick', metadata: { k: key } }); main.on('data', (d) => client().receive(d)); quick.on('data', (d) => client().receive(d));
  let lost = false; const gone = () => { if (!lost) { lost = true; peer.destroy(); onLost(); } }; main.on('close', gone); main.on('error', gone); main.on('iceStateChanged', (s) => { if (s === 'failed' || s === 'closed') gone(); });
  return { send: (m, fast) => { const q = fast && quick.open ? quick : main; if (q.open) q.send(m); }, close: () => { lost = true; setTimeout(() => peer.destroy(), 250); } };
}
