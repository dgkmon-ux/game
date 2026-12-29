import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/ui/app.js';
import { DATA } from '../src/data/index.js';
import { createState } from '../src/core/state.js';
import { serialize } from '../src/core/save.js';
import { cardName } from '../src/core/poker.js';
import { pokerView } from '../src/ui/views.js';
import { art } from '../src/ui/assets.js';
import { createFakeDocument, createFakeLocalStorage, createTimers, findAll, byText } from './helpers/fakedom.js';
import { FakeAudioContext } from './helpers/fakeaudio.js';

function boot({ saved = null, nowMs = 1_000_000_000, host = null } = {}) {
  const doc = createFakeDocument();
  const local = createFakeLocalStorage();
  if (saved) { local.setItem('singularity-inc.save', serialize(saved.state)); local.setItem('singularity-inc.meta', JSON.stringify({ savedAt: saved.savedAt })); }
  const timers = createTimers();
  const clock = { t: nowMs };
  const unlocked = [];
  const app = createApp({
    doc, local, host: host ?? { unlockAchievement: (a) => unlocked.push(a) }, now: () => clock.t, raf: () => 0,
    setTimeout: timers.setTimeout, AudioContext: FakeAudioContext, win: null,
  });
  app.start();
  return { app, doc, local, timers, clock, unlocked };
}
const text = (el) => el.textContent;
const buttons = (root, re) => byText(root, 'button', re);
const imgs = (root) => findAll(root, (n) => n.tagName === 'IMG').map((n) => n.getAttribute('src'));

test('every tab renders without throwing and shows its content', () => {
  const { app, doc } = boot();
  const root = doc.getElementById('app');
  assert.match(text(root), /Singularity Inc\./);
  for (const tab of app.tabs) {
    app.setTab(tab);
    app.render();
  }
  app.setTab('ops'); assert.match(text(root), /Customer Support/); assert.match(text(root), /Clod/);
  app.setTab('research'); assert.match(text(root), /Data Center I/);
  app.setTab('casino'); assert.match(text(root), /Token Slots/); assert.match(text(root), /Venture Poker/);
  app.setTab('trophies'); assert.match(text(root), /0 of 15 unlocked/);
});

test('buttons dispatch core actions, and the UI only reads state', () => {
  const { app, doc } = boot();
  const root = doc.getElementById('app');
  app.state.cash = 1e6; app.state.compute = 1e5;
  const deploy = buttons(root, /^Automate/)[0];
  deploy.click();
  assert.equal(app.state.sectors.support.agents, 1);
  app.render();
  assert.match(text(root), /1\/40 agents/);
  const train = buttons(root, /^Train/)[0];
  app.state.dataPts = 1e4;
  train.click();
  assert.equal(app.state.models.claude.level, 2);
  // a failing action surfaces a toast and does not change state
  const cash = app.state.cash;
  app.state.sectors.exec.agents = 0;
  const r = app.do('deploy', 'exec');
  assert.equal(r.ok, false);
  assert.equal(app.state.cash, cash);
});

test('locked sectors and models show why they are locked', () => {
  const { doc } = boot();
  assert.match(text(doc.getElementById('app')), /Locked\. Needs/);
});

test('layoff pays out, stamps, and unlocks an achievement toast and the Steam bridge', () => {
  const { app, doc, unlocked } = boot();
  app.state.cash = 1e6; app.state.compute = 1e5;
  for (let i = 0; i < 40; i++) app.do('deploy', 'support');
  const before = app.state.cash;
  const res = app.do('layoff', 'support');
  assert.equal(res.ok, true);
  assert.ok(app.state.cash > before);
  assert.ok(app.state.achievements.first_layoff);
  assert.ok(unlocked.includes('ACH_FIRST_LAYOFF'));
  assert.match(text(doc.getElementById('toasts')), /Restructuring/);
});

test('simulated play: many frames across all tabs never throw', () => {
  const { app } = boot();
  app.state.cash = 5e5; app.state.compute = 5e4;
  let t = 0;
  for (let i = 0; i < 2400; i++) {
    t += 250;
    app.frame(t);
    if (i % 100 === 0) {
      for (const d of DATA.sectors) app.do('deploy', d.id);
      app.setTab(app.tabs[(i / 100) % 4]);
    }
    if (app.state.pendingEvent) app.do('resolveEvent', DATA.events.find((e) => e.id === app.state.pendingEvent).choices[0].id);
  }
  assert.ok(app.state.time > 500);
});

test('pending events open a modal that resolves through the core', () => {
  const { app, doc } = boot();
  app.state.pendingEvent = 'strike_vote';
  app.step(0.25);
  const modal = doc.getElementById('modal-root');
  assert.match(text(modal), /Strike Vote/);
  buttons(modal, /Ignore it/)[0].click();
  assert.equal(app.state.pendingEvent, null);
  app.step(0.25);
  assert.equal(modal.children.length, 0);
});

test('settings modal toggles accessibility flags and persists them', () => {
  const { app, doc, local } = boot();
  app.emit('settings-open');
  const modal = doc.getElementById('modal-root');
  assert.match(text(modal), /Colour-blind mode/);
  const cb = findAll(modal, (n) => n.tagName === 'INPUT' && n.getAttribute('type') === 'checkbox')[2];
  cb.checked = true; cb.dispatch('change');
  assert.equal(app.settings.colorblind, true);
  assert.equal(doc.body.dataset.cb, '1');
  assert.match(local.getItem('singularity-inc.settings'), /"colorblind":true/);
  app.set({ reducedMotion: true, largeText: true });
  assert.equal(doc.body.dataset.reduced, '1');
  assert.equal(doc.body.dataset.large, '1');
});

test('Reduce motion swaps every model portrait to its still SVG, and back', () => {
  const { app, doc } = boot();
  const root = doc.getElementById('app');
  app.setTab('ops');
  const models = () => imgs(root).filter((s) => s.includes('/models/'));
  app.render();
  assert.equal(models().length, DATA.models.length);
  assert.ok(models().every((s) => !s.endsWith('_still.svg')));
  app.set({ reducedMotion: true });
  app.render();
  assert.ok(models().every((s) => s.endsWith('_still.svg')), models().join());
  for (const s of models()) assert.ok(existsSync(fileURLToPath(s)), s);
  app.set({ reducedMotion: false });
  app.render();
  assert.ok(models().every((s) => !s.endsWith('_still.svg')));
});

test('Frontier Training Run: research button spends Cash and Compute for Progress', () => {
  const { app, doc } = boot();
  const root = doc.getElementById('app');
  app.setTab('research');
  app.render();
  const btn = () => findAll(root, (n) => n.tagName === 'BUTTON' && /Frontier Training Run/.test(n.textContent))[0];
  assert.ok(btn());
  assert.match(text(btn()), /Needs 10% Singularity/);
  app.state.progress = 20; app.state.cash = 1e9; app.state.compute = 1e8;
  app.render();
  btn().click();
  assert.equal(app.state.trainingRuns, 1);
  assert.ok(Math.abs(app.state.progress - (20 + DATA.frontierRun.progress)) < 1e-9);
  app.render();
  assert.match(text(btn()), /Runs 1\/20/);
});

test('Share Buyback: research button is locked until The Final Button, then spends a slice of income', () => {
  const { app, doc } = boot();
  const root = doc.getElementById('app');
  app.setTab('research');
  app.render();
  const btn = () => findAll(root, (n) => n.tagName === 'BUTTON' && /Share Buyback/.test(n.textContent))[0];
  assert.ok(btn());
  assert.match(text(btn()), /Needs The Final Button/);
  app.state.upgrades.final_button = true; app.state.progress = 90; app.state.cash = 1e12;
  app.render();
  assert.match(text(btn()), /Bought 0/);
  btn().click();
  assert.equal(app.state.buybacks, 1);
  assert.ok(app.state.cash < 1e12);
  app.render();
  assert.match(text(btn()), /Bought 1/);
});

test('Heat nudge: shows after the tutorial was skipped, and "Got it" dismisses it for good', () => {
  const { app, doc } = boot();
  const root = doc.body ?? doc.getElementById('app');
  app.set({ tutorialSkipped: true });
  app.state.heat = 45;
  app.render();
  const tip = () => findAll(root, (n) => n.classList?.contains('tutorial'))[0];
  assert.ok(tip(), 'tutorial element');
  assert.ok(!tip().classList.contains('hidden'));
  assert.match(text(tip()), /Train Clod/);
  const got = findAll(tip(), (n) => n.tagName === 'BUTTON')[0];
  assert.equal(text(got), 'Got it');
  got.click();
  app.render();
  assert.ok(tip().classList.contains('hidden'));
  assert.equal(app.settings.heatNudgeDismissed, true);
});

test('keyboard shortcuts: space pauses, number keys switch tabs, m mutes', () => {
  const { app } = boot();
  const key = (k) => app.onKey({ key: k, target: { tagName: 'BODY' } });
  assert.equal(key(' '), true); assert.equal(app.paused, true);
  const t0 = app.state.time; app.step(5); assert.equal(app.state.time, t0);
  key(' '); assert.equal(app.paused, false);
  key('3'); assert.equal(app.tab, 'casino');
  key('m'); assert.equal(app.settings.muted, true);
  assert.equal(app.onKey({ key: 'm', target: { tagName: 'INPUT' } }), false);
});

test('welcome-back screen reports offline gains and respects the cap', () => {
  const s = createState(1);
  s.sectors.support.agents = 10;
  const { app, doc } = boot({ saved: { state: s, savedAt: 1_000_000_000 - 3 * 3600 * 1000 }, nowMs: 1_000_000_000 });
  assert.match(text(doc.getElementById('modal-root')), /Welcome back/);
  assert.ok(app.welcome.cash > 0);
  assert.equal(app.welcome.capped, true);
});

test('save and load round trip through storage; corrupt saves start a fresh game', () => {
  const { app, local } = boot();
  app.state.cash = 12345;
  assert.equal(app.save(), true);
  const again = boot({ saved: { state: JSON.parse(local.getItem('singularity-inc.save')), savedAt: 1_000_000_000 } });
  assert.equal(again.app.state.cash, 12345);
  local.setItem('singularity-inc.save', '{not json');
  const fresh = createApp({ doc: createFakeDocument(), local, raf: () => 0, AudioContext: FakeAudioContext, setTimeout: () => 0 });
  fresh.start();
  assert.equal(fresh.state.cash, 100);
  const exp = app.exportSave();
  assert.equal(app.importSave(exp).ok, true);
  assert.equal(app.importSave('nope').ok, false);
});

test('Doom sequence shows overlay stages, then the ending screen, then reboot works', () => {
  const { app, doc } = boot();
  app.state.upgrades.final_button = true;
  app.state.progress = 100;
  app.emit('askFinal');
  const modal = doc.getElementById('modal-root');
  buttons(modal, /Press it/)[0].click();
  assert.ok(app.state.doom);
  app.step(0.5);
  assert.match(text(doc.getElementById('doom')), /Stage 1 of 5/);
  for (let i = 0; i < 200 && !app.state.ending; i++) app.step(0.5);
  assert.equal(app.state.ending, 'doom');
  assert.match(text(modal), /Ending: Doom/);
  assert.match(text(modal), /optimize everything/);
  assert.ok(app.state.achievements.end_doom);
  buttons(modal, /Reboot and try again/)[0].click();
  assert.equal(app.state.ending, null);
  assert.equal(app.state.runs, 1);
  assert.ok(app.state.weights > 0);
  assert.ok(app.state.achievements.reboot);
});

test('every image the UI renders resolves to an existing file', () => {
  const { app, doc } = boot();
  app.state.models.codex.unlocked = true;
  const seen = new Set();
  for (const tab of app.tabs) { app.setTab(tab); app.render(); imgs(doc.getElementById('app')).forEach((s) => seen.add(s)); }
  assert.ok(seen.size > 30);
  for (const src of seen) {
    assert.match(src, /^file:/);
    assert.ok(existsSync(fileURLToPath(src)), `missing asset ${src}`);
  }
});

test('each model renders a distinct character image', () => {
  const { app, doc } = boot();
  app.setTab('ops');
  const files = DATA.models.map((m) => readFileSync(fileURLToPath(art.model(m.id, 'idle')), 'utf8'));
  assert.equal(new Set(files).size, 4);
  const shown = imgs(doc.getElementById('app')).filter((s) => /models\//.test(s));
  assert.equal(new Set(shown).size, 4);
});

// ---------------------------------------------------------------- poker privacy
function startHand(app, rival = 'megacorp') {
  app.state.cash = 100000;
  const res = app.do('pokerSit', { buyIn: 1000, rivalId: rival });
  assert.equal(res.ok, true);
  return app.state.gamble.poker.hand;
}

test('poker view never exposes the rival hole card 1 or the deck while a hand is live', () => {
  assert.equal(pokerView(null), null);
  const { app } = boot({});
  const hand = startHand(app);
  if (!hand) return; // rival folded immediately; covered by the next test
  const v = pokerView(hand);
  const json = JSON.stringify(v);
  assert.equal('deck' in v, false);
  assert.equal(v.rivalHole, null);
  assert.ok(!json.includes('deck'));
  assert.equal(v.hole.length, 2);
});

test('poker UI renders no rival or deck card images before showdown', () => {
  for (let seed = 0; seed < 12; seed++) {
    const { app, doc } = boot();
    app.state.rngState = 1000 + seed * 77;
    const hand = startHand(app, ['megacorp', 'initech', 'globex'][seed % 3]);
    if (!hand) continue;
    app.setTab('casino'); app.render();
    const root = doc.getElementById('app');
    const shown = new Set(imgs(root));
    const secret = [...hand.hole[1], ...hand.deck].map((c) => art.card(c));
    for (const url of secret) assert.ok(!shown.has(url), `secret card leaked: ${url}`);
    assert.ok(shown.has(art.card(hand.hole[0][0])), 'own card is shown');
    assert.ok(shown.has(art.cardBack()), 'rival cards render as backs');
    // the rendered text and attributes must not name hidden cards either
    const dump = JSON.stringify(findAll(root, () => true).map((n) => n.attributes));
    for (const c of [...hand.hole[1], ...hand.deck]) assert.ok(!dump.includes(`/cards/${cardName(c)}.svg`));
  }
});

test('poker reveals the rival cards only after a showdown, never after a fold', () => {
  let sawShowdown = false; let sawFold = false;
  for (let seed = 0; seed < 60 && !(sawShowdown && sawFold); seed++) {
    const { app, doc } = boot();
    app.state.rngState = 5000 + seed * 131;
    app.state.cash = 100000;
    const sit = app.do('pokerSit', { buyIn: 1000, rivalId: 'initech' });
    let finalHand = sit.hand;
    let guard = 0;
    while (app.state.gamble.poker.hand && guard++ < 30) {
      const legal = pokerView(app.state.gamble.poker.hand).legal;
      const type = legal.includes('fold') && seed % 2 === 0 ? 'fold' : legal.includes('check') ? 'check' : 'call';
      finalHand = app.do('pokerAct', { type }).hand;
    }
    assert.ok(finalHand.result, 'hand finished');
    app.setTab('casino'); app.render();
    const shown = new Set(imgs(doc.getElementById('app')));
    const rivalUrls = finalHand.hole[1].map((c) => art.card(c));
    if (finalHand.result.reason === 'showdown') { sawShowdown = true; rivalUrls.forEach((u) => assert.ok(shown.has(u), 'showdown reveals rival cards')); assert.equal(pokerView(finalHand).rivalHole.length, 2); }
    else { sawFold = true; rivalUrls.forEach((u) => assert.ok(!shown.has(u), 'fold keeps rival cards hidden')); assert.equal(pokerView(finalHand).rivalHole, null); }
  }
  assert.ok(sawShowdown && sawFold, 'exercised both outcomes');
});

test('slots: spinning through the UI pays through the core and animates with queued timers', () => {
  const { app, doc, timers } = boot();
  app.state.cash = 10000;
  app.setTab('casino'); app.render();
  const spin = buttons(doc.getElementById('app'), /^SPIN$/)[0];
  spin.click();
  assert.equal(app.state.gamble.slots.spins, 1);
  timers.flush(500);
  assert.match(text(doc.getElementById('app')), /Bet \$/);
  const reels = findAll(doc.getElementById('app'), (n) => n.classList.contains('reel-img'));
  assert.equal(reels.length, 3);
  // pity counters are always visible
  assert.match(text(doc.getElementById('app')), /Pity: stake refunded after/);
});

test('Codex reveals slot odds in the UI only once unlocked', () => {
  const { app, doc } = boot();
  app.setTab('casino'); app.render();
  assert.doesNotMatch(text(doc.getElementById('app')), /reports: win chance/);
  app.state.models.codex.unlocked = true; app.render();
  assert.match(text(doc.getElementById('app')), /reports: win chance/);
});

test('the Final Button panel stays hidden until the upgrade is owned', () => {
  const { app, doc } = boot();
  const box = findAll(doc.getElementById('app'), (n) => n.classList.contains('final-box'))[0];
  assert.equal(box.classList.contains('hidden'), true);
  app.state.upgrades.final_button = true; app.render();
  assert.equal(box.classList.contains('hidden'), false);
});
