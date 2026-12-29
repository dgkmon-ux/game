// Builds dist/: copies src and assets, writes dist/index.html, and validates every reference.
// Zero dependencies. Run: npm run build
// dist mirrors the repo layout (dist/src/..., dist/assets/...) so relative URLs in modules, CSS and HTML work unchanged.
import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, posix, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkWellFormed } from './lib/xml.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const errors = [];
const fail = (m) => errors.push(m);

function walk(dir, out = []) {
  for (const n of readdirSync(dir)) { const p = join(dir, n); statSync(p).isDirectory() ? walk(p, out) : out.push(p); }
  return out;
}
const isExternal = (u) => /^(https?:|data:|#|mailto:)/.test(u);

/** Checks `url` (relative to the file at `from`) points at an existing file inside `base`. */
function checkRef(base, from, url, kind) {
  if (isExternal(url)) { if (/^https?:/.test(url)) fail(`${relative(base, from)}: external ${kind} reference ${url}`); return; }
  const clean = url.split('#')[0].split('?')[0];
  if (!clean) return;
  const target = resolve(dirname(from), clean);
  if (!existsSync(target)) fail(`${relative(base, from)}: ${kind} reference "${url}" does not exist`);
}

/**
 * Writes electron/steam-appid.json from STEAM_APP_ID (the file electron/steam.js reads).
 * A release build (RELEASE=1 or --release) with no valid id is an error; a dev build warns and leaves Steam disabled.
 * Without a valid id any stale file is deleted. Returns { appId, written, removed, warning, error }.
 */
export function writeAppId({ env = process.env, release = false, file = join(ROOT, 'electron', 'steam-appid.json') } = {}) {
  const id = Number(env.STEAM_APP_ID);
  if (Number.isInteger(id) && id > 0) {
    writeFileSync(file, JSON.stringify({ appId: id }) + '\n');
    return { appId: id, written: true };
  }
  // A stale id from an earlier build must not ship in a build that has none.
  const removed = existsSync(file);
  if (removed) rmSync(file, { force: true });
  if (release) return { appId: null, written: false, removed, error: 'release build needs STEAM_APP_ID (a positive integer); without it Steam is disabled in the shipped game' };
  return { appId: null, written: false, removed, warning: 'STEAM_APP_ID is not set: Steam is disabled in this build and achievements are only queued locally' };
}

export function build() {
  rmSync(DIST, { recursive: true, force: true });
  mkdirSync(DIST, { recursive: true });
  cpSync(join(ROOT, 'src'), join(DIST, 'src'), { recursive: true });
  cpSync(join(ROOT, 'assets'), join(DIST, 'assets'), { recursive: true });

  // dist/index.html: the UI html with URLs rewritten from src/ui/ to the dist root.
  const uiDir = join(DIST, 'src', 'ui');
  let html = readFileSync(join(uiDir, 'index.html'), 'utf8');
  html = html.replace(/(href|src)="([^"]+)"/g, (m, attr, url) => {
    if (isExternal(url)) return m;
    const rel = relative(DIST, resolve(uiDir, url)).split(sep).join(posix.sep);
    return `${attr}="${rel}"`;
  });
  writeFileSync(join(DIST, 'index.html'), html);

  // ---- validation
  for (const [file, label] of [[join(DIST, 'index.html'), 'html'], [join(uiDir, 'index.html'), 'html']]) {
    for (const m of readFileSync(file, 'utf8').matchAll(/(?:href|src)="([^"]+)"/g)) checkRef(DIST, file, m[1], label);
  }
  for (const f of walk(join(DIST, 'src'))) {
    const text = readFileSync(f, 'utf8');
    if (f.endsWith('.js')) {
      for (const m of text.matchAll(/(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
        const spec = m[1] ?? m[2];
        if (spec.startsWith('.')) checkRef(DIST, f, spec, 'import');
      }
      for (const m of text.matchAll(/new URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url/g)) checkRef(DIST, f, m[1], 'asset base');
    }
    if (f.endsWith('.css')) for (const m of text.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) checkRef(DIST, f, m[1], 'css url');
    if (text.includes('\u2014')) fail(`${relative(DIST, f)}: contains an em dash`);
  }
  for (const f of walk(join(DIST, 'assets'))) {
    if (f.endsWith('.svg')) { const err = checkWellFormed(readFileSync(f, 'utf8')); if (err) fail(`${relative(DIST, f)}: malformed SVG (${err})`); }
  }
  return { errors, files: walk(DIST).length };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { errors: errs, files } = build();
  const rel = process.env.RELEASE === '1' || process.argv.includes('--release');
  const idRes = writeAppId({ release: rel });
  if (idRes.error) errs.push(idRes.error);
  if (idRes.warning) console.warn(`warning: ${idRes.warning}`);
  if (errs.length) { console.error(`Build failed with ${errs.length} problem(s):\n${errs.map((e) => `  - ${e}`).join('\n')}`); process.exit(1); }
  console.log(`dist/ ready: ${files} files, all references resolve.`);
}
