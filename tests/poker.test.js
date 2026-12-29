import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../src/core/rng.js';
import * as P from '../src/core/poker.js';
import { POKER } from '../src/data/gambling.js';

const C = P.parseCards;
const score = (s) => P.evaluate(C(s));

// ---------- evaluator ----------
test('hand ranking table: every category is recognised', () => {
  const table = [
    ['As Kd 9h 5c 2d', 0, 'High Card'],
    ['As Ad 9h 5c 2d', 1, 'Pair'],
    ['As Ad 9h 9c 2d', 2, 'Two Pair'],
    ['As Ad Ah 5c 2d', 3, 'Three of a Kind'],
    ['5s 6d 7h 8c 9d', 4, 'Straight'],
    ['As 2d 3h 4c 5d', 4, 'Straight'],       // wheel
    ['Ts Jd Qh Kc Ad', 4, 'Straight'],       // broadway
    ['As Ks 9s 5s 2s', 5, 'Flush'],
    ['As Ad Ah 5c 5d', 6, 'Full House'],
    ['As Ad Ah Ac 2d', 7, 'Four of a Kind'],
    ['5s 6s 7s 8s 9s', 8, 'Straight Flush'],
    ['As 2s 3s 4s 5s', 8, 'Straight Flush'], // steel wheel
    ['Ts Js Qs Ks As', 9, 'Royal Flush'],
  ];
  for (const [cards, cat, name] of table) {
    const s = score(cards);
    assert.equal(P.categoryOf(s), cat, cards);
    assert.equal(P.handName(s), name, cards);
  }
});

test('hand ranking: categories are strictly ordered by the representative hands', () => {
  const ladder = [
    '7s 5d 4h 3c 2d', 'As Ad 9h 5c 2d', 'As Ad 9h 9c 2d', '2s 2d 2h 5c 9d', '5s 6d 7h 8c 9d',
    'As Ks 9s 5s 2s', '2s 2d 2h 5c 5d', '2s 2d 2h 2c 9d', '5s 6s 7s 8s 9s', 'Ts Js Qs Ks As',
  ].map(score);
  for (let i = 1; i < ladder.length; i++) assert.ok(ladder[i] > ladder[i - 1], `rung ${i}`);
});

test('tie breaks: kickers, pairs, straights, flushes, full houses', () => {
  const gt = (a, b, msg) => assert.ok(score(a) > score(b), msg);
  gt('As Ad Kh 5c 2d', 'Ac Ah Qd 5s 2h', 'pair kicker');
  gt('As Ad Kh 5c 2d', 'Ks Kd Ah 5s 2h', 'higher pair beats lower pair');
  gt('As Ad 9h 9c 2d', 'Ks Kd Qh Qc Ad', 'two pair top pair decides');
  gt('As Ad 9h 9c 3d', 'Ac Ah 9s 9d 2d', 'two pair kicker');
  gt('As Ad 9h 9c 2d', 'Ac Ah 8s 8d Kd', 'two pair second pair decides');
  gt('2s 3d 4h 5c 6d', 'As 2d 3h 4c 5d', 'six-high straight beats the wheel');
  gt('Ts Jd Qh Kc Ad', '9s Td Jh Qc Kd', 'ace-high straight beats king-high');
  gt('As Ks 9s 5s 3s', 'As Ks 9s 5s 2s', 'flush last kicker');
  gt('Ks Kd Kh 2c 2d', 'Qs Qd Qh Ac Ad', 'full house trips decide');
  gt('3s 3d 3h Ac Ad', '3c 3h 3s 2c 2d', 'full house pair decides');
  gt('As Ad Ah Ac 3d', 'Ks Kd Kh Kc Ad', 'quads rank decides');
  gt('As Ad Ah Ac 3d', 'Ac Ad Ah As 2d', 'quads kicker');
  gt('Ts Js Qs Ks As', '9s Ts Js Qs Ks', 'royal beats king-high straight flush');
});

test('equal hands tie regardless of suits and order', () => {
  assert.equal(score('As Kd 9h 5c 2d'), score('Ac Kh 9d 5s 2c'));
  assert.equal(score('2d 5c 9h Kd As'), score('As Kd 9h 5c 2d'));
});

test('evaluate picks the best five of seven and the board can play', () => {
  assert.equal(P.categoryOf(score('As Ad 2c 3d 9h Kc Kh')), 2);
  assert.equal(P.categoryOf(score('As Ks 2s 3s 9s Kc Kh')), 5);
  assert.equal(P.categoryOf(score('2s 3d 4h 5c 9d As Kd')), 4);        // wheel inside seven cards
  assert.equal(P.categoryOf(score('As Ad Ah 5c 5d 5h 2d')), 6);        // two trips make a full house
  assert.equal(score('Ts Js Qs Ks As 2c 2d'), score('Ts Js Qs Ks As 3c 4d'));
  assert.throws(() => P.evaluate(C('As Ad Ah 5c')));
});

test('exhaustive: all 2,598,960 five-card hands match the known category counts', () => {
  const counts = new Array(10).fill(0);
  const cs = [0, 0, 0, 0, 0];
  for (cs[0] = 0; cs[0] < 52; cs[0]++) for (cs[1] = cs[0] + 1; cs[1] < 52; cs[1]++) for (cs[2] = cs[1] + 1; cs[2] < 52; cs[2]++)
    for (cs[3] = cs[2] + 1; cs[3] < 52; cs[3]++) for (cs[4] = cs[3] + 1; cs[4] < 52; cs[4]++) counts[P.categoryOf(P.eval5(cs))]++;
  assert.deepEqual(counts, [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 36, 4]);
});

// ---------- deck and determinism ----------
test('shuffle is a permutation of 52 and depends on the seed only', () => {
  const a = P.shuffle(createRng(5), P.createDeck());
  assert.deepEqual([...a].sort((x, y) => x - y), P.createDeck());
  assert.deepEqual(a, P.shuffle(createRng(5), P.createDeck()));
  assert.notDeepEqual(a, P.shuffle(createRng(6), P.createDeck()));
  assert.equal(P.cardName(P.parseCard('Qh')), 'Qh');
});

function scripted(seed, hands) {
  const rng = createRng(seed);
  const out = [];
  for (let i = 0; i < hands; i++) {
    const h = P.openHand(rng, { buyIn: 100, rivalId: POKER.rivals[i % 3].id, button: i % 2 });
    let guard = 0;
    while (!h.result && guard++ < 30) {
      const legal = P.legalActions(h, 0);
      P.playerAct(h, rng, { type: legal.includes('check') ? 'check' : 'call' });
    }
    out.push(JSON.stringify([h.hole, h.board, h.stacks, h.result]));
  }
  return out;
}

test('determinism: same seed replays identical hands, different seed differs', () => {
  assert.deepEqual(scripted(11, 60), scripted(11, 60));
  assert.notDeepEqual(scripted(11, 60), scripted(12, 60));
});

test('hand state is JSON round-trippable mid-hand and play continues identically', () => {
  const rngA = createRng(21), rngB = createRng(21);
  const a = P.openHand(rngA, { buyIn: 200, button: 0 });
  const b = JSON.parse(JSON.stringify(P.openHand(rngB, { buyIn: 200, button: 0 })));
  assert.deepEqual(a, b);
  P.playerAct(a, rngA, { type: 'call' });
  P.playerAct(b, rngB, { type: 'call' });
  assert.deepEqual(a, b);
});

// ---------- betting rules ----------
const fixed = (hole0, hole1, board, opts = {}) => {
  const h = P.startHand(createRng(1), { buyIn: 100, button: 0, ...opts });
  h.hole = [C(hole0), C(hole1)];
  // runOut pops from the end, so lay the board out reversed at the end of the deck.
  const b = C(board);
  h.deck = h.deck.filter((c) => ![...h.hole[0], ...h.hole[1], ...b].includes(c));
  h.deck.push(...b.slice().reverse());
  return h;
};

test('blinds: button posts the small blind and acts first preflop; opponent posts the big blind', () => {
  const h = P.startHand(createRng(1), { buyIn: 100, button: 0 });
  assert.deepEqual([h.bb, h.sb], [2, 1]);
  assert.deepEqual(h.bets, [1, 2]);
  assert.equal(h.pot, 3);
  assert.equal(h.toAct, 0);
  const h2 = P.startHand(createRng(1), { buyIn: 100, button: 1 });
  assert.deepEqual(h2.bets, [2, 1]);
  assert.equal(h2.toAct, 1);
  assert.throws(() => P.startHand(createRng(1), { buyIn: 5 }));
  assert.throws(() => P.startHand(createRng(1), { buyIn: 100, rivalId: 'nobody' }));
});

test('illegal actions are rejected without changing state', () => {
  const h = P.startHand(createRng(1), { buyIn: 100, button: 0 });
  const snap = JSON.stringify(h);
  assert.equal(P.applyAction(h, 1, { type: 'call' }).reason, 'not_your_turn');
  assert.equal(P.applyAction(h, 0, { type: 'check' }).reason, 'illegal_action');
  assert.equal(P.applyAction(h, 0, { type: 'raise', amount: 3 }).reason, 'bad_amount');   // below min raise (4)
  assert.equal(P.applyAction(h, 0, { type: 'raise', amount: 101 }).reason, 'bad_amount'); // above stack
  assert.equal(P.applyAction(h, 0, { type: 'raise', amount: 5.5 }).reason, 'bad_amount');
  assert.equal(JSON.stringify(h), snap);
  assert.deepEqual(P.raiseBounds(h, 0), { min: 4, max: 100 });
});

test('fold preflop: no rake, opponent takes the blinds', () => {
  const h = P.startHand(createRng(1), { buyIn: 100, button: 0 });
  assert.ok(P.applyAction(h, 0, { type: 'fold' }).ok);
  assert.deepEqual(h.result.payout, [0, 3]);
  assert.equal(h.rake, 0);
  assert.deepEqual(h.stacks, [99, 101]);
  assert.equal(P.applyAction(h, 1, { type: 'check' }).reason, 'hand_over');
});

test('limp, check down to showdown: best hand wins and rake is 5% of a flop pot', () => {
  const h = fixed('As Ad', 'Ks Kd', '2c 7d 9h Jc 3s');
  P.applyAction(h, 0, { type: 'call' });   // SB completes
  P.applyAction(h, 1, { type: 'check' });  // BB option
  assert.equal(h.street, 'flop');
  assert.equal(h.toAct, 1);                // out of position acts first after the flop
  for (const street of ['flop', 'turn', 'river']) {
    assert.equal(h.street, street);
    P.applyAction(h, h.toAct, { type: 'check' });
    P.applyAction(h, h.toAct, { type: 'check' });
  }
  assert.equal(h.street, 'done');
  assert.equal(h.result.winner, 0);
  assert.equal(h.result.reason, 'showdown');
  assert.deepEqual(h.result.hands, ['Pair', 'Pair']);
  assert.equal(h.rake, Math.floor(4 * POKER.rakePct)); // pot 4 -> 0 rake (floored)
  assert.equal(h.stacks[0] + h.stacks[1] + h.rake, 200);
});

test('all-in showdown runs the board out; rake and payout add up', () => {
  const h = fixed('As Ad', 'Ks Kd', '2c 7d 9h Jc 3s');
  P.applyAction(h, 0, { type: 'allin' });
  P.applyAction(h, 1, { type: 'allin' });
  assert.equal(h.result.winner, 0);
  assert.equal(h.board.length, 5);
  assert.equal(h.rake, 10);
  assert.deepEqual(h.stacks, [190, 0]);
  assert.equal(h.stacks[0] + h.stacks[1] + h.rake, 200);
});

test('split pot on a tied board, odd chip goes out of position', () => {
  const h = fixed('2s 3d', '2h 3c', 'Ts Js Qs Ks As');
  P.applyAction(h, 0, { type: 'allin' });
  P.applyAction(h, 1, { type: 'call' });
  assert.equal(h.result.winner, 'split');
  assert.equal(h.stacks[0] + h.stacks[1] + h.rake, 200);
  assert.equal(h.stacks[0], h.stacks[1]);
});

test('min-raise tracking and the raise cap per street terminate betting', () => {
  const h = P.startHand(createRng(2), { buyIn: 1000, button: 0 });
  let seat = 0, raises = 0;
  while (!h.result && h.street === 'preflop') {
    const legal = P.legalActions(h, seat);
    if (legal.includes('raise')) { P.applyAction(h, seat, { type: 'raise', amount: P.raiseBounds(h, seat).min }); raises++; }
    else P.applyAction(h, seat, { type: 'call' });
    seat = 1 - seat;
  }
  assert.equal(raises, POKER.maxRaisesPerStreet);
  assert.equal(h.street, 'flop');
});

// ---------- rival AI ----------
test('rival AI: strong hands raise, trash folds to a big bet, and it is deterministic', () => {
  const strong = fixed('As Ad', 'Ac Ah', '2c 7d 9h Jc 3s', { button: 1 });
  strong.hole[1] = C('As Ad');
  strong.hole[0] = C('7c 2h');
  const rng = createRng(4);
  assert.equal(P.decide(strong, 1, rng, { raiseAt: 0.7, callAt: 0.4, bluff: 0 }).type, 'raise');
  const trash = fixed('7c 2h', '7d 3h', '2c 7s 9h Jc 3s', { button: 0 });
  trash.hole[1] = C('7d 2s');
  trash.bets = [60, 2]; trash.stacks = [40, 98]; trash.pot = 62; trash.toAct = 1;
  assert.equal(P.decide(trash, 1, createRng(4), { raiseAt: 0.7, callAt: 0.4, bluff: 0 }).type, 'fold');
  const mk = () => P.openHand(createRng(77), { buyIn: 100, button: 1 });
  assert.deepEqual(mk(), mk());
  for (const p of Object.values(POKER.profiles)) assert.ok(p.callAt < p.raiseAt && p.bluff >= 0 && p.bluff <= 0.5);
});

test('handStrength is monotone across made-hand categories', () => {
  const s = (hole, board) => P.handStrength(C(hole), C(board));
  const board = '2c 7d 9h';
  assert.ok(s('Ah Kd', board) < s('9c 3d', board));        // top pair beats ace-king high
  assert.ok(s('9c 3d', board) < s('7c 7h', board));        // set beats pair
  assert.ok(s('Ac Kc', '2c 7c 9c') > s('9c 3d', board));   // made flush
  assert.ok(P.preflopStrength(C('As Ad')) > P.preflopStrength(C('Ks Qs')));
  assert.ok(P.preflopStrength(C('Ks Qs')) > P.preflopStrength(C('7d 2c')));
});

test('Monte Carlo equity: aces beat random hands far more often than seven-deuce', () => {
  const aa = P.estimateEquity(C('As Ad'), [], createRng(3), 600);
  const bad = P.estimateEquity(C('7c 2d'), [], createRng(3), 600);
  assert.ok(aa > 0.78 && aa < 0.92, `aa ${aa}`);
  assert.ok(bad > 0.3 && bad < 0.45, `72o ${bad}`);
  assert.equal(P.estimateEquity(C('As Ad'), [], createRng(3), 100), P.estimateEquity(C('As Ad'), [], createRng(3), 100));
});

// ---------- chip conservation fuzz ----------
test('fuzz: chips are conserved after every action over 10000 hands with random (and bad) actions', () => {
  const rng = createRng(2024);
  const stats = { showdown: 0, fold: 0, allin: 0, split: 0 };
  for (let i = 0; i < 10000; i++) {
    const buyIn = rng.int(10, 500);
    const h = P.openHand(rng, { buyIn, rivalId: POKER.rivals[i % 3].id, button: i % 2 });
    const total = 2 * buyIn;
    const check = () => {
      assert.equal(h.stacks[0] + h.stacks[1] + h.pot + h.rake, total, `hand ${i}`);
      assert.ok(h.stacks[0] >= 0 && h.stacks[1] >= 0 && h.pot >= 0);
    };
    check();
    let guard = 0;
    while (!h.result) {
      assert.ok(guard++ < 60, 'hand must terminate');
      const legal = P.legalActions(h, 0);
      assert.ok(legal.length > 0);
      const roll = rng.next();
      let action;
      if (roll < 0.05) action = { type: 'raise', amount: rng.int(-5, buyIn * 3) }; // frequently illegal
      else if (roll < 0.1) action = { type: 'bogus' };
      else {
        // Mostly stay in the hand so showdowns, all-ins and splits get exercised.
        const pool = rng.chance(0.97) ? legal.filter((x) => x !== 'fold' && x !== 'allin') : legal;
        const t = pool[Math.floor(rng.next() * pool.length)];
        const rb = P.raiseBounds(h, 0);
        action = t === 'raise' ? { type: 'raise', amount: rng.int(rb.min, Math.min(rb.max, rb.min + 3 * h.bb)) } : { type: t };
      }
      P.playerAct(h, rng, action);
      check();
    }
    assert.equal(h.pot, 0);
    assert.equal(h.stacks[0] + h.stacks[1] + h.rake, total);
    if (h.result.reason === 'showdown') stats.showdown++; else stats.fold++;
    if (h.result.winner === 'split') stats.split++;
    if (h.stacks.includes(0) && h.result.reason === 'showdown') stats.allin++;
  }
  assert.ok(stats.showdown > 1000 && stats.fold > 500 && stats.allin > 200 && stats.split > 10, JSON.stringify(stats));
});

// ---------- skill vs luck ----------
function net(strategy, rivalId, n, seed) {
  const rng = createRng(seed);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const h = P.openHand(rng, { buyIn: 100, rivalId, button: i % 2 });
    while (!h.result) P.playerAct(h, rng, strategy(h, rng));
    sum += h.stacks[0] - 100;
  }
  return sum / n;
}
const randomPlayer = (h, rng) => {
  const l = P.legalActions(h, 0);
  const t = l[Math.floor(rng.next() * l.length)];
  return t === 'raise' ? { type: 'raise', amount: rng.int(P.raiseBounds(h, 0).min, P.raiseBounds(h, 0).max) } : { type: t };
};
const aggressive = (h) => {
  const l = P.legalActions(h, 0);
  const s = P.handStrength(h.hole[0], h.board);
  if (l.includes('raise') && s > 0.35) {
    const b = P.raiseBounds(h, 0);
    return { type: 'raise', amount: Math.min(b.max, Math.max(b.min, Math.max(...h.bets) + Math.round(h.pot * 0.75))) };
  }
  if (l.includes('check')) return { type: 'check' };
  return s > 0.5 ? { type: 'call' } : { type: 'fold' };
};

test('skill matters: a random player loses to the loose rival and a strength-based player does better', () => {
  const rand = net(randomPlayer, 'initech', 4000, 5);
  const skill = net(aggressive, 'megacorp', 4000, 5);
  const randVsSame = net(randomPlayer, 'megacorp', 4000, 5);
  assert.ok(rand < 0, `random vs initech ${rand}`);
  assert.ok(skill > randVsSame, `aggressive ${skill} vs random ${randVsSame}`);
});
