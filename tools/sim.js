// Headless balance simulation. Run: npm run sim
// Plays full runs with several bot strategies over several seeds using only the pure core, audits the gambling layer,
// then writes docs/BALANCE_REPORT.md. Exits 1 when a balance target is missed.
// Flags:
//   --quick        2 seeds, shorter audits, no file write (fast smoke check)
//   --seeds=N      number of seeds (default 3)
//   --no-write     print only
//   --baseline     write docs/balance-baseline.json and .md instead of the report (used once, on the pre-FEAT-005 commit)
//   --json         also print the raw summary
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createState } from '../src/core/state.js';
import { createCtx, tick } from '../src/core/tick.js';
import * as A from '../src/core/actions.js';
import * as G from '../src/core/gamble.js';
import * as P from '../src/core/poker.js';
import * as E from '../src/core/economy.js';
import { createRng } from '../src/core/rng.js';
import { slotStats } from '../src/core/slots.js';
import { DATA } from '../src/data/index.js';
import { SLOTS } from '../src/data/gambling.js';

const { deployCost, upgradeCost, canAfford, sectorUnlocked, layoffAvailable, rates, humansRatio, modelTrainCost } = E;
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MODEL_IDS = DATA.models.map((m) => m.id);
const ENDING_IDS = DATA.endings.map((e) => e.id);

export const TARGET = {
  minHours: 4, maxHours: 6,          // greedy (active) median time to Doom
  maxModelShare: 0.6,                // no model above this share of income for the greedy bot
  maxPokerSkillRoi: 0.05,            // best poker policy may win at most 5% of the buy-in per hand
  maxGambleShareOfIncome: 0.05,      // gambling net for the gambler bot, as a share of lifetime Cash
  maxGamblerSpeedup: 0.05,           // the gambler must not reach Doom more than 5% sooner than greedy
  grokMinutes: [40, 50],             // greedy median Grok unlock (GDD: 45 min)
  maxPassiveHours: 10,               // passive (30 min check-ins) median time to Doom (check-ins quantize it to 0.5 h steps)
  maxEndCash: 3e9,                   // greedy median unspent Cash at the end (10x below the 3.01e10 of commit 7b78d7a)
};

// ---------- strategies ----------
// focus: models that get trained. Every strategy unlocks every model it can afford.
// interval: seconds between player check-ins. careful: buys PR under pressure, holds Grok's Ratio at high Heat,
// keeps a Cash cushion once Margin Calls are possible, and lays off only while Unrest is low.
// The last three bots each try to reach one non-Doom ending, to prove every ending is reachable.
export const STRATEGIES = {
  greedy: { label: 'Greedy (all models)', focus: MODEL_IDS, interval: 1, careful: true },
  focus_claude: { label: 'Train only Claude', focus: ['claude'], interval: 1, careful: true },
  focus_codex: { label: 'Train only Codex', focus: ['codex'], interval: 1, careful: true },
  focus_grok: { label: 'Train only Grok', focus: ['grok'], interval: 1, careful: true },
  focus_gemini: { label: 'Train only Gemini', focus: ['gemini'], interval: 1, careful: true },
  gambler: { label: 'Gambler (greedy + casino sessions)', focus: MODEL_IDS, interval: 1, careful: true, gamble: true },
  casual: { label: 'Casual (check in every 5 min)', focus: MODEL_IDS, interval: 300, careful: true },
  passive: { label: 'Passive (check in every 30 min)', focus: MODEL_IDS, interval: 1800, careful: true },
  heat_seeker: { label: 'Reckless Heat (no PR, Ratio spam)', focus: MODEL_IDS, interval: 1, careful: false, choose: 'heat', target: 'regulated' },
  layoff_spree: { label: 'Layoff spree (ignores Unrest)', focus: MODEL_IDS, interval: 1, careful: false, choose: 'unrest', layoffAlways: true, target: 'uprising' },
  overspender: { label: 'Overspender (no Cash cushion)', focus: MODEL_IDS, interval: 1, careful: true, noReserve: true, allIn: true, choose: 'pay', target: 'bailout' },
};

function pickChoice(ev, mode) {
  if (!mode) return ev.choices[0].id;
  const score = (c) => c.effects.reduce((a, e) => a + (mode === 'heat' && e.t === 'heat' ? e.v : mode === 'unrest' && e.t === 'unrest' ? e.v : mode === 'pay' && e.t === 'cashPct' ? -e.v : 0), 0);
  return [...ev.choices].sort((a, b) => score(b) - score(a))[0].id;
}

/** The bot saves for the next model when its price is at most this many seconds of income. */
const SAVE_SECONDS = 240;

/** One player decision pass. Returns the number of purchases made. */
export function playerStep(state, ctx, strat) {
  const { data } = ctx;
  let bought = 0;
  if (state.pendingEvent) {
    const ev = data.events.find((e) => e.id === state.pendingEvent);
    A.resolveEvent(state, ctx, pickChoice(ev, strat.choose));
  }
  // Once few humans remain, Margin Calls can take 90 s of income. A careful player keeps a cushion.
  let reserve = !strat.noReserve && humansRatio(state, data) < 0.3 ? rates(state, data).cash * 120 : 0;
  for (const m of data.models) if (state.cash - m.unlockCost.cash > reserve && A.unlockModel(state, ctx, m.id).ok) bought++;
  // Saving: a real player holds off other purchases when the next model is only a few minutes of income away.
  const income = rates(state, data).cash;
  const nextModel = data.models.find((m) => !state.models[m.id].unlocked);
  if (strat.interval <= 300 && nextModel && nextModel.unlockCost.cash <= income * SAVE_SECONDS) reserve += nextModel.unlockCost.cash;
  const dup = data.models.find((m) => m.id === 'gemini').duplicateCost;
  if (state.cash - dup.cash > reserve && A.buyDuplicate(state, ctx).ok) bought++;
  const pressure = strat.careful && (state.heat > 30 || state.unrest > 40);
  for (let i = 0; i < 60; i++) {
    const options = [];
    for (const u of data.upgrades) {
      if (state.upgrades[u.id] || !u.requires.every((r) => state.upgrades[r])) continue;
      if (u.minProgress && state.progress < u.minProgress) continue;
      if (!strat.careful && u.branch === 'alignment') continue;
      const c = upgradeCost(state, data, u.id);
      const pr = u.branch === 'alignment';
      options.push({ rank: pressure && pr ? 0 : c.cash * 1.3, need: pressure && pr ? c.cash * 1.1 : c.cash * 1.3, c, run: () => A.buyUpgrade(state, ctx, u.id) });
    }
    for (const s of data.sectors) {
      if (!sectorUnlocked(state, data, s.id) || state.sectors[s.id].agents >= s.agentsToFull) continue;
      const c = deployCost(state, data, s.id);
      options.push({ rank: c.cash, need: c.cash, c, run: () => A.deploy(state, ctx, s.id) });
    }
    for (const id of strat.focus) {
      const ms = state.models[id];
      if (!ms.unlocked || ms.level >= 50) continue;
      const c = modelTrainCost(state, data, id);
      options.push({ rank: c.cash * 1.5, need: c.cash * 1.5, c, run: () => A.trainModel(state, ctx, id) });
    }
    // Frontier Training Run exists only after FEAT-005; the baseline run skips it.
    const fr = E.frontierRunCost?.(state);
    if (fr && A.frontierRun && state.progress >= E.FRONTIER_RUN.minProgress && state.progress < 100 && !state.doom) {
      options.push({ rank: fr.cash * 1.5, need: fr.cash * 1.5, c: fr, run: () => A.frontierRun(state, ctx) });
    }
    const bb = E.buybackCost?.(state, data);
    if (bb && A.shareBuyback && state.upgrades.final_button && !state.doom) {
      options.push({ rank: bb.cash * 1.3, need: bb.cash * 1.3, c: bb, run: () => A.shareBuyback(state, ctx) });
    }
    options.sort((x, y) => x.rank - y.rank);
    // allIn: spends to the last dollar (no 30 to 50% margin on top of the price).
    const pick = options.find((o) => canAfford(state, { cash: (strat.allIn ? o.c.cash : o.need) + reserve, compute: (o.c.compute ?? 0) * 1.3, dataPts: o.c.dataPts ?? 0 }));
    if (!pick || !pick.run().ok) break;
    bought++;
  }
  if (strat.layoffAlways || state.unrest < 35) for (const s of data.sectors) if (layoffAvailable(state, data, s.id) > 0) A.layoff(state, ctx, s.id);
  for (const m of data.models) {
    // Ratio forces a Hot Take, which can raise Heat. A careful player holds it while Heat is high.
    if (m.id === 'grok' && strat.careful && state.heat > 30) continue;
    A.useAbility(state, ctx, m.id);
  }
  A.pressFinalButton(state, ctx);
  if (strat.gamble) gamblerStep(state, ctx);
  return bought;
}

// ---------- poker policies ----------
const policyRng = createRng(99);
export const POKER_POLICIES = {
  // Calls everything, never raises.
  station: (h, st, toCall) => (toCall === 0 ? { type: 'check' } : { type: 'call' }),
  // Random clicks: 20% raise, otherwise mostly call.
  random: (h, st, toCall, legal) => {
    const r = policyRng.next();
    if (r < 0.2 && legal.includes('raise')) return { type: 'raise', amount: P.raiseBounds(h, 0).min };
    if (toCall === 0) return { type: 'check' };
    return r < 0.7 ? { type: 'call' } : { type: 'fold' };
  },
  // Skilled: pot-sized raises with decent hands, some steals when checked to, calls only with pot odds.
  skilled: (h, st, toCall, legal) => {
    const pot = h.pot + toCall;
    const b = P.raiseBounds(h, 0);
    if ((st > 0.55 || (toCall === 0 && policyRng.next() < 0.3)) && legal.includes('raise')) {
      return { type: 'raise', amount: Math.min(b.max, Math.max(b.min, Math.max(...h.bets) + pot)) };
    }
    if (toCall === 0) return { type: 'check' };
    return st >= toCall / pot + 0.1 ? { type: 'call' } : { type: 'fold' };
  },
};

function playPokerHand(state, ctx, buyIn, rivalId, policy = 'skilled') {
  const r = G.pokerSit(state, ctx, { buyIn, rivalId });
  if (!r.ok) return null;
  let guard = 0;
  while (state.gamble.poker.hand && guard++ < 40) {
    const h = state.gamble.poker.hand;
    const legal = P.legalActions(h, 0);
    const st = P.handStrength(h.hole[0], h.board);
    const toCall = Math.max(...h.bets) - h.bets[0];
    const res = G.pokerAct(state, ctx, POKER_POLICIES[policy](h, st, toCall, legal));
    if (!res.ok) G.pokerAct(state, ctx, { type: legal.includes('check') ? 'check' : 'fold' });
  }
  return state.gamble.poker.last;
}

/** Every 2 minutes: three slot spins at 5% of Cash and three skilled poker hands at the maximum buy-in. */
function gamblerStep(state, ctx) {
  const t = Math.floor(state.time);
  if (t % 120 !== 0 || state.cash < 1000) return;
  for (let i = 0; i < 3; i++) {
    const { min, max } = G.betLimits(state, 'cash');
    const bet = Math.max(min, Math.min(max, state.cash * 0.05));
    if (max > 1) G.playSlots(state, ctx, { currency: 'cash', bet });
  }
  const rivals = G.pokerRivals();
  for (let i = 0; i < 3; i++) {
    const { max } = G.pokerLimits(state);
    if (max >= 10) playPokerHand(state, ctx, max, rivals[(t / 120 + i) % rivals.length].id);
  }
}

// ---------- run one ----------
const MILESTONES = [
  ['codex', (s) => s.models.codex.unlocked],
  ['grok', (s) => s.models.grok.unlocked],
  ['gemini', (s) => s.models.gemini.unlocked],
  ['firstSector', (s) => DATA.sectors.some((x) => s.sectors[x.id].agents >= x.agentsToFull)],
  ['allSectors', (s) => DATA.sectors.every((x) => s.sectors[x.id].agents >= x.agentsToFull)],
  ['progress25', (s) => s.progress >= 25],
  ['progress50', (s) => s.progress >= 50],
  ['progress75', (s) => s.progress >= 75],
  ['finalButton', (s) => !!s.upgrades.final_button],
  ['progress100', (s) => s.progress >= 100],
];

export function runStrategy(name, seed, { maxHours = 16 } = {}) {
  const strat = STRATEGIES[name];
  const state = createState(seed);
  const ctx = createCtx(state);
  const times = {};
  const share = Object.fromEntries(MODEL_IDS.map((id) => [id, 0]));
  const maxT = maxHours * 3600;
  let nextStep = 0;
  let sampleAt = 0;
  let lastBuy = 0;
  let longestGap = 0;
  while (!state.ending && state.time < maxT) {
    tick(state, 1, ctx);
    if (state.time >= nextStep) {
      if (playerStep(state, ctx, strat) > 0) lastBuy = state.time;
      nextStep = state.time + strat.interval;
    }
    // Dead zone: the longest stretch in which an always-on player had nothing to buy (Doom sequence excluded).
    if (!state.doom) longestGap = Math.max(longestGap, state.time - lastBuy);
    if (state.time >= sampleAt) {
      sampleAt = state.time + 10;
      for (const [k, f] of MILESTONES) if (times[k] === undefined && f(state)) times[k] = state.time;
      attribute(state, share);
    }
  }
  const total = Object.values(share).reduce((a, b) => a + b, 0) || 1;
  const g = state.gamble;
  return {
    name, seed, ending: state.ending, endTime: state.time, times, longestGap,
    contribution: Object.fromEntries(MODEL_IDS.map((id) => [id, share[id] / total])),
    cash: state.cash, lifetimeCash: state.lifetimeCash,
    slots: { wagered: g.slots.wagered, paid: g.slots.paid },
    poker: { played: g.poker.played, net: g.poker.net, skillRewards: g.poker.skillRewards ?? 0 },
    buybacks: state.buybacks ?? 0,
  };
}

/**
 * Output share: each sector's revenue is credited to the models that produce it. With additive teams (FEAT-005) every
 * unlocked model gets its efficiency share; under the old rule (baseline) the single best model got all of it.
 */
function attribute(state, share) {
  const additive = typeof E.teamEfficiency === 'function';
  for (const s of DATA.sectors) {
    const a = state.sectors[s.id].agents;
    if (!a) continue;
    const effs = MODEL_IDS.map((id) => E.modelEfficiency(state, DATA, id, s.id));
    const sumEff = effs.reduce((x, y) => x + y, 0);
    if (sumEff <= 0) continue;
    const value = a * s.revenuePerAgent;
    if (additive) MODEL_IDS.forEach((id, i) => { share[id] += value * effs[i]; });
    else { const best = Math.max(...effs); share[MODEL_IDS[effs.indexOf(best)]] += value * best; }
  }
}

// ---------- prestige ----------
/** Greedy run to Doom, then Reboot and play again. Returns the duration and Weights of each run. */
export function prestigeRuns(seed = 1, runs = 3, maxHours = 16) {
  const state = createState(seed);
  const out = [];
  for (let i = 0; i < runs; i++) {
    if (i > 0) A.reboot(state, createCtx(state));
    const ctx = createCtx(state);
    const t0 = state.time;
    while (!state.ending && state.time - t0 < maxHours * 3600) {
      tick(state, 1, ctx);
      playerStep(state, ctx, STRATEGIES.greedy);
    }
    out.push({ run: i + 1, ending: state.ending, hours: (state.time - t0) / 3600, weights: state.weights });
  }
  return out;
}

// ---------- gambling audits ----------
/** Long-run slot return for a betting policy, with every luck source on and Hype high. */
export function slotAudit(policy, spins = 300000, seed = 7) {
  const state = createState(seed);
  for (const id of MODEL_IDS) state.models[id].unlocked = true;
  state.models.claude.level = 50; state.models.grok.level = 50;
  const ctx = createCtx(state);
  const g = G.ensureGamble(state);
  let wagered = 0;
  let paid = 0;
  for (let i = 0; i < spins; i++) {
    state.cash = 1e9; // fixed bankroll so the betting policy is the only variable
    state.hype = 100; state.heat = 0;
    const { min, max } = G.betLimits(state, 'cash');
    // "pity": bet the minimum, then the maximum on the spin the pity timer guarantees to win.
    const bet = policy === 'pity' ? (g.slots.loseStreak >= SLOTS.pity.loseStreak ? max : min) : policy === 'max' ? max : min;
    const before = state.cash;
    if (!G.playSlots(state, ctx, { currency: 'cash', bet }).ok) continue;
    wagered += bet;
    paid += state.cash - before + bet;
    state.eventLog.length = 0;
  }
  return { policy, spins, rtp: paid / wagered };
}

/** Poker return per hand as a share of the buy-in, for one policy against one rival. Credit line is reset per hand. */
export function pokerAudit(rivalId, policy, hands = 4000, seed = 11) {
  const state = createState(seed);
  for (const m of Object.values(state.models)) m.unlocked = false;
  const ctx = createCtx(state);
  const buyIn = 1000;
  let net = 0;
  let played = 0;
  for (let i = 0; i < hands; i++) {
    state.cash = 100000;
    if (state.gamble.poker.windowNet !== undefined) state.gamble.poker.windowNet = 0;
    const r = playPokerHand(state, ctx, buyIn, rivalId, policy);
    if (!r) continue;
    net += r.net;
    played++;
    state.eventLog.length = 0;
  }
  return { rivalId, policy, hands: played, roi: net / (played * buyIn) };
}

export function gamblingReport({ quick = false } = {}) {
  const spins = quick ? 60000 : 300000;
  const hands = quick ? 1000 : 4000;
  const audits = ['min', 'max', 'pity'].map((p) => slotAudit(p, spins));
  const poker = [];
  for (const r of G.pokerRivals()) for (const pol of Object.keys(POKER_POLICIES)) poker.push(pokerAudit(r.id, pol, hands));
  return { baseRtp: slotStats().rtp, audits, poker };
}

// ---------- stats ----------
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
const fmtT = (sec) => (sec === undefined || Number.isNaN(sec) ? 'never' : sec >= 3600 ? `${(sec / 3600).toFixed(2)} h` : `${(sec / 60).toFixed(1)} min`);
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const sci = (x) => (Math.abs(x) >= 1e6 ? x.toExponential(2) : x.toFixed(0));

export function summarize(results) {
  const by = {};
  for (const r of results) (by[r.name] ??= []).push(r);
  const out = {};
  for (const [name, rs] of Object.entries(by)) {
    const share = Object.fromEntries(MODEL_IDS.map((id) => [id, rs.reduce((a, r) => a + r.contribution[id], 0) / rs.length]));
    const ms = {};
    for (const [k] of MILESTONES) ms[k] = median(rs.map((r) => r.times[k]).filter((x) => x !== undefined));
    const endingCounts = {};
    for (const r of rs) endingCounts[r.ending ?? 'none'] = (endingCounts[r.ending ?? 'none'] ?? 0) + 1;
    out[name] = {
      runs: rs.length, doomRuns: rs.filter((r) => r.ending === 'doom').length, endingCounts,
      endMedian: median(rs.map((r) => r.endTime)), doomMedian: median(rs.filter((r) => r.ending === 'doom').map((r) => r.endTime)),
      share, ms, gapMedian: median(rs.map((r) => r.longestGap)),
      cashMedian: median(rs.map((r) => r.cash)),
      lifetimeCash: rs.reduce((a, r) => a + r.lifetimeCash, 0),
      slotsNet: rs.reduce((a, r) => a + r.slots.paid - r.slots.wagered, 0),
      slotsWagered: rs.reduce((a, r) => a + r.slots.wagered, 0),
      pokerNet: rs.reduce((a, r) => a + r.poker.net, 0),
      pokerHands: rs.reduce((a, r) => a + r.poker.played, 0),
      skillRewards: rs.reduce((a, r) => a + (r.poker.skillRewards ?? 0), 0),
      buybacksMedian: median(rs.map((r) => r.buybacks ?? 0)),
    };
  }
  return out;
}

export function runAll({ seeds = [1, 2, 3], names = Object.keys(STRATEGIES), maxHours = 16 } = {}) {
  const results = [];
  for (const name of names) for (const seed of seeds) results.push(runStrategy(name, seed, { maxHours }));
  return results;
}

export function checkTargets(sum, gam) {
  const problems = [];
  const g = sum.greedy;
  const h = g.endMedian / 3600;
  if (g.doomRuns < g.runs) problems.push(`greedy reached Doom on ${g.doomRuns}/${g.runs} seeds`);
  if (h < TARGET.minHours || h > TARGET.maxHours) problems.push(`greedy median Doom ${h.toFixed(2)} h is outside ${TARGET.minHours} to ${TARGET.maxHours} h`);
  const grokMin = g.ms.grok / 60;
  if (!(grokMin >= TARGET.grokMinutes[0] && grokMin <= TARGET.grokMinutes[1])) problems.push(`greedy Grok unlock ${fmtT(g.ms.grok)} is outside ${TARGET.grokMinutes[0]} to ${TARGET.grokMinutes[1]} min`);
  if (g.cashMedian > TARGET.maxEndCash) problems.push(`greedy leaves ${sci(g.cashMedian)} Cash unspent (limit ${sci(TARGET.maxEndCash)})`);
  const pa = sum.passive;
  if (pa && (pa.doomRuns < pa.runs || pa.doomMedian / 3600 > TARGET.maxPassiveHours)) problems.push(`passive bot: Doom on ${pa.doomRuns}/${pa.runs} seeds, median ${fmtT(pa.doomMedian)} (limit ${TARGET.maxPassiveHours} h)`);
  const top = Math.max(...Object.values(g.share));
  if (top > TARGET.maxModelShare) problems.push(`greedy: one model contributes ${pct(top)} (limit ${pct(TARGET.maxModelShare)})`);
  // Dominant strategy: training a single model must not beat training all of them.
  for (const name of Object.keys(sum).filter((n) => n.startsWith('focus_'))) {
    const s = sum[name];
    if (s.doomRuns === s.runs && s.doomMedian < g.doomMedian) problems.push(`${name} reaches Doom faster than greedy (${fmtT(s.doomMedian)} vs ${fmtT(g.doomMedian)})`);
  }
  for (const a of gam.audits) if (a.rtp >= 1) problems.push(`slots policy "${a.policy}" returns ${pct(a.rtp)} (must stay below 100%)`);
  for (const p of gam.poker) {
    if (p.policy !== 'skilled' && p.roi >= 0) problems.push(`poker: ${p.policy} play profits vs ${p.rivalId} (${pct(p.roi)} per hand)`);
    if (p.roi > TARGET.maxPokerSkillRoi) problems.push(`poker: ${p.policy} play vs ${p.rivalId} farms ${pct(p.roi)} per hand`);
  }
  if (!gam.poker.some((p) => p.policy === 'skilled' && p.roi > 0)) problems.push('poker: skilled play beats no rival');
  const gb = sum.gambler;
  if (gb) {
    const net = (gb.slotsNet + gb.pokerNet) / gb.lifetimeCash;
    if (net > TARGET.maxGambleShareOfIncome) problems.push(`gambler earns ${pct(net)} of lifetime Cash from the casino`);
    if (gb.doomRuns === gb.runs && gb.doomMedian < g.doomMedian * (1 - TARGET.maxGamblerSpeedup)) problems.push(`gambler reaches Doom ${pct(1 - gb.doomMedian / g.doomMedian)} sooner than greedy`);
  }
  const pr = gam.prestige ?? [];
  if (pr.length > 1 && pr[0].ending === 'doom' && pr[1].hours < pr[0].hours * 0.25) problems.push(`prestige: run 2 takes ${pr[1].hours.toFixed(2)} h, under a quarter of run 1`);
  const reached = new Set(Object.values(sum).flatMap((s) => Object.keys(s.endingCounts)));
  for (const id of ENDING_IDS) if (!reached.has(id)) problems.push(`ending "${id}" was never reached by any bot`);
  return problems;
}

// ---------- report ----------
const POLICY_LABEL = { station: 'Calling station', random: 'Random clicks', skilled: 'Skilled (exploits the rival)' };
const SLOT_LABEL = { min: 'always minimum bet', max: 'always maximum bet', pity: 'minimum bet, then maximum on the guaranteed pity spin' };

export function renderRun(sum, gam, problems) {
  const L = [];
  const rows = Object.entries(sum);
  L.push('#### Pacing (median over seeds)', '');
  L.push('| Strategy | Endings | Median end | Codex | Grok | Gemini | 1st sector | All sectors | Progress 50 | Final Button | Longest wait |');
  L.push('|---|---|---|---|---|---|---|---|---|---|---|');
  for (const [name, s] of rows) {
    const ends = Object.entries(s.endingCounts).map(([k, v]) => `${k} ${v}`).join(', ');
    L.push(`| ${STRATEGIES[name].label} | ${ends} | ${fmtT(s.endMedian)} | ${fmtT(s.ms.codex)} | ${fmtT(s.ms.grok)} | ${fmtT(s.ms.gemini)} | ${fmtT(s.ms.firstSector)} | ${fmtT(s.ms.allSectors)} | ${fmtT(s.ms.progress50)} | ${fmtT(s.ms.finalButton)} | ${fmtT(s.gapMedian)} |`);
  }
  L.push('', '"Longest wait" is the longest stretch in which the bot found nothing to buy. Runs stop at 16 h.', '');
  L.push('#### Model contribution', '');
  L.push('Share of sector output produced by each model, summed over the run (late game, where most Cash is earned, weighs most).', '');
  L.push('| Strategy | Claude | Codex | Grok | Gemini | Top share |');
  L.push('|---|---|---|---|---|---|');
  for (const [name, s] of rows) L.push(`| ${STRATEGIES[name].label} | ${MODEL_IDS.map((id) => pct(s.share[id])).join(' | ')} | ${pct(Math.max(...Object.values(s.share)))} |`);
  L.push('', `Median Cash left at the end of a greedy run: ${sci(sum.greedy.cashMedian)} (median ${sum.greedy.buybacksMedian} Share Buybacks bought).`, '');
  L.push('#### Gambling', '');
  L.push('Slots audit: Claude and Grok at level 50, Gemini unlocked, Hype 100, fixed bankroll.', '');
  L.push('| Test | Return |', '|---|---|');
  L.push(`| Base reel table (analytic) | ${pct(gam.baseRtp)} |`);
  for (const a of gam.audits) L.push(`| Slots, ${SLOT_LABEL[a.policy]}, ${a.spins} spins | ${pct(a.rtp)} |`);
  L.push('', 'Poker audit: net result per hand as a share of the buy-in (no model luck).', '');
  const rivals = [...new Set(gam.poker.map((p) => p.rivalId))];
  L.push(`| Policy | ${rivals.join(' | ')} |`, `|---|${rivals.map(() => '---').join('|')}|`);
  for (const pol of Object.keys(POKER_POLICIES)) L.push(`| ${POLICY_LABEL[pol]} | ${rivals.map((r) => pct(gam.poker.find((p) => p.rivalId === r && p.policy === pol).roi)).join(' | ')} |`);
  const gb = sum.gambler;
  if (gb) {
    L.push('', `Gambler bot (${gb.runs} runs, ${gb.pokerHands} poker hands): slots net ${sci(gb.slotsNet)} on ${sci(gb.slotsWagered)} wagered, poker net ${sci(gb.pokerNet)}, ${gb.skillRewards} Table Read rewards; casino total ${pct((gb.slotsNet + gb.pokerNet) / gb.lifetimeCash)} of lifetime Cash. Median Doom ${fmtT(gb.doomMedian)} vs greedy ${fmtT(sum.greedy.doomMedian)}.`);
  }
  if (gam.prestige) {
    L.push('', '#### Prestige (seed 1, greedy, Reboot after each Doom)', '');
    L.push('| Run | Ending | Duration | Weights after |', '|---|---|---|---|');
    for (const p of gam.prestige) L.push(`| ${p.run} | ${p.ending ?? 'none'} | ${fmtT(p.hours * 3600)} | ${p.weights} |`);
  }
  L.push('', problems.length ? `**Target check: ${problems.length} problem(s).**` : '**Target check: all targets met.**');
  for (const p of problems) L.push(`- ${p}`);
  return L.join('\n');
}

/** Key numbers for the before/after table. */
export function keyNumbers(sum, gam) {
  const g = sum.greedy;
  const best = (pol) => Math.max(...gam.poker.filter((p) => p.policy === pol).map((p) => p.roi));
  const focusFastest = Object.entries(sum).filter(([n]) => n.startsWith('focus_')).map(([n, s]) => ({ n, t: s.doomRuns === s.runs ? s.doomMedian : Infinity })).sort((a, b) => a.t - b.t)[0];
  return {
    greedyDoom: g.doomMedian, greedyDoomRuns: `${g.doomRuns}/${g.runs}`, codex: g.ms.codex, grok: g.ms.grok, gemini: g.ms.gemini,
    firstSector: g.ms.firstSector, allSectors: g.ms.allSectors, longestWait: g.gapMedian, endCash: g.cashMedian,
    topShare: Math.max(...Object.values(g.share)),
    fastestFocus: !focusFastest ? 'n/a' : Number.isFinite(focusFastest.t) ? `${focusFastest.n} ${fmtT(focusFastest.t)}` : 'none reaches Doom on every seed',
    passive: sum.passive ? `${Object.entries(sum.passive.endingCounts).map(([k, v]) => `${k} ${v}`).join(', ')}, ${fmtT(sum.passive.endMedian)}` : 'n/a',
    slotsWorst: Math.max(...gam.audits.map((a) => a.rtp)), pokerSkilled: best('skilled'), pokerRandom: best('random'),
    run2: gam.prestige?.[1] ? gam.prestige[1].hours * 3600 : null, run2Weights: gam.prestige?.[0]?.weights ?? null,
    endings: [...new Set(Object.values(sum).flatMap((s) => Object.keys(s.endingCounts)))].filter((e) => e !== 'none').sort().join(', '),
  };
}

const KEY_ROWS = [
  ['greedyDoom', 'Greedy median time to Doom (target 4 to 6 h)', fmtT], ['greedyDoomRuns', 'Greedy seeds that reach Doom', String],
  ['codex', 'Codex unlocked (GDD: 15 min)', fmtT], ['grok', 'Grok unlocked (GDD: 45 min)', fmtT], ['gemini', 'Gemini unlocked (GDD: 1.5 h)', fmtT],
  ['firstSector', 'First sector fully automated (GDD: 1 h)', fmtT], ['allSectors', 'All sectors automated (GDD: 4 h)', fmtT],
  ['longestWait', 'Longest stretch with nothing to buy (greedy)', fmtT], ['endCash', 'Unspent Cash at the end (greedy)', sci],
  ['topShare', 'Largest single-model output share, greedy (target at most 60%)', pct], ['fastestFocus', 'Fastest train-only-one-model strategy', String],
  ['passive', 'Passive player (30 min check-ins)', String],
  ['slotsWorst', 'Best slots return under any betting policy (must be below 100%)', pct],
  ['pokerSkilled', 'Best skilled poker result per hand', pct], ['pokerRandom', 'Best random-play poker result per hand', pct],
  ['run2', 'Second run after Reboot (prestige)', fmtT], ['run2Weights', 'Weights earned by the first Doom', String],
  ['endings', 'Endings reached by the bots', String],
];

function compareTable(before, after) {
  const L = ['| Metric | Before | After |', '|---|---|---|'];
  for (const [k, label, f] of KEY_ROWS) L.push(`| ${label} | ${before && before[k] !== undefined && before[k] !== null ? f(before[k]) : 'n/a'} | ${f(after[k])} |`);
  return L.join('\n');
}

export function main(argv = process.argv.slice(2)) {
  const quick = argv.includes('--quick');
  const seedArg = argv.find((a) => a.startsWith('--seeds='));
  const n = seedArg ? Number(seedArg.split('=')[1]) : quick ? 2 : 3;
  const seeds = Array.from({ length: n }, (_, i) => i + 1);
  const t0 = Date.now();
  const results = runAll({ seeds });
  const sum = summarize(results);
  const gam = gamblingReport({ quick });
  gam.prestige = prestigeRuns(1, quick ? 2 : 3);
  const problems = checkTargets(sum, gam);
  const keys = keyNumbers(sum, gam);
  const body = renderRun(sum, gam, problems);
  if (argv.includes('--json')) console.log(JSON.stringify({ sum, gam, problems, keys }, null, 1));
  console.log(body);
  console.log(`\nSimulated ${results.length} runs in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  if (argv.includes('--baseline')) {
    writeFileSync(join(ROOT, 'docs', 'balance-baseline.json'), JSON.stringify(keys, null, 1) + '\n');
    writeFileSync(join(ROOT, 'docs', 'balance-baseline.md'), body + '\n');
  } else if (!quick && !argv.includes('--no-write')) writeReport(body, keys, seeds);
  return problems;
}

function writeReport(current, keys, seeds) {
  const path = join(ROOT, 'docs', 'BALANCE_REPORT.md');
  mkdirSync(dirname(path), { recursive: true });
  const read = (f) => (existsSync(join(ROOT, 'docs', f)) ? readFileSync(join(ROOT, 'docs', f), 'utf8').trim() : null);
  const baseKeys = read('balance-baseline.json') ? JSON.parse(read('balance-baseline.json')) : null;
  const baseBody = read('balance-baseline.md') ?? '_No baseline recorded._';
  const pass2Keys = read('balance-pass2-before.json') ? JSON.parse(read('balance-pass2-before.json')) : null;
  const pass2Body = read('balance-pass2-before.md') ?? '_Not recorded._';
  const text = [
    '# Balance Report',
    '',
    `Generated by \`npm run sim\` (tools/sim.js). Do not edit by hand. Seeds ${seeds.join(', ')}, fixed 1 s step, one player decision per check-in.`,
    'Each "Before" column comes from running this same simulator on an older commit: 7b78d7a for the second pass, 06c65ef for the first (FEAT-005) pass.',
    'Design reasoning for every change is in `docs/CRITIQUE.md`.',
    '',
    '## Second balance pass: before and after',
    '',
    'The "Before" column is this simulator run on commit 7b78d7a (before the second pass), frozen in `docs/balance-pass2-before.json` and `docs/balance-pass2-before.md`.',
    '',
    compareTable(pass2Keys, keys),
    '',
    '## First balance pass (FEAT-005): before and after',
    '',
    'The "Before" column is commit 06c65ef, frozen in `docs/balance-baseline.json` and `docs/balance-baseline.md`.',
    '',
    compareTable(baseKeys, keys),
    '',
    '## After (current tuning)',
    '',
    current,
    '',
    '## Before the second pass (commit 7b78d7a)',
    '',
    pass2Body,
    '',
    '## Before the first pass (commit 06c65ef)',
    '',
    baseBody,
  ].join('\n');
  writeFileSync(path, text + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = main();
  if (problems.length) {
    console.error(`\n${problems.length} balance target(s) missed.`);
    process.exit(1);
  }
}
