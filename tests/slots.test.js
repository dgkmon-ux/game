import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../src/core/rng.js';
import { createState } from '../src/core/state.js';
import { createCtx } from '../src/core/tick.js';
import { serialize, deserialize } from '../src/core/save.js';
import { SLOTS, GAMBLE_LIMITS, POKER, LOSS_EVENTS } from '../src/data/gambling.js';
import {
  slotStats, rawSpin, spinSlots, newSlotCounters, lineMult, jackpotHypeFactor, maxHypeRtp,
} from '../src/core/slots.js';
import * as G from '../src/core/gamble.js';

/** Fake rng that replays a fixed list of values, then repeats the last (or cycles). */
const stub = (values, cycle = false) => {
  let i = 0;
  const next = () => values[cycle ? i++ % values.length : Math.min(i++, values.length - 1)];
  return { next, chance: (p) => next() < p, int: () => 0, range: (a) => a, getState: () => i, setState() {} };
};
// Reel positions (weights 34/24/18/12/8/4 of 100): 0.1 token, 0.4 gpu, 0.6 prompt, 0.8 hallucination, 0.9 agi, 0.99 singularity
const LOSS = [0.4, 0.6, 0.8];
const TOKENS = [0.1, 0.1, 0.1];

// ---------- analytic RTP ----------
test('analytic stats match an independent brute-force enumeration of the data table', () => {
  const syms = SLOTS.symbols;
  const total = syms.reduce((a, s) => a + s.weight, 0);
  let rtp = 0, p = 0;
  for (const a of syms) for (const b of syms) for (const c of syms) {
    const pr = (a.weight / total) * (b.weight / total) * (c.weight / total);
    p += pr;
    let pay = 0;
    if (a.id === b.id && b.id === c.id) pay = a.triple;
    else if ([a, b, c].filter((s) => s.id === 'token').length === 2) pay = SLOTS.pairToken;
    rtp += pr * pay;
  }
  assert.ok(Math.abs(p - 1) < 1e-12);
  const st = slotStats();
  assert.ok(Math.abs(st.rtp - rtp) < 1e-12);
  assert.ok(st.rtp < 1 && st.rtp > 0.85, `rtp ${st.rtp}`);
  assert.ok(st.winChance > 0.2 && st.winChance < 0.4);
  assert.ok(Math.abs(st.jackpotChance - (4 / 100) ** 3) < 1e-12);
});

test('line payouts: triples, two tokens, and non-wins', () => {
  assert.equal(lineMult(['gpu', 'gpu', 'gpu']), 10);
  assert.equal(lineMult(['token', 'token', 'token']), 6);
  assert.equal(lineMult(['token', 'gpu', 'token']), 1);
  assert.equal(lineMult(['gpu', 'gpu', 'token']), 0);
  assert.equal(lineMult(['token', 'gpu', 'prompt']), 0);
  assert.equal(lineMult(['singularity', 'singularity', 'singularity']), 325);
});

test('Monte Carlo: 1e6 raw spins land within 1 percent (absolute) of the analytic RTP, on several seeds', () => {
  const target = slotStats().rtp;
  for (const seed of [1, 2, 3]) {
    const rng = createRng(seed);
    const n = 1_000_000;
    let paid = 0;
    for (let i = 0; i < n; i++) paid += rawSpin(rng).mult;
    const rtp = paid / n;
    assert.ok(Math.abs(rtp - target) < 0.01, `seed ${seed}: measured ${rtp}, analytic ${target}`);
  }
});

test('Monte Carlo: win frequency matches the analytic win chance', () => {
  const rng = createRng(8);
  let wins = 0;
  const n = 400_000;
  for (let i = 0; i < n; i++) if (rawSpin(rng).mult > 0) wins++;
  assert.ok(Math.abs(wins / n - slotStats().winChance) < 0.005);
});

test('with pity and every luck source on, long-run RTP stays below 100 percent', () => {
  const state = createState(3);
  for (const m of Object.values(state.models)) { m.unlocked = true; m.level = 50; }
  state.models.gemini.duplicates = 1;
  state.hype = 1e6; // max jackpot bonus
  const ctx = createCtx(state);
  let wagered = 0, paid = 0;
  for (let i = 0; i < 300_000; i++) {
    state.cash = 1000;
    const r = G.playSlots(state, ctx, { currency: 'cash', bet: 10 });
    assert.ok(r.ok);
    wagered += r.bet; paid += r.payout;
  }
  const rtp = paid / wagered;
  assert.ok(rtp < 1, `full-stack rtp ${rtp}`);
  assert.ok(rtp > slotStats().rtp, 'luck and pity should help the player a little');
  assert.ok(maxHypeRtp() < 0.02);
});

test('pity-only RTP is a little above the base table but still a house edge', () => {
  const rng = createRng(4), c = newSlotCounters();
  let paid = 0;
  const n = 1_000_000;
  for (let i = 0; i < n; i++) paid += spinSlots(rng, c, {}).mult;
  const rtp = paid / n;
  assert.ok(rtp > slotStats().rtp && rtp < 0.96, `pity rtp ${rtp}`);
});

// ---------- pity ----------
test('pity timer: the spin after 12 straight losses is a guaranteed win of at least 1x', () => {
  const c = newSlotCounters();
  const rng = stub(LOSS, true);
  for (let i = 0; i < SLOTS.pity.loseStreak; i++) {
    const r = spinSlots(rng, c, {});
    assert.equal(r.mult, 0);
    assert.equal(r.pity, false);
  }
  assert.equal(c.loseStreak, 12);
  const r = spinSlots(rng, c, {});
  assert.equal(r.pity, true);
  assert.ok(r.mult >= SLOTS.pity.guaranteedMult);
  assert.equal(c.loseStreak, 0);
});

test('pity timer: loss streak never exceeds 12 over 300k real spins', () => {
  const rng = createRng(6), c = newSlotCounters();
  let streak = 0, worst = 0, pities = 0;
  for (let i = 0; i < 300_000; i++) {
    const r = spinSlots(rng, c, {});
    streak = r.mult > 0 ? 0 : streak + 1;
    worst = Math.max(worst, streak);
    if (r.pity) pities++;
  }
  assert.ok(worst <= SLOTS.pity.loseStreak, `worst ${worst}`);
  assert.ok(pities > 100);
});

test('jackpot pity: after 60 spins without a jackpot a second roll doubles the odds', () => {
  const c = newSlotCounters();
  c.sinceJackpot = SLOTS.pity.jackpotSpins - 1;
  const early = spinSlots(stub([...LOSS, 0]), c, {});
  assert.equal(early.jackpot, false);          // still below the threshold: no extra roll
  assert.equal(c.sinceJackpot, SLOTS.pity.jackpotSpins);
  const hit = spinSlots(stub([...LOSS, 0]), c, {});
  assert.equal(hit.jackpot, true);
  assert.equal(hit.mult, 325);
  assert.equal(c.sinceJackpot, 0);
  assert.equal(c.jackpots, 1);
  const miss = spinSlots(stub([...LOSS, 0]), { ...newSlotCounters(), sinceJackpot: 99 }, {});
  assert.equal(miss.jackpot, true);
  const noRoll = spinSlots(stub([...LOSS, 0.9]), { ...newSlotCounters(), sinceJackpot: 99 }, {});
  assert.equal(noRoll.jackpot, false);
});

test('jackpot probability roughly doubles once pity is active (measured)', () => {
  const rng = createRng(12);
  let hits = 0;
  const n = 3_000_000;
  for (let i = 0; i < n; i++) {
    const c = { ...newSlotCounters(), sinceJackpot: 100 };
    if (spinSlots(rng, c, {}).jackpot) hits++;
  }
  const base = slotStats().jackpotChance;
  assert.ok(hits / n > base * 1.6 && hits / n < base * 2.4, `${hits / n} vs ${base}`);
});

test('jackpot pays more with Hype, capped', () => {
  assert.equal(jackpotHypeFactor(0), 1);
  assert.ok(jackpotHypeFactor(50) > 1.2 && jackpotHypeFactor(50) < 1.3);
  assert.equal(jackpotHypeFactor(1e9), 1 + SLOTS.hypeBonusCap);
  assert.equal(jackpotHypeFactor(-5), 1);
  const win = [0.99, 0.99, 0.99];
  const lo = spinSlots(stub(win), newSlotCounters(), { hype: 0 });
  const hi = spinSlots(stub(win), newSlotCounters(), { hype: 100 });
  assert.equal(lo.mult, 325);
  assert.equal(hi.mult, 325 * 1.5);
});

// ---------- luck ----------
test('Gemini rerolls one losing spin, then needs to recharge', () => {
  const c = newSlotCounters();
  const r = spinSlots(stub([...LOSS, ...TOKENS]), c, { gemini: true });
  assert.equal(r.rerolled, 'gemini');
  assert.equal(r.mult, 6 * SLOTS.luck.luckPayFactor);
  const again = spinSlots(stub([...LOSS, ...TOKENS]), c, { gemini: true });
  assert.equal(again.rerolled, null);
  assert.equal(again.mult, 0);
  c.sinceReroll = SLOTS.luck.geminiRerollEvery;
  assert.equal(spinSlots(stub([...LOSS, ...TOKENS]), c, { gemini: true }).rerolled, 'gemini');
  // Never rerolls a win.
  const w = spinSlots(stub(TOKENS), newSlotCounters(), { gemini: true });
  assert.equal(w.rerolled, null);
  assert.equal(w.mult, 6);
});

test('Grok luck bonus rerolls a loss with its probability', () => {
  const hit = spinSlots(stub([...LOSS, 0.01, ...TOKENS]), { ...newSlotCounters(), sinceReroll: 0 }, { luckBonus: 0.05 });
  assert.equal(hit.rerolled, 'grok');
  assert.equal(hit.mult, 6 * SLOTS.luck.luckPayFactor);
  const miss = spinSlots(stub([...LOSS, 0.5, ...TOKENS]), { ...newSlotCounters(), sinceReroll: 0 }, { luckBonus: 0.05 });
  assert.equal(miss.rerolled, null);
  assert.equal(miss.mult, 0);
});

// ---------- determinism ----------
test('determinism: same seed and counters give the same spins; different seed differs', () => {
  const run = (seed) => { const r = createRng(seed), c = newSlotCounters(); return Array.from({ length: 500 }, () => spinSlots(r, c, { luckBonus: 0.05, gemini: true })); };
  assert.deepEqual(run(9), run(9));
  assert.notDeepEqual(run(9), run(10));
});

// ---------- economy integration ----------
const fresh = (seed = 1) => { const state = createState(seed); return { state, ctx: createCtx(state) }; };

test('playSlots: validates currency and the 1 to 10 percent bet window', () => {
  const { state, ctx } = fresh();
  state.cash = 1000;
  assert.equal(G.playSlots(state, ctx, { bet: 5 }).reason, 'bet_too_small');
  assert.equal(G.playSlots(state, ctx, { bet: 101 }).reason, 'bet_too_large');
  assert.equal(G.playSlots(state, ctx, { bet: -1 }).reason, 'bad_bet');
  assert.equal(G.playSlots(state, ctx, { bet: NaN }).reason, 'bad_bet');
  assert.equal(G.playSlots(state, ctx, { currency: 'gold', bet: 10 }).reason, 'bad_currency');
  assert.equal(state.cash, 1000, 'rejected bets never touch Cash');
  const limits = G.betLimits(state, 'cash');
  assert.deepEqual([limits.min, limits.max], [10, 100]);
  state.cash = 0;
  assert.equal(G.playSlots(state, ctx, { bet: 1 }).reason, 'cannot_afford');
  state.ending = { id: 'x' };
  state.cash = 1000;
  assert.equal(G.playSlots(state, ctx, { bet: 10 }).reason, 'game_over');
});

test('playSlots: Cash moves by exactly payout minus bet, and Compute can be staked', () => {
  const { state, ctx } = fresh(2);
  state.models.claude.unlocked = false;
  for (let i = 0; i < 200; i++) {
    state.cash = 1000;
    const r = G.playSlots(state, ctx, { bet: 20 });
    assert.ok(r.ok);
    assert.ok(Math.abs(state.cash - (1000 + r.net)) < 1e-9);
    assert.ok(Math.abs(r.net - (r.bet * r.mult - r.bet)) < 1e-9);
    assert.equal(r.refund, 0);
  }
  state.compute = 500;
  state.cash = 1000;
  const r = G.playSlots(state, ctx, { currency: 'compute', bet: 25 });
  assert.ok(r.ok);
  assert.equal(state.cash, 1000);
  assert.ok(Math.abs(state.compute - (500 + r.net)) < 1e-9);
});

test('playSlots: state-synced rng makes it deterministic and save/load safe (no save scumming)', () => {
  const play = (reloadEvery) => {
    let { state, ctx } = fresh(5);
    const out = [];
    for (let i = 0; i < 60; i++) {
      state.cash = 1000;
      if (reloadEvery && i % reloadEvery === 0) { state = deserialize(serialize(state)); ctx = createCtx(state); }
      const r = G.playSlots(state, ctx, { bet: 10 });
      out.push([r.line.join(), r.payout]);
    }
    return out;
  };
  assert.deepEqual(play(0), play(0));
  assert.deepEqual(play(0), play(7), 'reloading the save mid-session changes nothing');
  // Reloading right before a spin cannot reroll it.
  const { state, ctx } = fresh(5);
  const snap = serialize(state);
  const a = G.playSlots(state, ctx, { bet: 10 });
  const s2 = deserialize(snap);
  const b = G.playSlots(s2, createCtx(s2), { bet: 10 });
  assert.deepEqual(a.line, b.line);
});

test('Claude refunds part of every loss, scaling with level up to a cap', () => {
  const run = (claude) => {
    const { state, ctx } = fresh(7);
    state.models.claude.unlocked = claude;
    state.models.claude.level = 50;
    let refund = 0, net = 0;
    for (let i = 0; i < 300; i++) { state.cash = 1000; const r = G.playSlots(state, ctx, { bet: 10 }); refund += r.refund; net += r.net; }
    return { refund, net };
  };
  const on = run(true), off = run(false);
  assert.equal(off.refund, 0);
  assert.ok(on.refund > 0);
  assert.ok(on.net > off.net);
  const { state } = fresh();
  assert.ok(SLOTS.luck.claudeRefundCap <= 0.03);
  state.models.claude.level = 50;
  assert.ok(SLOTS.luck.claudeRefundBase + SLOTS.luck.claudeRefundPerLevel * 49 >= SLOTS.luck.claudeRefundCap);
});

test('big losses can trigger events, Claude and the loss threshold gate them', () => {
  const { state, ctx } = fresh(11);
  state.models.claude.unlocked = false;
  const seen = new Set();
  for (let i = 0; i < 400 && seen.size < LOSS_EVENTS.length; i++) {
    state.cash = 1000;
    state.hype = 50;
    const r = G.playSlots(state, ctx, { bet: 100 });
    if (r.event) { seen.add(r.event); assert.ok(state.eventLog.some((e) => e.id === r.event)); }
  }
  assert.ok(seen.size >= 2, [...seen].join());
  assert.ok(state.heat >= 0 && state.heat <= 100);
  // Tiny losses (1%) are below every threshold.
  const { state: s2, ctx: c2 } = fresh(11);
  s2.models.claude.unlocked = false;
  for (let i = 0; i < 300; i++) { s2.cash = 10000; assert.equal(G.playSlots(s2, c2, { bet: 100 }).event, null); }
  assert.ok(LOSS_EVENTS.every((e) => e.minLossPct >= 0.03));
});

test('Codex shows the odds, others do not; a Grok owner gets the luck bonus reported', () => {
  const { state } = fresh();
  assert.equal(G.gambleOdds(state, createCtx(state).data), null);
  state.models.codex.unlocked = true;
  state.models.grok.unlocked = true;
  const o = G.gambleOdds(state, createCtx(state).data);
  assert.ok(Math.abs(o.slots.baseRtp - slotStats().rtp) < 1e-12);
  assert.equal(o.slots.luckBonus, 0.05);
  assert.equal(o.slots.spinsToPity, 12);
  assert.equal(o.slots.spinsToJackpotPity, 60);
});

test('old saves without a gamble block load and play', () => {
  const { state } = fresh();
  const old = JSON.parse(serialize(state));
  delete old.gamble;
  const s = deserialize(JSON.stringify(old));
  assert.ok(s.gamble.slots);
  const o = { ...s }; delete o.gamble;
  const ctx = createCtx(o);
  o.cash = 1000;
  assert.ok(G.playSlots(o, ctx, { bet: 10 }).ok);
  assert.ok(o.gamble.slots.spins === 1);
});

// ---------- poker integration ----------
// Tests of other poker mechanics reset the credit line so it never blocks a hand; it has its own test below.
const sit = (state, ctx, buyIn = 100, rivalId = 'megacorp') => { G.ensureGamble(state).poker.windowNet = 0; return G.pokerSit(state, ctx, { buyIn, rivalId }); };

test('pokerSit: buy-in window, one hand at a time, Cash is escrowed then settled', () => {
  const { state, ctx } = fresh(3);
  state.models.claude.unlocked = false;
  state.cash = 1000;
  assert.equal(sit(state, ctx, 5).reason, 'bet_too_small');
  assert.equal(sit(state, ctx, 101).reason, 'bet_too_large');
  assert.equal(G.pokerSit(state, ctx, { buyIn: 50, rivalId: 'nobody' }).reason, 'unknown_rival');
  assert.equal(G.pokerSit(state, ctx, { buyIn: 50.5 }).reason, 'bad_bet');
  assert.equal(state.cash, 1000);
  const r = sit(state, ctx, 100);
  assert.ok(r.ok);
  if (state.gamble.poker.hand) {
    assert.equal(state.cash, 900, 'buy-in leaves Cash while the hand is live');
    assert.equal(sit(state, ctx, 100).reason, 'hand_in_progress');
    assert.equal(G.pokerAct(state, ctx, { type: 'bogus' }).reason, 'illegal_action');
    const f = G.pokerAct(state, ctx, { type: 'fold' });
    assert.ok(f.ok);
  }
  assert.equal(state.gamble.poker.hand, null);
  assert.equal(G.pokerAct(state, ctx, { type: 'fold' }).reason, 'no_hand');
  assert.ok(state.gamble.poker.last);
  assert.equal(state.gamble.poker.played, 1);
});

test('poker economy: with no model effects, Cash delta equals chip delta, and the house only takes the rake', () => {
  const { state, ctx } = fresh(9);
  for (const m of Object.values(state.models)) m.unlocked = false;
  let rakeTotal = 0, playerNet = 0, rivalNet = 0;
  for (let i = 0; i < 400; i++) {
    state.cash = 1000;
    sit(state, ctx, 100, ['megacorp', 'initech', 'globex'][i % 3]);
    let guard = 0;
    while (state.gamble.poker.hand) {
      assert.ok(guard++ < 40);
      const h = state.gamble.poker.hand;
      G.pokerAct(state, ctx, { type: h.bets[0] === h.bets[1] ? 'check' : 'call' });
    }
    const last = state.gamble.poker.last;
    assert.equal(last.refund, 0);
    assert.ok(Math.abs(state.cash - (1000 + last.net)) < 1e-9);
    assert.equal(last.back + (200 - last.back - last.result.rake) + last.result.rake, 200);
    rakeTotal += last.result.rake; playerNet += last.net; rivalNet += 200 - last.back - last.result.rake - 100;
  }
  assert.ok(rakeTotal >= 0);
  assert.ok(Math.abs(playerNet + rivalNet + rakeTotal) < 1e-6, 'player net + rival net + rake = 0');
});

test('poker: Claude refunds part of a loss, Grok adds mean-preserving variance, Insider Tip can drop', () => {
  const play = (setup, hands = 400) => {
    const { state, ctx } = fresh(13);
    for (const m of Object.values(state.models)) m.unlocked = false;
    setup(state);
    const nets = []; const rates = []; let tips = 0, refunds = 0;
    for (let i = 0; i < hands; i++) {
      state.cash = 1000;
      sit(state, ctx, 100, 'initech');
      let guard = 0;
      while (state.gamble.poker.hand && guard++ < 40) G.pokerAct(state, ctx, { type: P_CALL(state) });
      const l = state.gamble.poker.last;
      nets.push(l.net); if (l.tip) tips++; refunds += l.refund;
      if (l.refund > 0) rates.push(l.refund / (l.refund - l.net));
    }
    return { nets, tips, refunds, rates, mean: nets.reduce((a, b) => a + b, 0) / nets.length };
  };
  const P_CALL = (state) => { const h = state.gamble.poker.hand; return h.bets[0] === h.bets[1] ? 'check' : 'call'; };
  const plain = play(() => {});
  const claude = play((s) => { s.models.claude.unlocked = true; s.models.claude.level = 50; });
  const grok = play((s) => { s.models.grok.unlocked = true; });
  assert.equal(plain.refunds, 0);
  // Compare refund rates per losing hand, not means: a refund can drop a loss below a loss-event threshold, which shifts the rng stream.
  assert.ok(claude.refunds > 0 && claude.rates.length > 20);
  const expected = Math.min(POKER.claudeRefundCap, POKER.claudeRefundBase + POKER.claudeRefundPerLevel * 49);
  for (const r of claude.rates) assert.ok(Math.abs(r - expected) < 1e-9, `refund rate ${r}`);
  const sd = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };
  assert.ok(sd(grok.nets) !== sd(plain.nets));
  assert.ok(Math.abs(grok.mean - plain.mean) < 6, `grok mean ${grok.mean} vs ${plain.mean}`);
  assert.ok(plain.tips > 0 && plain.tips < 120, `tips ${plain.tips}`);
  assert.ok(POKER.insiderTip.mult > 1);
});

test('Gemini mulligan: once per hand, before acting, needs Gemini; Codex equity does not touch the game rng', () => {
  const { state, ctx } = fresh(21);
  state.cash = 1000;
  state.models.claude.unlocked = false;
  let guard = 0;
  while (!state.gamble.poker.hand && guard++ < 50) { state.cash = 1000; sit(state, ctx, 100, 'megacorp'); }
  assert.ok(state.gamble.poker.hand);
  assert.equal(G.pokerReroll(state, ctx).reason, 'locked');
  state.models.gemini.unlocked = true;
  assert.ok(G.pokerReroll(state, ctx).ok);
  assert.equal(G.pokerReroll(state, ctx).reason, 'cannot_reroll');
  const h = state.gamble.poker.hand;
  assert.equal(new Set([...h.hole[0], ...h.hole[1], ...h.deck]).size, 52, 'deck stays a full permutation');
  assert.equal(G.pokerOdds(state), null, 'locked without Codex');
  state.models.codex.unlocked = true;
  const rngBefore = state.rngState;
  const o = G.pokerOdds(state);
  assert.ok(o.equity > 0 && o.equity < 1);
  assert.equal(state.rngState, rngBefore);
  assert.deepEqual(G.pokerOdds(state), o);
});

test('poker survives a save/load in the middle of a hand', () => {
  const { state, ctx } = fresh(31);
  state.models.claude.unlocked = false;
  let guard = 0;
  while (!state.gamble.poker.hand && guard++ < 50) { state.cash = 1000; sit(state, ctx, 100); }
  const s2 = deserialize(serialize(state));
  const c2 = createCtx(s2);
  const a = G.pokerAct(state, ctx, { type: 'call' });
  const b = G.pokerAct(s2, c2, { type: 'call' });
  assert.equal(a.ok, b.ok);
  assert.deepEqual(state.gamble.poker, s2.gamble.poker);
  assert.equal(state.cash, s2.cash);
});

test('limits come from data and stay within the GDD cap of 10 percent', () => {
  assert.equal(GAMBLE_LIMITS.maxBetPct, 0.1);
  const { state } = fresh();
  state.cash = 12345;
  assert.deepEqual(G.pokerLimits(state), { min: 124, max: 1234 });
  state.cash = 50;
  assert.ok(G.pokerLimits(state).max < 10);
  assert.equal(sit(state, createCtx(state), 10).reason, 'cannot_afford');
});
