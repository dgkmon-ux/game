// Balance pass (FEAT-005): new mechanics and the pacing targets measured by tools/sim.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/core/state.js';
import { createCtx, tick, AUTO_DEPLOY_RESERVE } from '../src/core/tick.js';
import * as A from '../src/core/actions.js';
import * as G from '../src/core/gamble.js';
import { DATA } from '../src/data/index.js';
import { FRONTIER_RUN } from '../src/data/balance.js';
import { SLOTS, POKER } from '../src/data/gambling.js';
import { frontierRunCost, teamEfficiency, modelEfficiency, rates, getModifiers } from '../src/core/economy.js';
import { deserialize, serialize } from '../src/core/save.js';
import { runStrategy, slotAudit, pokerAudit, TARGET } from '../tools/sim.js';

const setup = (seed = 1) => { const state = createState(seed); return { state, ctx: createCtx(state) }; };

// ---------- Frontier Training Run ----------
test('frontier run: gated by Progress, costs grow, adds Progress, capped, blocked at 100', () => {
  const { state, ctx } = setup();
  state.cash = 1e15; state.compute = 1e13;
  assert.equal(A.frontierRun(state, ctx).reason, 'progress_too_low');
  state.progress = FRONTIER_RUN.minProgress;
  const c0 = frontierRunCost(state);
  assert.deepEqual(c0, { cash: FRONTIER_RUN.cash, compute: FRONTIER_RUN.compute });
  const cash0 = state.cash;
  assert.ok(A.frontierRun(state, ctx).ok);
  assert.equal(state.cash, cash0 - c0.cash);
  assert.equal(state.progress, FRONTIER_RUN.minProgress + FRONTIER_RUN.progress);
  assert.ok(Math.abs(frontierRunCost(state).cash / c0.cash - FRONTIER_RUN.growth) < 1e-9);
  state.progress = 99.5;
  assert.ok(A.frontierRun(state, ctx).ok);
  assert.equal(state.progress, 100, 'never above 100');
  assert.equal(A.frontierRun(state, ctx).reason, 'progress_full');
  state.progress = 50;
  state.trainingRuns = FRONTIER_RUN.maxRuns;
  assert.equal(frontierRunCost(state), null);
  assert.equal(A.frontierRun(state, ctx).reason, 'max_runs');
  state.trainingRuns = 0; state.cash = 0;
  assert.equal(A.frontierRun(state, ctx).reason, 'cannot_afford');
});

test('frontier run: the whole ladder costs far more than a run earns, so it is a sink, not a shortcut', () => {
  let total = 0;
  for (let n = 0; n < FRONTIER_RUN.maxRuns; n++) total += FRONTIER_RUN.cash * FRONTIER_RUN.growth ** n;
  assert.ok(total > 1e11, `ladder ${total}`);
  assert.ok(FRONTIER_RUN.progress * FRONTIER_RUN.maxRuns <= 40, 'at most 40% of Progress can be bought');
});

test('old saves without trainingRuns load with 0 runs', () => {
  const { state } = setup();
  const old = JSON.parse(serialize(state));
  delete old.trainingRuns;
  assert.equal(deserialize(JSON.stringify(old)).trainingRuns, 0);
});

// ---------- team efficiency ----------
test('every unlocked model adds output to every sector (no single best model takes all)', () => {
  const { state } = setup();
  for (const m of Object.values(state.models)) m.unlocked = true;
  state.grokMult = 1;
  for (const s of DATA.sectors) {
    const sum = DATA.models.reduce((a, m) => a + modelEfficiency(state, DATA, m.id, s.id), 0);
    assert.ok(Math.abs(teamEfficiency(state, DATA, s.id) - sum) < 1e-9, s.id);
  }
  // Levels add output linearly but training cost grows 1.22x per level, so 25 levels on a second model cost a tiny
  // fraction of the last 25 levels on one model for a similar output gain. Spreading beats stacking.
  const trainCost = (id, from, to) => {
    const t = DATA.models.find((m) => m.id === id).train;
    let c = 0;
    for (let l = from; l < to; l++) c += t.cash * t.growth ** (l - 1);
    return c;
  };
  assert.ok(trainCost('grok', 25, 50) > 50 * trainCost('codex', 1, 26));
});

test('each model has at least one sector where it is the strongest specialist', () => {
  const { state } = setup();
  for (const m of Object.values(state.models)) m.unlocked = true;
  state.grokMult = 1;
  state.models.gemini.duplicates = 0;
  const bestAt = new Set();
  for (const s of DATA.sectors) {
    const effs = DATA.models.map((m) => [m.id, modelEfficiency(state, DATA, m.id, s.id)]);
    bestAt.add(effs.sort((x, y) => y[1] - x[1])[0][0]);
  }
  for (const id of ['claude', 'codex', 'grok']) assert.ok(bestAt.has(id), `${id} is never the best specialist`);
});

// ---------- Heat and Cash safety ----------
test('Grok controversy Heat is reduced by Claude and other Heat gain reducers', () => {
  const heatOf = (claudeLevel) => {
    const { state, ctx } = setup(11);
    state.models.grok.unlocked = true;
    state.models.claude.level = claudeLevel;
    for (let i = 0; i < 200; i++) { state.heat = 0; if (A.grokHotTake(state, ctx) === 'controversy') return state.heat; }
    return null;
  };
  const base = DATA.models.find((m) => m.id === 'grok').hotTakes.controversyHeat;
  assert.equal(heatOf(1), base);
  assert.ok(heatOf(31) < base * 0.5);
});

test('Auto-Deploy keeps a Cash cushion once humans fall into the Margin Call zone', () => {
  const { state, ctx } = setup();
  state.upgrades.auto_deploy = true;
  for (const s of DATA.sectors) state.sectors[s.id].agents = 10;
  for (const s of DATA.sectors) state.sectors[s.id].laidOff = s.humans * 0.8; // humans at 20%
  state.cash = 5e4;
  state.compute = 1e12;
  state.timers.event = 1e9; state.timers.grok = 1e9;
  const income = rates(state, DATA).cash;
  tick(state, 1, ctx);
  assert.ok(state.cash >= Math.min(5e4, income * AUTO_DEPLOY_RESERVE.seconds) - 1e-6, `cash ${state.cash} income ${income}`);
  // Early game (many humans) Auto-Deploy still spends freely.
  const e = setup();
  e.state.upgrades.auto_deploy = true;
  e.state.cash = 100; e.state.compute = 100;
  tick(e.state, 1, e.ctx);
  assert.ok(e.state.sectors.support.agents >= 1);
});

test('Base Heat decay lets Heat fall back after a spike', () => {
  const { state, ctx } = setup();
  state.heat = 40;
  state.timers.event = 1e9;
  for (let i = 0; i < 600; i++) tick(state, 1, ctx);
  assert.ok(state.heat < 40 - getModifiers(state, DATA).heatDecay * 500, `heat ${state.heat}`);
});

// ---------- gambling exploits ----------
test('slots: the pity win pays on the average bet of the losing streak, so bet-timing gains nothing', () => {
  const { state, ctx } = setup(3);
  state.models.claude.unlocked = false;
  const g = G.ensureGamble(state);
  let pity = null;
  for (let i = 0; i < 5000 && !pity; i++) {
    state.cash = 1e6;
    const { min, max } = G.betLimits(state, 'cash');
    const bet = g.slots.loseStreak >= SLOTS.pity.loseStreak ? max : min;
    const r = G.playSlots(state, ctx, { bet });
    if (r.pity) pity = r;
  }
  assert.ok(pity, 'a pity spin happened');
  assert.ok(pity.payout <= 1e6 * 0.01 * SLOTS.pity.guaranteedMult + 1e-6, `payout ${pity.payout} on bet ${pity.bet}`);
});

test('slots: no betting policy beats the house with every luck source on (audit from tools/sim.js)', () => {
  for (const p of ['min', 'max', 'pity']) {
    const a = slotAudit(p, 60000, 21);
    assert.ok(a.rtp < 1, `${p}: ${a.rtp}`);
  }
});

test('poker: credit line stops a hot streak and reopens after the window', () => {
  const { state, ctx } = setup(5);
  state.cash = 1e5;
  const g = G.ensureGamble(state);
  const cap = G.pokerCredit(state, DATA).cap;
  assert.ok(cap >= POKER.creditLine.minCash);
  g.poker.windowStart = state.time; g.poker.windowNet = cap + 1;
  assert.equal(G.pokerSit(state, ctx, { buyIn: 1000 }).reason, 'credit_line');
  state.time += POKER.creditLine.windowSeconds;
  assert.ok(G.pokerSit(state, ctx, { buyIn: 1000 }).ok);
});

test('poker: skill beats at least one rival, random play beats none, no policy farms more than the target', () => {
  const rows = [];
  for (const r of G.pokerRivals()) for (const pol of ['random', 'skilled']) rows.push(pokerAudit(r.id, pol, 1500, 11));
  assert.ok(rows.some((r) => r.policy === 'skilled' && r.roi > 0), JSON.stringify(rows));
  for (const r of rows) assert.ok(r.roi <= TARGET.maxPokerSkillRoi, JSON.stringify(r));
  // Random play loses on average. A single seed can come out slightly positive (seed 4 vs megacorp is +0.1%), so average over seeds.
  for (const rv of G.pokerRivals()) {
    const rois = [11, 4, 5, 6, 7, 8].map((sd) => pokerAudit(rv.id, 'random', 1500, sd).roi);
    const mean = rois.reduce((a, b) => a + b, 0) / rois.length;
    assert.ok(mean < 0, `${rv.id} mean ${mean} of ${rois}`);
    for (const r of rois) assert.ok(r < 0.02, `${rv.id} ${r}`);
  }
});

// ---------- pacing (GDD section 10) ----------
test('pacing: the greedy sim bot reaches Doom with a median of 4 to 6 hours and no model above 60 percent', { timeout: 300000 }, () => {
  const runs = [1, 2, 3].map((seed) => runStrategy('greedy', seed));
  for (const r of runs) assert.equal(r.ending, 'doom', `seed ${r.seed} ended ${r.ending}`);
  const t = runs.map((r) => r.endTime).sort((a, b) => a - b)[1] / 3600;
  assert.ok(t >= TARGET.minHours && t <= TARGET.maxHours, `median ${t.toFixed(2)} h`);
  for (const r of runs) assert.ok(Math.max(...Object.values(r.contribution)) <= TARGET.maxModelShare, JSON.stringify(r.contribution));
  // Codex arrives within the first half hour, and the run never stalls for more than 45 minutes.
  for (const r of runs) {
    assert.ok(r.times.codex < 1800, `codex at ${r.times.codex}`);
    assert.ok(r.longestGap < 2700, `longest wait ${r.longestGap}`);
  }
});

// ---------- UX warnings ----------
test('HUD view: Bailout countdown and Margin Call warning appear only in the danger zone', async () => {
  const { economyView } = await import('../src/ui/views.js');
  const { state } = setup();
  let v = economyView(state, DATA);
  assert.equal(v.bailoutIn, null);
  assert.equal(v.marginCallRisk, false);
  for (const s of DATA.sectors) state.sectors[s.id].laidOff = s.humans * 0.9;
  v = economyView(state, DATA);
  assert.equal(v.marginCallRisk, true);
  assert.equal(v.bailoutIn, null);
  state.cash = -10; state.cashNegativeTime = 25;
  v = economyView(state, DATA);
  assert.equal(v.bailoutIn, DATA.endings.find((e) => e.id === 'bailout').trigger.cashBelowZeroSeconds - 25);
});
