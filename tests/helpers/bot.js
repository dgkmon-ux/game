import { createState } from '../../src/core/state.js';
import { createCtx, tick } from '../../src/core/tick.js';
import * as A from '../../src/core/actions.js';
import { deployCost, upgradeCost, canAfford, sectorUnlocked, layoffAvailable, humansRatio } from '../../src/core/economy.js';

/** Greedy scripted player used to prove endings are reachable. */
export function botStep(state, ctx, opts = {}) {
  const { data } = ctx;
  if (state.pendingEvent) {
    const ev = data.events.find((e) => e.id === state.pendingEvent);
    A.resolveEvent(state, ctx, ev.choices[0].id);
  }
  for (const m of data.models) A.unlockModel(state, ctx, m.id);
  A.buyDuplicate(state, ctx);
  // Upgrades in tree order, only when affordable with a reserve so deploys continue.
  for (const u of data.upgrades) {
    if (state.upgrades[u.id]) continue;
    const c = upgradeCost(state, data, u.id);
    if (canAfford(state, { cash: c.cash * 1.5, compute: c.compute * 1.5 })) A.buyUpgrade(state, ctx, u.id);
  }
  // Deploy into the cheapest open sector, repeat while affordable.
  for (let i = 0; i < 20; i++) {
    let best = null;
    for (const s of data.sectors) {
      if (!sectorUnlocked(state, data, s.id) || state.sectors[s.id].agents >= s.agentsToFull) continue;
      const c = deployCost(state, data, s.id);
      if (!best || c.cash < best.c.cash) best = { s, c };
    }
    if (!best || !A.deploy(state, ctx, best.s.id).ok) break;
  }
  // Train the model with the cheapest level-up, keeping some cash for deploys.
  for (const m of data.models) if (state.models[m.id].level < 50 && state.cash > 1e5) A.trainModel(state, ctx, m.id);
  if (state.unrest < (opts.layoffUnrestMax ?? 35)) {
    for (const s of data.sectors) if (layoffAvailable(state, data, s.id) > 0) A.layoff(state, ctx, s.id);
  }
  for (const m of data.models) A.useAbility(state, ctx, m.id);
  A.pressFinalButton(state, ctx);
}

export function playBot(seed, maxSeconds, opts = {}) {
  const state = createState(seed);
  const ctx = createCtx(state);
  const dt = opts.dt ?? 1;
  while (!state.ending && state.time < maxSeconds) {
    tick(state, dt, ctx);
    botStep(state, ctx, opts);
  }
  return state;
}
