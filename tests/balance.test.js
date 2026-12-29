// Balance pass (FEAT-005): new mechanics and the pacing targets measured by tools/sim.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/core/state.js';
import { createCtx, tick, AUTO_DEPLOY_RESERVE, AUTO_TRAIN } from '../src/core/tick.js';
import * as A from '../src/core/actions.js';
import * as G from '../src/core/gamble.js';
import { DATA } from '../src/data/index.js';
import { FRONTIER_RUN, SHARE_BUYBACK } from '../src/data/balance.js';
import { SLOTS, POKER } from '../src/data/gambling.js';
import { frontierRunCost, buybackCost, modelTrainCost, teamEfficiency, modelEfficiency, rates, getModifiers } from '../src/core/economy.js';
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
  // Second pass: Grok arrives at 40 to 50 minutes (it was 57 min at 150k), and the late game leaves little Cash idle (was 3.0e10).
  const mid = (xs) => [...xs].sort((a, b) => a - b)[1];
  const grok = mid(runs.map((r) => r.times.grok)) / 60;
  assert.ok(grok >= TARGET.grokMinutes[0] && grok < TARGET.grokMinutes[1] - 1, `Grok median ${grok.toFixed(1)} min`);
  const cash = mid(runs.map((r) => r.cash));
  assert.ok(cash <= TARGET.maxEndCash && cash < 3.01e10 / 10, `end Cash ${cash.toExponential(2)}`);
  for (const r of runs) assert.ok(r.buybacks > 0, `seed ${r.seed} bought no Share Buyback`);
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

// ---------- second balance pass ----------
test('Grok unlock is cheaper than the 150k that put it at 57 minutes', () => {
  const grok = DATA.models.find((m) => m.id === 'grok');
  assert.ok(grok.unlockCost.cash <= 120000, `${grok.unlockCost.cash}`);
  assert.ok(grok.unlockCost.cash > DATA.models.find((m) => m.id === 'codex').unlockCost.cash * 10);
});

test('Share Buyback: needs The Final Button, costs a slice of income, gives Hype and Heat relief, never Progress', () => {
  const { state, ctx } = setup();
  state.cash = 1e12; state.progress = 90; state.heat = 20;
  for (const s of DATA.sectors) state.sectors[s.id].agents = 10;
  assert.equal(A.shareBuyback(state, ctx).reason, 'button_not_built');
  state.upgrades.final_button = true;
  const cost = buybackCost(state, DATA);
  assert.ok(Math.abs(cost.cash - Math.max(SHARE_BUYBACK.minCash, rates(state, DATA).cash * SHARE_BUYBACK.incomeSeconds)) < 1e-6);
  const cash0 = state.cash;
  const hype0 = state.hype;
  const r = A.shareBuyback(state, ctx);
  assert.ok(r.ok);
  assert.equal(state.buybacks, 1);
  assert.ok(Math.abs(state.cash - (cash0 - cost.cash)) < 1e-3);
  assert.ok(state.hype > hype0);
  assert.equal(state.heat, 20 + SHARE_BUYBACK.heat);
  assert.equal(state.progress, 90, 'no Progress');
  assert.ok(A.shareBuyback(state, ctx).ok, 'repeatable');
  state.cash = 0;
  assert.equal(A.shareBuyback(state, ctx).reason, 'cannot_afford');
  state.cash = 1e12; state.doom = { stage: 0, t: 0 };
  assert.equal(A.shareBuyback(state, ctx).reason, 'already_pressed');
});

test('old saves without buybacks load with 0, and late vanity upgrades never speed up the ending', () => {
  const { state } = setup();
  const old = JSON.parse(serialize(state));
  delete old.buybacks;
  assert.equal(deserialize(JSON.stringify(old)).buybacks, 0);
  for (const id of ['company_yacht', 'founder_statue', 'super_pac']) {
    const u = DATA.upgrades.find((x) => x.id === id);
    assert.ok(u, id);
    assert.equal(u.branch, 'alignment');
    assert.ok(u.cost.cash >= 1e9, id);
    assert.ok(u.effects.every((e) => !['progressMult', 'finalButton'].includes(e.t)), id);
  }
});

test('Auto-Train: trains the cheapest hand-trained model, skips untrained ones, keeps a Cash cushion', () => {
  const { state, ctx } = setup();
  state.timers.event = 1e9; state.timers.grok = 1e9;
  for (const id of ['codex', 'grok']) state.models[id].unlocked = true;
  state.models.claude.level = 1; state.models.codex.level = 5; state.models.grok.level = 2;
  state.dataPts = 1e9; state.compute = 1e9;
  const need = modelTrainCost(state, DATA, 'codex');
  // Not enough for the cushion: nothing happens.
  state.cash = need.cash * AUTO_TRAIN.cashCushion * 0.9;
  state.upgrades.auto_train = true;
  for (let i = 0; i < 4 * AUTO_TRAIN.interval + 4; i++) tick(state, 0.25, ctx);
  assert.equal(state.models.codex.level, 5);
  state.cash = 1e12;
  for (let i = 0; i < 4 * AUTO_TRAIN.interval + 4; i++) tick(state, 0.25, ctx);
  const trained = state.models.codex.level + state.models.grok.level;
  assert.equal(trained, 8, 'exactly one level per interval');
  assert.equal(state.models.claude.level, 1, 'never trains a model the player has not trained');
  // Without the upgrade nothing is trained.
  const b = setup();
  b.state.timers.event = 1e9; b.state.models.claude.level = 2; b.state.cash = 1e12; b.state.compute = 1e9; b.state.dataPts = 1e9;
  for (let i = 0; i < 200; i++) tick(b.state, 0.25, b.ctx);
  assert.equal(b.state.models.claude.level, 2);
});

test('pacing: the passive 30-minute bot reaches Doom well under 11 h (was 11.0 h)', { timeout: 300000 }, () => {
  const runs = [1, 2, 3].map((seed) => runStrategy('passive', seed));
  for (const r of runs) assert.equal(r.ending, 'doom', `seed ${r.seed} ended ${r.ending}`);
  const t = runs.map((r) => r.endTime).sort((a, b) => a - b)[1] / 3600;
  assert.ok(t <= TARGET.maxPassiveHours, `median ${t.toFixed(2)} h`);
});

/** Sit at a table with a rigged deck so the player holds aces against seven-deuce, then play `policy` to the end. */
function riggedHand(state, ctx, policy) {
  let h = null;
  // The rival may fold before the deck is rigged; deal again until a hand is live.
  for (let i = 0; i < 20 && !h; i++) {
    state.gamble.poker.windowNet = 0; // the credit line is tested elsewhere
    state.cash = 1e5;
    const sat = G.pokerSit(state, ctx, { buyIn: 1000, rivalId: 'initech' });
    assert.ok(sat.ok, sat.reason);
    h = state.gamble.poker.hand;
  }
  assert.ok(h, 'no live hand'); state.gamble.poker.hand;
  const P = (s) => '23456789TJQKA'.indexOf(s[0]) * 4 + 'cdhs'.indexOf(s[1]);
  h.hole = [[P('As'), P('Ah')], [P('7c'), P('2d')]];
  const board = ['Kd', '9c', '4h', '3s', '8d'].map(P);
  const used = new Set([...h.hole.flat(), ...board]);
  h.deck = [...Array.from({ length: 52 }, (_, i) => i).filter((c) => !used.has(c)), ...[...board].reverse()];
  let raised = false;
  for (let guard = 0; state.gamble.poker.hand && guard < 40; guard++) {
    const cur = state.gamble.poker.hand;
    const toCall = Math.max(...cur.bets) - cur.bets[0];
    let a;
    if (policy === 'raise' && !raised) { a = { type: 'allin' }; raised = true; }
    else a = { type: toCall > 0 ? 'call' : 'check' };
    const r = G.pokerAct(state, ctx, a);
    if (!r.ok) G.pokerAct(state, ctx, { type: toCall > 0 ? 'call' : 'check' });
  }
  return state.gamble.poker.last;
}

test('poker Table Read: winning after a raise gives Hype and Data, at most once per cooldown; passive wins get nothing', () => {
  const { state, ctx } = setup(3);
  for (const m of Object.values(state.models)) m.unlocked = false;
  state.models.claude.unlocked = true;
  const R = POKER.skillReward;
  const passive = riggedHand(state, ctx, 'call');
  assert.ok(passive.net > 0, `passive net ${passive.net}`);
  assert.equal(passive.skill, null);
  state.time += R.cooldown;
  const hype0 = state.hype; const data0 = state.dataPts;
  const won = riggedHand(state, ctx, 'raise');
  assert.ok(won.net > 0, `net ${won.net}`);
  assert.ok(won.skill, 'skill reward missing');
  assert.ok(state.hype > hype0 && Math.abs(state.hype - hype0 - won.skill.hype) < 1e-9);
  assert.ok(state.dataPts - data0 >= R.minData);
  assert.equal(state.gamble.poker.skillRewards, 1);
  const again = riggedHand(state, ctx, 'raise');
  assert.ok(again.net > 0);
  assert.equal(again.skill, null, 'cooldown');
  state.time += R.cooldown;
  assert.ok(riggedHand(state, ctx, 'raise').skill);
  assert.equal(state.gamble.poker.skillRewards, 2);
});
