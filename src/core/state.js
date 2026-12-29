import { SECTORS, TOTAL_HUMANS } from '../data/sectors.js';
import { MODELS } from '../data/models.js';
import { createRng } from './rng.js';
import { newGambleState } from './gamble.js';

export const SAVE_VERSION = 2;

export const START = { cash: 100, compute: 20 };

/** Plain JSON-serializable state. No classes, no functions. */
export function createState(seed = 1) {
  const rng = createRng(seed);
  const models = {};
  for (const m of MODELS) {
    models[m.id] = { unlocked: m.id === 'claude', level: 1, duplicates: 0, cooldown: 0 };
  }
  const sectors = {};
  for (const s of SECTORS) sectors[s.id] = { agents: 0, laidOff: 0 };
  return {
    version: SAVE_VERSION,
    seed,
    time: 0,
    cash: START.cash,
    compute: START.compute,
    dataPts: 0,
    hype: 0,
    unrest: 0,
    heat: 0,
    progress: 0,
    weights: 0,
    lifetimeCash: 0,
    models,
    sectors,
    upgrades: {},
    buffs: [],
    timers: { event: 90, grok: 60, fine: 60, auto: 0, autoLayoff: 0, autoTrain: 0 },
    grokMult: 1,
    pendingEvent: null,
    eventLog: [],
    cashNegativeTime: 0,
    doom: null,
    ending: null,
    weightsClaimed: false,
    trainingRuns: 0,
    buybacks: 0,
    achievements: {},
    runs: 0,
    totalHumans: TOTAL_HUMANS,
    gamble: newGambleState(),
    rngState: rng.getState(),
  };
}
