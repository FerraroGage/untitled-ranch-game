/** The servers behind online play. Meeting servers let two devices find each other by code. Relays carry the game where a network blocks a direct line. Each one has a number, a ping, and a guess at how much it may still carry this month. */
import { SITE_URL } from '../config';

export interface Ice { urls: string; username?: string; credential?: string }
export interface Server {
  n: number; name: string; does: 'meet' | 'relay';
  /** Meeting servers. */ host?: string; path?: string; key?: string; beat?: number; counts?: boolean; sleeps?: boolean;
  /** Relays. */ id?: string; ice?: Ice[]; gb?: number;
  /** Null while nobody has asked yet. */ up: boolean | null; ping: number; /** Part of this month's data that is left, 0 to 1, or null when nobody knows. */ left: number | null;
}
const PEERJS: Server = { n: 1, name: 'PeerJS', does: 'meet', host: '0.peerjs.com', path: '/', key: 'peerjs', up: null, ping: 0, left: null };
const STUN: Ice[] = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
/** Shared with every line that gets opened, so a change here counts from the next line on. */
export const ICE: Ice[] = [...STUN];
let all: Server[] = [PEERJS];
export const servers = () => all;
/** What the player picked by hand, as a server number. 0 is automatic. */
export const wish = { meet: 0, relay: 0 };

export const usable = (j: unknown): Ice[] => { const l = (j as { iceServers?: unknown })?.iceServers; return (Array.isArray(l) ? l.slice(0, 12) : []).filter((s) => typeof s?.urls === 'string' && /^(turns?|stun):[\w.:?=-]+$/.test(s.urls)).map((s) => ({ urls: s.urls, ...(typeof s.username === 'string' ? { username: s.username, credential: String(s.credential) } : {}) })); };
/** Reads the numbered list, and hands each relay its addresses. */
export function readServers(j: unknown, ice: Ice[]): Server[] {
  const l = (j as { servers?: unknown })?.servers, out: Server[] = [], seen = new Set<number>();
  for (const s of (Array.isArray(l) ? l.slice(0, 12) : []) as Record<string, unknown>[]) {
    const n = Number(s?.n), name = String(s?.name ?? '').slice(0, 20); if (!Number.isInteger(n) || n < 1 || n > 99 || seen.has(n) || !name) continue;
    const base = { n, name, up: null, ping: 0, left: null };
    if (s.does === 'meet' && typeof s.host === 'string' && /^[a-z0-9.-]+\.[a-z]+$/.test(s.host)) out.push({ ...base, does: 'meet', host: s.host, path: String(s.path ?? '/'), key: String(s.key ?? 'peerjs'), beat: Number(s.beat) || undefined, counts: !!s.counts, sleeps: !!s.sleeps });
    else if (s.does === 'relay' && typeof s.match === 'string' && s.match) { const own = ice.filter((i) => i.urls.startsWith('turn') && i.urls.includes(s.match as string)); if (own.length) out.push({ ...base, does: 'relay', id: String(s.id ?? ''), ice: own, gb: Number(s.gb) || undefined }); }
    else continue; seen.add(n);
  }
  return out;
}

/** How much longer the way through one relay may be before a shorter one with less data left is the better choice, and how much that one must still have. */
const FAR = 60, ENOUGH = 0.2, EMPTY = 0.02;
/** The relay to use: the one with the most data left, unless a much quicker one still has plenty. When nobody knows what is left, the quickest. Relays that are down or used up come last. */
export function rankRelays(list: Server[], pick = 0): Server[] {
  const l = list.filter((s) => s.does === 'relay'), gb = (s: Server) => s.left === null ? null : s.left * (s.gb ?? 1), bad = (s: Server) => s.up === false ? 2 : s.left !== null && s.left <= EMPTY ? 1 : 0;
  const order = l.slice().sort((a, b) => {
    if (bad(a) !== bad(b)) return bad(a) - bad(b); const A = gb(a), B = gb(b), slow = (a.ping || 999) - (b.ping || 999);
    if (A === null || B === null) return slow;
    if (slow > FAR && b.left! > ENOUGH) return 1; if (slow < -FAR && a.left! > ENOUGH) return -1;
    return B - A || slow;
  });
  const own = order.findIndex((s) => s.n === pick && s.up !== false); if (own > 0) order.unshift(...order.splice(own, 1)); return order;
}
/** Meeting servers, the best first. All of them get used; this only says which one goes first. */
export function rankMeets(list: Server[], pick = 0): Server[] { const v = (s: Server) => (s.n === pick && s.up !== false ? -1e6 : 0) + (s.up === false ? 1e5 : s.up === null ? 5e3 + s.n : s.ping); return list.filter((s) => s.does === 'meet').sort((a, b) => v(a) - v(b)); }
export const meets = () => rankMeets(all, wish.meet);
/** Puts the chosen relay in front of every new line, or all of them when one was not enough. */
export function useRelay(every = false) { const r = rankRelays(all, wish.relay), known = r.some((s) => s.up !== null), use = every || !known ? r : r.slice(0, 1); ICE.length = 0; ICE.push(...STUN, ...use.flatMap((s) => s.ice ?? [])); return use.length < r.length; }

const get = async (url: string, wait: number) => (await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(wait) })).json() as Promise<unknown>;
/** The website's copy comes first, so a server can be added without a new version of the game. If the website is slow or out of reach, the copy that came with the game steps in. */
async function either(file: string) { const site = get(SITE_URL + file, 12000).catch(() => null), own = get('./' + file, 12000).catch(() => null), late = new Promise<null>((r) => setTimeout(() => r(null), 5000)); return await Promise.race([site, late]) ?? await own ?? await site; }
let asked: Promise<void> | null = null;
/** Asked for as soon as the game opens, so nobody waits for it later. */
export function relays(): Promise<void> {
  return asked ??= (async () => { const [ice, list] = await Promise.all([either('relay.json'), either('servers.json')]); if (!ice && !list) { asked = null; return; }
    const found = readServers(list, usable(ice)); all = found.some((s) => s.does === 'meet') ? found : [PEERJS, ...found]; if (!found.length) ICE.push(...usable(ice)); else useRelay(); })();
}

export const at = (s: Server, what: string) => `https://${s.host}${s.path}${what}`;
async function askMeet(s: Server) {
  const go = async (wait: number) => { const t = performance.now(), r = await fetch(at(s, `${s.key}/id`), { cache: 'no-store', signal: AbortSignal.timeout(wait) }); if (!r.ok) throw 0; await r.text(); return performance.now() - t; };
  try { await go(s.sleeps ? 75000 : 7000); s.ping = Math.round(Math.min(await go(7000), await go(7000))); s.up = true; } catch { s.up = false; }
}
/** Sends one short word to itself through the relay. That shows that it works, and how long the way is. */
async function askRelay(s: Server) {
  const C = globalThis.RTCPeerConnection; if (!C || !s.ice?.length) return; let a: RTCPeerConnection | null = null, b: RTCPeerConnection | null = null;
  try {
    const o = { iceServers: s.ice, iceTransportPolicy: 'relay' as const }; a = new C(o); b = new C(o); const A = a, B = b;
    A.onicecandidate = (e) => { if (e.candidate) void B.addIceCandidate(e.candidate).catch(() => {}); }; B.onicecandidate = (e) => { if (e.candidate) void A.addIceCandidate(e.candidate).catch(() => {}); };
    const c = A.createDataChannel('x'), open = new Promise<boolean>((r) => { c.onopen = () => r(true); setTimeout(() => r(false), 10000); }); B.ondatachannel = (e) => { e.channel.onmessage = (m) => e.channel.send(m.data as string); };
    const offer = await A.createOffer(); await B.setRemoteDescription(offer); await A.setLocalDescription(offer); const answer = await B.createAnswer(); await A.setRemoteDescription(answer); await B.setLocalDescription(answer);
    if (!await open) { s.up = false; return; } let best = 1e4;
    for (let i = 0; i < 3; i++) { const t = performance.now(); if (!await new Promise<boolean>((r) => { c.onmessage = () => r(true); setTimeout(() => r(false), 3000); c.send('x'); })) { s.up = false; return; } best = Math.min(best, performance.now() - t); }
    // There and back goes through the relay four times, which is twice what a line to a friend does.
    s.ping = Math.round(best / 2); s.up = true;
  } catch { s.up = false; } finally { a?.close(); b?.close(); }
}
async function askLeft() { const c = all.find((s) => s.counts); if (!c) return; try { const j = await get(at(c, 'used'), 7000) as { mb?: Record<string, number> }; for (const s of all) if (s.does === 'relay' && s.gb) s.left = Math.max(0, 1 - (Number(j.mb?.[s.id!]) || 0) / (s.gb * 1000)); } catch { /* then nobody knows */ } }
let round: Promise<void> | null = null, when = -1e9;
/** Asks every server how it is doing. Calls back after each answer. Not more than once in two minutes unless told to. */
export function askServers(on: () => void = () => {}, again = false): Promise<void> {
  if (round) return round; if (!again && performance.now() - when < 120000) return Promise.resolve(); when = performance.now();
  return round = (async () => { await relays(); if (again) for (const s of all) s.up = null; on(); const tell = () => { useRelay(); on(); }; await Promise.all([askLeft().then(tell), ...all.map((s) => (s.does === 'meet' ? askMeet(s) : askRelay(s)).then(tell))]); })().finally(() => { round = null; });
}
/** Gives the questions a moment, without holding anyone up for long. */
export const settled = (ms: number) => Promise.race([askServers(), new Promise<void>((r) => setTimeout(r, ms))]);

/** Adds what this device sent through a relay to the shared count. */
export function report(url: string, bytes: number) { const c = all.find((s) => s.counts), r = all.find((s) => s.does === 'relay' && s.ice?.some((i) => url.includes(i.urls.split(':')[1]))), mb = Math.min(100, Math.round(bytes / 1e5) / 10); if (c && r && mb > 0) void fetch(at(c, 'used'), { method: 'POST', body: JSON.stringify({ relay: r.id, mb }), keepalive: true }).catch(() => {}); }
