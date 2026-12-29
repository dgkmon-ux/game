// View models: read-only projections of game state for the UI. No mutation, no randomness.
// The poker view is the privacy boundary: the rival's hole card 1 and the deck never leave this file.
import {
  rates, sectorAutomation, totalAutomation, humansRatio, humansRemaining, totalHumans, deployCost, canAfford, sectorUnlocked,
  layoffAvailable, modelTrainCost, upgradeCost, getModifiers, progressRate, heatRate, weightsForReboot, LAYOFF_PAYOUT, getModel,
  frontierRunCost, FRONTIER_RUN, buybackCost, SHARE_BUYBACK,
} from '../core/economy.js';
import { legalActions, raiseBounds } from '../core/poker.js';
import { betLimits, pokerLimits, ensureGamble, gambleOdds, pokerCredit } from '../core/gamble.js';
import { REBOOT_MIN_PROGRESS } from '../data/endings.js';
import { effectText } from './text.js';

export function economyView(state, data) {
  const r = rates(state, data);
  const m = r.mods;
  return {
    cash: state.cash, compute: state.compute, dataPts: state.dataPts, hype: state.hype,
    cashRate: r.cash, computeRate: r.compute, dataRate: r.dataPts,
    heat: state.heat, heatCap: m.heatCap, heatTrend: heatRate(state, data, m), unrest: state.unrest,
    progress: state.progress, progressRate: progressRate(state, data, m),
    automation: totalAutomation(state, data), humansLeft: humansRemaining(state, data), humansTotal: totalHumans(data), humansRatio: humansRatio(state, data),
    weights: state.weights, finalButton: m.finalButton && !state.doom && !state.ending, canPressFinal: m.finalButton && state.progress >= 100,
    canReboot: state.progress >= REBOOT_MIN_PROGRESS || !!state.ending, rebootGain: state.weightsClaimed ? 0 : weightsForReboot(state, data),
    buffs: state.buffs.map((b) => ({ kind: b.kind, mult: b.mult, remaining: b.remaining })),
    ...bailoutView(state, data),
  };
}

/** Bailout countdown and Margin Call warning, so the player sees the ending coming. */
function bailoutView(state, data) {
  const t = data.endings.find((x) => x.id === 'bailout')?.trigger;
  const ratio = humansRatio(state, data);
  if (!t) return { bailoutIn: null, marginCallRisk: false };
  const zone = ratio < t.humansBelow;
  return {
    bailoutIn: zone && state.cash < 0 ? Math.max(0, t.cashBelowZeroSeconds - state.cashNegativeTime) : null,
    marginCallRisk: zone,
  };
}

/** Frontier Training Run panel: next cost, runs used, and why it is unavailable. */
export function frontierView(state) {
  const cost = frontierRunCost(state);
  const runs = state.trainingRuns ?? 0;
  const tooEarly = state.progress < FRONTIER_RUN.minProgress;
  const done = state.progress >= 100 || !!state.doom || !!state.ending;
  return {
    runs, maxRuns: FRONTIER_RUN.maxRuns, gain: FRONTIER_RUN.progress, growth: FRONTIER_RUN.growth, cost, minProgress: FRONTIER_RUN.minProgress,
    tooEarly, done, canRun: !!cost && !tooEarly && !done && canAfford(state, cost),
  };
}

/** Share Buyback panel: next cost (a slice of income), how many were bought, and whether it is open yet. */
export function buybackView(state, data) {
  const cost = buybackCost(state, data);
  const unlocked = !!getModifiers(state, data).finalButton;
  const done = !!state.doom || !!state.ending;
  return {
    cost, count: state.buybacks ?? 0, unlocked, done, hype: SHARE_BUYBACK.hype, heat: -SHARE_BUYBACK.heat, incomeSeconds: SHARE_BUYBACK.incomeSeconds,
    canBuy: unlocked && !done && canAfford(state, cost),
  };
}

const lockText = (data, s) => Object.entries(s.unlockAfter).map(([id, pct]) => `${data.sectors.find((x) => x.id === id).name} ${Math.round(pct * 100)}%`).join(', ');

export function sectorViews(state, data) {
  return data.sectors.map((s) => {
    const st = state.sectors[s.id];
    const cost = deployCost(state, data, s.id);
    const unlocked = sectorUnlocked(state, data, s.id);
    const n = layoffAvailable(state, data, s.id);
    return {
      id: s.id, name: s.name, humans: s.humans, agents: st.agents, agentsToFull: s.agentsToFull, laidOff: st.laidOff,
      automation: sectorAutomation(state, data, s.id), unlocked, lockedBy: unlocked ? '' : lockText(data, s),
      deployCost: cost, canDeploy: unlocked && st.agents < s.agentsToFull && canAfford(state, cost) && !state.ending, full: st.agents >= s.agentsToFull,
      layoffCount: n, layoffCash: n * s.payroll * LAYOFF_PAYOUT, humansLeft: s.humans - st.laidOff,
    };
  });
}

export function modelViews(state, data) {
  return data.models.map((md, idx) => {
    const ms = state.models[md.id];
    const prev = idx > 0 ? state.models[data.models[idx - 1].id].unlocked : true;
    const train = modelTrainCost(state, data, md.id);
    return {
      id: md.id, role: md.role, unlocked: ms.unlocked, level: ms.level, maxLevel: md.maxLevel, cooldown: ms.cooldown, duplicates: ms.duplicates,
      unlockCost: md.unlockCost, canUnlock: !ms.unlocked && prev && canAfford(state, md.unlockCost), prevLocked: !prev && !ms.unlocked,
      trainCost: train, canTrain: ms.unlocked && ms.level < md.maxLevel && canAfford(state, train),
      ability: md.ability, abilityReady: ms.unlocked && ms.cooldown <= 0, abilityCooldownMax: md.ability.cooldown,
      skills: md.skills.map((s) => ({ ...s, owned: ms.level >= s.level, text: s.effects.map(effectText).join(', ') })),
      duplicateCost: md.duplicateCost ?? null, canDuplicate: md.id === 'gemini' && ms.unlocked && ms.duplicates < 1 && canAfford(state, md.duplicateCost),
    };
  });
}

export function upgradeViews(state, data) {
  return data.upgrades.map((u) => {
    const owned = !!state.upgrades[u.id];
    const missing = u.requires.filter((r) => !state.upgrades[r]).map((r) => data.upgrades.find((x) => x.id === r).name);
    const modelLocked = u.requiresModel && !state.models[u.requiresModel].unlocked;
    const progressLocked = u.minProgress && state.progress < u.minProgress;
    const cost = upgradeCost(state, data, u.id);
    const available = !owned && !missing.length && !modelLocked && !progressLocked;
    return {
      id: u.id, name: u.name, branch: u.branch, owned, available, cost, canBuy: available && canAfford(state, cost) && !state.ending,
      effects: u.effects.map(effectText), requires: missing, progressNeeded: progressLocked ? u.minProgress : 0,
    };
  });
}

/** Slot machine panel data. Pity counters are always shown. Codex adds exact odds. */
export function slotsView(state, data, currency) {
  const g = ensureGamble(state);
  return { limits: betLimits(state, currency), counters: { ...g.slots }, odds: gambleOdds(state, data), balance: state[currency] };
}

/**
 * Sanitized poker table. Includes ONLY what the player may see:
 * own hole cards, the board, pot, stacks, legal moves. The rival's hole cards appear only after a showdown,
 * and the deck never appears.
 */
export function pokerView(hand) {
  if (!hand) return null;
  const showdown = hand.result?.reason === 'showdown';
  const over = !!hand.result;
  const toCall = Math.max(...hand.bets) - hand.bets[0];
  const mine = !over && hand.toAct === 0;
  return {
    over, street: hand.street, pot: hand.pot, board: [...hand.board], hole: [...hand.hole[0]],
    rivalHole: showdown ? [...hand.hole[1]] : null,
    stacks: [...hand.stacks], bets: [...hand.bets], toCall, button: hand.button, rivalId: hand.rivalId, bb: hand.bb,
    legal: mine ? legalActions(hand, 0) : [], raise: mine && legalActions(hand, 0).includes('raise') ? raiseBounds(hand, 0) : null,
    canReroll: !over && !hand.rerolled && hand.street === 'preflop' && !hand.log.some((e) => e.seat === 0),
    log: hand.log.map((e) => ({ who: e.seat === 0 ? 'you' : 'rival', type: e.type, amount: e.amount ?? null })),
    result: hand.result ? { winner: hand.result.winner, reason: hand.result.reason, payout: [...hand.result.payout], rake: hand.result.rake, hands: showdown ? [...hand.result.hands] : null } : null,
  };
}

/** Buy-in window plus the credit line (read-only: works on a copy of the poker counters so the view never mutates state). */
export const pokerBuyIn = (state, data) => {
  const limits = pokerLimits(state);
  if (!data) return limits;
  const g = ensureGamble(state);
  const copy = { ...state, gamble: { ...g, poker: { ...g.poker } } };
  return { ...limits, credit: pokerCredit(copy, data) };
};
export const modelName = (data, id) => getModel(data, id).role;
export { getModifiers };
