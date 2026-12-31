/** Makes the built game smaller without changing anything in it. Runs on dist only; the files in public stay as they are. */
import fs from 'node:fs';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
const EXT = 'EXT_meshopt_compression', KHR = 'KHR_meshopt_compression';
/** The same vertex numbers, packed with the newer version of the same packer. */
function pack(file) {
  const g = fs.readFileSync(file), n = g.readUInt32LE(12), j = JSON.parse(g.subarray(20, 20 + n)), bin = g.subarray(28 + n);
  if (!j.extensionsUsed?.includes(EXT)) return;
  const parts = []; let at = 0;
  const keep = (b) => { const o = at, pad = (4 - (b.length % 4)) % 4; parts.push(b, Buffer.alloc(pad)); at += b.length + pad; return o; };
  for (const v of j.bufferViews) {
    const e = v.extensions?.[EXT];
    if (!e) { v.byteOffset = keep(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)); continue; }
    let src = bin.subarray(e.byteOffset ?? 0, (e.byteOffset ?? 0) + e.byteLength);
    const raw = new Uint8Array(e.count * e.byteStride); MeshoptDecoder.decodeGltfBuffer(raw, e.count, e.byteStride, src, e.mode);
    const next = e.mode === 'ATTRIBUTES' ? MeshoptEncoder.encodeVertexBufferLevel(raw, e.count, e.byteStride, 3, 1) : MeshoptEncoder.encodeGltfBuffer(raw, e.count, e.byteStride, e.mode, 1);
    // A filter is applied after unpacking, so the packed bytes are repacked as they are and the filter stays.
    const back = new Uint8Array(raw.length); MeshoptDecoder.decodeGltfBuffer(back, e.count, e.byteStride, next, e.mode);
    if (!Buffer.from(back).equals(Buffer.from(raw))) throw new Error(`${file}: repacking changed the numbers`);
    if (next.length < src.length) src = Buffer.from(next);
    e.byteOffset = keep(src); e.byteLength = src.length;
  }
  for (const v of j.bufferViews) if (v.extensions?.[EXT]) { v.extensions[KHR] = v.extensions[EXT]; delete v.extensions[EXT]; }
  for (const b of j.buffers) if (b.extensions?.[EXT]) { b.extensions[KHR] = b.extensions[EXT]; delete b.extensions[EXT]; }
  j.buffers[0].byteLength = at;
  for (const k of ['extensionsUsed', 'extensionsRequired']) if (j[k]) j[k] = j[k].map((x) => (x === EXT ? KHR : x));
  let text = Buffer.from(JSON.stringify(j)); text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + at, 8); head.writeUInt32LE(text.length, 12); head.write('JSON', 16);
  mid.writeUInt32LE(at, 0); mid.write('BIN\0', 4);
  const out = Buffer.concat([head, text, mid, ...parts]);
  if (out.length < g.length) fs.writeFileSync(file, out);
}
/** A name tag in front of each sound that nothing reads. */
function untag(file) {
  const b = fs.readFileSync(file);
  if (b.toString('latin1', 0, 3) !== 'ID3' || b[5] & 0x10) return;
  fs.writeFileSync(file, b.subarray(10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9])));
}
export async function shrink(root) {
  await MeshoptDecoder.ready; await MeshoptEncoder.ready;
  // The loader reads basis/, so the second copy the bundler puts in assets/ is never asked for.
  for (const f of fs.readdirSync(`${root}/assets`)) if (f.startsWith('basis_transcoder')) fs.rmSync(`${root}/assets/${f}`);
  for (const f of fs.readdirSync(`${root}/models`)) if (f.endsWith('.glb')) pack(`${root}/models/${f}`);
  // Two sounds are the same file twice; src/audio/audio.ts asks for the first one instead.
  for (const f of ['pistol_2', 'shotgun_2']) {
    const same = `${root}/audio/${f.slice(0, -1)}0.mp3`, twin = `${root}/audio/${f}.mp3`;
    if (!fs.existsSync(twin)) continue;
    if (!fs.readFileSync(twin).equals(fs.readFileSync(same))) throw new Error(`${twin} is no longer a copy: take it out of the list here and in audio.ts`);
    fs.rmSync(twin);
  }
  for (const d of ['audio', 'music']) for (const f of fs.readdirSync(`${root}/${d}`)) if (f.endsWith('.mp3')) untag(`${root}/${d}/${f}`);
}
