#### Pacing (median over seeds)

| Strategy | Endings | Median end | Codex | Grok | Gemini | 1st sector | All sectors | Progress 50 | Final Button | Longest wait |
|---|---|---|---|---|---|---|---|---|---|---|
| Greedy (all models) | doom 3 | 4.62 h | 0.2 min | 0.2 min | 2.4 min | 1.9 min | 7.3 min | 2.77 h | 3.90 h | 1.13 h |
| Train only Claude | doom 3 | 8.47 h | 0.2 min | 0.2 min | 2.7 min | 2.0 min | 12.2 min | 5.04 h | 7.13 h | 2.18 h |
| Train only Codex | doom 3 | 8.46 h | 0.2 min | 0.2 min | 2.2 min | 1.9 min | 10.2 min | 5.02 h | 7.12 h | 2.20 h |
| Train only Grok | doom 3 | 8.45 h | 0.2 min | 0.2 min | 2.4 min | 1.9 min | 7.8 min | 5.02 h | 7.11 h | 2.22 h |
| Train only Gemini | doom 3 | 7.27 h | 0.2 min | 0.2 min | 2.4 min | 1.9 min | 11.2 min | 4.34 h | 6.13 h | 1.72 h |
| Gambler (greedy + casino sessions) | doom 3 | 4.62 h | 0.2 min | 0.2 min | 2.4 min | 1.9 min | 7.2 min | 2.77 h | 3.90 h | 1.13 h |
| Casual (check in every 5 min) | doom 3 | 5.18 h | 5.0 min | 10.0 min | 15.0 min | 20.0 min | 39.5 min | 3.24 h | 4.42 h | 60.0 min |
| Passive (check in every 30 min) | regulated 3 | 1.75 h | 30.0 min | 1.00 h | 1.00 h | 1.50 h | never | never | never | 30.0 min |
| Reckless Heat (no PR, Ratio spam) | regulated 3 | 23.1 min | 0.2 min | 0.2 min | 2.4 min | 1.9 min | 7.0 min | never | never | 11.1 min |
| Layoff spree (ignores Unrest) | uprising 1, regulated 2 | 16.1 min | 0.2 min | 0.2 min | 2.4 min | 1.9 min | 9.7 min | never | never | 4.3 min |
| Overspender (no Cash cushion) | doom 3 | 4.60 h | 0.2 min | 0.2 min | 2.4 min | 1.9 min | 5.2 min | 2.74 h | 3.87 h | 1.14 h |

"Longest wait" is the longest stretch in which the bot found nothing to buy. Runs stop at 16 h.

#### Model contribution

Share of sector output produced by each model, summed over the run (late game, where most Cash is earned, weighs most).

| Strategy | Claude | Codex | Grok | Gemini | Top share |
|---|---|---|---|---|---|
| Greedy (all models) | 0.0% | 2.1% | 97.9% | 0.0% | 97.9% |
| Train only Claude | 32.1% | 0.1% | 67.8% | 0.0% | 67.8% |
| Train only Codex | 0.0% | 56.9% | 43.1% | 0.0% | 56.9% |
| Train only Grok | 0.0% | 0.0% | 100.0% | 0.0% | 100.0% |
| Train only Gemini | 0.0% | 0.1% | 43.4% | 56.5% | 56.5% |
| Gambler (greedy + casino sessions) | 0.0% | 1.9% | 98.1% | 0.0% | 98.1% |
| Casual (check in every 5 min) | 0.0% | 2.1% | 97.9% | 0.0% | 97.9% |
| Passive (check in every 30 min) | 0.0% | 51.3% | 48.7% | 0.0% | 51.3% |
| Reckless Heat (no PR, Ratio spam) | 0.0% | 2.4% | 97.6% | 0.0% | 97.6% |
| Layoff spree (ignores Unrest) | 0.0% | 21.7% | 78.3% | 0.0% | 78.3% |
| Overspender (no Cash cushion) | 0.0% | 2.1% | 97.9% | 0.0% | 97.9% |

Median Cash left at the end of a greedy run: 3.89e+11.

#### Gambling

Slots audit: Claude and Grok at level 50, Gemini unlocked, Hype 100, fixed bankroll.

| Test | Return |
|---|---|
| Base reel table (analytic) | 89.1% |
| Slots, always minimum bet, 300000 spins | 99.1% |
| Slots, always maximum bet, 300000 spins | 98.9% |
| Slots, minimum bet, then maximum on the guaranteed pity spin, 300000 spins | 100.8% |

Poker audit: net result per hand as a share of the buy-in (no model luck).

| Policy | megacorp | initech | globex |
|---|---|---|---|
| Calling station | -1.0% | -4.3% | -4.3% |
| Random clicks | -0.3% | -2.6% | -1.7% |
| Skilled (exploits the rival) | 0.2% | -1.0% | 0.2% |

Gambler bot (3 runs, 1245 poker hands): slots net 9.72e+11 on 2.05e+13 wagered, poker net -1.26e+11; casino total 1.1% of lifetime Cash. Median Doom 4.62 h vs greedy 4.62 h.

#### Prestige (seed 1, greedy, Reboot after each Doom)

| Run | Ending | Duration | Weights after |
|---|---|---|---|
| 1 | doom | 4.60 h | 2430 |
| 2 | doom | 7.5 min | 4411 |
| 3 | doom | 4.6 min | 6901 |

**Target check: 4 problem(s).**
- greedy: one model contributes 97.9% (limit 60.0%)
- slots policy "pity" returns 100.8% (must stay below 100%)
- prestige: run 2 takes 0.13 h, under a quarter of run 1
- ending "bailout" was never reached by any bot
