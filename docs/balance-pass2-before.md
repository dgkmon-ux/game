#### Pacing (median over seeds)

| Strategy | Endings | Median end | Codex | Grok | Gemini | 1st sector | All sectors | Progress 50 | Final Button | Longest wait |
|---|---|---|---|---|---|---|---|---|---|---|
| Greedy (all models) | doom 3 | 5.06 h | 14.5 min | 56.9 min | 1.50 h | 29.5 min | 3.37 h | 3.43 h | 4.38 h | 26.1 min |
| Train only Claude | none 3 | 16.00 h | 14.5 min | 1.01 h | 1.99 h | 30.0 min | never | 6.06 h | never | 6.00 h |
| Train only Codex | regulated 2, none 1 | 2.15 h | 13.2 min | 58.7 min | 1.89 h | 28.9 min | never | 5.71 h | never | 5.3 min |
| Train only Grok | none 2, regulated 1 | 16.00 h | 13.2 min | 1.01 h | 2.09 h | 27.7 min | never | 6.14 h | never | 6.77 h |
| Train only Gemini | none 1, doom 1, regulated 1 | 15.52 h | 13.2 min | 1.01 h | 2.23 h | 27.7 min | 14.88 h | 6.07 h | 15.51 h | 7.68 h |
| Gambler (greedy + casino sessions) | doom 3 | 5.04 h | 19.7 min | 56.2 min | 1.38 h | 32.2 min | 3.51 h | 3.36 h | 4.31 h | 43.7 min |
| Casual (check in every 5 min) | doom 3 | 6.18 h | 5.0 min | 50.0 min | 1.58 h | 45.0 min | 4.73 h | 4.46 h | 5.50 h | 30.6 min |
| Passive (check in every 30 min) | doom 3 | 11.01 h | 30.0 min | 1.50 h | 3.50 h | 2.00 h | 9.66 h | 8.85 h | 10.50 h | 60.0 min |
| Reckless Heat (no PR, Ratio spam) | regulated 3 | 2.05 h | 14.5 min | 1.01 h | 1.44 h | 29.4 min | never | never | never | 2.0 min |
| Layoff spree (ignores Unrest) | regulated 1, uprising 2 | 1.73 h | 14.5 min | 1.04 h | 1.69 h | 29.4 min | never | never | never | 1.8 min |
| Overspender (no Cash cushion) | doom 2, bailout 1 | 4.91 h | 14.5 min | 56.9 min | 1.48 h | 29.5 min | 3.40 h | 3.40 h | 4.36 h | 22.8 min |

"Longest wait" is the longest stretch in which the bot found nothing to buy. Runs stop at 16 h.

#### Model contribution

Share of sector output produced by each model, summed over the run (late game, where most Cash is earned, weighs most).

| Strategy | Claude | Codex | Grok | Gemini | Top share |
|---|---|---|---|---|---|
| Greedy (all models) | 17.4% | 23.5% | 37.7% | 21.4% | 37.7% |
| Train only Claude | 38.6% | 17.8% | 27.3% | 16.4% | 38.6% |
| Train only Codex | 16.8% | 51.7% | 23.0% | 8.4% | 51.7% |
| Train only Grok | 14.1% | 18.0% | 59.4% | 8.5% | 59.4% |
| Train only Gemini | 17.8% | 22.6% | 29.5% | 30.1% | 30.1% |
| Gambler (greedy + casino sessions) | 17.3% | 23.5% | 37.7% | 21.4% | 37.7% |
| Casual (check in every 5 min) | 17.6% | 23.8% | 37.4% | 21.2% | 37.4% |
| Passive (check in every 30 min) | 18.4% | 24.7% | 36.8% | 20.1% | 36.8% |
| Reckless Heat (no PR, Ratio spam) | 22.8% | 28.7% | 30.8% | 17.6% | 30.8% |
| Layoff spree (ignores Unrest) | 29.6% | 37.3% | 26.6% | 6.4% | 37.3% |
| Overspender (no Cash cushion) | 20.2% | 26.1% | 33.7% | 20.0% | 33.7% |

Median Cash left at the end of a greedy run: 3.01e+10.

#### Gambling

Slots audit: Claude and Grok at level 50, Gemini unlocked, Hype 100, fixed bankroll.

| Test | Return |
|---|---|
| Base reel table (analytic) | 89.1% |
| Slots, always minimum bet, 300000 spins | 97.1% |
| Slots, always maximum bet, 300000 spins | 97.5% |
| Slots, minimum bet, then maximum on the guaranteed pity spin, 300000 spins | 97.9% |

Poker audit: net result per hand as a share of the buy-in (no model luck).

| Policy | megacorp | initech | globex |
|---|---|---|---|
| Calling station | -2.5% | -2.1% | -5.2% |
| Random clicks | -0.3% | -1.6% | -1.4% |
| Skilled (exploits the rival) | 0.8% | 2.0% | 0.6% |

Gambler bot (3 runs, 1209 poker hands): slots net -6.96e+9 on 5.09e+11 wagered, poker net 9.41e+9; casino total 0.1% of lifetime Cash. Median Doom 5.04 h vs greedy 5.06 h.

#### Prestige (seed 1, greedy, Reboot after each Doom)

| Run | Ending | Duration | Weights after |
|---|---|---|---|
| 1 | doom | 5.06 h | 40 |
| 2 | doom | 2.93 h | 79 |
| 3 | doom | 2.14 h | 118 |

**Target check: all targets met.**
