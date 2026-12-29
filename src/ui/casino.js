// Casino screen: Token Slots and Venture Poker. Reads views only. The rival's hole cards and the deck are never rendered
// until the core says the hand went to showdown (see pokerView in views.js).
import { art } from './assets.js';
import { slotsView, pokerView, pokerBuyIn } from './views.js';
import { clear } from './dom.js';
import { SLOTS, POKER } from '../data/gambling.js';
import { evaluate, handName } from '../core/poker.js';
import { setText, setClass, setAttr, setDisabled } from './shell.js';
import { pokerOdds } from '../core/gamble.js';

const SYMBOLS = SLOTS.symbols;
const PROFILE_HINT = { tight: 'Folds to pressure. Raise more.', loose: 'Calls with anything. Bet your good hands.', bluffing: 'Bluffs half the time. Call it down.' };
const round2 = (x) => Math.round(x * 100) / 100;

function buildSlots(app) {
  const { h } = app;
  let currency = 'cash'; let frac = 0.1; let busy = false;
  const reels = [0, 1, 2].map(() => h('img', { class: 'reel-img', src: art.slot(SYMBOLS[0].id), alt: '', width: 112, height: 112 }));
  const reelBox = reels.map((r) => h('div', { class: 'reel' }, r));
  const result = h('div', { class: 'slot-result', role: 'status' }, 'Place a bet and pull the lever.');
  const tags = h('div', { class: 'slot-tags' });
  const slider = h('input', { type: 'range', min: '0', max: '1', step: '0.01', value: String(frac), 'aria-label': 'Bet size', oninput: (e) => { frac = Number(e.target.value); app.render(); } });
  const betText = h('div', { class: 'bet-text' });
  const pity = h('div', { class: 'pity' });
  const odds = h('div', { class: 'odds hidden' });
  const spinBtn = h('button', { class: 'btn accent big', onclick: () => spin() }, 'SPIN');
  const curBtns = ['cash', 'compute'].map((c) => h('button', { class: 'btn small', onclick: () => { currency = c; app.render(); } }, c === 'cash' ? 'Cash' : 'Compute'));
  const preset = (label, f) => h('button', { class: 'btn small', onclick: () => { frac = f; slider.value = String(f); app.render(); } }, label);
  const paytable = h('div', { class: 'paytable' }, ...SYMBOLS.map((s) => h('div', { class: `pay ${s.jackpot ? 'jackpot' : ''}` }, h('img', { src: art.slot(s.id), alt: '', width: 28, height: 28 }), h('span', {}, `${s.name} x3 pays ${s.triple}x`))), h('div', { class: 'pay' }, h('span', {}, `Any two Tokens pay ${SLOTS.pairToken}x. Jackpot grows with Hype.`)));

  const betNow = () => { const v = slotsView(app.state, app.data, currency); const { min, max } = v.limits; const b = frac <= 0 ? min : frac >= 1 ? max : Math.min(max, Math.max(min, round2(min + (max - min) * frac))); return { v, bet: b }; };

  function spin() {
    if (busy) return;
    const { bet } = betNow();
    const res = app.do('playSlots', { currency, bet });
    if (!res.ok) return;
    busy = true; app.audio.sfx('spin');
    const ids = SYMBOLS.map((s) => s.id);
    let tickN = 0;
    const stops = [650, 1000, 1350];
    const stopped = [false, false, false];
    const cycle = () => {
      if (stopped.every(Boolean)) return;
      reels.forEach((img, i) => { if (!stopped[i]) img.setAttribute('src', art.slot(ids[(tickN + i * 2) % ids.length])); });
      tickN++;
      app.later(cycle, 70);
    };
    reelBox.forEach((b) => b.classList.add('spinning'));
    if (app.settings.reducedMotion) stops.fill(0);
    cycle();
    stops.forEach((ms, i) => app.later(() => {
      stopped[i] = true; reels[i].setAttribute('src', art.slot(res.line[i])); reelBox[i].classList.remove('spinning'); app.audio.sfx('reelStop');
      if (i === 2) finish(res);
    }, ms));
  }

  function finish(res) {
    busy = false;
    const n = app.fmt; const cur = currency === 'cash' ? '$' : '';
    const unit = currency === 'cash' ? '' : ' Compute';
    setText(result, res.payout > 0 ? `Bet ${cur}${n(res.bet)}${unit}. Paid ${cur}${n(res.payout)}${unit} (${res.net >= 0 ? '+' : '-'}${cur}${n(Math.abs(res.net))}).` : `Bet ${cur}${n(res.bet)}${unit}. Nothing. The house thanks you.`);
    clear(tags);
    if (res.jackpot) tags.appendChild(h('span', { class: 'tag gold' }, 'JACKPOT'));
    if (res.pity) tags.appendChild(h('span', { class: 'tag good' }, 'Pity timer: stake refunded'));
    if (res.rerolled) tags.appendChild(h('span', { class: 'tag' }, `Luck reroll: ${app.name(res.rerolled === 'gemini' ? 'gemini' : 'grok')}`));
    if (res.refund > 0) tags.appendChild(h('span', { class: 'tag' }, `${app.name('claude')} refunded ${cur}${n(res.refund)}${unit}`));
    if (res.event) tags.appendChild(h('span', { class: 'tag bad' }, 'Someone noticed'));
    app.audio.sfx(res.jackpot ? 'jackpot' : res.payout > res.bet ? 'slotWin' : res.payout > 0 ? 'chip' : 'slotLose');
    if (res.jackpot) { app.fx?.shake(1.2, 700); app.fx?.flash('gold'); app.celebrate.gemini = app.state.time + 4; }
    app.render();
  }

  const el = h('section', { class: 'panel slots' }, h('h2', {}, 'Token Slots'),
    h('p', { class: 'hint' }, 'Optional. Max bet is 10% of what you hold. Odds are published on the paytable, a pity timer refunds your average stake after a long losing streak.'),
    h('div', { class: 'reels' }, ...reelBox), result, tags,
    h('div', { class: 'bet-row' }, h('div', { class: 'seg' }, ...curBtns), slider, betText), h('div', { class: 'bet-presets' }, preset('Min', 0), preset('25%', 0.25), preset('50%', 0.5), preset('Max', 1), spinBtn),
    pity, odds, paytable);
  return {
    el,
    update() {
      const { v, bet } = betNow();
      const n = app.fmt; const cur = currency === 'cash' ? '$' : '';
      curBtns.forEach((b, i) => setClass(b, 'active', (i === 0) === (currency === 'cash')));
      setText(betText, `Bet ${cur}${n(bet)} of ${cur}${n(v.balance)} (limit ${cur}${n(v.limits.min)} to ${cur}${n(v.limits.max)})`);
      setDisabled(spinBtn, busy || app.state.ending !== null || v.balance < 1);
      const c = v.counters;
      setText(pity, `Pity: stake refunded after ${Math.max(0, SLOTS.pity.loseStreak - c.loseStreak)} more losing spins. Jackpot odds double in ${Math.max(0, SLOTS.pity.jackpotSpins - c.sinceJackpot)} spins. Spins: ${c.spins}. Jackpots: ${c.jackpots}.`);
      setClass(odds, 'hidden', !v.odds);
      if (v.odds) { const o = v.odds.slots; setText(odds, `${app.name('codex')} reports: win chance ${(o.winChance * 100).toFixed(1)}%, base return ${(o.baseRtp * 100).toFixed(1)}%, jackpot ${(o.jackpotChance * 100).toFixed(2)}% for ${o.jackpotMult.toFixed(0)}x.`); }
    },
  };
}

function buildPoker(app) {
  const { h } = app;
  let rivalId = POKER.rivals[0].id; let buyFrac = 0; let raiseFrac = 0; let finished = null; let lastKey = '';
  const body = h('div', { class: 'poker-body' });
  const el = h('section', { class: 'panel poker' }, h('h2', {}, 'Venture Poker'),
    h('p', { class: 'hint' }, 'Heads-up Texas Hold\'em against a venture fund. Buy-in is 1% to 10% of your Cash. The house takes 5% of pots that see a flop.'), body);

  const card = (c, cls = '') => h('img', { class: `card ${cls}`, src: art.card(c), alt: '', width: 70, height: 98 });
  const back = (cls = '') => h('img', { class: `card ${cls}`, src: art.cardBack(), alt: 'Hidden card', width: 70, height: 98 });
  const empty = () => h('div', { class: 'card empty' });
  const rivalName = (id) => POKER.rivals.find((r) => r.id === id)?.name ?? id;

  app.on('poker', ({ res, last }) => {
    if (res.hand?.result) { finished = { view: pokerView(res.hand), last }; app.audio.sfx(last && last.net > 0 ? 'pokerWin' : 'pokerLose'); }
    else if (res.hand) { app.audio.sfx('chip'); }
    lastKey = '';
    app.render();
  });

  function drawSetup(buy) {
    clear(body);
    const buyIn = buy.min >= buy.max ? buy.min : Math.round(buy.min + (buy.max - buy.min) * buyFrac);
    const slider = h('input', { type: 'range', min: '0', max: '1', step: '0.01', value: String(buyFrac), 'aria-label': 'Buy-in', oninput: (e) => { buyFrac = Number(e.target.value); lastKey = ''; app.render(); } });
    body.appendChild(h('div', { class: 'rivals' }, ...POKER.rivals.map((r) => h('button', { class: `rival ${r.id === rivalId ? 'active' : ''}`, onclick: () => { rivalId = r.id; lastKey = ''; app.render(); } },
      h('img', { src: art.rival(r.id), alt: '', width: 56, height: 56 }), h('span', { class: 'rival-name' }, r.name), h('span', { class: 'rival-hint' }, PROFILE_HINT[r.profile])))));
    const cr = buy.credit;
    const creditText = cr ? (cr.left > 0 ? `Credit line: you can still win $${app.fmt(cr.left)} in the next ${Math.ceil(cr.resetsIn / 60)} min.` : `Credit line used up. The rivals deal again in ${Math.ceil(cr.resetsIn / 60)} min.`) : '';
    body.appendChild(h('div', { class: 'buyin' }, slider, h('div', { class: 'bet-text' }, `Buy-in $${app.fmt(buyIn)} (limit $${app.fmt(buy.min)} to $${app.fmt(buy.max)})`),
      h('div', { class: 'bet-text credit-line', 'data-tip': 'Rival CFOs stop dealing once you win too much in a short time. The limit grows with your Cash income.' }, creditText),
      h('button', { class: 'btn accent big', disabled: buy.max < 10 || app.state.ending ? '' : null, onclick: () => app.do('pokerSit', { buyIn, rivalId }) }, 'Sit down and deal')));
  }

  function drawResult(v, last) {
    const won = v.result.winner === 0; const split = v.result.winner === 'split';
    const head = split ? 'Split pot' : won ? 'You win the pot' : `${rivalName(v.rivalId)} wins the pot`;
    const detail = v.result.reason === 'fold' ? (won ? 'The rival folded.' : 'You folded.') : `Showdown: you ${v.result.hands[0]}, rival ${v.result.hands[1]}.`;
    const net = last ? `Net ${last.net >= 0 ? '+' : '-'}$${app.fmt(Math.abs(last.net))}${last.refund > 0 ? ` (${app.name('claude')} refunded $${app.fmt(last.refund)})` : ''}${last.tip ? '. Insider Tip: +10% Cash for 2 minutes' : ''}${last.skill ? `. Table Read: +${last.skill.hype.toFixed(0)} Hype and +${app.fmt(last.skill.dataPts)} Data` : ''}.` : '';
    return h('div', { class: `poker-result ${won ? 'win' : split ? '' : 'loss'}`, role: 'status' }, h('strong', {}, head), h('div', {}, detail), h('div', {}, net),
      v.rivalHole ? h('div', { class: 'showdown' }, h('span', {}, 'Rival held:'), ...v.rivalHole.map((c) => card(c))) : null);
  }

  function drawHand(v) {
    clear(body);
    const n = app.fmt;
    const board = [0, 1, 2, 3, 4].map((i) => (v.board[i] !== undefined ? card(v.board[i], 'deal') : empty()));
    const mine = h('div', { class: 'hole' }, ...v.hole.map((c) => card(c, 'deal')));
    const rivalCards = h('div', { class: 'hole rival-hole' }, ...(v.rivalHole ? v.rivalHole.map((c) => card(c, 'deal')) : [back(), back()]));
    body.appendChild(h('div', { class: 'table' },
      h('div', { class: 'seat rival-seat' }, h('img', { src: art.rival(v.rivalId), alt: '', width: 56, height: 56 }), h('div', {}, h('div', { class: 'rival-name' }, rivalName(v.rivalId)), h('div', {}, `Stack $${n(v.stacks[1])}. Bet $${n(v.bets[1])}`))),
      rivalCards, h('div', { class: 'board' }, ...board),
      h('div', { class: 'pot' }, `Pot $${n(v.pot)}. Street: ${v.street}.`),
      mine,
      h('div', { class: 'seat' }, h('div', {}, `Your stack $${n(v.stacks[0])}. Bet $${n(v.bets[0])}.`, v.board.length >= 3 ? ` You have: ${handName(evaluate([...v.hole, ...v.board]))}.` : ''))));
    const odds = pokerOdds(app.state);
    if (odds) body.appendChild(h('div', { class: 'odds' }, `${app.name('codex')}: ${(odds.equity * 100).toFixed(0)}% equity against a random hand.`));
    if (v.over) { body.appendChild(drawResult(v, finished?.last)); body.appendChild(h('button', { class: 'btn accent', onclick: () => { finished = null; lastKey = ''; app.render(); } }, 'Next hand')); return; }
    if (!v.legal.length) { body.appendChild(h('div', { class: 'hint' }, 'Rival is thinking...')); return; }
    const acts = h('div', { class: 'poker-actions' });
    const send = (a) => app.do('pokerAct', a);
    if (v.legal.includes('fold')) acts.appendChild(h('button', { class: 'btn danger', onclick: () => send({ type: 'fold' }) }, 'Fold'));
    if (v.legal.includes('check')) acts.appendChild(h('button', { class: 'btn', onclick: () => send({ type: 'check' }) }, 'Check'));
    if (v.legal.includes('call')) acts.appendChild(h('button', { class: 'btn accent', onclick: () => send({ type: 'call' }) }, `Call $${n(Math.min(v.toCall, v.stacks[0]))}`));
    if (v.raise) {
      const { min, max } = v.raise;
      const toNow = () => (min >= max ? max : Math.round(min + (max - min) * raiseFrac));
      const raiseBtn = h('button', { class: 'btn accent raise-btn', onclick: () => send({ type: 'raise', amount: toNow() }) }, `Raise to $${n(toNow())}`);
      acts.appendChild(h('input', { type: 'range', min: '0', max: '1', step: '0.01', value: String(raiseFrac), 'aria-label': 'Raise size', oninput: (e) => { raiseFrac = Number(e.target.value); raiseBtn.textContent = `Raise to $${n(toNow())}`; } }));
      acts.appendChild(raiseBtn);
      acts.appendChild(h('button', { class: 'btn', onclick: () => send({ type: 'allin' }) }, 'All in'));
    } else if (v.legal.includes('allin')) acts.appendChild(h('button', { class: 'btn', onclick: () => send({ type: 'allin' }) }, 'All in'));
    if (v.canReroll && app.state.models.gemini.unlocked) acts.appendChild(h('button', { class: 'btn', 'data-tip': 'One mulligan per hand, before you act.', onclick: () => app.do('pokerReroll') }, `${app.name('gemini')} mulligan`));
    body.appendChild(acts);
    const logEl = h('div', { class: 'poker-log' }, ...v.log.slice(-6).map((e) => h('div', {}, `${e.who === 'you' ? 'You' : 'Rival'}: ${e.type}${e.amount ? ` $${n(e.amount)}` : ''}`)));
    body.appendChild(logEl);
  }

  return {
    el,
    update() {
      const hand = app.state.gamble.poker.hand;
      const buy = pokerBuyIn(app.state, app.data);
      let key;
      if (hand) key = `h|${hand.street}|${hand.pot}|${hand.board.length}|${hand.toAct}|${hand.stacks}|${hand.bets}|${hand.rerolled}|${hand.log.length}|${hand.hole[0]}`;
      else if (finished) key = `f|${app.state.gamble.poker.played}`;
      else key = `s|${rivalId}|${buyFrac}|${buy.min}|${buy.max}|${buy.credit ? app.fmt(buy.credit.left) + '|' + Math.ceil(buy.credit.resetsIn / 30) : ''}`;
      if (key === lastKey) return;
      lastKey = key;
      if (hand) drawHand(pokerView(hand));
      else if (finished) drawHand(finished.view);
      else drawSetup(buy);
    },
  };
}

export function buildCasino(app) {
  const { h } = app;
  const slots = buildSlots(app); const poker = buildPoker(app);
  return { el: h('div', { class: 'casino' }, slots.el, poker.el), update(e) { slots.update(e); poker.update(e); } };
}
