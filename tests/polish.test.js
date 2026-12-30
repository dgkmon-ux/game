import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync, utimesSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createStorage, BACKUP_KEY, backupKeys } from '../src/ui/storage.js';
import { writeAppId } from '../tools/build.js';
import { createApp } from '../src/ui/app.js';
import { createFakeDocument } from './helpers/fakedom.js';
import { FakeAudioContext } from './helpers/fakeaudio.js';
import { textPath, textWidth } from '../tools/art/glyphs.js';

const require = createRequire(import.meta.url);
const { rotateBackups, writeSaveWithBackups, readSaveWithFallback } = require('../electron/backup.js');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const fakeLocal = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
const tmp = () => mkdtempSync(join(tmpdir(), 'polish-'));

test('build: a stale electron/steam-appid.json is deleted when the build has no app id, and kept up to date when it has one', () => {
  const dir = tmp();
  try {
    const f = join(dir, 'steam-appid.json');
    writeFileSync(f, JSON.stringify({ appId: 111 }));
    const dev = writeAppId({ env: {}, file: f });
    assert.equal(dev.removed, true); assert.equal(existsSync(f), false);
    writeFileSync(f, JSON.stringify({ appId: 111 }));
    const rel = writeAppId({ env: {}, release: true, file: f });
    assert.ok(rel.error); assert.equal(existsSync(f), false, 'a failed release build must not leave an old id behind');
    writeAppId({ env: { STEAM_APP_ID: '222' }, file: f });
    assert.equal(JSON.parse(readFileSync(f, 'utf8')).appId, 222);
    assert.equal(writeAppId({ env: {}, file: join(dir, 'absent.json') }).removed, false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('disk save rotation is gated on the age of bak1, so a long session of fresh autosaves still gets generations', () => {
  const dir = tmp();
  try {
    const base = join(dir, 'saves', 'slot1');
    const f = `${base}.json`;
    const age = (file, ms) => { const t = (Date.now() - ms) / 1000; utimesSync(file, t, t); };
    const MIN = 60 * 1000;
    assert.equal(writeSaveWithBackups(f, '{"v":"A"}'), true);
    assert.equal(existsSync(`${base}.bak1`), false, 'first write has nothing to back up');
    // The primary is always fresh (autosave), only bak1 ages.
    for (const gen of ['B', 'C', 'D', 'E']) {
      writeSaveWithBackups(f, `{"v":"${gen}"}`);
      if (existsSync(`${base}.bak1`)) age(`${base}.bak1`, 10 * MIN);
    }
    assert.equal(readFileSync(f, 'utf8'), '{"v":"E"}');
    assert.equal(readFileSync(`${base}.bak1`, 'utf8'), '{"v":"D"}');
    assert.equal(readFileSync(`${base}.bak2`, 'utf8'), '{"v":"C"}');
    assert.equal(readFileSync(`${base}.bak3`, 'utf8'), '{"v":"B"}');
    assert.equal(existsSync(`${base}.bak4`), false);
    // Autosaves seconds apart (bak1 is fresh) do not rotate, even though the primary changes.
    writeSaveWithBackups(f, '{"v":"F"}'); writeSaveWithBackups(f, '{"v":"G"}');
    assert.equal(readFileSync(`${base}.bak1`, 'utf8'), '{"v":"E"}', 'bak1 is the copy made just before F');
    assert.equal(readFileSync(`${base}.bak2`, 'utf8'), '{"v":"D"}');
    // A corrupt primary is never copied over a good generation.
    age(`${base}.bak1`, 10 * MIN);
    writeFileSync(f, '{broken');
    assert.equal(rotateBackups(f), false);
    assert.equal(readFileSync(`${base}.bak1`, 'utf8'), '{"v":"E"}');
    assert.equal(rotateBackups(join(dir, 'nothing.json')), false);
    assert.deepEqual(readdirSync(join(dir, 'saves')).filter((n) => n.endsWith('.tmp')), []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('save:read fallback: a missing or corrupt primary reads the newest valid .bak file', () => {
  const dir = tmp();
  try {
    const base = join(dir, 'saves', 'slot1');
    const f = `${base}.json`;
    assert.equal(readSaveWithFallback(f), null);
    writeSaveWithBackups(f, '{"v":1}');
    assert.equal(readSaveWithFallback(f), '{"v":1}');
    writeFileSync(`${base}.bak1`, '{"v":"old1"}'); writeFileSync(`${base}.bak2`, '{"v":"old2"}');
    writeFileSync(f, '{truncated');
    assert.equal(readSaveWithFallback(f), '{"v":"old1"}');
    writeFileSync(`${base}.bak1`, 'garbage');
    assert.equal(readSaveWithFallback(f), '{"v":"old2"}');
    rmSync(f);
    assert.equal(readSaveWithFallback(f), '{"v":"old2"}', 'missing primary also falls back');
    writeFileSync(`${base}.bak2`, 'garbage');
    assert.equal(readSaveWithFallback(f), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('localStorage keeps up to three unreadable-save backups, newest first, without duplicating the same copy', () => {
  const local = fakeLocal();
  const keys = backupKeys();
  assert.deepEqual(keys, [BACKUP_KEY, `${BACKUP_KEY}.2`, `${BACKUP_KEY}.3`]);
  const bad = (txt) => { local.setItem('singularity-inc.save', txt); const st = createStorage({ local }); assert.equal(st.load(), null); st.takeLoadError(); };
  bad('{one'); bad('{two'); bad('{three'); bad('{four');
  assert.deepEqual(keys.map((k) => local.getItem(k)), ['{four', '{three', '{two']);
  bad('{four'); // same corrupt string again must not push the older copies out
  assert.deepEqual(keys.map((k) => local.getItem(k)), ['{four', '{three', '{two']);
});

test('app.later forwards to the host timer unbound (a bare window.setTimeout throws Illegal invocation as a method)', () => {
  const strict = function (fn, ms) { if (this !== undefined) throw new TypeError('Illegal invocation'); return 1; };
  const doc = createFakeDocument();
  const app = createApp({ doc, local: fakeLocal(), setTimeout: strict, raf: () => {}, AudioContext: FakeAudioContext });
  assert.equal(app.later(() => {}, 10), 1);
});

test('brand art draws its text as paths: no <text>, no font-family anywhere in assets', () => {
  const walk = (d, out = []) => { for (const n of readdirSync(d, { withFileTypes: true })) n.isDirectory() ? walk(join(d, n.name), out) : out.push(join(d, n.name)); return out; };
  for (const f of walk(join(ROOT, 'assets'))) {
    const src = readFileSync(f, 'utf8');
    assert.ok(!/<text|font-family/.test(src), `${f} still depends on a font`);
  }
  const css = readFileSync(join(ROOT, 'src', 'ui', 'styles.css'), 'utf8');
  assert.ok(!/@font-face|fonts\.googleapis|url\([^)]*\.(woff2?|ttf|otf)/i.test(css), 'no external or bundled fonts');
});

test('stroke font: every glyph the art uses exists, shrinks to maxWidth and centres', () => {
  const p = textPath('Automate everyone. Then everything, 10 JQKA', { x: 100, y: 50, size: 20, anchor: 'middle', maxWidth: 150 });
  assert.match(p, /^<path d="M/);
  const xs = [...p.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => Number(m[1]));
  assert.ok(Math.max(...xs) - Math.min(...xs) <= 150.5);
  assert.ok(Math.abs((Math.max(...xs) + Math.min(...xs)) / 2 - 100) < 4);
  assert.ok(textWidth('AB', { size: 6 }) < textWidth('ABC', { size: 6 }));
  assert.throws(() => textPath('é', { x: 0, y: 0, size: 10 }));
});
