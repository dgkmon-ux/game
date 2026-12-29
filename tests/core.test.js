import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../src/core/rng.js';
import { createState, SAVE_VERSION } from '../src/core/state.js';
import { serialize, deserialize } from '../src/core/save.js';
import { tick, createCtx, runOffline } from '../src/core/tick.js';
import * as A from '../src/core/actions.js';
import {
  costScale, deployCost, upgradeCost, getModifiers, modelEfficiency, teamEfficiency, rates,
  layoffAvailable, humansRatio, geminiBonus, weightsForReboot, modelTrainCost, strikeFactor,
} from '../src/core/economy.js';
import { eventWeights, applyEffects, pickEvent } from '../src/core/events.js';
import { DATA } from '../src/data/index.js';
import { playBot } from './helpers/bot.js';
import { BALANCE } from '../src/data/balance.js';

const setup = (seed = 1) => { const state = createState(seed); return { state, ctx: createCtx(state) }; };
const run = (state, ctx, seconds, dt = 0.25) => { for (let t = 0; t < seconds; t += dt) tick(state, dt, ctx); };

// ---------- rng ----------
test('rng: same seed gives same sequence, different seed differs', () => {
  const a = createRng(42), b = createRng(42), c = createRng(43);
  const sa = Array.from({ length: 20 }, () => a.next());
  const sb = Array.from({ length: 20 }, () => b.next());
  const sc = Array.from({ length: 20 }, () => c.next());
  assert.deepEqual(sa, sb);
  assert.notDeepEqual(sa, sc);
  assert.ok(sa.every((x) => x >= 0 && x < 1));
});

test('rng: state restore resumes the exact sequence; int stays in range and covers it', () => {
  const r = createRng(7);
  r.next(); r.next();
  const saved = r.getState();
  const expect = [r.next(), r.next(), r.next()];
  r.setState(saved);
  assert.deepEqual([r.next(), r.next(), r.next()], expect);
  const seen = new Set();
  for (let i = 0; i < 500; i++) { const v = r.int(3, 6); assert.ok(v >= 3 && v <= 6); seen.add(v); }
  assert.equal(seen.size, 4);
  const hits = Array.from({ length: 10000 }, () => r.chance(0.3)).filter(Boolean).length;
  assert.ok(hits > 2700 && hits < 3300);
});

// ---------- economy ----------
test('costScale is exact and strictly increasing in owned', () => {
  assert.equal(costScale(100, 1.15, 0), 100);
  assert.ok(Math.abs(costScale(100, 1.15, 2) - 132.25) < 1e-9);
  let prev = 0;
  for (let n = 0; n < 60; n++) { const c = costScale(40, 1.15, n); assert.ok(c > prev); prev = c; }
});

test('deploy cost scales 1.15x per agent owned and is monotonic for every sector', () => {
  const { state } = setup();
  for (const s of DATA.sectors) {
    let prev = 0;
    for (let n = 0; n < s.agentsToFull; n++) {
      state.sectors[s.id].agents = n;
      const c = deployCost(state, DATA, s.id);
      assert.ok(c.cash > prev, `${s.id} ${n}`);
      prev = c.cash;
    }
    state.sectors[s.id].agents = 1;
    const c1 = deployCost(state, DATA, s.id).cash;
    state.sectors[s.id].agents = 2;
    assert.ok(Math.abs(deployCost(state, DATA, s.id).cash / c1 - 1.15) < 1e-9);
  }
});

test('model training cost rises per level', () => {
  const { state } = setup();
  let prev = 0;
  for (let l = 1; l < 50; l++) { state.models.claude.level = l; const c = modelTrainCost(state, DATA, 'claude').cash; assert.ok(c > prev); prev = c; }
});

// ---------- tick ----------
test('tick: base income is exactly rate * dt with no agents', () => {
  const { state, ctx } = setup();
  run(state, ctx, 10);
  assert.ok(Math.abs(state.cash - (100 + 5 * 10)) < 1e-6);
  assert.ok(Math.abs(state.compute - (20 + 1 * 10)) < 1e-6);
  assert.ok(Math.abs(state.time - 10) < 1e-9);
});

test('tick: deployed agents raise income by revenuePerAgent * efficiency', () => {
  const { state, ctx } = setup();
  state.sectors.support.agents = 10;
  const r = rates(state, DATA);
  const eff = teamEfficiency(state, DATA, 'support');
  const sup = DATA.sectors.find((x) => x.id === 'support');
  assert.ok(Math.abs(r.cash - (5 + 10 * sup.revenuePerAgent * eff)) < 1e-9);
  assert.ok(Math.abs(r.compute - (1 + 10 * sup.computePerAgent * eff)) < 1e-9);
  const before = state.cash;
  tick(state, 1, ctx);
  assert.ok(Math.abs(state.cash - before - r.cash) < 1e-6);
});

test('tick: determinism, same seed and same actions give identical state', () => {
  const play = (seed) => {
    const { state, ctx } = setup(seed);
    state.sectors.support.agents = 20;
    state.sectors.admin.agents = 20;
    run(state, ctx, 900);
    A.unlockModel(state, ctx, 'codex');
    run(state, ctx, 900);
    return serialize(state);
  };
  assert.equal(play(5), play(5));
  assert.notEqual(play(5), play(6));
});

test('tick: no randomness leaks from Math.random or Date.now', () => {
  const realRandom = Math.random, realNow = Date.now;
  Math.random = () => { throw new Error('Math.random called'); };
  Date.now = () => { throw new Error('Date.now called'); };
  try {
    const { state, ctx } = setup(9);
    state.models.grok.unlocked = true;
    state.sectors.support.agents = 25;
    run(state, ctx, 600);
    A.layoff(state, ctx, 'support');
  } finally { Math.random = realRandom; Date.now = realNow; }
});

test('tick: pending event blocks further events and decays are clamped', () => {
  const { state, ctx } = setup(3);
  state.unrest = 0.001;
  state.pendingEvent = 'strike_vote';
  state.timers.event = 0;
  run(state, ctx, 5);
  assert.equal(state.pendingEvent, 'strike_vote');
  assert.equal(state.unrest, 0);
  assert.equal(state.eventLog.length, 0);
});

// ---------- purchases ----------
test('deploy: pays exact cost, adds an agent, and rejects when unaffordable without changing state', () => {
  const { state, ctx } = setup();
  const c = deployCost(state, DATA, 'support');
  state.cash = c.cash + 1; state.compute = c.compute;
  assert.ok(A.deploy(state, ctx, 'support').ok);
  assert.equal(state.sectors.support.agents, 1);
  assert.ok(Math.abs(state.cash - 1) < 1e-9);
  assert.ok(Math.abs(state.compute) < 1e-9);
  const snap = serialize(state);
  assert.deepEqual(A.deploy(state, ctx, 'support'), { ok: false, reason: 'cannot_afford' });
  assert.equal(serialize(state), snap);
});

test('deploy: locked sectors are rejected until prerequisites reach the threshold', () => {
  const { state, ctx } = setup();
  state.cash = 1e12; state.compute = 1e12;
  assert.equal(A.deploy(state, ctx, 'tech').reason, 'sector_locked');
  state.sectors.admin.agents = 8; // 20% of 40
  assert.ok(A.deploy(state, ctx, 'tech').ok);
  state.sectors.support.agents = 40;
  assert.equal(A.deploy(state, ctx, 'support').reason, 'fully_automated');
});

test('unlockModel: enforces order and cost', () => {
  const { state, ctx } = setup();
  state.cash = 1e9; state.compute = 1e9;
  assert.equal(A.unlockModel(state, ctx, 'gemini').reason, 'previous_model_locked');
  assert.equal(A.unlockModel(state, ctx, 'claude').reason, 'already_unlocked');
  assert.ok(A.unlockModel(state, ctx, 'codex').ok);
  assert.equal(state.cash, 1e9 - 5000);
  state.cash = 100;
  assert.equal(A.unlockModel(state, ctx, 'grok').reason, 'cannot_afford');
});

test('buyUpgrade: prerequisites, cost, model discount on tools, and double purchase', () => {
  const { state, ctx } = setup();
  state.cash = 1e12; state.compute = 1e12;
  assert.equal(A.buyUpgrade(state, ctx, 'dc2').reason, 'prerequisites_missing');
  assert.ok(A.buyUpgrade(state, ctx, 'dc1').ok);
  assert.equal(A.buyUpgrade(state, ctx, 'dc1').reason, 'already_owned');
  assert.ok(A.buyUpgrade(state, ctx, 'dc2').ok);
  assert.equal(A.buyUpgrade(state, ctx, 'rsi4').reason, 'prerequisites_missing');
  assert.equal(A.buyUpgrade(state, ctx, 'nope').reason, 'unknown_upgrade');
  // Codex reduces Tools cost by 15% and leaves other branches alone.
  const before = upgradeCost(state, DATA, 'agents').cash;
  state.models.codex.unlocked = true;
  assert.ok(Math.abs(upgradeCost(state, DATA, 'agents').cash - before * 0.85) < 1e-9);
  assert.equal(upgradeCost(state, DATA, 'ethics_board').cash, 4000);
});

test('buyUpgrade: minProgress gate blocks until progress is high enough', () => {
  const { state, ctx } = setup();
  state.cash = 1e15; state.compute = 1e15;
  for (const id of ['agents', 'rsi1', 'rsi2', 'rsi3']) assert.ok(A.buyUpgrade(state, ctx, id).ok, id);
  assert.equal(A.buyUpgrade(state, ctx, 'rsi4').reason, 'progress_too_low');
  state.progress = 20;
  assert.ok(A.buyUpgrade(state, ctx, 'rsi4').ok);
});

test('upgrade effects change production (Data Center I multiplies Compute)', () => {
  const { state } = setup();
  const before = rates(state, DATA).compute;
  state.upgrades.dc1 = true;
  assert.ok(Math.abs(rates(state, DATA).compute / before - 1.4) < 1e-9);
});

test('trainModel: raises level, charges, respects max level', () => {
  const { state, ctx } = setup();
  const c = modelTrainCost(state, DATA, 'claude');
  state.cash = c.cash; state.compute = c.compute; state.dataPts = c.dataPts;
  assert.ok(A.trainModel(state, ctx, 'claude').ok);
  assert.equal(state.models.claude.level, 2);
  assert.equal(state.cash, 0);
  state.models.claude.level = 50;
  state.cash = 1e15; state.compute = 1e15; state.dataPts = 1e15;
  assert.equal(A.trainModel(state, ctx, 'claude').reason, 'max_level');
  assert.equal(A.trainModel(state, ctx, 'codex').reason, 'locked');
});

// ---------- layoffs ----------
test('layoff: pays humans * payroll * 0.5, adds proportional Unrest, only automated share', () => {
  const { state, ctx } = setup();
  assert.equal(A.layoff(state, ctx, 'support').reason, 'nobody_to_lay_off');
  state.sectors.support.agents = 20; // 50% of 200,000
  assert.equal(layoffAvailable(state, DATA, 'support'), 100000);
  const cash0 = state.cash;
  const res = A.layoff(state, ctx, 'support');
  assert.ok(res.ok);
  assert.equal(res.laidOff, 100000);
  assert.ok(Math.abs(state.cash - cash0 - 100000 * DATA.sectors.find((x) => x.id === 'support').payroll * 0.5) < 1e-6);
  assert.ok(Math.abs(state.unrest - (100000 / 1e6) * 60) < 1e-9);
  assert.ok(state.hype > 0);
  assert.equal(humansRatio(state, DATA), 0.9);
  assert.equal(A.layoff(state, ctx, 'support').reason, 'nobody_to_lay_off');
  state.sectors.support.agents = 40;
  assert.equal(layoffAvailable(state, DATA, 'support'), 100000);
});

test('layoff: Unrest scales with share and Press Office reduces it; Codex increases it', () => {
  const unrestAfter = (tweak) => {
    const { state, ctx } = setup();
    state.sectors.admin.agents = 40;
    tweak(state);
    A.layoff(state, ctx, 'admin');
    return state.unrest;
  };
  const base = unrestAfter(() => {});
  assert.ok(Math.abs(base - 0.18 * 60) < 1e-9);
  assert.ok(Math.abs(unrestAfter((s) => { s.upgrades.press_office = true; }) - base * 0.9) < 1e-9);
  assert.ok(Math.abs(unrestAfter((s) => { s.models.codex.unlocked = true; }) - base * 1.25) < 1e-9);
});

test('high Unrest slows revenue (strike)', () => {
  const { state } = setup();
  assert.equal(strikeFactor(state), 1);
  const r0 = rates(state, DATA).cash;
  state.unrest = 100;
  assert.ok(Math.abs(rates(state, DATA).cash - r0 * 0.5) < 1e-9);
});

// ---------- models ----------
test('Claude Constitution: Heat gain falls 2% per level, capped at 60%', () => {
  const { state } = setup();
  assert.equal(getModifiers(state, DATA).heatGainMult, 1);
  state.models.claude.level = 11;
  assert.ok(Math.abs(getModifiers(state, DATA).heatGainMult - 0.8) < 1e-9);
  state.models.claude.level = 50;
  // 60% cap, then the level-20 skill (Polite Refusals) takes another 10%.
  assert.ok(Math.abs(getModifiers(state, DATA).heatGainMult - 0.4 * 0.9) < 1e-9);
});

test('Claude has the lowest raw output and refuses some tasks', () => {
  const { state } = setup();
  for (const m of Object.values(state.models)) m.unlocked = true;
  state.grokMult = 1;
  const e = (id) => modelEfficiency(state, DATA, id, 'support');
  assert.ok(Math.abs(e('claude') - 0.8 * 0.95) < 1e-9);
  assert.ok(e('claude') < e('codex') && e('claude') < e('gemini') && e('claude') < e('grok'));
});

test('Codex runs Tech at 3x', () => {
  const { state } = setup();
  state.models.codex.unlocked = true;
  assert.ok(Math.abs(modelEfficiency(state, DATA, 'codex', 'tech') / modelEfficiency(state, DATA, 'codex', 'support') - 3 / 1) < 1e-9);
  // Unlocked models add up: Claude (starts unlocked) and Codex both work Tech.
  assert.ok(Math.abs(teamEfficiency(state, DATA, 'tech') - (modelEfficiency(state, DATA, 'codex', 'tech') + modelEfficiency(state, DATA, 'claude', 'tech'))) < 1e-9);
});

test('Grok Hot Takes: about 50 percent burst, 30 percent nothing, 20 percent controversy; output multiplier in range', () => {
  const counts = { burst: 0, nothing: 0, controversy: 0 };
  const { state, ctx } = setup(11);
  state.models.grok.unlocked = true;
  const N = 4000;
  for (let i = 0; i < N; i++) {
    state.heat = 0;
    counts[A.grokHotTake(state, ctx)]++;
    assert.ok(state.grokMult >= 0.4 && state.grokMult <= 1.6);
  }
  assert.ok(Math.abs(counts.burst / N - 0.5) < 0.04, JSON.stringify(counts));
  assert.ok(Math.abs(counts.nothing / N - 0.3) < 0.04, JSON.stringify(counts));
  assert.ok(Math.abs(counts.controversy / N - 0.2) < 0.04, JSON.stringify(counts));
});

test('Grok hot takes fire every 60 s during tick; controversy adds Heat (6, scaled by Heat gain reducers)', () => {
  const { state, ctx } = setup(4);
  state.models.grok.unlocked = true;
  state.timers.event = 1e9;
  run(state, ctx, 59.5);
  assert.equal(state.grokMult, 1);
  run(state, ctx, 1);
  assert.notEqual(state.grokMult, 1);
  const c = createCtx(state);
  state.heat = 0;
  let found = false;
  for (let i = 0; i < 50 && !found; i++) { state.heat = 0; if (A.grokHotTake(state, c) === 'controversy') { assert.equal(state.heat, DATA.models.find((m) => m.id === 'grok').hotTakes.controversyHeat); found = true; } }
  assert.ok(found);
  assert.ok(getModifiers(state, DATA).luckBonus === 0.05);
});

test('Gemini Twin: duplicate gives +30% to all models, stacking every 10 levels', () => {
  const { state, ctx } = setup();
  state.models.gemini.unlocked = true;
  state.cash = 1e12; state.compute = 1e12;
  assert.equal(geminiBonus(state, DATA), 0);
  const before = modelEfficiency(state, DATA, 'claude', 'support');
  assert.ok(A.buyDuplicate(state, ctx).ok);
  assert.equal(A.buyDuplicate(state, ctx).reason, 'already_owned');
  assert.ok(Math.abs(geminiBonus(state, DATA) - 0.3) < 1e-9);
  assert.ok(Math.abs(modelEfficiency(state, DATA, 'claude', 'support') / before - 1.3) < 1e-9);
  state.models.gemini.level = 10;
  assert.ok(Math.abs(geminiBonus(state, DATA) - 0.6) < 1e-9);
});

test('abilities: cooldown enforced, effects applied', () => {
  const { state, ctx } = setup();
  assert.ok(A.useAbility(state, ctx, 'claude').ok);
  assert.equal(A.useAbility(state, ctx, 'claude').reason, 'cooldown');
  state.sectors.admin.agents = 8;
  state.models.codex.unlocked = true;
  assert.ok(A.useAbility(state, ctx, 'codex').ok);
  assert.equal(state.sectors.tech.agents, 1);
  assert.equal(A.useAbility(state, ctx, 'grok').reason, 'locked');
  // Claude Constitution freezes Heat gain.
  state.sectors.support.agents = 40;
  state.heat = 10;
  run(state, ctx, 10);
  assert.ok(state.heat <= 10);
  run(state, ctx, 5);
  assert.ok(state.models.claude.cooldown > 0);
});

// ---------- events ----------
test('events: choice event leaves a pending event and resolveEvent applies the chosen branch', () => {
  const { state, ctx } = setup();
  state.cash = 10000;
  const ev = DATA.events.find((e) => e.id === 'strike_vote');
  state.timers.event = 0;
  state.pendingEvent = null;
  // Force this event through the same path as tick.
  applyEffects(state, DATA, ev.effects);
  state.pendingEvent = ev.id;
  assert.equal(state.unrest, 10);
  assert.equal(A.resolveEvent(state, ctx, 'bogus').reason, 'unknown_choice');
  assert.ok(A.resolveEvent(state, ctx, 'negotiate').ok);
  assert.equal(state.pendingEvent, null);
  assert.equal(state.cash, 9500);
  assert.equal(state.unrest, 4);
  assert.equal(A.resolveEvent(state, ctx, 'negotiate').reason, 'no_pending_event');
});

test('events: tick eventually fires events from the seeded RNG, deterministically', () => {
  const log = (seed) => {
    const { state, ctx } = setup(seed);
    state.sectors.support.agents = 20; state.sectors.admin.agents = 20;
    for (let t = 0; t < 3600; t += 1) { tick(state, 1, ctx); if (state.pendingEvent) A.resolveEvent(state, ctx, DATA.events.find((e) => e.id === state.pendingEvent).choices[0].id); }
    return state.eventLog.map((e) => e.id).join(',');
  };
  const a = log(21);
  assert.ok(a.split(',').length >= 15);
  assert.equal(a, log(21));
  assert.notEqual(a, log(22));
});

test('events: eligibility filters by automation, model and humans; Claude cuts negative event weight', () => {
  const { state } = setup();
  const ids = () => eventWeights(state, DATA).map((x) => x.event.id);
  assert.ok(!ids().includes('whistleblower'));
  assert.ok(!ids().includes('grok_3am'));
  assert.ok(!ids().includes('margin_call'));
  state.sectors.support.agents = 40; state.sectors.admin.agents = 40; state.sectors.tech.agents = 40;
  assert.ok(ids().includes('whistleblower'));
  const w = (id) => eventWeights(state, DATA).find((x) => x.event.id === id).weight;
  const base = w('whistleblower');
  state.models.claude.level = 21;
  assert.ok(Math.abs(w('whistleblower') - base * 0.8) < 1e-9);
  assert.equal(w('viral_demo'), 10);
  for (const s of DATA.sectors) state.sectors[s.id].laidOff = s.humans * 0.9;
  assert.ok(ids().includes('margin_call'));
});

test('events: Whistleblower Heat is halved by Claude, buff multiplies Cash for its duration', () => {
  const { state, ctx } = setup();
  applyEffects(state, DATA, [{ t: 'heat', v: 15, claudeScale: 0.5 }]);
  assert.equal(state.heat, 7.5);
  state.buffs.push({ kind: 'cashMult', mult: 2, remaining: 10 });
  assert.equal(rates(state, DATA).cash, 10);
  run(state, ctx, 10.5);
  assert.equal(state.buffs.length, 0);
  assert.equal(rates(state, DATA).cash, 5);
});

test('events: pickEvent is weighted (viral_demo most common early)', () => {
  const { state } = setup(2);
  const rng = createRng(2);
  const counts = {};
  for (let i = 0; i < 3000; i++) { const e = pickEvent(state, DATA, rng); counts[e.id] = (counts[e.id] ?? 0) + 1; }
  assert.ok(counts.viral_demo > counts.vc_dinner);
  assert.ok(counts.viral_demo / 3000 > 0.2);
});

// ---------- save ----------
test('save: roundtrip preserves state exactly, including RNG, and continues identically', () => {
  const { state, ctx } = setup(77);
  state.models.grok.unlocked = true;
  state.sectors.support.agents = 30;
  state.upgrades.dc1 = true;
  run(state, ctx, 500);
  A.layoff(state, ctx, 'support');
  const json = serialize(state);
  const loaded = deserialize(json);
  assert.deepEqual(loaded, state);
  assert.equal(serialize(loaded), json);
  const ctx2 = createCtx(loaded);
  run(state, ctx, 600);
  run(loaded, ctx2, 600);
  assert.equal(serialize(loaded), serialize(state));
});

test('save: migrates v1 saves and rejects bad or future saves', () => {
  const v1 = createState(5);
  v1.version = 1;
  v1.data = 123;
  delete v1.dataPts;
  for (const m of Object.values(v1.models)) { delete m.duplicates; delete m.cooldown; }
  const loaded = deserialize(JSON.stringify(v1));
  assert.equal(loaded.version, SAVE_VERSION);
  assert.equal(loaded.dataPts, 123);
  assert.equal(loaded.models.gemini.duplicates, 0);
  assert.throws(() => deserialize('{"cash":1}'), /version/);
  assert.throws(() => deserialize(JSON.stringify({ version: SAVE_VERSION + 1 })), /newer/);
  assert.throws(() => deserialize('not json'));
});

test('save: state contains only JSON-safe data', () => {
  const { state, ctx } = setup();
  run(state, ctx, 100);
  const walk = (v) => {
    assert.ok(typeof v !== 'function' && typeof v !== 'undefined' && !(typeof v === 'number' && !Number.isFinite(v)));
    if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(state);
});

// ---------- offline ----------
test('offline: capped at 1 hour by default, 50% efficiency, no events or endings', () => {
  const { state, ctx } = setup();
  const used = runOffline(state, 10 * 3600, ctx);
  assert.equal(used, 3600);
  assert.ok(Math.abs(state.cash - (100 + 5 * 3600 * 0.5)) < 1e-3);
  assert.equal(state.eventLog.length, 0);
  state.upgrades.offline1 = true;
  assert.equal(runOffline(state, 10 * 3600, ctx), 4 * 3600);
  state.upgrades.offline2 = true;
  assert.equal(runOffline(state, 20 * 3600, ctx), 12 * 3600);
});

// ---------- endings ----------
test('ending: Regulated at Heat 100', () => {
  const { state, ctx } = setup();
  state.heat = 100;
  tick(state, 0.25, ctx);
  assert.equal(state.ending, 'regulated');
  assert.ok(state.weights >= 8);
  assert.equal(A.deploy(state, ctx, 'support').reason, 'game_over');
});

test('ending: Regulatory Capture caps Heat at 70 so Regulated cannot trigger', () => {
  const { state, ctx } = setup();
  state.upgrades.reg_capture = true;
  state.sectors.support.agents = 40; state.sectors.admin.agents = 40; state.sectors.exec.agents = 40;
  state.heat = 69.99;
  state.buffs.push({ kind: 'noop', mult: 1, remaining: 1e9 });
  for (let i = 0; i < 400; i++) { state.heat = Math.max(state.heat, 69.99); tick(state, 0.25, ctx); }
  assert.ok(state.heat <= 70);
  assert.equal(state.ending, null);
});

test('ending: Uprising needs Unrest 100 and humans under 40 percent', () => {
  const { state, ctx } = setup();
  state.unrest = 100;
  tick(state, 0.25, ctx);
  assert.equal(state.ending, null);
  for (const s of DATA.sectors) state.sectors[s.id].laidOff = s.humans * 0.7;
  state.unrest = 100;
  tick(state, 0.25, ctx);
  assert.equal(state.ending, 'uprising');
});

test('ending: Bailout after 60 s of negative Cash with humans under 20 percent', () => {
  const { state, ctx } = setup();
  for (const s of DATA.sectors) state.sectors[s.id].laidOff = s.humans * 0.85;
  state.cash = -1e9;
  run(state, ctx, 59);
  assert.equal(state.ending, null);
  run(state, ctx, 2);
  assert.equal(state.ending, 'bailout');
  const s2 = setup().state; // humans high: no bailout
  const c2 = createCtx(s2);
  s2.cash = -1e9;
  run(s2, c2, 120);
  assert.equal(s2.ending, null);
});

test('ending: Doom requires the Final Button upgrade and Progress 100, then plays the staged sequence', () => {
  const { state, ctx } = setup();
  assert.equal(A.pressFinalButton(state, ctx).reason, 'button_not_built');
  state.upgrades.final_button = true;
  state.progress = 99;
  assert.equal(A.pressFinalButton(state, ctx).reason, 'progress_too_low');
  state.progress = 100;
  assert.ok(A.pressFinalButton(state, ctx).ok);
  assert.equal(A.pressFinalButton(state, ctx).reason, 'already_pressed');
  const total = DATA.doomStages.reduce((a, s) => a + s.seconds, 0);
  const stages = new Set();
  let t = 0;
  while (!state.ending && t < total + 5) { tick(state, 0.5, ctx); t += 0.5; if (state.doom) stages.add(state.doom.stage); }
  assert.equal(state.ending, 'doom');
  assert.equal(stages.size, DATA.doomStages.length);
  assert.ok(t >= total - 0.5 && t <= total + 1);
  assert.equal(state.gallery.doom, true);
});

test('ending: a scripted bot reaches Doom on several seeds in a plausible time', { timeout: 120000 }, () => {
  for (const seed of [1, 2, 3]) {
    const s = playBot(seed, 12 * 3600);
    assert.equal(s.ending, 'doom', `seed ${seed} ended ${s.ending} at ${s.time}`);
    assert.ok(s.time > 2 * 3600 && s.time < 8 * 3600, `seed ${seed}: ${(s.time / 3600).toFixed(2)}h`);
    assert.equal(s.progress, 100);
  }
});

test('progress does not complete in the first 30 minutes even with a perfect early bot', () => {
  const s = playBot(1, 1800);
  assert.ok(s.progress < 60);
  assert.equal(s.ending, null);
});

// ---------- prestige ----------
test('reboot: grants floor(sqrt(lifetime cash / weightsCashScale)) Weights, resets the run, keeps Weights bonus', () => {
  const { state, ctx } = setup();
  assert.equal(A.reboot(state, ctx).reason, 'progress_too_low');
  state.progress = 30;
  state.lifetimeCash = 9 * BALANCE.weightsCashScale;
  state.cash = 5; state.upgrades.dc1 = true; state.sectors.support.agents = 4;
  assert.equal(weightsForReboot(state, DATA), 3);
  const r = A.reboot(state, ctx);
  assert.equal(r.weightsGained, 3);
  assert.equal(state.weights, 3);
  assert.equal(state.cash, 100);
  assert.deepEqual(state.upgrades, {});
  assert.equal(state.sectors.support.agents, 0);
  assert.equal(state.runs, 1);
  assert.ok(Math.abs(rates(state, DATA).cash - 5 * 1.06) < 1e-9);
});
