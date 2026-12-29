// Global tuning knobs that do not belong to one content table. Values are measured with `npm run sim`.
export const BALANCE = {
  // Singularity Progress per second at 0.3 automation baseline (see progressRate in src/core/economy.js).
  progressBase: 0.0009,
  // Each model level adds this much output (1 + levelBonus * (level - 1)).
  levelBonus: 0.04,
  // Weights on reboot = floor(sqrt(lifetime Cash / weightsCashScale)). Tuned so a second run is faster, not trivial.
  weightsCashScale: 1e9,
};

// Frontier Training Run: a repeatable late-game sink that turns surplus Cash and Compute into Singularity Progress.
// Cost grows by `growth` per run, so it shortens the ending for active players without replacing passive Progress.
// Share Buyback: a repeatable Cash sink priced at a slice of current income, so it stays affordable at any income and leaves
// little Cash idle in the late game. Unlocks once The Final Button is built, so it never competes with the tech tree. It gives Hype and a little Heat relief, never Singularity Progress.
export const SHARE_BUYBACK = { incomeSeconds: 120, minCash: 1e8, hype: 10, heat: -2 };

export const FRONTIER_RUN = { cash: 2e7, compute: 4e5, growth: 1.8, progress: 1.5, minProgress: 10, maxRuns: 20 };
