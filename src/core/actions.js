// Player commands. Each returns { ok, reason } and mutates state only on success.
import {
  getModel, getSector, getUpgrade, canAfford, pay, deployCost, upgradeCost, modelTrainCost,
  sectorUnlocked, layoffAvailable, getModifiers, rates, totalHumans, LAYOFF_PAYOUT,
  LAYOFF_UNREST_PER_TOTAL, LAYOFF_HYPE_PER_TOTAL, LAYOFF_HEAT_PER_TOTAL, weightsForReboot, frontierRunCost, FRONTIER_RUN, buybackCost, SHARE_BUYBACK,
} from './economy.js';
import { applyEffects } from './events.js';
import { createState } from './state.js';
import { REBOOT_MIN_PROGRESS } from '../data/endings.js';

const fail = (reason) => ({ ok: false, reason });
const OK = { ok: true };

function live(state) {
  return state.ending ? fail('game_over') : null;
}

export function unlockModel(state, ctx, modelId) {
  const { data } = ctx;
  const md = getModel(data, modelId);
  if (!md) return fail('unknown_model');
  if (live(state)) return live(state);
  if (state.models[modelId].unlocked) return fail('already_unlocked');
  const idx = data.models.indexOf(md);
  if (!state.models[data.models[idx - 1].id].unlocked) return fail('previous_model_locked');
  if (!canAfford(state, md.unlockCost)) return fail('cannot_afford');
  pay(state, md.unlockCost);
  state.models[modelId].unlocked = true;
  return OK;
}

export function trainModel(state, ctx, modelId) {
  const { data } = ctx;
  const md = getModel(data, modelId);
  if (!md) return fail('unknown_model');
  if (live(state)) return live(state);
  const ms = state.models[modelId];
  if (!ms.unlocked) return fail('locked');
  if (ms.level >= md.maxLevel) return fail('max_level');
  const cost = modelTrainCost(state, data, modelId);
  if (!canAfford(state, cost)) return fail('cannot_afford');
  pay(state, cost);
  ms.level += 1;
  return OK;
}

export function buyDuplicate(state, ctx) {
  const { data } = ctx;
  const g = state.models.gemini;
  if (live(state)) return live(state);
  if (!g.unlocked) return fail('locked');
  if (g.duplicates >= 1) return fail('already_owned');
  const cost = getModel(data, 'gemini').duplicateCost;
  if (!canAfford(state, cost)) return fail('cannot_afford');
  pay(state, cost);
  g.duplicates = 1;
  return OK;
}

export function deploy(state, ctx, sectorId) {
  const { data } = ctx;
  const s = getSector(data, sectorId);
  if (!s) return fail('unknown_sector');
  if (live(state)) return live(state);
  if (!sectorUnlocked(state, data, sectorId)) return fail('sector_locked');
  if (state.sectors[sectorId].agents >= s.agentsToFull) return fail('fully_automated');
  const cost = deployCost(state, data, sectorId);
  if (!canAfford(state, cost)) return fail('cannot_afford');
  pay(state, cost);
  state.sectors[sectorId].agents += 1;
  return OK;
}

export function layoff(state, ctx, sectorId) {
  const { data } = ctx;
  const s = getSector(data, sectorId);
  if (!s) return fail('unknown_sector');
  if (live(state)) return live(state);
  const n = layoffAvailable(state, data, sectorId);
  if (n <= 0) return fail('nobody_to_lay_off');
  const mods = getModifiers(state, data);
  const share = n / totalHumans(data);
  const cash = n * s.payroll * LAYOFF_PAYOUT;
  state.sectors[sectorId].laidOff += n;
  state.cash += cash;
  state.lifetimeCash += cash;
  state.unrest = Math.min(100, state.unrest + share * LAYOFF_UNREST_PER_TOTAL * mods.unrestGainMult);
  state.hype += share * LAYOFF_HYPE_PER_TOTAL * mods.hypeMult;
  state.heat = Math.min(mods.heatCap, state.heat + share * LAYOFF_HEAT_PER_TOTAL * mods.heatGainMult);
  return { ok: true, laidOff: n, cash };
}

export function buyUpgrade(state, ctx, upgradeId) {
  const { data } = ctx;
  const u = getUpgrade(data, upgradeId);
  if (!u) return fail('unknown_upgrade');
  if (live(state)) return live(state);
  if (state.upgrades[upgradeId]) return fail('already_owned');
  if (!u.requires.every((r) => state.upgrades[r])) return fail('prerequisites_missing');
  if (u.requiresModel && !state.models[u.requiresModel].unlocked) return fail('model_locked');
  if (u.minProgress && state.progress < u.minProgress) return fail('progress_too_low');
  const cost = upgradeCost(state, data, upgradeId);
  if (!canAfford(state, cost)) return fail('cannot_afford');
  pay(state, cost);
  state.upgrades[upgradeId] = true;
  return OK;
}

export function resolveEvent(state, ctx, choiceId) {
  const { data } = ctx;
  if (!state.pendingEvent) return fail('no_pending_event');
  const ev = data.events.find((e) => e.id === state.pendingEvent);
  const choice = ev.choices.find((c) => c.id === choiceId);
  if (!choice) return fail('unknown_choice');
  applyEffects(state, data, choice.effects);
  state.pendingEvent = null;
  return OK;
}

export function useAbility(state, ctx, modelId) {
  const { data, rng } = ctx;
  const md = getModel(data, modelId);
  if (!md) return fail('unknown_model');
  if (live(state)) return live(state);
  const ms = state.models[modelId];
  if (!ms.unlocked) return fail('locked');
  if (ms.cooldown > 0) return fail('cooldown');
  switch (modelId) {
    case 'claude': state.buffs.push({ kind: 'heatFreeze', mult: 1, remaining: 30 }); break;
    case 'codex': {
      const s = state.sectors.tech;
      if (s.agents >= getSector(data, 'tech').agentsToFull) return fail('fully_automated');
      if (!sectorUnlocked(state, data, 'tech')) return fail('sector_locked');
      s.agents += 1;
      break;
    }
    case 'grok': rng.setState(state.rngState); grokHotTake(state, ctx); state.rngState = rng.getState(); break;
    case 'gemini': {
      const r = rates(state, data);
      const secs = md.ability.seconds;
      state.cash += r.cash * secs;
      state.lifetimeCash += r.cash * secs;
      state.compute += r.compute * secs;
      break;
    }
    default: return fail('no_ability');
  }
  ms.cooldown = md.ability.cooldown;
  return OK;
}

/** Grok Hot Takes: 50% x3 Cash burst, 30% nothing, 20% Heat +10 and a controversy. Also rerolls the output multiplier. */
export function grokHotTake(state, ctx) {
  const { data, rng } = ctx;
  const g = getModel(data, 'grok').hotTakes;
  const roll = rng.next();
  state.grokMult = rng.range(g.outputMin, g.outputMax);
  if (roll < g.burstChance) {
    const gain = rates(state, data).cash * g.burstCashSeconds * (g.burstMult - 1);
    state.cash += gain;
    state.lifetimeCash += gain;
    return 'burst';
  }
  if (roll < g.burstChance + g.nothingChance) return 'nothing';
  // Constitution and other Heat gain reducers apply to the controversy as well.
  applyEffects(state, data, [{ t: 'heat', v: g.controversyHeat * getModifiers(state, data).heatGainMult }]);
  state.eventLog.push({ id: 'grok_controversy', t: state.time });
  return 'controversy';
}

/** Frontier Training Run: spend Cash and Compute for a flat Progress gain. Cost grows each run, capped. */
export function frontierRun(state, ctx) {
  if (live(state)) return live(state);
  if (state.doom) return fail('already_pressed');
  if (state.progress < FRONTIER_RUN.minProgress) return fail('progress_too_low');
  if (state.progress >= 100) return fail('progress_full');
  const cost = frontierRunCost(state);
  if (!cost) return fail('max_runs');
  if (!canAfford(state, cost)) return fail('cannot_afford');
  pay(state, cost);
  state.trainingRuns = (state.trainingRuns ?? 0) + 1;
  state.progress = Math.min(100, state.progress + FRONTIER_RUN.progress);
  return { ok: true, runs: state.trainingRuns };
}

/** Share Buyback: spend a slice of income for Hype and a little Heat relief. Repeatable, no Progress. */
export function shareBuyback(state, ctx) {
  const { data } = ctx;
  if (live(state)) return live(state);
  if (state.doom) return fail('already_pressed');
  if (!getModifiers(state, data).finalButton) return fail('button_not_built');
  const cost = buybackCost(state, data);
  if (!canAfford(state, cost)) return fail('cannot_afford');
  pay(state, cost);
  state.buybacks = (state.buybacks ?? 0) + 1;
  applyEffects(state, data, [{ t: 'hype', v: SHARE_BUYBACK.hype }, { t: 'heat', v: SHARE_BUYBACK.heat }]);
  return { ok: true, buybacks: state.buybacks, cash: cost.cash };
}

export function pressFinalButton(state, ctx) {
  const { data } = ctx;
  if (live(state)) return live(state);
  if (state.doom) return fail('already_pressed');
  if (!getModifiers(state, data).finalButton) return fail('button_not_built');
  if (state.progress < 100) return fail('progress_too_low');
  state.doom = { stage: 0, t: 0 };
  return OK;
}

export function reboot(state, ctx) {
  const { data } = ctx;
  if (state.doom && !state.ending) return fail('doom_in_progress');
  if (!state.ending && state.progress < REBOOT_MIN_PROGRESS) return fail('progress_too_low');
  const gain = state.weightsClaimed ? 0 : weightsForReboot(state, data);
  const fresh = createState(state.seed);
  Object.assign(state, fresh, {
    weights: state.weights + gain,
    runs: state.runs + 1,
    rngState: state.rngState,
    gallery: state.gallery,
    achievements: state.achievements ?? {},
  });
  return { ok: true, weightsGained: gain };
}
