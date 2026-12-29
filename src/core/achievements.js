// Achievement evaluation. Pure: reads state and an optional event, records unlocks in state.achievements.
// Events come from the UI dispatcher after core actions: { type: 'slots', spin } or { type: 'poker', last }.
import { ACHIEVEMENTS } from '../data/achievements.js';

const LOW_HANDS = new Set(['High Card', 'Pair']);

function passes(state, data, t, ev) {
  switch (t.type) {
    case 'time': return state.time >= t.min || (state.runs ?? 0) > 0;
    case 'anyLaidOff': return Object.values(state.sectors).some((s) => s.laidOff > 0);
    case 'allModels': return data.models.every((m) => state.models[m.id].unlocked);
    case 'sectorFull':
      if (t.sector === '*') return data.sectors.every((s) => state.sectors[s.id].agents >= s.agentsToFull);
      return state.sectors[t.sector].agents >= data.sectors.find((s) => s.id === t.sector).agentsToFull;
    case 'jackpot': return (state.gamble?.slots?.jackpots ?? 0) > 0 || !!ev?.spin?.jackpot;
    case 'pity': return !!ev?.spin?.pity;
    case 'pokerLowWin': {
      const r = ev?.last?.result;
      if (!r || r.winner !== 0) return false;
      return r.reason === 'fold' || (r.hands && LOW_HANDS.has(r.hands[0]));
    }
    case 'unrestMax': return state.unrest >= 99.9 && !state.ending;
    case 'runs': return (state.runs ?? 0) >= t.min;
    case 'ending': return !!state.gallery?.[t.id];
    case 'allEndings': return data.endings.every((e) => state.gallery?.[e.id]);
    default: throw new Error(`Unknown achievement test ${t.type}`);
  }
}

/** Unlocks every achievement whose test passes. Returns the list of newly unlocked achievement objects. */
export function checkAchievements(state, data, ev = null, list = ACHIEVEMENTS) {
  state.achievements ??= {};
  const fresh = [];
  for (const a of list) {
    if (state.achievements[a.id]) continue;
    if (passes(state, data, a.test, ev)) { state.achievements[a.id] = true; fresh.push(a); }
  }
  return fresh;
}
