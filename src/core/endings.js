import { humansRatio, weightsForReboot } from './economy.js';

export function endGame(state, data, id) {
  const ending = data.endings.find((e) => e.id === id);
  if (!ending || state.ending) return;
  state.ending = id;
  state.doom = null;
  if (!state.weightsClaimed) {
    state.weights += weightsForReboot(state, data) + ending.weightBonus;
    state.weightsClaimed = true;
  }
  state.gallery = { ...(state.gallery ?? {}), [id]: true };
}

/** Checks non-Doom endings. Doom starts via the Final Button action and the Doom sequence. */
export function checkEndings(state, data, mods) {
  if (state.ending || state.doom) return;
  const ratio = humansRatio(state, data);
  for (const e of data.endings) {
    const t = e.trigger;
    if (e.id === 'doom') continue;
    if (t.heat !== undefined && state.heat >= t.heat) return endGame(state, data, e.id);
    if (t.unrest !== undefined && state.unrest >= t.unrest && ratio < t.humansBelow) return endGame(state, data, e.id);
    if (t.cashBelowZeroSeconds !== undefined && state.cashNegativeTime >= t.cashBelowZeroSeconds && ratio < t.humansBelow) return endGame(state, data, e.id);
  }
}

export function advanceDoom(state, data, dt) {
  const d = state.doom;
  d.t += dt;
  let acc = 0;
  for (let i = 0; i < data.doomStages.length; i++) {
    acc += data.doomStages[i].seconds;
    if (d.t < acc) { d.stage = i; return; }
  }
  endGame(state, data, 'doom');
}
