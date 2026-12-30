// Zero-dependency static server for playing in a browser. ES modules do not load over file://, so use this instead.
// Usage: npm run serve           (serves dist/ after a build; without dist it serves the source tree and says so)
//        npm run play            (builds dist/ first if it is missing, then serves it)
//        PORT=8080 npm run serve
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, normalize, extname, dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png' };

export function defaultDir() { return existsSync(join(ROOT, 'dist', 'index.html')) ? join(ROOT, 'dist') : ROOT; }

export function createStaticServer(dir = defaultDir()) {
  dir = resolve(dir);
  const sourceMode = dir === resolve(ROOT);
  return createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      // Source mode: src/ui/index.html uses relative URLs (styles.css, main.js), so it must be loaded from its own folder.
      if (p === '/' && sourceMode) { res.writeHead(302, { location: '/src/ui/index.html' }).end(); return; }
      if (p === '/') p = '/index.html';
      const file = normalize(join(dir, p));
      if (file !== dir && !file.startsWith(dir + sep)) { res.writeHead(403).end('Forbidden'); return; }
      if (!(await stat(file)).isFile()) throw new Error('not a file');
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
      res.end(await readFile(file));
    } catch { res.writeHead(404).end('Not found'); }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 8080;
  if (process.argv.includes('--build') && !existsSync(join(ROOT, 'dist', 'index.html'))) {
    console.log('dist/ not found, building...');
    const { build } = await import('./build.js');
    const { errors } = build();
    if (errors.length) { console.error(`Build failed with ${errors.length} problem(s):\n${errors.map((e) => `  - ${e}`).join('\n')}`); process.exit(1); }
  }
  const dir = defaultDir();
  if (dir === ROOT) console.log('No dist/ found: serving the source tree. Run "npm run build" (or use "npm run play") to serve the built game.');
  createStaticServer(dir).listen(port, '127.0.0.1', () => console.log(`Singularity Inc. at http://127.0.0.1:${port}/ (serving ${dir === ROOT ? 'source' : 'dist'})`));
}
