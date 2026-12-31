/** Loading waits for a few hundred files. If the line goes quiet, so that nothing at all arrives for a while, the files still missing are asked for again instead of being waited for without end. A slow line that keeps delivering is left alone. */
export function patient(get: typeof fetch, own: (url: string) => boolean, quiet = 20000, tries = 3, now = () => Date.now()): typeof fetch {
  let heard = 0;
  return async (what, how) => {
    const url = what instanceof Request ? what.url : String(what), method = how?.method ?? (what instanceof Request ? what.method : 'GET'); if (method !== 'GET' || how?.signal || !own(url)) return get(what, how);
    for (let n = 1; ; n++) {
      const stop = new AbortController(), from = now(); let gaveUp = false; const watch = setInterval(() => { if (now() - Math.max(heard, from) > quiet) { gaveUp = true; stop.abort(); } }, Math.min(1000, quiet / 4));
      try {
        const r = await get(what instanceof Request ? what.clone() : what, { ...how, signal: stop.signal }); heard = now(); if (r.status !== 200 || !r.body) return r;
        const parts: Uint8Array[] = [], read = r.body.getReader(); for (;;) { const { done, value } = await read.read(); heard = now(); if (done) break; parts.push(value); }
        return new Response(new Blob(parts as BlobPart[]), { status: 200, headers: r.headers });
      } catch (e) { if (!gaveUp || n >= tries) throw e; } finally { clearInterval(watch); }
    }
  };
}
/** Something nice to have: waited for, but not for long. */
export const soon = (p: Promise<unknown> | undefined, ms: number) => Promise.race([Promise.resolve(p).catch(() => {}), new Promise((ok) => setTimeout(ok, ms))]);
