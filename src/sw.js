// Keeps the game playable offline. Files are stored under their fingerprint, so new versions arrive as soon as the game is opened online.
const STORE = 'ranch-files', ROOT = new URL('./', self.location).href, keyOf = (p) => `${ROOT}${p}?v=${FILES[p]}`;
const pathOf = (url) => { const u = new URL(url); u.search = ''; u.hash = ''; if (!u.href.startsWith(ROOT)) return null; const p = decodeURIComponent(u.href.slice(ROOT.length)) || 'index.html'; return FILES[p] ? p : null; };
const save = async (p) => { const c = await caches.open(STORE); if (await c.match(keyOf(p))) return; const r = await fetch(`${ROOT}${p}`, { cache: 'no-cache' }); if (r.ok && r.status === 200) await c.put(keyOf(p), r); };
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(Promise.all(Object.keys(FILES).filter((p) => /^(index\.html|assets\/|ui\/|manifest|icon-)/.test(p)).map(save))); });
self.addEventListener('activate', (e) => { e.waitUntil((async () => { const c = await caches.open(STORE), want = new Set(Object.keys(FILES).map(keyOf)); for (const r of await c.keys()) if (!want.has(r.url)) await c.delete(r); await self.clients.claim(); })()); });
self.addEventListener('message', (e) => { if (Array.isArray(e.data)) e.waitUntil((async () => { for (const u of e.data) { const p = typeof u === 'string' && pathOf(u); if (p) await save(p).catch(() => {}); } })()); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return; const p = pathOf(e.request.url); if (!p) return;
  if (p === 'index.html') { e.respondWith((async () => { const c = await caches.open(STORE), old = await c.match(keyOf(p)); try { const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), old ? 3500 : 30000), r = await fetch(e.request.url, { cache: 'no-cache', signal: ctl.signal }); clearTimeout(t); if (r.ok) return r; } catch { /* offline */ } return old ?? Response.error(); })()); return; }
  e.respondWith((async () => { const c = await caches.open(STORE), hit = await c.match(keyOf(p)); if (hit) return hit; const r = await fetch(e.request); if (r.ok && r.status === 200) { const copy = r.clone(); e.waitUntil(c.put(keyOf(p), copy)); } return r; })());
});
