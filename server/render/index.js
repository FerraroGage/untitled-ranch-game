/** Spare meeting server. Speaks the same language as the PeerJS server. Nothing about players is stored. */
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { WebSocketServer } from 'ws';

const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/, KINDS = new Set(['OFFER', 'ANSWER', 'CANDIDATE', 'LEAVE', 'EXPIRE']);
const OPEN = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'cache-control': 'no-store', 'content-type': 'text/plain' };
const here = new Map();

const http = createServer((req, res) => { const path = (req.url ?? '').split('?')[0]; res.writeHead(200, OPEN); res.end(path === '/peerjs/id' ? randomUUID() : path === '/peerjs/open' ? JSON.stringify([...here.keys()].filter((i) => i.startsWith('urg1-ranch-open')).slice(0, 200)) : 'Meeting server for Untitled Ranch Game'); });
const wss = new WebSocketServer({ noServer: true, maxPayload: 65536 });
http.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url ?? '/', 'http://x'), id = url.searchParams.get('id') ?? '';
  if (url.pathname !== '/peerjs' || !ID.test(id)) { socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, (ws) => join(ws, id, (url.searchParams.get('token') ?? '').slice(0, 64)));
});

function join(ws, id, token) {
  const say = (to, m) => { if (to.readyState === 1) to.send(JSON.stringify(m)); }, old = here.get(id);
  ws.on('error', () => {});
  if (old && old.token !== token && Date.now() - old.seen < 75000) { say(ws, { type: 'ID-TAKEN', payload: { msg: 'ID is taken' } }); ws.close(); return; }
  old?.ws.close();
  const me = { ws, token, seen: Date.now() }; here.set(id, me); say(ws, { type: 'OPEN' });
  ws.on('message', (data) => {
    me.seen = Date.now(); let m; try { m = JSON.parse(String(data)); } catch { return; }
    if (!KINDS.has(m?.type) || !ID.test(m.dst ?? '')) return;
    const to = here.get(m.dst);
    if (to?.ws.readyState === 1) say(to.ws, { type: m.type, src: id, dst: m.dst, payload: m.payload });
    else if (m.type !== 'LEAVE' && m.type !== 'EXPIRE') say(ws, { type: 'EXPIRE', src: m.dst, dst: id });
  });
  ws.on('close', () => { if (here.get(id) === me) here.delete(id); });
}
setInterval(() => { for (const p of here.values()) if (Date.now() - p.seen > 75000) p.ws.terminate(); }, 20000).unref();
http.listen(process.env.PORT || 10000, '0.0.0.0', () => console.log('ready'));
