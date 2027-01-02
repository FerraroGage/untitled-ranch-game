/** Finds other devices by code through PeerJS, then talks to them directly over WebRTC. */
import { Peer, type DataConnection } from 'peerjs';
import { MOST_PLAYERS, PEER_PREFIX, PROTOCOL } from '../config';
import { cleanCode, cleanName, makeCode } from './protocol';
import type { Host, Link } from './host';
import type { Client, Uplink } from './client';
import { ICE, at, meets, relays, report, settled, useRelay, type Server } from './servers';

export { relays };
const options = (s: Server) => ({ debug: 0, host: s.host, port: 443, path: s.path, key: s.key, secure: true, ...(s.beat ? { pingInterval: s.beat } : {}), config: { iceServers: ICE as RTCIceServer[] } });
interface Stat { id: string; type: string; selectedCandidatePairId?: string; nominated?: boolean; state?: string; localCandidateId?: string; remoteCandidateId?: string; candidateType?: string; url?: string; bytesSent?: number; bytesReceived?: number }
/** Whether two devices ended up talking through a relay. Asked a few times, because the route is settled a moment after the line opens, and can change. While it goes through a relay, what this side sends over it is counted. */
function route(c: DataConnection, on: () => void) {
  let n = 0, told = false, last = 0; const look = async () => {
    const pc = c.peerConnection; if (!pc || !c.open) return;
    try {
      const all = new Map<string, Stat>(); (await pc.getStats()).forEach((s: Stat) => all.set(s.id, s)); let pair: Stat | undefined; for (const s of all.values()) if (s.type === 'transport' && s.selectedCandidatePairId) pair = all.get(s.selectedCandidatePairId);
      if (!pair) for (const s of all.values()) if (s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded') pair = s;
      const mine = pair && all.get(pair.localCandidateId ?? ''), theirs = pair && all.get(pair.remoteCandidateId ?? '');
      if (mine?.candidateType === 'relay' || theirs?.candidateType === 'relay') { if (!told) { told = true; on(); } }
      if (mine?.candidateType === 'relay' && mine.url) { const sum = (pair!.bytesSent ?? 0) + (pair!.bytesReceived ?? 0); if (sum - last > 2e6) { /* A relay takes everything in and sends it out again. */ report(mine.url, (sum - last) * 2); last = sum; } }
    } catch { /* some browsers will not say */ }
    n++; if (told || n < 6) setTimeout(look, n < 6 ? 4000 : 120000);
  }; setTimeout(look, 1200);
}
/** Browsers hide a device's address on the Wi-Fi behind a made-up name that only some devices can look up, and Android cannot. Two people in the same room then never find each other. The Android app knows its own address, so it puts the real one in. */
export const plain = (line: string, ip: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(ip) ? line.replace(/[0-9a-f-]{8,}\.local/gi, ip) : line;
{ const n = (globalThis as unknown as { RanchNative?: { address?(): string } }).RanchNative, C = globalThis.RTCIceCandidate; if (n?.address && C) { const usual = C.prototype.toJSON; C.prototype.toJSON = function () { const j = usual.call(this); return { ...j, candidate: plain(j.candidate ?? '', n.address!()) }; }; } }
export const BLOCKED = 'These two devices could not reach each other. Put both on the same home Wi-Fi, and on Android use the app instead of the browser. School, guest and mobile networks often block it.';
const NO_SERVER = 'Could not reach the meeting server. Check your internet connection.';
/** Gives up after this many seconds, counted in short steps. On a device too slow to keep up, each step takes longer, so an answer that has already arrived still gets its turn. */
export function patience(seconds: number, giveUp: () => void) { let left = Math.ceil(seconds * 4), t: ReturnType<typeof setTimeout>; const step = () => { if (--left < 0) giveUp(); else t = setTimeout(step, 250); }; t = setTimeout(step, 250); return () => clearTimeout(t); }
const reached = (peer: Peer) => new Promise<'open' | 'taken' | 'fail'>((done) => { const stop = patience(15, () => done('fail')); peer.once('open', () => { stop(); done('open'); }); peer.once('error', (e) => { stop(); done(e.type === 'unavailable-id' ? 'taken' : 'fail'); }); });
const rest = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** Keeps one name on every meeting server, so a friend finds it through whichever one works for them. Servers that are down get asked again now and then. Resolves as soon as it is clear how it went. */
async function hold(id: string, on: (p: Peer) => void): Promise<{ how: 'open' | 'taken' | 'fail'; close(): void }> {
  const list = meets(), live = new Set<Peer>(); let off = false, how: 'open' | 'taken' | 'fail' = 'fail';
  const one = async (s: Server, first: boolean): Promise<'open' | 'taken' | 'fail'> => {
    const p = new Peer(id, options(s)); live.add(p); const got = await reached(p); if (off) { p.destroy(); return 'fail'; } if (got !== 'open') { p.destroy(); live.delete(p); }
    if (got === 'open') { on(p); p.on('disconnected', () => { const back = () => { if (off || p.destroyed || !p.disconnected) return; try { p.reconnect(); } catch { /* next time */ } setTimeout(back, 10000); }; setTimeout(back, 1500); }); }
    // A name that is taken here belongs to somebody else, or to this device a minute ago.
    else if (!first || got === 'fail') setTimeout(() => { if (!off) void one(s, false); }, 30000);
    return got;
  };
  await new Promise<void>((done) => { let left = list.length; if (!left) done(); for (const s of list) void one(s, true).then((g) => { if (g === 'taken') { how = 'taken'; done(); } else if (g === 'open' && how === 'fail') { how = 'open'; setTimeout(done, 1200); } if (--left <= 0) done(); }); });
  return { how, close() { off = true; for (const p of live) p.destroy(); live.clear(); } };
}
/** Two channels: one that must arrive in order, one where only the newest matters. */
export async function openRoom(getHost: () => Host, onState: (s: string) => void, wanted?: string, stubborn = 0): Promise<{ code: string; close(): void }> {
  await relays(); await settled(1500); const pair = new Map<string, { main: DataConnection; quick?: DataConnection; end?: ReturnType<Host['connect']> }>();
  const serve = (peer: Peer) => { peer.on('error', () => {}); peer.on('connection', (c) => {
    const key = String((c.metadata as { k?: unknown } | undefined)?.k ?? '').slice(0, 40); if (!key) { c.close(); return; }
    if (c.label === 'quick') { c.on('open', () => { const p = pair.get(key); if (p) p.quick = c; }); c.on('data', (d) => pair.get(key)?.end?.receive(d)); return; }
    c.on('open', () => { const p: { main: DataConnection; quick?: DataConnection; end?: ReturnType<Host['connect']> } = { main: c }; pair.set(key, p); const link: Link = { send: (m, fast) => { const q = fast && p.quick?.open ? p.quick : c; if (q.open) { if (fast && (q.dataChannel?.bufferedAmount ?? 0) > 60000) return; q.send(m); } }, close: () => setTimeout(() => c.close(), 300) }; p.end = getHost().connect(link); route(c, () => link.onRelay?.()); });
    c.on('data', (d) => pair.get(key)?.end?.receive(d)); const gone = () => { const p = pair.get(key); if (p?.main === c) { p.end?.dropped(); pair.delete(key); } }; c.on('close', gone); c.on('error', gone); c.on('iceStateChanged', (s) => { if (s === 'failed' || s === 'closed') gone(); });
  }); };
  let fails = 0; for (let tries = 0; tries < 6 + stubborn; tries++) {
    const code = wanted && tries <= stubborn ? wanted : makeCode(), h = await hold(PEER_PREFIX + code, serve); if (h.how === 'open') { onState('open'); return { code, close: h.close }; } h.close();
    if (h.how === 'taken') { if (wanted && tries < stubborn) { onState('waiting'); await rest(5000); } continue; }
    if (++fails > 2) throw new Error(NO_SERVER); if (wanted) tries = -1; await rest(900 * fails);
  }
  throw new Error('Could not find a free code. Try again.');
}
type Why = 'server' | 'nobody' | 'blocked';
/** Asks for a code on one meeting server. */
function knock(s: Server, code: string, key: string): { done: Promise<{ peer: Peer; main: DataConnection } | Why>; stop(): void } {
  let peer: Peer | null = null, off = false, kept = false;
  return { stop() { off = true; if (!kept) peer?.destroy(); }, done: (async () => {
    for (let go = 0; ; go++) { peer = new Peer(options(s)); if (await reached(peer) === 'open') break; peer.destroy(); if (off || go >= 1) return 'server'; await rest(900); } if (off) { peer.destroy(); return 'server'; }
    const p = peer, main = p.connect(PEER_PREFIX + code, { reliable: true, label: 'main', metadata: { k: key } });
    const why = await new Promise<Why | 'ok'>((ok) => { const stop = patience(20, () => ok('blocked')); main.once('open', () => { stop(); ok('ok'); }); p.on('error', (e) => { stop(); ok(e.type === 'peer-unavailable' ? 'nobody' : 'blocked'); }); p.on('close', () => { stop(); ok('server'); }); });
    if (why !== 'ok' || off) { p.destroy(); return why === 'ok' ? 'server' : why; } kept = true; return { peer: p, main };
  })() };
}
/** Joins a room. Asks every meeting server, the best one first, and keeps the first line that opens. Resolves once messages can flow. */
export async function joinRoom(code: string, client: () => Client, onLost: () => void): Promise<Uplink> {
  await relays(); await settled(1500); const base = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const ask = (round: number) => new Promise<{ peer: Peer; main: DataConnection; key: string } | Why>((done) => {
    const list = meets(), all: ReturnType<typeof knock>[] = [], said: Why[] = []; let next = 0, over = false, t: ReturnType<typeof setTimeout>;
    const more = () => { clearTimeout(t); if (over || next >= list.length) return; const key = `${base}${round}${next}`, k = knock(list[next++], code, key); all.push(k); t = setTimeout(more, 900);
      void k.done.then((r) => { if (over) { if (typeof r !== 'string') r.peer.destroy(); return; } if (typeof r !== 'string') { over = true; clearTimeout(t); for (const q of all) if (q !== k) q.stop(); done({ ...r, key }); return; } said.push(r); if (said.length >= list.length) { over = true; done(said.includes('blocked') ? 'blocked' : said.includes('nobody') ? 'nobody' : 'server'); } else more(); }); };
    more();
  });
  let got = await ask(0); if (got === 'blocked' && useRelay(true)) got = await ask(1); else if (got === 'server') { await rest(900); got = await ask(1); }
  if (typeof got === 'string') throw new Error(got === 'nobody' ? `Nobody is using the code ${code}. Check the letters.` : got === 'blocked' ? BLOCKED : NO_SERVER);
  const { peer, main, key } = got; peer.on('error', () => {}); route(main, () => {});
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
  try { pc = new RTCPeerConnection({ iceServers: ICE.slice(0, 2) }); pc.onicecandidate = (e) => { const ip = e.candidate && / typ srflx/.test(e.candidate.candidate) ? e.candidate.candidate.split(' ')[4] : ''; if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) { let k = 2166136261; for (const c of 'ranch' + ip) k = Math.imul(k ^ c.charCodeAt(0), 16777619) >>> 0; end(k.toString(36)); } }; pc.createDataChannel('x'); void pc.createOffer().then((o) => pc!.setLocalDescription(o)).catch(() => end('')); } catch { end(''); }
});
const ROW = 20, slotId = (i: number) => `${PEER_PREFIX}open${PROTOCOL}-${i}`;
/** Puts a group on the list of every meeting server until closed. `info` says what to show, or null while nobody can come in. */
export function advertise(info: () => Omit<OpenRoom, 'near'> | null, onState: (ok: boolean) => void = () => {}): { close(): void } {
  const live = new Set<Peer>(); let off = false, net = '', told = false, left = 0; void network().then((w) => { net = w; });
  const one = async (s: Server) => {
    for (let i = 0; i < ROW && !off; i++) {
      const p = new Peer(slotId(i), options(s)); live.add(p); const got = await reached(p); if (off) { p.destroy(); return; }
      if (got !== 'open') { p.destroy(); live.delete(p); if (got === 'fail') { i--; await rest(s.up === false ? 30000 : 4000); } continue; }
      if (!told) { told = true; onState(true); } p.on('error', () => {}); p.on('connection', (c) => c.on('open', () => { const m = info(); c.send(m ? { ...m, net } : { full: 1 }); setTimeout(() => c.close(), 1500); }));
      p.on('disconnected', () => { const back = () => { if (off || p.destroyed || !p.disconnected) return; try { p.reconnect(); } catch { /* next time */ } setTimeout(back, 10000); }; setTimeout(back, 1500); }); return;
    }
    if (!off && --left <= 0 && !told) onState(false);
  };
  void relays().then(() => { const l = meets(); left = l.length; for (const s of l) void one(s); }); return { close() { off = true; for (const p of live) p.destroy(); live.clear(); } };
}
/** Looks for open groups on every meeting server. Calls back with each group as it answers. */
export async function findOpen(on: (r: OpenRoom) => void, done: (ok: boolean) => void): Promise<() => void> {
  const mine = network(), live = new Set<Peer>(); let over = false, worked = false; const end = () => { if (over) return; over = true; stop(); for (const p of live) p.destroy(); live.clear(); done(worked); }, stop = patience(10, end);
  const one = async (s: Server) => {
    // The backup servers can say which names are in use. PeerJS cannot, so there every name gets a knock, a few at a time.
    let names = Array.from({ length: ROW }, (_, i) => slotId(i)); if (s.beat) try { const l = await (await fetch(at(s, `${s.key}/open`), { cache: 'no-store', signal: AbortSignal.timeout(6000) })).json() as unknown; if (Array.isArray(l)) { names = names.filter((n) => l.includes(n)); worked = true; if (!names.length) return; } } catch { return; }
    if (over) return; const peer = new Peer(options(s)); live.add(peer); if (await reached(peer) !== 'open' || over) { peer.destroy(); return; } worked = true;
    await new Promise<void>((fin) => { let next = 0, left = names.length; const answered = new Set<string>(), one = (id: string) => { if (answered.has(id)) return; answered.add(id); if (--left <= 0) fin(); else more(); };
      const more = () => { if (over || next >= names.length) return; const id = names[next++], c = peer.connect(id, { reliable: true }); if (!c) { one(id); return; } setTimeout(() => one(id), 6000); c.on('data', (d) => { if (answered.has(id)) return; const m = d as Record<string, unknown>, code = typeof m?.code === 'string' ? cleanCode(m.code) : null, n = Number(m?.n); if (code && n >= 1 && n < MOST_PLAYERS) { const r = { code, name: cleanName(m.name), n: Math.floor(n), day: Number(m.day) > 0 ? Math.min(999, Math.floor(Number(m.day))) : 0 }; void mine.then((w) => on({ ...r, near: !!w && w === m.net })); } one(id); }); };
      peer.on('error', (e) => { if (e.type !== 'peer-unavailable') { fin(); return; } const id = /(\S+)$/.exec(e.message)?.[1]; if (id) one(id); }); peer.on('close', () => fin()); for (let i = 0; i < 6; i++) more(); }); await mine;
  };
  void relays().then(() => Promise.all(meets().map((s) => one(s).catch(() => {})))).then(end); return end;
}
