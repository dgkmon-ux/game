import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWellFormed } from '../tools/lib/xml.js';
import { DATA } from '../src/data/index.js';
import { referencedArt } from '../src/ui/assets.js';
import { characterSvg, STATES, STILL_CSS } from '../tools/art/chars.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const walk = (d, out = []) => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? walk(p, out) : out.push(p); } return out; };
const files = walk(join(ROOT, 'assets')).map((f) => relative(ROOT, f).split(sep).join('/'));
const log = readFileSync(join(ROOT, 'docs', 'ASSET_LOG.md'), 'utf8');

test('the checker itself rejects malformed XML', () => {
  assert.equal(checkWellFormed('<a><b/></a>'), null);
  assert.ok(checkWellFormed('<a><b></a>'));
  assert.ok(checkWellFormed('<a x=1/>'));
  assert.ok(checkWellFormed('<a/><b/>'));
  assert.ok(checkWellFormed('<a>&bad;</a>'));
});

test('every SVG under assets/ is well-formed, has a viewBox and no em dash', () => {
  assert.ok(files.length >= 120);
  for (const f of files) {
    assert.ok(f.endsWith('.svg'), `${f} is not an svg`);
    const src = readFileSync(join(ROOT, f), 'utf8');
    assert.equal(checkWellFormed(src), null, f);
    assert.match(src, /<svg[^>]*viewBox="/, f);
    assert.ok(!src.includes('\u2014'), `${f} has an em dash`);
    assert.ok(!/<script|onload=|href="https?:/i.test(src), `${f} has script or external reference`);
  }
});

test('every asset file is listed in docs/ASSET_LOG.md and every listed file exists', () => {
  for (const f of files) assert.ok(log.includes(`\`${f}\``), `${f} missing from ASSET_LOG.md`);
  for (const m of log.matchAll(/`(assets\/art\/[^`]+)`/g)) assert.ok(existsSync(join(ROOT, m[1])), `${m[1]} listed but missing`);
  assert.match(log, /No third-party assets/);
  assert.ok(!log.includes('\u2014'));
});

test('every art path the UI can request exists', () => {
  for (const p of referencedArt(DATA)) assert.ok(existsSync(join(ROOT, 'assets', 'art', p)), p);
});

test('procedural audio and background sources are logged', () => {
  for (const f of ['src/ui/audio.js', 'src/ui/background.js']) assert.ok(log.includes(f));
});

test('all four models have 4 states and are visually distinct from each other', () => {
  const ids = DATA.models.map((m) => m.id);
  assert.equal(STATES.length, 4);
  const sig = new Set();
  for (const id of ids) {
    const bodies = STATES.map((s) => readFileSync(join(ROOT, `assets/art/models/${id}_${s}.svg`), 'utf8'));
    assert.equal(new Set(bodies).size, 4, `${id} states must differ`);
    assert.equal(bodies[0], characterSvg(id, 'idle'), `${id} idle is stale, run npm run art`);
    sig.add(bodies[0]);
  }
  assert.equal(sig.size, 4);
  // distinct palettes: each character's idle art carries its own signature colour
  const sigColors = { claude: '#d97757', codex: '#3dffa2', grok: '#8b5cf6', gemini: '#4a8bff' };
  for (const id of ids) {
    const mine = readFileSync(join(ROOT, `assets/art/models/${id}_idle.svg`), 'utf8');
    assert.ok(mine.includes(sigColors[id]));
  }
});

test('reduced-motion model variants exist, are current, and switch every animation off inside the SVG', () => {
  for (const id of DATA.models.map((m) => m.id)) {
    for (const st of STATES) {
      const still = readFileSync(join(ROOT, `assets/art/models/${id}_${st}_still.svg`), 'utf8');
      assert.equal(still, characterSvg(id, st, { still: true }), `${id}_${st}_still is stale, run npm run art`);
      // The unconditional override closes the style block (the animated file only has it inside a prefers-reduced-motion query).
      assert.ok(still.includes(`${STILL_CSS}</style>`), `${id}_${st}_still keeps animating`);
      // Same drawing as the animated file, only the override differs.
      assert.equal(still.replace(`${STILL_CSS}</style>`, '</style>'), characterSvg(id, st));
    }
  }
});

test('Steam capsule mockups exist at the required sizes', () => {
  const sizes = { 'capsule_main_616x353': [616, 353], 'capsule_header_460x215': [460, 215], 'capsule_small_231x87': [231, 87], 'capsule_library_600x900': [600, 900], 'hero_3840x1240': [3840, 1240] };
  for (const [name, [w, h]] of Object.entries(sizes)) {
    const src = readFileSync(join(ROOT, `assets/art/brand/${name}.svg`), 'utf8');
    assert.match(src, new RegExp(`viewBox="0 0 ${w} ${h}"`));
  }
});
