// Player-facing strings. Display only.
import { fmt } from './format.js';

export const REASONS = {
  cannot_afford: 'Not enough resources.', locked: 'Locked.', sector_locked: 'Automate more of the earlier sectors first.',
  fully_automated: 'Nobody left to replace here.', previous_model_locked: 'Unlock the previous model first.',
  already_unlocked: 'Already unlocked.', already_owned: 'Already owned.', max_level: 'Max level reached.',
  prerequisites_missing: 'Requires earlier upgrades.', model_locked: 'Requires a model you have not unlocked.',
  progress_too_low: 'Singularity Progress is too low.', cooldown: 'Still on cooldown.', nobody_to_lay_off: 'Automate first. There is nobody to lay off.',
  game_over: 'The run is over.', hand_in_progress: 'Finish the current hand first.', bet_too_small: 'Bet is below the table minimum.',
  bet_too_large: 'Bet is above the table maximum.', bad_bet: 'Enter a valid bet.', bad_currency: 'Pick Cash or Compute.',
  no_hand: 'No hand in progress.', cannot_reroll: 'The mulligan is not available now.', illegal_action: 'That move is not allowed now.',
  button_not_built: 'Build The Final Button first.', already_pressed: 'It has already been pressed.', bad_amount: 'Raise amount is out of range.',
  not_your_turn: 'Not your turn.', progress_full: 'Singularity Progress is already at 100%.',
  max_runs: 'The board has approved its final training run.',
  credit_line: 'The rivals have stopped extending you credit. Their CFOs reopen the line in a few minutes.',
};
export const reasonText = (r) => REASONS[r] ?? `Cannot do that (${r}).`;

const pctMult = (v) => `${v >= 1 ? '+' : '-'}${Math.abs((v - 1) * 100).toFixed(v < 1.1 && v > 0.9 ? 0 : 0)}%`;
const EFFECT_TEXT = {
  cashMult: (v) => `${pctMult(v)} Cash`, computeMult: (v) => `${pctMult(v)} Compute`, dataMult: (v) => `${pctMult(v)} Data`,
  deployCostMult: (v) => `${pctMult(v)} agent cost`, heatGainMult: (v) => `${pctMult(v)} Heat gain`, unrestGainMult: (v) => `${pctMult(v)} Unrest gain`,
  progressMult: (v) => `${pctMult(v)} Singularity speed`, hypeMult: (v) => `${pctMult(v)} Hype gain`, weightsMult: (v) => `${pctMult(v)} Weights on reboot`,
  heatDecay: (v) => `Heat cools ${(v * 100).toFixed(1)}%/s faster`, unrestDecay: (v) => `Unrest calms ${(v * 100).toFixed(1)}%/s faster`,
  heatBase: (v) => `Baseline Heat +${(v * 100).toFixed(2)}/s`, offlineHours: (v) => `+${v}h offline progress cap`,
  heatCap: (v) => `Heat is capped at ${v}`, autoDeploy: () => 'Deploys agents automatically (keeps 2 min of income once few humans remain)', autoLayoff: () => 'Lays off automatically while Unrest is low',
  autoTrain: () => 'Trains models you have already leveled up by hand (keeps a Cash cushion)', finalButton: () => 'Unlocks the Final Button',
};
export const effectText = (e) => (EFFECT_TEXT[e.t] ? EFFECT_TEXT[e.t](e.v) : e.t);

export function costText(cost, notation) {
  const parts = [];
  if (cost.cash) parts.push(`$${fmt(cost.cash, notation)}`);
  if (cost.compute) parts.push(`${fmt(cost.compute, notation)} Compute`);
  if (cost.dataPts) parts.push(`${fmt(cost.dataPts, notation)} Data`);
  return parts.length ? parts.join(' + ') : 'Free';
}

export const STAGE_LABEL = ['Calm', 'Stirring', 'Uneasy', 'Alarming', 'Critical', 'Terminal'];
