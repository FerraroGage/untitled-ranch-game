import * as THREE from 'three';
/** A plain picture, fetched like every other file, so it is asked for again when the line goes quiet. */
export async function picture(url: string) { const r = await fetch(url); if (!r.ok) throw new Error(`${url} ${r.status}`); const u = URL.createObjectURL(await r.blob()); try { return await new THREE.TextureLoader().loadAsync(u); } finally { URL.revokeObjectURL(u); } }
