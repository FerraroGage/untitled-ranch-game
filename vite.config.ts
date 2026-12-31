import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import fs from 'node:fs'; import path from 'node:path';
import { shrink } from './tools/shrink.mjs';
/** Writes the offline worker with a fingerprint for every file, so an update only downloads what changed. */
const offline = (): Plugin => ({ name: 'offline', apply: 'build', async closeBundle() {
  await shrink('dist');
  const root = 'dist', list: Record<string, string> = {}; const walk = (d: string) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (!/sw\.js$|share\.jpg$|licenses|\.nojekyll/.test(p)) list[path.relative(root, p).replaceAll('\\', '/')] = createHash('sha256').update(fs.readFileSync(p)).digest('hex').slice(0, 10); } }; walk(root);
  fs.writeFileSync(`${root}/sw.js`, `const FILES=${JSON.stringify(list)};\n${fs.readFileSync('src/sw.js', 'utf8')}`); fs.writeFileSync(`${root}/.nojekyll`, '');
} });
export default defineConfig({ base: './', plugins: [offline()], build: { target: 'es2022', chunkSizeWarningLimit: 2000 }, server: { host: true, port: 5177, strictPort: true } });
