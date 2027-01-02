/** Backup meeting server. Speaks the same language as the PeerJS server, and keeps a rough count of how much each relay carried this month. Nothing about players is stored. */
const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/, KINDS = new Set(['OFFER', 'ANSWER', 'CANDIDATE', 'LEAVE', 'EXPIRE']);
const OPEN = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'cache-control': 'no-store' };
const LISTED = 'urg1-ranch-open', RELAYS = new Set(['expressturn', 'metered']), month = () => new Date().toISOString().slice(0, 7);

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: OPEN });
    const path = new URL(req.url).pathname;
    if (path === '/peerjs/id') return new Response(crypto.randomUUID(), { headers: OPEN });
    if (path === '/peerjs' || path === '/peerjs/open' || path === '/used') return env.ROOM.get(env.ROOM.idFromName('all')).fetch(req);
    return new Response('Meeting server for Untitled Ranch Game', { headers: OPEN });
  },
};

export class Room {
  constructor(state) {
    this.state = state;
    // Answers the "still here" messages without waking up, which keeps it inside the free plan.
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"type":"HEARTBEAT"}', '{"type":"HEARTBEAT"}'));
  }

  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/used') return this.used(req);
    // Only the names of open groups, which anyone may see. Codes of private groups are never listed.
    if (url.pathname === '/peerjs/open') return Response.json([...new Set(this.state.getWebSockets().filter((w) => w.readyState === 1).map((w) => w.deserializeAttachment()?.id ?? '').filter((i) => i.startsWith(LISTED)))].slice(0, 200), { headers: OPEN });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426, headers: OPEN });
    const id = url.searchParams.get('id') ?? '', token = (url.searchParams.get('token') ?? '').slice(0, 64), [client, server] = Object.values(new WebSocketPair());
    if (!ID.test(id)) return new Response('Bad id', { status: 400, headers: OPEN });
    const old = this.state.getWebSockets(id).filter((w) => w.readyState === 1);
    let taken = false;
    for (const w of old) {
      const seen = this.state.getWebSocketAutoResponseTimestamp(w)?.getTime() ?? w.deserializeAttachment()?.at ?? 0;
      if (w.deserializeAttachment()?.token === token || Date.now() - seen > 75000) { try { w.close(1000, 'replaced'); } catch { /* already gone */ } } else taken = true;
    }
    this.state.acceptWebSocket(server, taken ? ['-'] : [id]);
    server.serializeAttachment({ id: taken ? '' : id, token, at: Date.now() });
    server.send(JSON.stringify(taken ? { type: 'ID-TAKEN', payload: { msg: 'ID is taken' } } : { type: 'OPEN' }));
    if (taken) server.close(1000, 'taken');
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, text) {
    if (typeof text !== 'string' || text.length > 65536) return;
    let m; try { m = JSON.parse(text); } catch { return; }
    const src = ws.deserializeAttachment()?.id;
    if (!src || !KINDS.has(m?.type) || !ID.test(m.dst ?? '')) return;
    const to = this.state.getWebSockets(m.dst).find((w) => w.readyState === 1);
    if (to) to.send(JSON.stringify({ type: m.type, src, dst: m.dst, payload: m.payload }));
    else if (m.type !== 'LEAVE' && m.type !== 'EXPIRE') ws.send(JSON.stringify({ type: 'EXPIRE', src: m.dst, dst: src }));
  }

  webSocketClose(ws) { try { ws.close(); } catch { /* already closed */ } }
  webSocketError() { /* the close that follows is enough */ }

  /** How many megabytes the games say each relay carried this month. Only a guide: nobody checks it. */
  async used(req) {
    const key = 'used-' + month(), all = (await this.state.storage.get(key)) ?? {};
    if (req.method === 'POST') {
      let m; try { m = JSON.parse((await req.text()).slice(0, 200)); } catch { m = null; }
      const mb = Number(m?.mb);
      if (RELAYS.has(m?.relay) && mb > 0 && mb <= 100) { all[m.relay] = Math.round(((all[m.relay] ?? 0) + mb) * 10) / 10; await this.state.storage.put(key, all); }
    }
    return Response.json({ month: month(), mb: all }, { headers: OPEN });
  }
}
