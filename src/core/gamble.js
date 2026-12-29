// Gambling actions: ties Token Slots and Venture Poker to the economy, model luck traits, and loss events.
// Same contract as actions.js: each returns { ok, reason, ... } and mutates state only on success.
// Randomness follows the useAbility pattern: sync ctx.rng from state.rngState, write it back after.
import { GAMBLE_LIMITS, SLOTS, POKER, LOSS_EVENTS } from '../data/gambling.js';
import { getModifiers, rates } from './economy.js';
import { applyEffects } from './events.js';
import { createRng } from './rng.js';
import { newSlotCounters, spinSlots, slotStats, jackpotHypeFactor } from './slots.js';
import * as P from './poker.js';

const fail = (reason) => ({ ok: false, reason });
const live = (state) => (state.ending ? fail('game_over') : null);

export function newGambleState() {
  return { slots: newSlotCounters(), poker: { hand: null, rivalId: null, played: 0, won: 0, net: 0, windowStart: 0, windowNet: 0, skillAt: null, skillRewards: 0 } };
}

/** Old saves may lack the gambling block. */
export function ensureGamble(state) {
  state.gamble ??= newGambleState();
  state.gamble.slots = { ...newSlotCounters(), ...state.gamble.slots };
  state.gamble.poker = { ...newGambleState().poker, ...state.gamble.poker };
  return state.gamble;
}

const unlocked = (state, id) => !!state.models[id]?.unlocked;
const level = (state, id) => state.models[id]?.level ?? 1;

export function betLimits(state, currency) {
  const have = Math.max(0, state[currency]);
  const max = have * GAMBLE_LIMITS.maxBetPct;
  return { min: Math.min(max, Math.max(1, have * GAMBLE_LIMITS.minBetPct)), max };
}

function claudeRefund(state, base, perLevel, cap) {
  if (!unlocked(state, 'claude')) return 0;
  return Math.min(cap, base + perLevel * (level(state, 'claude') - 1));
}

/** Loss triggered events. At most one fires. Claude lowers the chance through negativeEventMult. */
function lossEvent(state, ctx, loss, resourceBefore, currency) {
  if (currency !== 'cash' || loss <= 0 || resourceBefore <= 0) return null;
  const pct = loss / resourceBefore;
  const mult = getModifiers(state, ctx.data).negativeEventMult;
  for (const ev of LOSS_EVENTS) {
    if (pct < ev.minLossPct) continue;
    if (!ctx.rng.chance(Math.min(1, ev.chance * mult))) continue;
    applyEffects(state, ctx.data, ev.effects);
    state.eventLog.push({ id: ev.id, t: state.time });
    if (state.eventLog.length > 50) state.eventLog.shift();
    return ev.id;
  }
  return null;
}

function credit(state, currency, amount) {
  state[currency] += amount;
  if (currency === 'cash' && amount > 0) state.lifetimeCash += amount;
}

/** What Codex reveals. Null unless Codex is unlocked. */
export function gambleOdds(state, data) {
  if (!unlocked(state, 'codex')) return null;
  const st = slotStats();
  const luck = getModifiers(state, data).luckBonus;
  return {
    slots: {
      baseRtp: st.rtp, winChance: st.winChance, jackpotChance: st.jackpotChance,
      jackpotMult: SLOTS.symbols.find((s) => s.jackpot).triple * jackpotHypeFactor(state.hype),
      luckBonus: luck,
      spinsToPity: Math.max(0, SLOTS.pity.loseStreak - ensureGamble(state).slots.loseStreak),
      spinsToJackpotPity: Math.max(0, SLOTS.pity.jackpotSpins - ensureGamble(state).slots.sinceJackpot),
    },
  };
}

/** Spin Token Slots. bet is in `currency` (cash or compute), 1% to 10% of what you hold. */
export function playSlots(state, ctx, { currency = 'cash', bet } = {}) {
  const l = live(state);
  if (l) return l;
  if (!GAMBLE_LIMITS.currencies.includes(currency)) return fail('bad_currency');
  if (!Number.isFinite(bet) || bet <= 0) return fail('bad_bet');
  const { min, max } = betLimits(state, currency);
  if (state[currency] < 1) return fail('cannot_afford');
  if (bet < min - 1e-9) return fail('bet_too_small');
  if (bet > max + 1e-9) return fail('bet_too_large');

  const g = ensureGamble(state);
  const { rng, data } = ctx;
  rng.setState(state.rngState);
  const before = state[currency];
  state[currency] -= bet;
  const mods = getModifiers(state, data);
  const streak = g.slots.loseStreak;
  const streakAvg = streak > 0 ? (g.slots.streakWagered ?? 0) / streak : bet;
  const spin = spinSlots(rng, g.slots, {
    luckBonus: mods.luckBonus, gemini: unlocked(state, 'gemini'), hype: state.hype,
  });
  // The pity win pays on the average bet of the losing streak, so raising the bet right before it gains nothing.
  const pityBase = spin.pity ? Math.min(bet, streakAvg || bet) : bet;
  let payout = pityBase * spin.mult;
  const shortfall = bet - payout;
  let refund = 0;
  if (shortfall > 0) {
    refund = shortfall * claudeRefund(state, SLOTS.luck.claudeRefundBase, SLOTS.luck.claudeRefundPerLevel, SLOTS.luck.claudeRefundCap);
    payout += refund;
  }
  credit(state, currency, payout);
  g.slots.wagered += bet;
  g.slots.paid += payout;
  g.slots.streakWagered = spin.mult > 0 ? 0 : (g.slots.streakWagered ?? 0) + bet;
  const loss = Math.max(0, bet - payout);
  const event = lossEvent(state, ctx, loss, before, currency);
  state.rngState = rng.getState();
  return { ok: true, ...spin, bet, payout, refund, net: payout - bet, event };
}

// ---------- poker ----------
export const pokerRivals = () => POKER.rivals;

export function pokerLimits(state) {
  const have = Math.max(0, Math.floor(state.cash));
  return { min: Math.max(10, Math.ceil(have * GAMBLE_LIMITS.minBetPct)), max: Math.floor(have * GAMBLE_LIMITS.maxBetPct) };
}

/** Remaining poker winnings allowed in the current credit-line window. Resets the window when it has expired. */
export function pokerCredit(state, data) {
  const g = ensureGamble(state);
  const cl = POKER.creditLine;
  if (state.time - (g.poker.windowStart ?? 0) >= cl.windowSeconds) { g.poker.windowStart = state.time; g.poker.windowNet = 0; }
  const cap = Math.max(cl.minCash, rates(state, data).cash * cl.incomeSeconds);
  const resetsIn = Math.max(0, cl.windowSeconds - (state.time - g.poker.windowStart));
  return { cap, used: Math.max(0, g.poker.windowNet ?? 0), left: Math.max(0, cap - (g.poker.windowNet ?? 0)), resetsIn };
}

/** Sit down and be dealt a hand. buyIn is whole Cash, 1% to 10% of Cash and at least 10. */
export function pokerSit(state, ctx, { buyIn, rivalId = POKER.rivals[0].id } = {}) {
  const l = live(state);
  if (l) return l;
  const g = ensureGamble(state);
  if (g.poker.hand) return fail('hand_in_progress');
  if (!POKER.rivals.some((r) => r.id === rivalId)) return fail('unknown_rival');
  if (!Number.isInteger(buyIn)) return fail('bad_bet');
  const { min, max } = pokerLimits(state);
  if (max < 10) return fail('cannot_afford');
  if (buyIn < min) return fail('bet_too_small');
  if (buyIn > max) return fail('bet_too_large');
  if (pokerCredit(state, ctx.data).left <= 0) return fail('credit_line');

  const { rng } = ctx;
  rng.setState(state.rngState);
  state.cash -= buyIn;
  // Alternate the button so neither side owns the blind disadvantage.
  const button = g.poker.played % 2 === 0 ? 1 : 0;
  const hand = P.openHand(rng, { buyIn, rivalId, button });
  g.poker.hand = hand;
  g.poker.rivalId = rivalId;
  g.poker.cashBefore = state.cash + buyIn;
  state.rngState = rng.getState();
  settleIfOver(state, ctx);
  return { ok: true, hand };
}

/** Gemini's one-time mulligan on the current hand. */
export function pokerReroll(state, ctx) {
  const l = live(state);
  if (l) return l;
  const g = ensureGamble(state);
  if (!g.poker.hand) return fail('no_hand');
  if (!unlocked(state, 'gemini')) return fail('locked');
  const { rng } = ctx;
  rng.setState(state.rngState);
  const r = P.rerollHole(g.poker.hand, rng, 0);
  state.rngState = rng.getState();
  return r;
}

/** Player action in the current hand. Settles into Cash when the hand ends. */
export function pokerAct(state, ctx, action) {
  const l = live(state);
  if (l) return l;
  const g = ensureGamble(state);
  if (!g.poker.hand) return fail('no_hand');
  const { rng } = ctx;
  rng.setState(state.rngState);
  const r = P.playerAct(g.poker.hand, rng, action);
  state.rngState = rng.getState();
  if (!r.ok) return r;
  const hand = g.poker.hand;
  const settled = settleIfOver(state, ctx);
  return { ok: true, hand, settled };
}

function settleIfOver(state, ctx) {
  const g = state.gamble;
  const h = g.poker.hand;
  if (!h || !h.result) return null;
  const { rng } = ctx;
  rng.setState(state.rngState);
  const buyIn = h.buyIn;
  let back = P.chipsOf(h, 0);
  const net = back - buyIn;
  let adjusted = net;
  // Grok: mean-preserving variance on the result.
  if (unlocked(state, 'grok') && net !== 0) {
    adjusted = net * rng.range(1 - POKER.grokVariance, 1 + POKER.grokVariance);
  }
  // Claude: refunds part of a loss.
  let refund = 0;
  if (adjusted < 0) {
    refund = -adjusted * claudeRefund(state, POKER.claudeRefundBase, POKER.claudeRefundPerLevel, POKER.claudeRefundCap);
    adjusted += refund;
  }
  back = buyIn + adjusted;
  credit(state, 'cash', back);
  let tip = false;
  if (net > 0 && rng.chance(POKER.insiderTipChance)) {
    state.buffs.push({ ...POKER.insiderTip, remaining: POKER.insiderTip.duration });
    tip = true;
  }
  // Skill reward: winning a hand you played aggressively gives Hype and some Data (never Cash, so the credit line still caps income).
  let skill = null;
  const R = POKER.skillReward;
  if (net > 0 && h.log.some((e) => e.seat === 0 && e.type === 'raise') && (g.poker.skillAt === null || g.poker.skillAt === undefined || state.time - g.poker.skillAt >= R.cooldown)) {
    g.poker.skillAt = state.time;
    g.poker.skillRewards = (g.poker.skillRewards ?? 0) + 1;
    const hypeBefore = state.hype;
    const dataPts = Math.max(R.minData, rates(state, ctx.data).dataPts * R.dataSeconds);
    applyEffects(state, ctx.data, [{ t: 'hype', v: R.hype }]);
    const hype = state.hype - hypeBefore;
    state.dataPts += dataPts;
    skill = { hype, dataPts };
  }
  const event = lossEvent(state, ctx, Math.max(0, buyIn - back), g.poker.cashBefore, 'cash');
  g.poker.played += 1;
  if (net > 0) g.poker.won += 1;
  g.poker.net += adjusted;
  g.poker.windowNet = (g.poker.windowNet ?? 0) + adjusted;
  g.poker.hand = null;
  g.poker.last = { result: h.result, buyIn, back, net: adjusted, refund, tip, skill, event, rival: h.rivalId };
  state.rngState = rng.getState();
  return g.poker.last;
}

/** Codex shows equity vs a random hand for the player's current hole cards. Uses a private rng so the game stream is untouched. */
export function pokerOdds(state) {
  const g = ensureGamble(state);
  if (!g.poker.hand || !unlocked(state, 'codex')) return null;
  const h = g.poker.hand;
  const rng = createRng(h.buyIn * 7919 + h.board.length * 104729 + h.hole[0][0] * 31 + h.hole[0][1]);
  return { equity: P.estimateEquity(h.hole[0], h.board, rng) };
}
