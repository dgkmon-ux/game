// Production, costs, modifiers. Pure functions of state + data.
import { HEAT_FINE, UNREST_STRIKE } from '../data/endings.js';
import { BALANCE, FRONTIER_RUN, SHARE_BUYBACK } from '../data/balance.js';

export const BASE_CASH_PER_SEC = 5;
export const BASE_COMPUTE_PER_SEC = 1;
export const BASE_HEAT_DECAY = 0.008;
export const BASE_UNREST_DECAY = 0.01;
export const BASE_OFFLINE_HOURS = 1;
export const OFFLINE_EFFICIENCY = 0.5;
export const WEIGHT_BONUS = 0.02;
export const LAYOFF_PAYOUT = 0.5;
export const LAYOFF_UNREST_PER_TOTAL = 60;
export const LAYOFF_HYPE_PER_TOTAL = 50;
export const LAYOFF_HEAT_PER_TOTAL = 10;

/** Cost scaling: base * growth^owned. */
export function costScale(base, growth, owned) {
  return base * Math.pow(growth, owned);
}

const byId = (arr, id) => arr.find((x) => x.id === id);
export const getModel = (data, id) => byId(data.models, id);
export const getSector = (data, id) => byId(data.sectors, id);
export const getUpgrade = (data, id) => byId(data.upgrades, id);

export function geminiBonus(state, data) {
  const g = state.models.gemini;
  if (!g || !g.unlocked || g.duplicates < 1) return 0;
  const t = getModel(data, 'gemini').twin;
  return t.bonus * (1 + Math.floor(g.level / t.perLevels));
}

/** Aggregates upgrade, skill, and model-trait effects into one modifiers object. */
export function getModifiers(state, data) {
  const m = {
    computeMult: 1, cashMult: 1, dataMult: 1, deployCostMult: 1, toolCostMult: 1,
    heatGainMult: 1, unrestGainMult: 1, heatDecay: BASE_HEAT_DECAY, unrestDecay: BASE_UNREST_DECAY,
    heatBase: 0, offlineHours: BASE_OFFLINE_HOURS, progressMult: 1, hypeMult: 1, weightsMult: 1,
    heatCap: 100, autoDeploy: false, autoLayoff: false, autoTrain: false, finalButton: false,
    luckBonus: 0, negativeEventMult: 1,
  };
  const apply = (e) => {
    switch (e.t) {
      case 'heatDecay': case 'unrestDecay': case 'heatBase': case 'offlineHours': m[e.t] += e.v; break;
      case 'heatCap': m.heatCap = Math.min(m.heatCap, e.v); break;
      case 'autoDeploy': case 'autoLayoff': case 'autoTrain': case 'finalButton': m[e.t] = true; break;
      default: m[e.t] *= e.v;
    }
  };
  for (const u of data.upgrades) if (state.upgrades[u.id]) u.effects.forEach(apply);
  for (const md of data.models) {
    const ms = state.models[md.id];
    if (!ms?.unlocked) continue;
    for (const s of md.skills ?? []) if (ms.level >= s.level) s.effects.forEach(apply);
    if (md.risk.unrestMult) m.unrestGainMult *= md.risk.unrestMult;
    if (md.risk.luckBonus) m.luckBonus += md.risk.luckBonus;
    if (md.toolCostMult) m.toolCostMult *= md.toolCostMult;
    if (md.risk.heatPerLevelReduction) {
      const red = Math.min(md.risk.heatReductionCap, md.risk.heatPerLevelReduction * (ms.level - 1));
      m.heatGainMult *= 1 - red;
      m.negativeEventMult *= 1 - Math.min(md.risk.negativeEventCap, md.risk.negativeEventPerLevel * (ms.level - 1));
    }
  }
  m.globalMult = 1 + WEIGHT_BONUS * state.weights;
  for (const b of state.buffs) {
    if (b.kind in m && (b.kind === 'cashMult' || b.kind === 'computeMult')) m[b.kind] *= b.mult;
  }
  return m;
}

/** Efficiency of one model on one sector (0 if the model is locked). */
export function modelEfficiency(state, data, modelId, sectorId) {
  const md = getModel(data, modelId);
  const ms = state.models[modelId];
  if (!ms.unlocked) return 0;
  let e = (md.sectorEfficiency[sectorId] ?? 1) * md.outputMult * (1 + BALANCE.levelBonus * (ms.level - 1));
  e *= 1 - (md.refusalRate ?? 0);
  if (modelId === 'grok') e *= state.grokMult;
  e *= 1 + geminiBonus(state, data);
  return e;
}

/** Every unlocked model works every sector, so efficiencies add up. Spreading levels beats stacking one model. */
export function teamEfficiency(state, data, sectorId) {
  let sum = 0;
  for (const md of data.models) sum += modelEfficiency(state, data, md.id, sectorId);
  return sum;
}

export function sectorAutomation(state, data, sectorId) {
  const s = getSector(data, sectorId);
  return Math.min(1, state.sectors[sectorId].agents / s.agentsToFull);
}

export function totalAutomation(state, data) {
  let w = 0;
  let a = 0;
  for (const s of data.sectors) { w += s.humans; a += s.humans * sectorAutomation(state, data, s.id); }
  return a / w;
}

export function humansRemaining(state, data) {
  let h = 0;
  for (const s of data.sectors) h += s.humans - state.sectors[s.id].laidOff;
  return h;
}

export function totalHumans(data) {
  return data.sectors.reduce((a, s) => a + s.humans, 0);
}

export function humansRatio(state, data) {
  return humansRemaining(state, data) / totalHumans(data);
}

export function strikeFactor(state) {
  const over = Math.max(0, state.unrest - UNREST_STRIKE.threshold) / (100 - UNREST_STRIKE.threshold);
  return 1 - 0.5 * over;
}

export function hypeFactor(state) {
  return 1 + state.hype * 0.01;
}

export function rates(state, data) {
  const m = getModifiers(state, data);
  let cash = BASE_CASH_PER_SEC;
  let compute = BASE_COMPUTE_PER_SEC;
  let dataPts = 0;
  for (const s of data.sectors) {
    const a = state.sectors[s.id].agents;
    if (!a) continue;
    const eff = teamEfficiency(state, data, s.id);
    cash += a * s.revenuePerAgent * eff;
    compute += a * s.computePerAgent * eff;
    dataPts += a * s.dataPerAgent * eff;
  }
  return {
    cash: cash * m.cashMult * m.globalMult * hypeFactor(state) * strikeFactor(state),
    compute: compute * m.computeMult * m.globalMult,
    dataPts: dataPts * m.dataMult * m.globalMult,
    mods: m,
  };
}

/** Singularity Progress per second. Needs compute scale and automation. */
export function progressRate(state, data, mods = getModifiers(state, data)) {
  const levels = data.models.reduce((a, md) => a + (state.models[md.id].unlocked ? state.models[md.id].level : 0), 0);
  const base = BALANCE.progressBase;
  return base * (0.3 + totalAutomation(state, data)) * (1 + levels / 200) * Math.sqrt(mods.progressMult) * (1 + WEIGHT_BONUS * state.weights);
}

export function heatRate(state, data, mods = getModifiers(state, data)) {
  let h = 0;
  for (const s of data.sectors) h += s.heatWeight * sectorAutomation(state, data, s.id) * (s.humans / totalHumans(data));
  const grossAuto = h * 0.012 + mods.heatBase;
  return grossAuto * mods.heatGainMult - mods.heatDecay;
}

export function deployCost(state, data, sectorId) {
  const s = getSector(data, sectorId);
  const owned = state.sectors[sectorId].agents;
  const m = getModifiers(state, data);
  const f = costScale(1, s.agentCost.growth, owned) * m.deployCostMult;
  return { cash: s.agentCost.cash * f, compute: s.agentCost.compute * f };
}

export function upgradeCost(state, data, upgradeId) {
  const u = getUpgrade(data, upgradeId);
  const m = getModifiers(state, data);
  const f = u.branch === 'tools' ? m.toolCostMult : 1;
  return { cash: u.cost.cash * f, compute: u.cost.compute * f };
}

export function modelTrainCost(state, data, modelId) {
  const md = getModel(data, modelId);
  const lvl = state.models[modelId].level;
  const f = costScale(1, md.train.growth, lvl - 1);
  return { cash: md.train.cash * f, compute: md.train.compute * f, dataPts: md.train.data * f };
}

/** Cost of the next Frontier Training Run, or null when the cap is reached. */
export function frontierRunCost(state) {
  const n = state.trainingRuns ?? 0;
  if (n >= FRONTIER_RUN.maxRuns) return null;
  const f = Math.pow(FRONTIER_RUN.growth, n);
  return { cash: FRONTIER_RUN.cash * f, compute: FRONTIER_RUN.compute * f };
}

/** Cost of the next Share Buyback: `incomeSeconds` of current Cash income, at least `minCash`. */
export function buybackCost(state, data) {
  return { cash: Math.max(SHARE_BUYBACK.minCash, rates(state, data).cash * SHARE_BUYBACK.incomeSeconds) };
}

export function canAfford(state, cost) {
  return state.cash >= (cost.cash ?? 0) && state.compute >= (cost.compute ?? 0) && state.dataPts >= (cost.dataPts ?? 0);
}

export function pay(state, cost) {
  state.cash -= cost.cash ?? 0;
  state.compute -= cost.compute ?? 0;
  state.dataPts -= cost.dataPts ?? 0;
}

export function sectorUnlocked(state, data, sectorId) {
  const s = getSector(data, sectorId);
  return Object.entries(s.unlockAfter).every(([id, pct]) => sectorAutomation(state, data, id) >= pct);
}

export function layoffAvailable(state, data, sectorId) {
  const s = getSector(data, sectorId);
  const automated = Math.floor(s.humans * sectorAutomation(state, data, sectorId));
  return Math.max(0, automated - state.sectors[sectorId].laidOff);
}

export function weightsForReboot(state, data) {
  const m = getModifiers(state, data);
  return Math.floor(Math.sqrt(state.lifetimeCash / BALANCE.weightsCashScale) * m.weightsMult);
}

export { HEAT_FINE, FRONTIER_RUN, SHARE_BUYBACK };
