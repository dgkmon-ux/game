import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { createState } from '../src/core/state.js';
import { createCtx } from '../src/core/tick.js';
import * as A from '../src/core/actions.js';
import * as G from '../src/core/gamble.js';
import { createStorage, BACKUP_KEY } from '../src/ui/storage.js';
import { exposeDebug } from '../src/ui/debug.js';
import { DATA } from '../src/data/index.js';
import { ACHIEVEMENTS } from '../src/data/achievements.js';
import { readFileSync, existsSync } from 'node:fs';
import { createApp } from '../src/ui/app.js';
import { writeAppId } from '../tools/build.js';
import { createFakeDocument, createTimers, byText } from './helpers/fakedom.js';
import { FakeAudioContext } from './helpers/fakeaudio.js';

const require = createRequire(import.meta.url);
const { createSteam, readAppId } = require('../electron/steam.js');

const fakeLocal = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
const stateWith = (cash) => { const s = createState(3); s.cash = cash; return s; };

test('issue 1: the newer of localStorage and the disk mirror wins', () => {
  let disk = null;
  const host = { writeSave: (j) => { disk = j; }, readSave: () => disk };
  const a = createStorage({ local: fakeLocal(), host });
  a.save(stateWith(500), 2000); // another machine saved later, its disk file synced here
  const cloud = disk;
  const localB = fakeLocal();
  const b = createStorage({ local: localB, host: { writeSave() {}, readSave: () => null } });
  b.save(stateWith(100), 1000); // stale local state
  const merged = createStorage({ local: localB, host: { readSave: () => cloud } });
  const r = merged.load();
  assert.equal(r.state.cash, 500);
  assert.equal(r.savedAt, 2000);
  // and the reverse: a stale cloud file loses
  const stale = createStorage({ local: localB, host: { readSave: () => JSON.stringify({ savedAt: 10, save: JSON.stringify(stateWith(1)) }) } });
  assert.equal(stale.load().state.cash, 100);
  // a bare save from an older build still loads when it is the only copy
  const legacy = createStorage({ local: fakeLocal(), host: { readSave: () => JSON.stringify(stateWith(7)) } });
  assert.equal(legacy.load().state.cash, 7);
});

test('issue 2: Steam has no Spacewar fallback', () => {
  assert.equal(readAppId({}, '/nonexistent/steam-appid.json'), null);
  assert.equal(readAppId({ STEAM_APP_ID: '480' }, '/nonexistent'), 480);
  assert.equal(readAppId({ STEAM_APP_ID: 'abc' }, '/nonexistent'), null);
  const dir = mkdtempSync(join(tmpdir(), 'appid-'));
  try {
    const f = join(dir, 'steam-appid.json'); writeFileSync(f, JSON.stringify({ appId: 123456 }));
    assert.equal(readAppId({}, f), 123456);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  let inited = null;
  const mod = { init: (id) => { inited = id; return { achievement: { activate: () => true } }; } };
  const off = createSteam({ load: () => mod, appId: null });
  assert.equal(off.available, false);
  assert.equal(inited, null, 'init is never called without an id');
  assert.equal(off.unlock('ACH_X'), false);
  const on = createSteam({ load: () => mod, appId: 99 });
  assert.equal(on.available, true); assert.equal(inited, 99);
});

test('issue 3: an unreadable or newer save is backed up and reported', () => {
  const local = fakeLocal();
  local.setItem('singularity-inc.save', '{"version":999}');
  const st = createStorage({ local });
  assert.equal(st.load(), null);
  assert.equal(local.getItem(BACKUP_KEY), '{"version":999}');
  const err = st.takeLoadError();
  assert.match(err.reason, /newer/);
  assert.equal(st.takeLoadError(), null, 'reported once');
  // a corrupt local save does not hide a good disk copy
  const good = JSON.stringify({ savedAt: 1, save: JSON.stringify(stateWith(42)) });
  const l2 = fakeLocal(); l2.setItem('singularity-inc.save', '{trunc');
  const st2 = createStorage({ local: l2, host: { readSave: () => good } });
  assert.equal(st2.load().state.cash, 42);
  // ...but the corrupt copy is backed up and reported as recovered, since the next save overwrites it
  assert.equal(l2.getItem(BACKUP_KEY), '{trunc');
  const e2 = st2.takeLoadError();
  assert.equal(e2.recovered, true); assert.equal(e2.from, 'local');
  // a clean first run has nothing to report
  const st3 = createStorage({ local: fakeLocal() });
  assert.equal(st3.load(), null); assert.equal(st3.takeLoadError(), null);
});

test('issue 4: New Game overwrites the disk mirror', () => {
  let disk = null;
  const host = { writeSave: (j) => { disk = j; }, readSave: () => disk };
  const mk = () => createApp({ doc: createFakeDocument(), local: fakeLocal(), host, raf: () => 0, AudioContext: FakeAudioContext, setTimeout: () => 0 });
  const app = mk(); app.start();
  app.state.cash = 999; app.save();
  assert.equal(JSON.parse(JSON.parse(disk).save).cash, 999);
  app.newGame();
  assert.notEqual(JSON.parse(JSON.parse(disk).save).cash, 999);
  assert.notEqual(app.state.cash, 999);
});

test('v2 issue 1: the load-error toast stays until dismissed', () => {
  const local = fakeLocal(); local.setItem('singularity-inc.save', '{trunc');
  const timers = createTimers();
  const doc = createFakeDocument();
  const app = createApp({ doc, local, raf: () => 0, AudioContext: FakeAudioContext, setTimeout: timers.setTimeout });
  app.start();
  const root = doc.getElementById('toasts');
  assert.match(root.textContent, /could not be read/);
  timers.flush();
  assert.match(root.textContent, /could not be read/, 'still on screen after the normal toast lifetime');
  const dismiss = byText(root, 'button', /Dismiss/)[0];
  dismiss.click();
  assert.doesNotMatch(root.textContent, /could not be read/);
  // a normal toast still expires
  app.toast('hello', 'info'); timers.flush();
  assert.doesNotMatch(root.textContent, /hello/);
});

test('v2 issue 2: the build writes the Steam app id and release builds require it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'build-'));
  try {
    const f = join(dir, 'steam-appid.json');
    const ok = writeAppId({ env: { STEAM_APP_ID: '123456' }, file: f });
    assert.equal(ok.written, true);
    assert.equal(readAppId({}, f), 123456, 'the bridge reads what the build wrote');
    const f2 = join(dir, 'none.json');
    const dev = writeAppId({ env: {}, file: f2 });
    assert.equal(dev.written, false); assert.match(dev.warning, /Steam is disabled/); assert.equal(dev.error, undefined);
    const rel = writeAppId({ env: { STEAM_APP_ID: 'x' }, release: true, file: f2 });
    assert.match(rel.error, /STEAM_APP_ID/); assert.equal(existsSync(f2), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('v2 issue 3: a newer-build cloud save that loses to an older local save is backed up and reported', () => {
  const local = fakeLocal();
  const old = createStorage({ local });
  old.save(stateWith(5), 1000);
  const newer = JSON.stringify({ savedAt: 9000, save: '{"version":999}' });
  const st = createStorage({ local, host: { readSave: () => newer, writeSave() {} } });
  const r = st.load();
  assert.equal(r.state.cash, 5, 'the readable older copy still loads');
  assert.equal(local.getItem(BACKUP_KEY), '{"version":999}');
  const err = st.takeLoadError();
  assert.equal(err.recovered, true); assert.equal(err.from, 'disk');
});

test('v2 issue 5: in-game ACH_POKER_WIN text mentions the fold win', () => {
  const ach = ACHIEVEMENTS.find((a) => a.api === 'ACH_POKER_WIN');
  assert.match(ach.desc, /rival folded/);
});

test('issue 5: Reboot is rejected during the Doom sequence and works after the ending', () => {
  const state = createState(1); const ctx = createCtx(state);
  state.progress = 100; state.doom = { stage: 1, t: 0 };
  assert.equal(A.reboot(state, ctx).reason, 'doom_in_progress');
  assert.ok(state.doom, 'state untouched');
  state.doom = null; state.ending = { id: 'doom' };
  assert.equal(A.reboot(state, ctx).ok, true);
});

test('issue 6: the debug handle is hidden from Electron and from plain pages', () => {
  const mk = (search) => ({ location: { search } });
  const app = {};
  let w = mk(''); assert.equal(exposeDebug(w, app, null), false); assert.equal(w.__singularity, undefined);
  w = mk('?debug'); assert.equal(exposeDebug(w, app, { writeSave() {} }), false); assert.equal(w.__singularity, undefined);
  w = mk('?debug'); assert.equal(exposeDebug(w, app, null), true); assert.equal(w.__singularity, app);
  assert.doesNotMatch(readFileSync(new URL('../src/ui/main.js', import.meta.url), 'utf8'), /window\.__singularity\s*=/);
});

test('issue 6b: poker actions are rejected after an ending', () => {
  const state = createState(1); const ctx = createCtx(state);
  state.ending = { id: 'x' };
  assert.equal(G.pokerAct(state, ctx, { type: 'fold' }).reason, 'game_over');
  assert.equal(G.pokerReroll(state, ctx).reason, 'game_over');
});

test('issue 7: the slots bet window never inverts', () => {
  for (const cash of [1, 1.5, 5, 9.99, 10, 11, 1000]) {
    const state = stateWith(cash); const ctx = createCtx(state);
    const { min, max } = G.betLimits(state, 'cash');
    assert.ok(min <= max, `${cash}: ${min} > ${max}`);
    const r = G.playSlots(state, ctx, { bet: min });
    assert.equal(r.ok, true, `${cash}: ${r.reason}`);
  }
});

test('issue 8: pity wording says refund, not win', () => {
  const ui = readFileSync(new URL('../src/ui/casino.js', import.meta.url), 'utf8');
  assert.doesNotMatch(ui, /guaranteed win|Pity timer paid out/);
  assert.match(ui, /stake refunded/i);
});

test('issue 9: ACH_POKER_WIN doc matches the check', () => {
  const ach = ACHIEVEMENTS.find((a) => a.api === 'ACH_POKER_WIN');
  assert.equal(ach.test.type, 'pokerLowWin');
  const doc = readFileSync(new URL('../docs/STEAM_RELEASE.md', import.meta.url), 'utf8');
  assert.match(doc, /ACH_POKER_WIN[^\n]*rival folded/);
});

test('issue 11: the release doc matches package.json files', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const doc = readFileSync(new URL('../docs/STEAM_RELEASE.md', import.meta.url), 'utf8');
  for (const f of pkg.build.files) assert.ok(doc.includes(f), f);
  assert.doesNotMatch(doc, /files: \["src\/\*\*"/);
  assert.ok(DATA);
});
