import {
  getModifiers, rates, heatRate, progressRate, hypeFactor, OFFLINE_EFFICIENCY, deployCost, canAfford,
  pay, sectorUnlocked, layoffAvailable, HEAT_FINE, humansRatio,
} from './economy.js';
import { pickEvent, fireEvent, nextEventDelay } from './events.js';
import { checkEndings, advanceDoom } from './endings.js';
import { grokHotTake, layoff } from './actions.js';
import { DATA } from '../data/index.js';
import { createRng } from './rng.js';

export const STEP = 0.25;
export const OFFLINE_STEP = 5;

export function createCtx(state, data = DATA) {
  const rng = createRng(1);
  rng.setState(state.rngState);
  return { rng, data };
}

/** Advance the simulation by dt seconds (callers use a fixed step). */
export function tick(state, dt, ctx, opts = {}) {
  const { data, rng } = ctx;
  if (state.ending) return;
  rng.setState(state.rngState);
  state.time += dt;

  if (state.doom) {
    advanceDoom(state, data, dt);
    state.rngState = rng.getState();
    return;
  }

  const eff = opts.offline ? OFFLINE_EFFICIENCY : 1;
  const r = rates(state, data);
  const mods = r.mods;

  // Check before decay so a value that reached its threshold last tick still counts.
  if (!opts.offline) { checkEndings(state, data, mods); if (state.ending) { state.rngState = rng.getState(); return; } }

  const cash = r.cash * dt * eff;
  state.cash += cash;
  state.lifetimeCash += cash;
  state.compute += r.compute * dt * eff;
  state.dataPts += r.dataPts * dt * eff;
  state.hype = Math.max(0, state.hype - state.hype * 0.01 * dt);

  // Heat
  const frozen = state.buffs.some((b) => b.kind === 'heatFreeze');
  const hr = frozen ? -mods.heatDecay : heatRate(state, data, mods);
  state.heat = Math.min(mods.heatCap, Math.max(0, state.heat + hr * dt * (hr > 0 ? eff : 1)));
  state.unrest = Math.min(100, Math.max(0, state.unrest - mods.unrestDecay * dt));
  state.progress = Math.min(100, state.progress + progressRate(state, data, mods) * dt * eff);

  for (const b of state.buffs) b.remaining -= dt;
  state.buffs = state.buffs.filter((b) => b.remaining > 0);
  for (const m of Object.values(state.models)) m.cooldown = Math.max(0, m.cooldown - dt);

  state.cashNegativeTime = state.cash < 0 ? state.cashNegativeTime + dt : 0;

  if (!opts.offline) {
    const t = state.timers;
    if (state.models.grok.unlocked) {
      t.grok -= dt;
      while (t.grok <= 0) { grokHotTake(state, ctx); t.grok += data.models.find((m) => m.id === 'grok').hotTakes.interval; }
    }
    if (!state.pendingEvent) {
      t.event -= dt;
      if (t.event <= 0) {
        const ev = pickEvent(state, data, rng);
        if (ev) fireEvent(state, data, ev);
        t.event = nextEventDelay(rng);
      }
    }
    if (state.heat >= HEAT_FINE.threshold) {
      t.fine -= dt;
      if (t.fine <= 0) { t.fine += HEAT_FINE.interval; if (state.cash > 0) state.cash -= state.cash * HEAT_FINE.cashPct; }
    } else t.fine = HEAT_FINE.interval;

    if (mods.autoDeploy) {
      t.auto -= dt;
      if (t.auto <= 0) { t.auto = 1; autoDeploy(state, data); }
    }
    if (mods.autoLayoff) {
      t.autoLayoff -= dt;
      if (t.autoLayoff <= 0) {
        t.autoLayoff = 30;
        if (state.unrest < 50) for (const s of data.sectors) if (layoffAvailable(state, data, s.id) > 0) layoff(state, ctx, s.id);
      }
    }
    checkEndings(state, data, mods);
  }
  state.rngState = rng.getState();
}

/** Seconds of income Auto-Deploy leaves untouched once humans fall below the Margin Call zone. */
export const AUTO_DEPLOY_RESERVE = { seconds: 120, humansBelow: 0.3 };

function autoDeploy(state, data) {
  const reserve = humansRatio(state, data) < AUTO_DEPLOY_RESERVE.humansBelow ? rates(state, data).cash * AUTO_DEPLOY_RESERVE.seconds : 0;
  let best = null;
  for (const s of data.sectors) {
    if (!sectorUnlocked(state, data, s.id) || state.sectors[s.id].agents >= s.agentsToFull) continue;
    const c = deployCost(state, data, s.id);
    if (!canAfford(state, { cash: c.cash + reserve, compute: c.compute })) continue;
    if (!best || c.cash < best.c.cash) best = { s, c };
  }
  if (best) { pay(state, best.c); state.sectors[best.s.id].agents += 1; }
}

/** Offline catch-up: capped by upgrades, 50% efficiency, coarse steps, no random events or endings. */
export function runOffline(state, seconds, ctx) {
  const cap = getModifiers(state, ctx.data).offlineHours * 3600;
  const used = Math.max(0, Math.min(seconds, cap));
  let left = used;
  while (left > 1e-9) {
    const dt = Math.min(OFFLINE_STEP, left);
    tick(state, dt, ctx, { offline: true });
    left -= dt;
  }
  return used;
}

export { hypeFactor, humansRatio };
