/** Finds other devices by code through PeerJS, then talks to them directly over WebRTC. */
import { Peer, type DataConnection } from 'peerjs';
import { MOST_PLAYERS, PEER_PREFIX, PROTOCOL, SITE_URL } from '../config';
import { cleanCode, cleanName, makeCode } from './protocol';
import type { Host, Link } from './host';
import type { Client, Uplink } from './client';

const OPTIONS = { debug: 0, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] as RTCIceServer[] } };
interface Ice { urls: string; username?: string; credential?: string }
const usable = (j: unknown): Ice[] => { const l = (j as { iceServers?: unknown })?.iceServers; return (Array.isArray(l) ? l.slice(0, 6) : []).filter((s) => typeof s?.urls === 'string' && /^(turns?|stun):[\w.:?=-]+$/.test(s.urls)).map((s) => ({ urls: s.urls, ...(typeof s.username === 'string' ? { username: s.username, credential: String(s.credential) } : {}) })); };
const list = async (url: string, wait: number) => usable(await (await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(wait) })).json());
let asked: Promise<void> | null = null;
/** Relays, for networks that will not let two devices talk directly. The website's list comes first, so one can be added without a new version of the game. If the website is slow or out of reach, the list that came with the game steps in. Asked for as soon as the game opens, so nobody waits for it later. */
export function relays(): Promise<void> {
  return asked ??= (async () => {
    const site = list(SITE_URL + 'relay.json', 12000).catch(() => null), own = list('./relay.json', 12000).catch(() => null), late = new Promise<null>((r) => setTimeout(() => r(null), 5000));
    const got = await Promise.race([site, late]) ?? await own ?? await site; if (!got) { asked = null; return; } const ice = OPTIONS.config.iceServers; ice.push(...got.filter((s) => !ice.some((q) => q.urls === s.urls)));
  })();
}
/** Whether two devices ended up talking through a relay. Asked a few times, because the route is settled a moment after the line opens, and can change. */
function route(c: DataConnection, on: () => void) {
  let n = 0; const look = async () => { const pc = c.peerConnection; if (!pc || !c.open || n++ > 5) return; try { const all = await pc.getStats(); let pair: { localCandidateId?: string; remoteCandidateId?: string } | undefined; all.forEach((s) => { if (s.type === 'transport' && s.selectedCandidatePairId) pair = all.get(s.selectedCandidatePairId); }); if (!pair) all.forEach((s) => { if (s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded') pair = s; }); if (pair && [pair.localCandidateId, pair.remoteCandidateId].some((id) => id && all.get(id)?.candidateType === 'relay')) { on(); return; } } catch { /* some browsers will not say */ } setTimeout(look, 4000); }; setTimeout(look, 1200);
}
/** Browsers hide a device's address on the Wi-Fi behind a made-up name that only some devices can look up, and Android cannot. Two people in the same room then never find each other. The Android app knows its own address, so it puts the real one in. */
export const plain = (line: string, ip: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(ip) ? line.replace(/[0-9a-f-]{8,}\.local/gi, ip) : line;
{ const n = (globalThis as unknown as { RanchNative?: { address?(): string } }).RanchNative, C = globalThis.RTCIceCandidate; if (n?.address && C) { const usual = C.prototype.toJSON; C.prototype.toJSON = function () { const j = usual.call(this); return { ...j, candidate: plain(j.candidate ?? '', n.address!()) }; }; } }
export const BLOCKED = 'These two devices could not reach each other. Put both on the same home Wi-Fi, and on Android use the app instead of the browser. School, guest and mobile networks often block it.';
const NO_SERVER = 'Could not reach the meeting server. Check your internet connection.';
/** Gives up after this many seconds, counted in short steps. On a device too slow to keep up, each step takes longer, so an answer that has already arrived still gets its turn. */
export function patience(seconds: number, giveUp: () => void) { let left = Math.ceil(seconds * 4), t: ReturnType<typeof setTimeout>; const step = () => { if (--left < 0) giveUp(); else t = setTimeout(step, 250); }; t = setTimeout(step, 250); return () => clearTimeout(t); }
const reached = (peer: Peer) => new Promise<'open' | 'taken' | 'fail'>((done) => { const stop = patience(15, () => done('fail')); peer.once('open', () => { stop(); done('open'); }); peer.once('error', (e) => { stop(); done(e.type === 'unavailable-id' ? 'taken' : 'fail'); }); });
/** Two channels: one that must arrive in order, one where only the newest matters. */
export async function openRoom(getHost: () => Host, onState: (s: string) => void, wanted?: string, stubborn = 0): Promise<{ code: string; close(): void }> {
  await relays(); let fails = 0; for (let tries = 0; tries < 6 + stubborn; tries++) {
    const code = wanted && tries <= stubborn ? wanted : makeCode(); const peer = new Peer(PEER_PREFIX + code, OPTIONS);
    const ok = await reached(peer);
    if (ok === 'taken') { peer.destroy(); if (wanted && tries < stubborn) { onState('waiting'); await new Promise((r) => setTimeout(r, 5000)); } continue; } if (ok === 'fail') { peer.destroy(); if (++fails > 2) throw new Error(NO_SERVER); if (wanted) tries = -1; await new Promise((r) => setTimeout(r, 900 * fails)); continue; }
    const pair = new Map<string, { main: DataConnection; quick?: DataConnection; end?: ReturnType<Host['connect']> }>();
    peer.on('connection', (c) => {
      const key = String((c.metadata as { k?: unknown } | undefined)?.k ?? '').slice(0, 40); if (!key) { c.close(); return; }
      if (c.label === 'quick') { c.on('open', () => { const p = pair.get(key); if (p) p.quick = c; }); c.on('data', (d) => pair.get(key)?.end?.receive(d)); return; }
      c.on('open', () => { const p: { main: DataConnection; quick?: DataConnection; end?: ReturnType<Host['connect']> } = { main: c }; pair.set(key, p); const link: Link = { send: (m, fast) => { const q = fast && p.quick?.open ? p.quick : c; if (q.open) { if (fast && (q.dataChannel?.bufferedAmount ?? 0) > 60000) return; q.send(m); } }, close: () => setTimeout(() => c.close(), 300) }; p.end = getHost().connect(link); route(c, () => link.onRelay?.()); });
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
  await relays();
  // Phones drop a connection now and then, so one failure is not the end.
  for (let go = 0; ; go++) { peer = new Peer(OPTIONS); if (await reached(peer) === 'open') break; peer.destroy(); if (go >= 2) throw new Error(NO_SERVER); await new Promise((r) => setTimeout(r, 900 * (go + 1))); }
  const main = peer.connect(PEER_PREFIX + code, { reliable: true, label: 'main', metadata: { k: key } });
  await new Promise<void>((ok, no) => { const stop = patience(20, () => no(new Error(BLOCKED))); main.once('open', () => { stop(); ok(); }); peer.on('error', (e) => { stop(); no(new Error(e.type === 'peer-unavailable' ? `Nobody is using the code ${code}. Check the letters.` : BLOCKED)); }); }).catch((e) => { peer.destroy(); throw e; });
  const quick = peer.connect(PEER_PREFIX + code, { reliable: false, label: 'quick', metadata: { k: key } }); main.on('data', (d) => client().receive(d)); quick.on('data', (d) => client().receive(d));
  let lost = false; const gone = () => { if (!lost) { lost = true; peer.destroy(); onLost(); } }; main.on('close', gone); main.on('error', gone); main.on('iceStateChanged', (s) => { if (s === 'failed' || s === 'closed') gone(); });
  return { send: (m, fast) => { const q = fast && quick.open ? quick : main; if (q.open) q.send(m); }, close: () => { lost = true; setTimeout(() => peer.destroy(), 250); } };
}
/** Groups anyone may join. There is no list kept anywhere: a host who opens their group also takes the first free name out of a short row of known ones, and anyone looking knocks on each name in the row. */
export interface OpenRoom { code: string; name: string; n: number; /** The day they are on, or 0 while they still wait at the fire. */ day: number; /** On the same internet connection as this device. */ near: boolean }
/** A short word that is the same for every device behind one router, made from the address the router shows to the outside. Empty when that cannot be found out. */
let here: Promise<string> | null = null;
const network = () => here ??= new Promise<string>((done) => {
  let pc: RTCPeerConnection | null = null, over = false; const end = (w: string) => { if (over) return; over = true; pc?.close(); if (!w) here = null; done(w); }; setTimeout(() => end(''), 4000);
  try { pc = new RTCPeerConnection({ iceServers: OPTIONS.config.iceServers.slice(0, 2) }); pc.onicecandidate = (e) => { const ip = e.candidate && / typ srflx/.test(e.candidate.candidate) ? e.candidate.candidate.split(' ')[4] : ''; if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) { let k = 2166136261; for (const c of 'ranch' + ip) k = Math.imul(k ^ c.charCodeAt(0), 16777619) >>> 0; end(k.toString(36)); } }; pc.createDataChannel('x'); void pc.createOffer().then((o) => pc!.setLocalDescription(o)).catch(() => end('')); } catch { end(''); }
});
const ROW = 20, slotId = (i: number) => `${PEER_PREFIX}open${PROTOCOL}-${i}`;
/** Puts a group on the list until closed. `info` says what to show, or null while nobody can come in. */
export function advertise(info: () => Omit<OpenRoom, 'near'> | null, onState: (ok: boolean) => void = () => {}): { close(): void } {
  let peer: Peer | null = null, off = false, net = ''; void network().then((w) => { net = w; }); void (async () => {
    for (let i = 0; i < ROW && !off; i++) { const p = new Peer(slotId(i), OPTIONS), got = await reached(p); if (off) { p.destroy(); return; } if (got !== 'open') { p.destroy(); if (got === 'fail') { i--; await new Promise((r) => setTimeout(r, 3000)); } continue; }
      peer = p; onState(true); p.on('connection', (c) => c.on('open', () => { const m = info(); c.send(m ? { ...m, net } : { full: 1 }); setTimeout(() => c.close(), 1500); })); p.on('disconnected', () => { if (!off) setTimeout(() => { if (!off && !p.destroyed) p.reconnect(); }, 1500); }); return; } if (!off) onState(false);
  })(); return { close() { off = true; peer?.destroy(); peer = null; } };
}
/** Asks every name in the row at once. Calls back with each group as it answers. */
export async function findOpen(on: (r: OpenRoom) => void, done: (ok: boolean) => void): Promise<() => void> {
  const mine = network(); await relays(); const peer = new Peer(OPTIONS); let over = false; const end = (ok: boolean) => { if (over) return; over = true; stop(); peer.destroy(); done(ok); }, stop = patience(9, () => end(true)); if (await reached(peer) !== 'open') { end(false); return () => {}; } if (over) return () => {};
  let left = ROW; const one = () => { if (--left <= 0) end(true); }; peer.on('error', (e) => { if (e.type === 'peer-unavailable') one(); });
  for (let i = 0; i < ROW; i++) { const c = peer.connect(slotId(i), { reliable: true }); let had = false; c.on('data', (d) => { if (had) return; had = true; const m = d as Record<string, unknown>, code = typeof m?.code === 'string' ? cleanCode(m.code) : null, n = Number(m?.n); if (code && n >= 1 && n < MOST_PLAYERS) { const r = { code, name: cleanName(m.name), n: Math.floor(n), day: Number(m.day) > 0 ? Math.min(999, Math.floor(Number(m.day))) : 0 }; void mine.then((w) => on({ ...r, near: !!w && w === m.net })); } one(); }); }
  return () => end(true);
}
