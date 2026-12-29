// Generates every SVG under assets/art and docs/ASSET_LOG.md. Run: npm run art
// All art is original vector geometry authored in tools/art/*.js. No third-party assets.
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWellFormed } from './lib/xml.js';
import { STATES, characterSvg, CHARS } from './art/chars.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets', 'art');
export const manifest = []; // { path, group, desc }

export function emit(rel, svg, group, desc) {
  const err = checkWellFormed(svg);
  if (err) throw new Error(`${rel}: ${err}`);
  if (svg.includes('\u2014')) throw new Error(`${rel}: em dash`);
  const full = join(OUT, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, svg);
  manifest.push({ path: `assets/art/${rel}`, group, desc });
}

async function main() {
  rmSync(OUT, { recursive: true, force: true });
  for (const id of Object.keys(CHARS)) {
    for (const st of STATES) {
      emit(`models/${id}_${st}.svg`, characterSvg(id, st), 'AI model characters', `${id} character, ${st} state`);
      emit(`models/${id}_${st}_still.svg`, characterSvg(id, st, { still: true }), 'AI model characters', `${id} character, ${st} state, no animation (Reduce motion setting)`);
    }
  }
  const mods = await Promise.all(['./art/icons.js', './art/cards.js', './art/brand.js'].map((p) => import(p).catch((e) => (e.code === 'ERR_MODULE_NOT_FOUND' ? null : Promise.reject(e)))));
  for (const m of mods) if (m) m.generate(emit);
  if (process.argv.includes('--log')) (await import('./art/log.js')).writeLog(manifest, ROOT);
  console.log(`generated ${manifest.length} SVG files`);
}
main();
