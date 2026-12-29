// Venture Poker: heads-up Texas Hold'em engine. Pure, JSON-serializable hand state, all randomness via injected rng.
// Chips are integers. Invariant: stacks[0] + stacks[1] + pot + rake === 2 * buyIn at every moment.
import { POKER } from '../data/gambling.js';

export const RANKS = '23456789TJQKA';
export const SUITS = 'cdhs';
export const HAND_NAMES = [
  'High Card', 'Pair', 'Two Pair', 'Three of a Kind', 'Straight', 'Flush', 'Full House', 'Four of a Kind',
  'Straight Flush', 'Royal Flush',
];

// Cards are ints 0..51: rank = c >> 2 (0 = deuce, 12 = ace), suit = c & 3.
export const rankOf = (c) => c >> 2;
export const suitOf = (c) => c & 3;
export const cardName = (c) => RANKS[rankOf(c)] + SUITS[suitOf(c)];
export const parseCard = (s) => RANKS.indexOf(s[0]) * 4 + SUITS.indexOf(s[1]);
export const parseCards = (str) => str.trim().split(/\s+/).map(parseCard);

export function createDeck() { return Array.from({ length: 52 }, (_, i) => i); }

/** Fisher-Yates using the injected rng. Returns a new array. */
export function shuffle(rng, deck) {
  const d = deck.slice();
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

// ---------- hand evaluation ----------
const B = 13;

/** Score exactly five cards. Higher is better; equal means a tie. Score = category * 13^5 + kickers in base 13. */
export function eval5(cards) {
  const ranks = cards.map(rankOf).sort((a, b) => b - a);
  const flush = cards.every((c) => suitOf(c) === suitOf(cards[0]));
  const counts = new Map();
  for (const r of ranks) counts.set(r, (counts.get(r) ?? 0) + 1);
  // Group by (count desc, rank desc)
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  let straightHigh = -1;
  if (groups.length === 5) {
    if (ranks[0] - ranks[4] === 4) straightHigh = ranks[0];
    else if (ranks[0] === 12 && ranks[1] === 3) straightHigh = 3; // wheel A-2-3-4-5, five high
  }
  let cat;
  let order;
  if (straightHigh >= 0 && flush) { cat = 8; order = [straightHigh]; }
  else if (groups[0][1] === 4) { cat = 7; order = groups.map((g) => g[0]); }
  else if (groups[0][1] === 3 && groups[1][1] === 2) { cat = 6; order = groups.map((g) => g[0]); }
  else if (flush) { cat = 5; order = ranks; }
  else if (straightHigh >= 0) { cat = 4; order = [straightHigh]; }
  else if (groups[0][1] === 3) { cat = 3; order = groups.map((g) => g[0]); }
  else if (groups[0][1] === 2 && groups[1][1] === 2) { cat = 2; order = groups.map((g) => g[0]); }
  else if (groups[0][1] === 2) { cat = 1; order = groups.map((g) => g[0]); }
  else { cat = 0; order = ranks; }
  let score = cat;
  for (let i = 0; i < 5; i++) score = score * B + (order[i] ?? 0);
  return score;
}

/** Best five-card score from five to seven cards. */
export function evaluate(cards) {
  const n = cards.length;
  if (n < 5 || n > 7) throw new Error('evaluate needs 5 to 7 cards');
  let best = -1;
  const pick = [0, 0, 0, 0, 0];
  const rec = (start, depth) => {
    if (depth === 5) { const s = eval5(pick.map((i) => cards[i])); if (s > best) best = s; return; }
    for (let i = start; i <= n - (5 - depth); i++) { pick[depth] = i; rec(i + 1, depth + 1); }
  };
  rec(0, 0);
  return best;
}

/** 0..9 category of a score. 9 is a royal flush (ace-high straight flush). */
export function categoryOf(score) {
  const cat = Math.floor(score / B ** 5);
  return cat === 8 && Math.floor(score / B ** 4) % B === 12 ? 9 : cat;
}
export const handName = (score) => HAND_NAMES[categoryOf(score)];

// ---------- strength heuristics for the rival AI ----------
export function preflopStrength(hole) {
  const [a, b] = hole.map(rankOf).sort((x, y) => y - x);
  if (a === b) return 0.55 + 0.45 * (a / 12);
  const suited = suitOf(hole[0]) === suitOf(hole[1]) ? 0.05 : 0;
  const connected = a - b <= 1 ? 0.05 : a - b === 2 ? 0.02 : 0;
  return 0.12 + 0.38 * (a / 12) + 0.2 * (b / 12) + suited + connected;
}

function hasFlushDraw(cards) {
  const n = [0, 0, 0, 0];
  for (const c of cards) n[suitOf(c)] += 1;
  return n.some((x) => x === 4);
}

function hasStraightDraw(cards) {
  const have = new Set(cards.map(rankOf));
  if (have.has(12)) have.add(-1);
  const straightWith = (set) => {
    for (let lo = -1; lo <= 8; lo++) { let ok = true; for (let k = 0; k < 5; k++) if (!set.has(lo + k)) { ok = false; break; } if (ok) return true; }
    return false;
  };
  if (straightWith(have)) return false;
  for (let r = 0; r < 13; r++) {
    if (have.has(r)) continue;
    const s = new Set(have); s.add(r); if (r === 12) s.add(-1);
    if (straightWith(s)) return true;
  }
  return false;
}

/** Strength estimate in [0, 1] from hole cards and the board. */
export function handStrength(hole, board) {
  if (board.length < 3) return preflopStrength(hole);
  const score = evaluate([...hole, ...board]);
  const cat = categoryOf(score);
  const table = [0.15, 0.45, 0.7, 0.8, 0.88, 0.92, 0.96, 0.99, 1, 1];
  let s = table[cat];
  const top = Math.max(...hole.map(rankOf));
  const boardTop = Math.max(...board.map(rankOf));
  if (cat === 0) s += 0.1 * (top / 12);
  if (cat === 1) {
    // A pair using a hole card beats a pair that is only on the board.
    const pairRank = Math.floor(score / B ** 4) % B;
    const usesHole = hole.some((c) => rankOf(c) === pairRank);
    s = usesHole ? 0.38 + 0.2 * (pairRank / 12) + (pairRank >= boardTop ? 0.05 : 0) : 0.2 + 0.05 * (top / 12);
  }
  if (board.length < 5) {
    const all = [...hole, ...board];
    if (cat < 4 && hasFlushDraw(all)) s += 0.15;
    else if (cat < 4 && hasStraightDraw(all)) s += 0.1;
  }
  return Math.min(1, s);
}

// ---------- hand state machine ----------
const STREETS = ['preflop', 'flop', 'turn', 'river'];

export function blindsFor(buyIn) {
  const bb = Math.max(2, Math.floor(buyIn / POKER.buyInBlinds));
  return { bb, sb: Math.max(1, Math.floor(bb / 2)) };
}

function commit(h, seat, amount) {
  const a = Math.min(amount, h.stacks[seat]);
  h.stacks[seat] -= a;
  h.bets[seat] += a;
  h.pot += a;
  return a;
}

/**
 * Deal a new heads-up hand. Seat 0 is the player, seat 1 the rival. The button posts the small blind and acts first preflop.
 * Both seats start with `buyIn` chips (the rival is funded by the house).
 */
export function startHand(rng, { buyIn, rivalId = POKER.rivals[0].id, button = 1 }) {
  if (!Number.isInteger(buyIn) || buyIn < 10) throw new Error('buyIn must be an integer >= 10');
  const rival = POKER.rivals.find((r) => r.id === rivalId);
  if (!rival) throw new Error(`Unknown rival ${rivalId}`);
  const deck = shuffle(rng, createDeck());
  const { bb, sb } = blindsFor(buyIn);
  const h = {
    buyIn, rivalId, profile: rival.profile, button, bb, sb,
    stacks: [buyIn, buyIn], bets: [0, 0], pot: 0, rake: 0,
    hole: [[deck.pop(), deck.pop()], [deck.pop(), deck.pop()]],
    board: [], deck,
    street: 'preflop', toAct: button, acted: [false, false], raises: 0, lastRaise: bb,
    rerolled: false, log: [], result: null,
  };
  commit(h, button, sb);
  commit(h, 1 - button, bb);
  return h;
}

export const isOver = (h) => h.result !== null;

export function legalActions(h, seat) {
  if (h.result || h.toAct !== seat) return [];
  const toCall = Math.max(...h.bets) - h.bets[seat];
  const opp = 1 - seat;
  const acts = [];
  if (toCall > 0) acts.push('fold', 'call');
  else acts.push('check');
  const canRaise = h.stacks[seat] > toCall && h.stacks[opp] > 0 && h.raises < POKER.maxRaisesPerStreet;
  if (canRaise) acts.push('raise');
  if (h.stacks[seat] > 0) acts.push('allin');
  return acts;
}

/** Min and max raise-to totals for the current street (max is all-in). */
export function raiseBounds(h, seat) {
  const max = h.bets[seat] + h.stacks[seat];
  const min = Math.min(max, Math.max(...h.bets) + h.lastRaise);
  return { min, max };
}

function showdownScores(h) {
  return [evaluate([...h.hole[0], ...h.board]), evaluate([...h.hole[1], ...h.board])];
}

function finish(h, winner, reason) {
  // Rake only from pots that saw a flop.
  if (h.board.length >= 3) h.rake = Math.floor(h.pot * POKER.rakePct);
  const net = h.pot - h.rake;
  const payout = [0, 0];
  let scores = null;
  if (winner === 'split') {
    const half = Math.floor(net / 2);
    payout[0] = half; payout[1] = half;
    payout[1 - h.button] += net - 2 * half; // odd chip to the out-of-position seat
  } else payout[winner] = net;
  if (reason === 'showdown') scores = showdownScores(h);
  h.stacks[0] += payout[0];
  h.stacks[1] += payout[1];
  h.pot = 0;
  h.bets = [0, 0];
  h.street = 'done';
  h.result = {
    winner, reason, payout, rake: h.rake,
    hands: scores ? scores.map(handName) : null,
  };
}

function runOut(h) {
  while (h.board.length < 5) h.board.push(h.deck.pop());
  const [a, b] = showdownScores(h);
  finish(h, a > b ? 0 : b > a ? 1 : 'split', 'showdown');
}

function advanceStreet(h) {
  h.bets = [0, 0];
  h.acted = [false, false];
  h.raises = 0;
  h.lastRaise = h.bb;
  if (h.street === 'river') return runOut(h);
  // Someone is all-in: no more betting, deal everything out.
  if (h.stacks[0] === 0 || h.stacks[1] === 0) return runOut(h);
  const next = STREETS[STREETS.indexOf(h.street) + 1];
  h.street = next;
  const n = next === 'flop' ? 3 : 1;
  for (let i = 0; i < n; i++) h.board.push(h.deck.pop());
  h.toAct = 1 - h.button; // out of position acts first after the flop
  return undefined;
}

/** Apply one action for `seat`. action = { type: fold|check|call|raise|allin, amount? (raise-to total this street) }. */
export function applyAction(h, seat, action) {
  if (h.result) return { ok: false, reason: 'hand_over' };
  if (h.toAct !== seat) return { ok: false, reason: 'not_your_turn' };
  const legal = legalActions(h, seat);
  let type = action.type;
  if (!legal.includes(type)) return { ok: false, reason: 'illegal_action' };
  const opp = 1 - seat;
  const toCall = Math.max(...h.bets) - h.bets[seat];

  if (type === 'allin') type = h.stacks[seat] > toCall && legal.includes('raise') ? 'raise' : 'call';
  let amount = action.amount;
  if (action.type === 'allin') amount = raiseBounds(h, seat).max;

  if (type === 'fold') {
    h.log.push({ seat, type });
    finish(h, opp, 'fold');
    return { ok: true };
  }
  if (type === 'check') {
    h.acted[seat] = true;
    h.log.push({ seat, type });
  } else if (type === 'call') {
    const paid = commit(h, seat, toCall);
    h.acted[seat] = true;
    h.log.push({ seat, type: 'call', amount: paid });
  } else if (type === 'raise') {
    const { min, max } = raiseBounds(h, seat);
    if (!Number.isInteger(amount)) return { ok: false, reason: 'bad_amount' };
    if (amount > max || amount < min) return { ok: false, reason: 'bad_amount' };
    const prevMax = Math.max(...h.bets);
    commit(h, seat, amount - h.bets[seat]);
    h.lastRaise = Math.max(h.lastRaise, amount - prevMax);
    h.raises += 1;
    h.acted = [false, false];
    h.acted[seat] = true;
    h.log.push({ seat, type: 'raise', amount });
  }

  if (h.bets[0] === h.bets[1] && h.acted[0] && h.acted[1]) advanceStreet(h);
  else h.toAct = opp;
  return { ok: true };
}

/** One-time Gemini mulligan: redeal the acting player's hole cards before any action. */
export function rerollHole(h, rng, seat = 0) {
  if (h.result || h.rerolled || h.street !== 'preflop') return { ok: false, reason: 'cannot_reroll' };
  if (h.log.some((e) => e.seat === seat)) return { ok: false, reason: 'cannot_reroll' };
  h.deck = shuffle(rng, [...h.deck, ...h.hole[seat]]);
  h.hole[seat] = [h.deck.pop(), h.deck.pop()];
  h.rerolled = true;
  return { ok: true };
}

// ---------- rival AI ----------
/** Choose an action for `seat` from hand strength and its profile. Deterministic given the rng. */
export function decide(h, seat, rng, profile = POKER.profiles[h.profile]) {
  const legal = legalActions(h, seat);
  const toCall = Math.max(...h.bets) - h.bets[seat];
  const strength = handStrength(h.hole[seat], h.board);
  const potOdds = toCall / (h.pot + toCall || 1);
  const bluff = rng.chance(profile.bluff);
  const canRaise = legal.includes('raise');
  const raiseTo = () => {
    const { min, max } = raiseBounds(h, seat);
    const size = Math.round(h.pot * (0.5 + 0.5 * strength));
    return Math.max(min, Math.min(max, Math.max(...h.bets) + Math.max(size, h.bb)));
  };
  const shove = (amt) => (amt >= raiseBounds(h, seat).max ? { type: 'allin' } : { type: 'raise', amount: amt });

  if (toCall === 0) {
    if (canRaise && (strength >= profile.raiseAt || bluff)) return shove(raiseTo());
    return { type: 'check' };
  }
  if (canRaise && strength >= profile.raiseAt + 0.12) return shove(raiseTo());
  if (canRaise && bluff && strength < profile.callAt) return shove(raiseTo());
  // Each profile has a readable leak: tight over-folds to raises, loose ignores pot odds, bluffing over-bluffs.
  const facingRaise = h.raises > 0; // the opponent raised on this street (blinds are not raises)
  const need = profile.callAt + potOdds * (profile.potOddsWeight ?? 0.9) + (facingRaise ? profile.raisedPenalty ?? 0 : 0);
  if (strength >= need) return { type: 'call' };
  return { type: 'fold' };
}

/** Let the rival act until it is the player's turn or the hand ends. */
export function runRival(h, rng) {
  let guard = 0;
  while (!h.result && h.toAct === 1) {
    const r = applyAction(h, 1, decide(h, 1, rng));
    if (!r.ok) applyAction(h, 1, { type: legalActions(h, 1).includes('check') ? 'check' : 'call' });
    if (++guard > 50) throw new Error('rival loop did not terminate');
  }
}

/** Open a hand against the rival: deal, post blinds, and let the rival act first if it holds the button. */
export function openHand(rng, opts) {
  const h = startHand(rng, opts);
  runRival(h, rng);
  return h;
}

/** Player acts, then the rival responds until the player must act again or the hand ends. */
export function playerAct(h, rng, action) {
  const r = applyAction(h, 0, action);
  if (r.ok) runRival(h, rng);
  return r;
}

/** Chips held by `seat` after the hand: the amount the player cashes out. */
export const chipsOf = (h, seat) => h.stacks[seat];

/**
 * Monte Carlo equity of the player's hole cards versus a random rival hand. Uses its own seeded rng
 * so asking never disturbs the game's random stream. Shown by Codex.
 */
export function estimateEquity(hole, board, rng, samples = 300) {
  const known = new Set([...hole, ...board]);
  const rest = createDeck().filter((c) => !known.has(c));
  let score = 0;
  for (let i = 0; i < samples; i++) {
    const d = shuffle(rng, rest);
    const opp = [d[0], d[1]];
    const full = [...board, ...d.slice(2, 2 + 5 - board.length)];
    const a = evaluate([...hole, ...full]);
    const b = evaluate([...opp, ...full]);
    score += a > b ? 1 : a === b ? 0.5 : 0;
  }
  return score / samples;
}
