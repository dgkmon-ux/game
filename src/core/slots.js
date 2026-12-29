// Token Slots: 3 reels, weighted symbols, analytic RTP, pity timers, Hype-linked jackpot, model luck.
// Pure functions of (rng, counters, luck). No state mutation outside the counters object passed in.
import { SLOTS } from '../data/gambling.js';

const SYMS = SLOTS.symbols;
const TOTAL_WEIGHT = SYMS.reduce((a, s) => a + s.weight, 0);
const JACKPOT = SYMS.find((s) => s.jackpot);

export function newSlotCounters() {
  return { spins: 0, loseStreak: 0, streakWagered: 0, sinceJackpot: 0, sinceReroll: SLOTS.luck.geminiRerollEvery, jackpots: 0, wagered: 0, paid: 0 };
}

export function pickSymbol(rng) {
  let r = rng.next() * TOTAL_WEIGHT;
  for (const s of SYMS) { r -= s.weight; if (r < 0) return s.id; }
  return SYMS[SYMS.length - 1].id;
}

/** Payout multiple (of the bet) for a line of three symbol ids, before Hype and luck. */
export function lineMult(line) {
  const [a, b, c] = line;
  if (a === b && b === c) return SYMS.find((s) => s.id === a).triple;
  const tokens = line.filter((x) => x === 'token').length;
  return tokens === 2 ? SLOTS.pairToken : 0;
}

export function jackpotHypeFactor(hype) {
  return 1 + Math.min(SLOTS.hypeBonusCap, Math.max(0, hype) / SLOTS.hypeBonusScale);
}

/** Exact statistics of the base reel table (no pity, no luck, Hype 0), by enumerating every line. */
export function slotStats() {
  let rtp = 0, winChance = 0, jackpotChance = 0, second = 0;
  for (const a of SYMS) for (const b of SYMS) for (const c of SYMS) {
    const p = (a.weight * b.weight * c.weight) / TOTAL_WEIGHT ** 3;
    const m = lineMult([a.id, b.id, c.id]);
    rtp += p * m;
    second += p * m * m;
    if (m > 0) winChance += p;
    if (a.jackpot && b.jackpot && c.jackpot) jackpotChance += p;
  }
  return { rtp, winChance, jackpotChance, variance: second - rtp * rtp };
}

/** Upper bound on RTP contributed by Hype: jackpot share of RTP times the cap. */
export function maxHypeRtp() {
  const p = (JACKPOT.weight / TOTAL_WEIGHT) ** 3;
  return p * JACKPOT.triple * SLOTS.hypeBonusCap;
}

/** One raw spin of the base table. Used by the Monte Carlo test and by spinSlots. */
export function rawSpin(rng) {
  const line = [pickSymbol(rng), pickSymbol(rng), pickSymbol(rng)];
  return { line, mult: lineMult(line) };
}

/**
 * Full spin with pity and luck.
 * luck: { luckBonus (Grok), gemini (bool), hype }.
 * Mutates counters. Returns { line, mult, base, jackpot, pity, rerolled }.
 */
export function spinSlots(rng, counters, luck = {}) {
  const c = counters;
  const pj = (JACKPOT.weight / TOTAL_WEIGHT) ** 3;
  let { line, mult } = rawSpin(rng);
  let jackpot = line.every((s) => s === JACKPOT.id);

  // Jackpot pity: past the threshold, a second independent jackpot roll doubles the odds until it hits.
  if (!jackpot && c.sinceJackpot >= SLOTS.pity.jackpotSpins && rng.chance(pj)) {
    line = [JACKPOT.id, JACKPOT.id, JACKPOT.id];
    mult = JACKPOT.triple;
    jackpot = true;
  }

  // Luck reroll: one per spin, only on a loss, paid at luckPayFactor.
  let rerolled = null;
  c.sinceReroll += 1;
  if (mult === 0) {
    if (luck.gemini && c.sinceReroll >= SLOTS.luck.geminiRerollEvery) {
      c.sinceReroll = 0;
      rerolled = 'gemini';
    } else if (luck.luckBonus > 0 && rng.chance(luck.luckBonus)) {
      rerolled = 'grok';
    }
    if (rerolled) {
      const r = rawSpin(rng);
      line = r.line;
      mult = r.mult * SLOTS.luck.luckPayFactor;
      jackpot = false; // rerolled jackpots pay the table value at the luck factor, no Hype bonus
    }
  }

  const base = mult;
  if (jackpot) mult *= jackpotHypeFactor(luck.hype ?? 0);

  // Loss-streak pity: guaranteed minimum win.
  let pity = false;
  if (mult === 0 && c.loseStreak >= SLOTS.pity.loseStreak) {
    mult = SLOTS.pity.guaranteedMult;
    pity = true;
  }

  c.spins += 1;
  c.loseStreak = mult > 0 ? 0 : c.loseStreak + 1;
  if (jackpot) { c.sinceJackpot = 0; c.jackpots += 1; } else c.sinceJackpot += 1;
  return { line, mult, base, jackpot, pity, rerolled };
}
