import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { fmt, money, duration } from '../src/ui/format.js';
import { createAudio, SFX_NAMES } from '../src/ui/audio.js';
import { drawScene, makeScene, createBackground } from '../src/ui/background.js';
import { createStorage } from '../src/ui/storage.js';
import { TUTORIAL, currentStep, HEAT_NUDGE } from '../src/ui/tutorial.js';
import { effectText, reasonText } from '../src/ui/text.js';
import { checkAchievements } from '../src/core/achievements.js';
import { ACHIEVEMENTS } from '../src/data/achievements.js';
import { ENDINGS } from '../src/data/endings.js';
import { DATA } from '../src/data/index.js';
import { createState } from '../src/core/state.js';
import { createCtx } from '../src/core/tick.js';
import * as A from '../src/core/actions.js';
import { createFakeLocalStorage } from './helpers/fakedom.js';
import { FakeAudioContext } from './helpers/fakeaudio.js';
import { BALANCE } from '../src/data/balance.js';

const require = createRequire(import.meta.url);

test('number formatting covers small, suffixed, scientific and negative values', () => {
  assert.equal(fmt(0), '0'); assert.equal(fmt(7.5), '7.5'); assert.equal(fmt(999), '999');
  assert.equal(fmt(1234), '1.23K'); assert.equal(fmt(1.5e6), '1.50M'); assert.equal(fmt(2.5e9), '2.50B');
  assert.equal(fmt(1.5e6, 'scientific'), '1.50e6'); assert.equal(fmt(-1500), '-1.50K');
  assert.equal(money(1234), '$1.23K'); assert.equal(money(-5), '-$5');
  assert.equal(duration(65), '1m 05s'); assert.equal(duration(3700), '1h 01m'); assert.equal(duration(9), '9s');
  assert.equal(fmt(Infinity), 'Infinity');
});

test('audio: every sound effect schedules nodes on a WebAudio context', () => {
  const a = createAudio({ AudioContext: FakeAudioContext, setInterval: () => 1, clearInterval: () => {} });
  assert.equal(a.available, true);
  for (const name of SFX_NAMES) {
    assert.equal(a.sfx(name), true, name);
    assert.equal(a.lastSfx, name);
  }
  assert.equal(a.sfx('does_not_exist'), false);
});

test('audio: mute and volumes apply, and mute suppresses effects', () => {
  const a = createAudio({ AudioContext: FakeAudioContext, setInterval: () => 1, clearInterval: () => {} });
  a.unlock();
  a.setSettings({ muted: true });
  assert.equal(a.sfx('click'), false);
  a.setSettings({ muted: false, master: 0.3, sfx: 0.5, music: 0.2 });
  assert.equal(a.settings.master, 0.3);
  assert.equal(a.sfx('click'), true);
});

test('audio: higher intensity starts more voices than calm', () => {
  const voices = (intensity) => {
    let pump; let ctxRef;
    class Ctx extends FakeAudioContext { constructor() { super(); ctxRef = this; } }
    const a = createAudio({ AudioContext: Ctx, setInterval: (fn) => { pump = fn; return 1; }, clearInterval: () => {} });
    a.unlock(); a.setIntensity(intensity); a.startMusic();
    for (let i = 0; i < 60; i++) { ctxRef.currentTime += 0.1; pump(); }
    return ctxRef.started;
  };
  assert.ok(voices(0.9) > voices(0.05) * 1.5);
});

test('audio: without WebAudio everything is a safe no-op', () => {
  const a = createAudio({ AudioContext: null });
  assert.equal(a.sfx('click'), false);
  a.startMusic(); a.stopMusic(); a.setSettings({ muted: true });
});

test('background draws every intensity tier and the Doom white-out with a recording context', () => {
  const calls = [];
  const grad = { addColorStop() {} };
  const c = new Proxy({}, { get: (_t, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => grad : (...a) => { calls.push(k); }), set: () => true });
  const sc = makeScene(320, 180);
  assert.ok(sc.buildings.length > 5);
  for (const intensity of [0, 0.3, 0.6, 0.9]) drawScene(c, sc, { t: 3, intensity, doomStage: -1, whiteout: 0, reduced: false });
  const before = calls.length;
  for (let s = 0; s < 5; s++) drawScene(c, sc, { t: 3, intensity: 0.5, doomStage: s, whiteout: s === 4 ? 1 : 0, reduced: false });
  assert.ok(calls.length > before);
  drawScene(c, sc, { t: 3, intensity: 1, doomStage: 4, whiteout: 0.5, reduced: true });
  // no canvas context (tests, headless): the controller does nothing and does not throw
  const bg = createBackground({ canvas: { getContext: () => null }, raf: () => 0, now: () => 0 });
  bg.start(); bg.stop(); bg.set({ intensity: 1 });
});

test('storage: save, load, settings defaults, corrupt data, and disk mirror', () => {
  const local = createFakeLocalStorage();
  const written = [];
  const host = { writeSave: (j) => written.push(j), readSave: () => null };
  const st = createStorage({ local, host });
  assert.equal(st.load(), null);
  const s = createState(3); s.cash = 77;
  assert.equal(st.save(s, 1234), true);
  assert.equal(written.length, 1);
  const back = st.load();
  assert.equal(back.state.cash, 77); assert.equal(back.savedAt, 1234);
  assert.deepEqual(st.loadSettings({ a: 1, b: 2 }), { a: 1, b: 2 });
  st.saveSettings({ b: 5 });
  assert.deepEqual(st.loadSettings({ a: 1, b: 2 }), { a: 1, b: 5 });
  local.setItem('singularity-inc.save', '{"version":999}');
  assert.equal(st.load(), null);
  // falls back to the disk copy when localStorage is empty
  const only = createStorage({ local: createFakeLocalStorage(), host: { readSave: () => JSON.stringify(s) } });
  assert.equal(only.load().state.cash, 77);
  // throwing storage never crashes the game
  const bad = createStorage({ local: { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } } });
  assert.equal(bad.save(s, 1), false); assert.equal(bad.load(), null); bad.clear();
});

test('tutorial walks the first minutes in order and can be skipped', () => {
  const s = createState(1);
  assert.equal(currentStep(s, false).id, 'deploy');
  assert.equal(currentStep(s, true), null);
  s.sectors.support.agents = 3; assert.equal(currentStep(s, false).id, 'upgrade');
  s.upgrades.agents = true; assert.equal(currentStep(s, false).id, 'layoff');
  s.sectors.support.laidOff = 1; assert.equal(currentStep(s, false).id, 'train');
  s.models.claude.level = 2; assert.equal(currentStep(s, false).id, 'casino');
  s.gamble.slots.spins = 1; assert.equal(currentStep(s, false), null);
  assert.equal(TUTORIAL.length, 6);
});

test('Heat nudge: Heat 30+ with an untrained Clod shows a hint even when the tutorial is skipped', () => {
  const s = createState(1);
  s.heat = HEAT_NUDGE.heat - 1;
  assert.equal(currentStep(s, true), null);
  s.heat = HEAT_NUDGE.heat;
  assert.equal(currentStep(s, true).id, 'heat_nudge');
  assert.equal(currentStep(s, false).id, 'heat_nudge');
  assert.match(currentStep(s, true).text, /Train Clod/);
  assert.equal(currentStep(s, true, true), null, 'dismissed');
  s.models.claude.level = HEAT_NUDGE.claudeLevel;
  assert.equal(currentStep(s, true), null);
});

test('UI text covers every effect type used in data and every failure reason in core', () => {
  const types = new Set();
  for (const u of DATA.upgrades) u.effects.forEach((e) => types.add(e.t));
  for (const m of DATA.models) m.skills.forEach((sk) => sk.effects.forEach((e) => types.add(e.t)));
  for (const t of types) assert.notEqual(effectText({ t, v: 1.2 }), t, `no text for ${t}`);
  for (const r of ['cannot_afford', 'sector_locked', 'progress_too_low', 'bet_too_large']) assert.doesNotMatch(reasonText(r), /^Cannot do that/);
});

// ---------------------------------------------------------------- achievements
test('achievements: ids and Steam API names are unique and match the release doc', () => {
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.id)).size, ACHIEVEMENTS.length);
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.api)).size, ACHIEVEMENTS.length);
  const doc = readFileSync(new URL('../docs/STEAM_RELEASE.md', import.meta.url), 'utf8');
  for (const a of ACHIEVEMENTS) { assert.match(a.api, /^ACH_[A-Z_]+$/); assert.ok(doc.includes(a.api), `${a.api} missing from STEAM_RELEASE.md`); assert.ok(!a.name.includes('\u2014')); }
  assert.equal(ACHIEVEMENTS.length, 15);
});

test('achievements unlock from state and from gambling events, once', () => {
  const state = createState(1); const ctx = createCtx(state, DATA);
  assert.deepEqual(checkAchievements(state, DATA).map((a) => a.id), []);
  state.time = 3;
  assert.deepEqual(checkAchievements(state, DATA).map((a) => a.id), ['first_prompt']);
  assert.deepEqual(checkAchievements(state, DATA), []);
  state.cash = 1e9; state.compute = 1e9;
  for (let i = 0; i < 40; i++) A.deploy(state, ctx, 'support');
  A.layoff(state, ctx, 'support');
  assert.ok(checkAchievements(state, DATA).some((a) => a.id === 'first_layoff'));
  for (const m of DATA.models) state.models[m.id].unlocked = true;
  assert.ok(checkAchievements(state, DATA).some((a) => a.id === 'all_models'));
  assert.ok(checkAchievements(state, DATA, { type: 'slots', spin: { jackpot: true } }).some((a) => a.id === 'slots_jackpot'));
  assert.ok(checkAchievements(state, DATA, { type: 'slots', spin: { pity: true } }).some((a) => a.id === 'pity'));
  const win = (hands, reason = 'showdown', winner = 0) => ({ type: 'poker', last: { result: { winner, reason, hands } } });
  assert.equal(checkAchievements(state, DATA, win(['Flush', 'Pair'])).length, 0);
  assert.ok(checkAchievements(state, DATA, win(['Pair', 'High Card'])).some((a) => a.id === 'poker_win'));
});

test('achievements: poker win by fold counts, a loss does not, unrest survival and endings', () => {
  const s1 = createState(1);
  assert.equal(checkAchievements(s1, DATA, { type: 'poker', last: { result: { winner: 1, reason: 'showdown', hands: ['Pair', 'Pair'] } } }).some((a) => a.id === 'poker_win'), false);
  assert.equal(checkAchievements(s1, DATA, { type: 'poker', last: { result: { winner: 0, reason: 'fold', hands: null } } }).some((a) => a.id === 'poker_win'), true);
  const s2 = createState(1); s2.unrest = 100;
  assert.ok(checkAchievements(s2, DATA).some((a) => a.id === 'unrest_max'));
  const s3 = createState(1); s3.unrest = 100; s3.ending = 'uprising';
  assert.equal(checkAchievements(s3, DATA).some((a) => a.id === 'unrest_max'), false);
  const s4 = createState(1);
  for (const e of ENDINGS) { s4.gallery = { ...(s4.gallery ?? {}), [e.id]: true }; }
  const ids = checkAchievements(s4, DATA).map((a) => a.id);
  for (const id of ['end_doom', 'end_bailout', 'end_regulated', 'end_uprising', 'all_endings']) assert.ok(ids.includes(id), id);
});

test('achievements and Weights survive a reboot, and Weights are granted again on the next ending', () => {
  const state = createState(1); const ctx = createCtx(state, DATA);
  state.achievements.first_prompt = true; state.progress = 30; state.lifetimeCash = 4 * BALANCE.weightsCashScale;
  A.reboot(state, ctx);
  assert.equal(state.achievements.first_prompt, true);
  assert.equal(state.weightsClaimed, false);
  state.progress = 30; state.lifetimeCash = 4 * BALANCE.weightsCashScale;
  assert.equal(A.reboot(state, ctx).weightsGained, 2);
});

// ---------------------------------------------------------------- Steam bridge (CommonJS)
test('steam bridge: no-op fallback when steamworks.js is missing, queue replay when it appears', () => {
  const { createSteam } = require('../electron/steam.js');
  const dir = mkdtempSync(join(tmpdir(), 'steam-'));
  try {
    const queueFile = join(dir, 'q.json');
    const none = createSteam({ load: () => { throw new Error('Cannot find module'); }, queueFile });
    assert.equal(none.available, false);
    assert.equal(none.unlock('ACH_REBOOT'), false);
    assert.equal(none.unlock('not valid'), false);
    assert.deepEqual(none.queued, ['ACH_REBOOT']);
    assert.equal(none.flush(), 0);
    assert.ok(existsSync(queueFile));
    const got = [];
    const live = createSteam({ load: () => ({ init: () => ({ achievement: { activate: (id) => { got.push(id); return true; } } }) }), queueFile, appId: 480 });
    assert.equal(live.available, true);
    assert.equal(live.flush(), 1);
    assert.deepEqual(got, ['ACH_REBOOT']);
    assert.equal(live.unlock('ACH_PITY'), true);
    assert.deepEqual(live.queued, []);
    const real = createSteam({}); // real require of steamworks.js fails offline and must not throw
    assert.equal(real.available, false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('electron entry files parse and the preload exposes only the documented host API', () => {
  const pre = readFileSync(new URL('../electron/preload.js', import.meta.url), 'utf8');
  for (const fn of ['readSave', 'writeSave', 'unlockAchievement']) assert.ok(pre.includes(fn));
  const main = readFileSync(new URL('../electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /contextIsolation: true/); assert.match(main, /nodeIntegration: false/); assert.match(main, /sandbox: true/);
});

test('static server refuses path traversal and serves the UI', async () => {
  const { createStaticServer } = await import('../tools/serve.js');
  const root = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
  const srv = createStaticServer(root);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const { port } = srv.address();
  try {
    const ok = await fetch(`http://127.0.0.1:${port}/src/ui/index.html`);
    assert.equal(ok.status, 200); assert.match(await ok.text(), /Singularity Inc\./);
    const css = await fetch(`http://127.0.0.1:${port}/src/ui/styles.css`);
    assert.match(css.headers.get('content-type'), /text\/css/);
    const svg = await fetch(`http://127.0.0.1:${port}/assets/art/brand/logo.svg`);
    assert.match(svg.headers.get('content-type'), /image\/svg/);
    const bad = await fetch(`http://127.0.0.1:${port}/%2e%2e/%2e%2e/etc/passwd`);
    assert.ok([403, 404].includes(bad.status));
    assert.equal((await fetch(`http://127.0.0.1:${port}/nope`)).status, 404);
  } finally { srv.close(); }
});

test('source-mode server: "/" resolves to a document whose relative styles.css and main.js load (regression: white screen)', async () => {
  const { createStaticServer } = await import('../tools/serve.js');
  const root = fileURLToPath(new URL('..', import.meta.url));
  for (const dir of [root, root.replace(/[\\/]$/, '')]) {
    const srv = createStaticServer(dir);
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${srv.address().port}`;
    try {
      const page = await fetch(`${base}/`); // follows the redirect; page.url is the final document URL
      assert.equal(page.status, 200);
      const html = await page.text();
      for (const name of ['styles.css', 'main.js']) assert.ok(html.includes(`"${name}"`));
      for (const m of html.matchAll(/(?:href|src)="([^"#:]+)"/g)) {
        const r = await fetch(new URL(m[1], page.url));
        assert.equal(r.status, 200, `${m[1]} -> ${new URL(m[1], page.url).pathname}`);
        await r.arrayBuffer();
      }
    } finally { srv.close(); }
  }
});

test('build script produces dist with resolving references', async () => {
  const { build } = await import('../tools/build.js');
  const { errors, files } = build();
  assert.deepEqual(errors, []);
  assert.ok(files > 100);
  const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  assert.match(html, /src="src\/ui\/main\.js"/);
  assert.match(html, /href="src\/ui\/styles\.css"/);
  assert.ok(existsSync(new URL('../dist/assets/art/brand/logo.svg', import.meta.url)));
});
