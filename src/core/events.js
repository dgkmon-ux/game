import { EVENT_INTERVAL } from '../data/events.js';
import { getModifiers, humansRatio, totalAutomation, rates } from './economy.js';

export function applyEffects(state, data, effects) {
  const mods = getModifiers(state, data);
  for (const e of effects) {
    switch (e.t) {
      case 'cash': state.cash += e.v; if (e.v > 0) state.lifetimeCash += e.v; break;
      case 'cashPct': {
        const d = state.cash > 0 ? state.cash * e.v : 0;
        state.cash += d;
        if (d > 0) state.lifetimeCash += d;
        break;
      }
      case 'cashSeconds': state.cash += rates(state, data).cash * e.v; break;
      case 'cashPerAutomation': {
        const d = e.v * totalAutomation(state, data) * rates(state, data).cash * 60;
        state.cash += d;
        state.lifetimeCash += d;
        break;
      }
      case 'compute': state.compute += e.v; break;
      case 'computePct': state.compute += state.compute * e.v; break;
      case 'heat': {
        let v = e.v;
        if (v > 0 && e.claudeScale && state.models.claude.unlocked) v *= e.claudeScale;
        state.heat = Math.min(mods.heatCap, Math.max(0, state.heat + v));
        break;
      }
      case 'unrest': {
        const v = e.v > 0 ? e.v * mods.unrestGainMult : e.v;
        state.unrest = Math.min(100, Math.max(0, state.unrest + v));
        break;
      }
      case 'hype': state.hype = Math.max(0, state.hype + (e.v > 0 ? e.v * mods.hypeMult : e.v)); break;
      case 'buff': state.buffs.push({ kind: e.kind, mult: e.mult, remaining: e.duration }); break;
      default: throw new Error(`Unknown effect ${e.t}`);
    }
  }
}

function eligible(state, data, ev) {
  if (ev.requiresModel && !state.models[ev.requiresModel].unlocked) return false;
  if (ev.minAutomation && totalAutomation(state, data) < ev.minAutomation) return false;
  if (ev.minProgress && state.progress < ev.minProgress) return false;
  if (ev.minCompute && state.compute < ev.minCompute) return false;
  if (ev.maxHumans !== undefined && humansRatio(state, data) >= ev.maxHumans) return false;
  return true;
}

export function eventWeights(state, data) {
  const mods = getModifiers(state, data);
  return data.events.filter((e) => eligible(state, data, e)).map((e) => ({
    event: e, weight: e.weight * (e.negative ? mods.negativeEventMult : 1),
  }));
}

export function pickEvent(state, data, rng) {
  const list = eventWeights(state, data);
  const total = list.reduce((a, x) => a + x.weight, 0);
  if (total <= 0) return null;
  let r = rng.next() * total;
  for (const x of list) { r -= x.weight; if (r < 0) return x.event; }
  return list[list.length - 1].event;
}

export function fireEvent(state, data, ev) {
  applyEffects(state, data, ev.effects);
  state.eventLog.push({ id: ev.id, t: state.time });
  if (state.eventLog.length > 50) state.eventLog.shift();
  if (ev.choices) state.pendingEvent = ev.id;
}

export function nextEventDelay(rng) {
  return rng.range(EVENT_INTERVAL.min, EVENT_INTERVAL.max);
}
