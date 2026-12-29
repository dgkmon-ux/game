// First-five-minutes tutorial. Each step shows until its `done` check passes. Reads state only.
export const TUTORIAL = [
  { id: 'deploy', text: 'Welcome to Singularity Inc. Deploy your first AI agent in Customer Support (the Automate button). Agents earn Cash and Compute.', done: (s) => s.sectors.support.agents >= 1 },
  { id: 'more', text: 'Keep automating. Every agent replaces part of the workforce and pays for itself. Get 3 agents in Customer Support.', done: (s) => s.sectors.support.agents >= 3 },
  { id: 'upgrade', text: 'Open the Research tab (key 2) and buy "Agents". Upgrades multiply your income for good.', done: (s) => !!s.upgrades.agents },
  { id: 'layoff', text: 'Automated jobs can be laid off for a one-time payout. It also raises Heat and Unrest, so watch the meters. Try one Layoff.', done: (s) => Object.values(s.sectors).some((x) => x.laidOff > 0) },
  { id: 'train', text: 'Train Clod on the Operations tab. Higher levels cut Heat and unlock skills. Other models unlock with more Cash.', done: (s) => s.models.claude.level >= 2 },
  { id: 'casino', text: 'Optional: the Casino tab has Token Slots and Venture Poker. Max bet is 10% of what you hold. Never required, always tempting.', done: (s) => (s.gamble?.slots?.spins ?? 0) + (s.gamble?.poker?.played ?? 0) > 0 || s.time > 600 },
];

/** Shown even when the tutorial was skipped: Heat is climbing and the model that cuts it has never been trained. */
export const HEAT_NUDGE = {
  id: 'heat_nudge', heat: 30, claudeLevel: 3,
  text: 'Heat is above 30 and Clod is still untrained. Train Clod on the Operations tab: every level cuts Heat gain, and its Constitution ability freezes Heat for 30 seconds.',
};

export function currentStep(state, skipped, nudgeDismissed = false) {
  if (!nudgeDismissed && state.heat >= HEAT_NUDGE.heat && state.models.claude.unlocked && state.models.claude.level < HEAT_NUDGE.claudeLevel && !state.ending) return HEAT_NUDGE;
  if (skipped) return null;
  return TUTORIAL.find((s) => !s.done(state)) ?? null;
}
