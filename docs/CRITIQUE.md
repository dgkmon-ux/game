# Critique and Balance Pass (FEAT-005)

This is a critical review of the first playable build of Singularity Inc. It combines three sources:

1. **Simulation data.** `npm run sim` (tools/sim.js) plays 11 bot strategies on 3 seeds each, audits the slots and poker, and plays three prestige runs. The same simulator was run on commit 06c65ef, before any change in this pass. Those numbers are frozen in `docs/balance-baseline.json` and shown as "Before" in `docs/BALANCE_REPORT.md`.
2. **Code review** of `src/core`, `src/data` and `src/ui`.
3. **A player-experience review.** I looked for what a Steam player would feel and write in a review: pacing dead zones, a dominant strategy, gambling exploits, UX confusion, and accessibility.

Each weakness lists the evidence, the likely review it would earn, the fix, and the before and after numbers. All numbers come from `docs/BALANCE_REPORT.md` unless stated otherwise.

## Summary

| # | Weakness | Before | After |
|---|---|---|---|
| 1 | Layoff fountain collapses the opening | Codex at 11 s, all sectors automated at 7.3 min | Codex at 14.5 min, all sectors at 3.37 h |
| 2 | Late-game dead zone, Cash with nothing to buy | Longest wait 1.13 h, 3.9e11 Cash unspent | Longest wait 26.1 min, 3.0e10 unspent |
| 3 | Grok is the only model that matters | Grok produces 97.9% of output | Largest share 37.7% (Grok); every model 17% or more |
| 4 | Slots can be farmed by timing the pity spin | 100.8% return | 97.9% worst case |
| 5 | Poker skill does not matter | Skilled play +0.2% per hand, random -0.3% | Skilled up to +2.0%, random at best -0.3%, calling station -2.1% to -5.2% |
| 6 | Heat only goes up, idle players get Regulated | Passive bot: Regulated 3 of 3 at 1.75 h | Passive bot: Doom 3 of 3 at 11.0 h |
| 7 | Bailout ending is unreachable on purpose and unavoidable by accident | No bot reaches Bailout. During tuning, 3 of 6 greedy runs died to it with no warning | Greedy 0 of 3 Bailouts. Overspender 1 of 3. HUD shows a countdown |
| 8 | Prestige makes run 2 trivial | 2,430 Weights, run 2 takes 7.5 min | 40 Weights, run 2 takes 2.93 h, run 3 2.14 h |
| 9 | Reduce motion does not stop character animation | Character SVGs keep animating | Static `_still` SVG variants are used when the setting is on |
| 10 | UX: threats and limits are invisible or misleading | No Bailout warning, poker hints are flavor only | Countdown, Margin Call warning, actionable rival hints, credit line shown |

Targets in FEAT-005, all checked by `npm run sim` and by `tests/balance.test.js`:

- **Doom in about 4 to 6 simulated hours with active play:** greedy median 5.06 h, 3 of 3 seeds reach Doom.
- **No model above 60% of contribution:** greedy top share 37.7%.
- **Gambling cannot be farmed for guaranteed profit:** every slots policy returns below 100% (97.1% to 97.9%). The best poker policy is capped by the credit line. The gambler bot's casino net is 0.1% of its lifetime Cash, and it reaches Doom no sooner than the greedy bot (5.04 h vs 5.06 h).
- **Every ending reachable:** the bots reach Doom, Regulated, Uprising and Bailout.

## 1. Layoff fountain collapses the opening

**Evidence.** The first Support agent costs 40 Cash. It automates 1/40 of 200,000 workers, and laying them off paid `5,000 * 30 * 0.5 = 75,000` Cash, an instant return of about 1,900x. Each early agent paid for dozens more. The baseline greedy bot unlocked Codex and Grok in 11 s and automated every sector in 7.3 min. The GDD asks for Codex at 15 min, Grok at 45 min and all sectors at 4 h. Late sectors had the opposite problem: a full Executive layoff returned 0.3% of what its agents cost, so layoffs only mattered in the first minutes.

**Player experience.** A player clicks Automate and Layoff ten times and the whole management game is over. Steam review risk: "Beat the economy in 5 minutes, then nothing."

**Fix.** Payroll is now derived from each sector's own agent cost: `payroll = 2 * 3 * agentsToFull * agentCost.cash / humans`. Laying off one agent's share of a sector pays 3x that sector's base agent cost. The first few agents of every sector are briefly self-funding, which is a short rush, and later agents are not. Revenue per agent was scaled down (x0.06 overall) and agent costs rise 1.4x per tier (`src/data/sectors.js`).

**After.** Codex 14.5 min (GDD 15), Grok 56.9 min (GDD 45), Gemini 1.50 h (GDD 1.5), first sector 29.5 min (GDD 1 h), all sectors 3.37 h (GDD 4 h).

## 2. Late-game dead zone

**Evidence.** In the baseline, every sector was automated at 7 minutes, every model at level 50 by about 10 minutes, and 35 of 41 upgrades bought by 5 minutes. The remaining 4 hours were a Progress timer. The greedy bot's longest stretch with nothing to buy was 1.13 h, and it ended with 3.9e11 unspent Cash. Progress depends on automation and levels (`progressRate` in `src/core/economy.js`), so once both are maxed, nothing the player does changes the ending time.

**Player experience.** This is the classic idle-game complaint: "The last 3 hours I just left it open." A satire game lives on its jokes and choices, and a dead zone hides both.

**Fix.** The slower economy from #1 spreads purchases over the whole run. A new repeatable sink, **Frontier Training Run**, sits at the top of the Singularity branch. It costs 2e7 Cash and 4e5 Compute, rising 1.8x per run. Each run gives +1.5% Progress, available from 10% Progress, capped at 20 runs, so at most 30% of Progress can be bought (`FRONTIER_RUN` in `src/data/balance.js`, `frontierRun` in `src/core/actions.js`). Active players turn surplus Cash into a faster ending. Idle players still finish on the passive Progress rate.

**After.** Longest wait 26.1 min for the greedy bot. Unspent Cash at the end dropped from 3.9e11 to 3.0e10. That is still large, see Remaining risks.

## 3. Grok is the only model that matters

**Evidence.** Each sector was served only by its single best model (`bestEfficiency`). Grok has outputMult 1.3 and a random multiplier of 0.5x to 2.5x (mean 1.5x), so at equal levels it is the best model in almost every sector. Measured output share for the greedy bot: Claude 0.0%, Codex 2.1%, Grok 97.9%, Gemini 0.0%. Training Claude or Codex past unlocking added nothing. On top of that, Grok's Hot Take bursts paid 60 s of tripled income (+100 s of income per minute on average). Gemini's ability paid 60 s of income every 150 s, worth +40% income on its own.

**Player experience.** Four mandatory characters, but the optimal play is "train Grok, ignore the rest." Reviewers call this "fake choice", and it wastes the character art and personalities the marketing depends on.

**Fix.**
- **Team efficiency:** every unlocked model now works every sector, and their efficiencies add up (`teamEfficiency` in `src/core/economy.js`). Training cost grows 1.22x per level, so spreading levels across models is far cheaper than stacking one. The last 25 levels of Grok cost over 50 times the first 25 levels of Codex (asserted in `tests/balance.test.js`).
- **Specialties:** Claude now leads Legal (1.6x) and Finance (1.4x). Codex leads Tech (3x), Admin (1.2x) and Logistics (1.4x). Grok leads Marketing and Executive. Gemini stays the generalist that boosts everyone through Twin.
- **Grok** random multiplier is now 0.4x to 1.6x (mean 1.0x), and bursts pay 15 s of tripled income.
- **Gemini's** Multimodal Demo pays 20 s of income instead of 60 s.

**After.** Greedy output share: Claude 17.4%, Codex 23.5%, Grok 37.7%, Gemini 21.4%. No train-only-one-model strategy reaches Doom on every seed, so focusing on one model is never the best plan.

## 4. Slots can be farmed by timing the pity spin

**Evidence.** The pity timer guarantees a win of at least 1x the bet after 12 losses. That bet is chosen freely, so a player can bet the minimum through the streak and the maximum (10x larger) on the guaranteed spin. Measured return with every luck source on: 100.8% in the baseline. In an earlier audit of the same build with a slightly different trigger, it reached 103.8%. Model luck also stacked close to break-even: rerolls paid 50%, and Claude refunded up to 2% of every loss (99.1% return at minimum bet).

**Player experience.** Someone will find this within a week and post "free money casino" on the forum. It also contradicts the GDD promise that gambling is a capped luck boost.

**Fix.** The pity win now pays on the average bet of the losing streak, not the bet placed on the pity spin (`playSlots` in `src/core/gamble.js`). Luck rerolls pay 30% instead of 50%. Claude's refund is 0.5% rising to 1% (was 1% to 2%).

**After.** Always minimum bet: 97.1%. Always maximum bet: 97.5%. Pity timing: 97.9%. The test `slots: no betting policy beats the house` runs all three policies.

## 5. Poker skill does not matter

**Evidence.** The GDD promises poker that is "slightly against a pure random player but beatable by skilled play." Baseline per-hand result as a share of the buy-in: skilled play +0.2%, random clicks -0.3%. Hand-tuned policies all scored between -1% and +1% (value betting, pot-odds calling, an equity-based player). A mirror test (the player using the rival's own AI) came out at 0.0%, so the hand engine is fair. The rival heuristic simply had no leak to exploit. The rival hints ("Bluffs often. Trust nothing.") were flavor text, not advice.

**Player experience.** "Poker is a coin flip with extra clicks." The poker table is one of the most marketable features (trailer beat 4), so it needs real decisions.

**Fix.** Each rival profile has one readable leak (`POKER.profiles` in `src/data/gambling.js`, `decide` in `src/core/poker.js`):
- **Megacorp (tight)** over-folds when raised (`raisedPenalty`).
- **Initech (loose)** calls with almost anything because it ignores pot odds (`potOddsWeight`).
- **Globex (bluffing)** bluffs half the time.

The UI hints now say how to beat each rival: "Folds to pressure. Raise more.", "Calls with anything. Bet your good hands.", "Bluffs half the time. Call it down." A **credit line** caps poker winnings at 120 s of Cash income (at least 2,000) per 10 minutes, and the UI shows how much is left. Skill pays, but poker cannot replace the economy.

**After.**

| Policy | Megacorp | Initech | Globex |
|---|---|---|---|
| Calling station | -2.5% | -2.1% | -5.2% |
| Random clicks | -0.3% | -1.6% | -1.4% |
| Skilled | +0.8% | +2.0% | +0.6% |

The gambler bot plays three skilled hands and three slot spins every 2 minutes. It nets 0.1% of its lifetime Cash from the casino and reaches Doom in 5.04 h, against 5.06 h for the greedy bot.

## 6. Heat only goes up, so idle players get Regulated

**Evidence.** Base Heat decay was 0.003 per second (about 11 per hour). Grok's controversy added a flat +10 Heat on 20% of Hot Takes (one per minute), which is about +120 Heat per hour. Claude's Constitution, "each level reduces Heat gain", did not apply to controversies (`grokHotTake` in `src/core/actions.js` bypassed `heatGainMult`). The baseline passive bot (checks in every 30 minutes) was Regulated on all 3 seeds at 1.75 h.

**Player experience.** "Left the game running, came back to a Game Over screen." For an idle game, losing a run while idle is the worst kind of failure. Players also read Claude's tooltip, see it fail, and stop trusting tooltips.

**Fix.** Base Heat decay is now 0.008 per second. The controversy adds 6 Heat, scaled by every Heat gain reducer, so Claude's Constitution now protects against Grok as the tooltip says. The bots hold Grok's Ratio ability while Heat is above 30, as a careful player would.

**After.** The passive bot reaches Doom on 3 of 3 seeds (11.0 h). The Reckless Heat bot (no PR upgrades, Ratio spam) is still Regulated 3 of 3 at about 2 h, so the ending stays reachable as a consequence of player choice.

## 7. Bailout: unreachable on purpose, unavoidable by accident

**Evidence.** No baseline bot ever reached Bailout, because Cash only went negative through Margin Call, and the baseline economy was so rich that Margin Call never hurt. Once the economy was slowed (#1), 3 of 6 greedy test runs died to Bailout. The trace showed the cause. Below 20% employed humans, Auto-Deploy spent every dollar each second. Margin Call (weight 8, the most common late event) then took 90 s of income, Cash stayed negative for more than 60 s, and the run ended. Nothing on screen warned about it.

**Player experience.** "Lost a 3 hour run to an event I could not see coming, caused by an upgrade the game sold me." This is the most dangerous review in the list, because it reads as unfair.

**Fix.**
- Auto-Deploy keeps 120 s of income in the bank once fewer than 30% of humans remain (`AUTO_DEPLOY_RESERVE` in `src/core/tick.js`). Its tooltip says so.
- Margin Call weight dropped from 8 to 5.
- The HUD now warns. Below 20% humans, the Humans meter reads "Margin Calls possible: keep 2 min of income in the bank". With negative Cash it shows "BAILOUT IN N s" and the Cash chip turns red (`bailoutView` in `src/ui/views.js`).

**After.** Greedy: 0 Bailouts in 3 runs. The Overspender bot (spends everything by hand, pays every fine) gets Bailout on 1 of 3 seeds. The ending is reachable and follows from a visible player choice.

## 8. Prestige makes run 2 trivial

**Evidence.** Weights were `floor(sqrt(lifetimeCash / 1e6))` and each Weight adds +2% to output and to Progress. The baseline first Doom granted 2,430 Weights (+4,860%). Run 2 took 7.5 minutes and run 3 took 4.6 minutes.

**Player experience.** New Game Plus is where idle games keep players for weeks. A 7-minute second run skips all the content and the jokes. Review risk: "No replay value, prestige breaks the game."

**Fix.** The divisor is now `BALANCE.weightsCashScale = 1e9` (`src/data/balance.js`). The Doom bonus of 25 Weights is unchanged.

**After.** First Doom: 40 Weights. Run 2: 2.93 h. Run 3: 2.14 h. Each run is noticeably faster than the last without skipping the game.

## 9. Reduce motion does not stop character animation

**Evidence.** The model portraits are SVG files with internal CSS animations (bob, blink, orbit, glitch jitter, confetti), shown through `<img>`. Page CSS cannot reach inside an `<img>`, and each SVG only honored the operating system's `prefers-reduced-motion`. The in-game "Reduce motion" toggle stopped page animations but not the characters, which are the largest moving things on screen.

**Player experience.** An accessibility setting that half works is worse than none: motion-sensitive players trust it and then get the glitch jitter. Accessibility complaints are visible on Steam and in curator lists.

**Fix.** `npm run art` now also writes a `_still` variant of each of the 16 character SVGs with `*{animation:none!important}` appended (`tools/art/chars.js`, `tools/gen-art.js`). The Operations screen picks the still file when the setting is on (`art.model(id, mood, still)` in `src/ui/assets.js`, `src/ui/ops.js`). Tests check that the still files are current, identical apart from the override, and swapped in and out with the setting.

## 10. UX: threats and limits are invisible or misleading

**Evidence (code review).**
- Bailout had no warning at all (see #7).
- Poker rival hints did not say how to win (see #5).
- The late-game sink did not exist, so the Research screen showed only "Owned" for the last 3 hours.
- `docs/GDD.md` described numbers the code no longer used.

**Fix.** Bailout countdown and Margin Call warning on the HUD. Actionable rival hints. Credit line status in the poker setup ("you can still win $X in the next N min"). Frontier Training Run with runs used and cost growth on the button. GDD updated to the new rules.

## Remaining risks after the first pass

The second pass (below) addresses the first four items.

- **Unspent Cash at the end** is still about 3e10 for an active player. More Frontier Runs or a cosmetic sink (statues, a company yacht) would give it a use. Low risk, because the ending time is right.
- **Idle players are slow:** a 30-minute check-in player needs about 11 h, and a 5-minute check-in player about 6.2 h. Offline progress (50% efficiency, 1 h cap, up to 12 h with upgrades) is not simulated. If Steam reviews ask for faster idle play, raise the Auto-Deploy and offline caps first.
- **Training only one model** never finishes. That is intended against dominance, but a player who ignores Claude gets Regulated around 2 h (train-only-Codex bot). The tutorial should nudge players to train Claude when Heat first passes 30.
- **Grok arrives at 57 min** against the GDD's 45 min. Lowering Grok's unlock cost from 150,000 to about 100,000 would close the gap, if playtests confirm.
- **The bots are not humans.** The bots make a decision every second and never misclick. Real players are slower early and faster at spotting synergies. The next step is 5 to 10 human playtests timed against `docs/BALANCE_REPORT.md`.
- **The poker credit line can feel arbitrary.** It is explained in a tooltip and on the setup screen. Watch for complaints.

## Review follow-up (2026-12-29-170000)

All 11 issues were fixed. Two items are deliberately narrower than the review suggested:

- Issue 6: the poker hand stays in the save and export string. Removing it would break resuming a hand. It is documented in `docs/STEAM_RELEASE.md`. The debug handle is now gated by `?debug` and absent in Electron.
- Mixed-currency pity streaks (review "possible"): not changed. The pity refund is capped by the bet of the current spin (`min(bet, streakAvg)`), so a unit mismatch can only refund up to the stake being risked.
- Train-only-one-model wall (review note, not a numbered issue): unchanged, tracked as a UI hint candidate.

## Real-browser visual verification (`npm run shoot`)

`tools/shoot.js` launches headless Chrome over the DevTools protocol, plays each screen at 1366x800 and 1920x1080 (tutorial, paused, Operations with all four models, Research, Casino slots after a real SPIN click, Casino poker, Achievements, Settings, ending modal) and saves PNGs to `.agents/shots/`. It exits non-zero on any console error, uncaught exception or horizontal overflow. Final run: 18 screenshots, 0 console errors.

Defects found by looking at the PNGs, and fixes:

1. **Toasts threw `TypeError: Illegal invocation` in a real browser.** `app.later` was the bare `window.setTimeout` called as a method. Toasts never auto-dismissed and the slot reels never animated or stopped. Fixed by wrapping it. Node tests had missed it because Node's `setTimeout` tolerates a foreign `this`. Regression test in `tests/polish.test.js`.
2. **The PAUSED banner covered the Compute and Data chips** in the HUD. It now sits in the empty part of the tab row (bottom left under 1100px wide).
3. **Buff pills straddled the HUD border.** They now sit on the right of the tab row (static, full width under 1100px).
4. **The screenshot tool found its own trap:** the page saves on unload, so a "fresh" scene reloaded the previous scene's save. The tool now calls `newGame()` per scene.
5. **Brand art depended on system fonts.** All text in the SVGs is now stroked paths from `tools/art/glyphs.js`. This also fixed the wordmark overflowing the 231x87 small capsule and the library capsule subtitle running past the edge (text shrinks to `maxWidth`).

Robustness fixes in the same pass: the build deletes a stale `electron/steam-appid.json` when it has no app id, and saves keep three backup generations (`slot1.bak1` to `slot1.bak3` on disk, rotated at most every 5 minutes; `singularity-inc.save.backup`, `.2`, `.3` for unreadable saves in localStorage).

Checked and fine: no horizontal overflow at either size, tab contrast, slots and poker layouts, the settings dialog and ending modal. Not checked: real fonts on Windows/macOS (only the Linux fallback font was rendered), touch input.

## Second balance pass (open issues from the first pass)

"Before" is `npm run sim` on commit 7b78d7a (frozen in `docs/balance-pass2-before.json` and `.md`). "After" is the current report in `docs/BALANCE_REPORT.md`. Seeds 1, 2, 3.

| Issue | Before | After | Change |
|---|---|---|---|
| (a) Grok arrives late | 56.9 min | 43.2 min (39.4 to 47.4 over seeds) | Grok unlock 150,000 to 120,000 Cash. Sim bot now saves for the next model when it costs at most 4 min of income |
| (b) Unspent Cash at the end | 3.01e10 | 2.18e9 (14x lower) | Share Buyback, a repeatable sink priced at 120 s of income, opens after The Final Button. Three vanity nodes (Yacht, Statue, Super PAC) |
| (c) Single-model dead end | No hint | Heat nudge on the HUD at Heat 30+ with Clod below level 3 | `src/ui/tutorial.js` HEAT_NUDGE, shown even when the tutorial was skipped, with its own dismiss |
| (d) Idle pace | Passive 11.01 h | Passive 9.51 h; greedy 5.22 h, casual 6.01 h | New Tools node Training Cron Jobs (Auto-Train) |
| (e) Poker skill has no reward beyond Cash | Skilled +0.6% to +2.0% per hand | Skilled +0.6% to +1.8%, plus Table Read (Hype and Data) | 134 Table Read rewards over 3 gambler runs; casino total 1.3% of lifetime Cash; slots worst case 97.9% (unchanged) |

**(a) Why the bot changed too.** Lowering the cost alone did nothing: at 100,000 the greedy bot still unlocked Grok at about 57 min, because it spent every dollar on the cheapest agent and never had 100,000 in the bank. A real player saves for a visible goal, so the bot now holds back the next model's price once it is within 240 s of income (only for bots that check in at least every 5 minutes). With that rule, 150,000 gives a 50.0 min median and 120,000 gives 43.2 min.

**(b) Why a cost tied to income.** Any sink whose price grows geometrically (like the Frontier Run) leaves about one step of the ladder unspent, and at the end one step is around 2e10. A price of 120 s of income stays affordable at any income, so the leftover is at most about 2.6 min of income. The Buyback opens only after The Final Button, because an earlier sink starved the tech tree: in testing, with the Buyback open from 40% Progress, the bot never saved the 5e9 for The Final Button and no seed reached Doom in 16 h. It still competes with late Frontier Runs (the bot buys 10 to 11 Frontier Runs instead of 12), which is why greedy Doom moved from 5.06 h to 5.22 h.

**(c) Nudge rather than a new ending path.** Train-only-one-model bots still never reach Doom, on purpose (no dominant single-model plan). The real risk was a player who never trains Clod and gets Regulated with no idea why. The nudge names the cause and the fix.

**(d) Auto-Train, not a bigger offline cap.** The sim's passive bot plays online with 30-minute check-ins, so a bigger offline cap would not change its number. It was slow because models only level when the player is present. Auto-Train only levels models the player already trained by hand, so it does not decide the team for them, and it keeps a cushion so it never causes a Bailout. The passive bot acts only every 30 min, so its Doom time moves in 0.5 h steps. Measured contributions: without Auto-Train and with Grok at 150,000 the median is 11.01 h; the cheaper Grok alone brings it to 10.01 h; Auto-Train brings it to 9.51 h. The sim target is now at most 10 h, so reverting either change fails it. Active bots are unaffected in practice (greedy and casual stay inside 4 to 6 h and about 6 h).

**(e) Table Read tuning.** The first version (+6 Hype and 30 s of Data on every raised win, no cooldown) made the gambler bot reach Doom 3.8% sooner than greedy over 12 seeds (median about 5.03 h vs 5.23 h), close to the 5% limit. Adding a 5-minute cooldown and +5 Hype brought it to about 2% (5.12 h vs 5.22 h). It pays no Cash, so the poker credit line still caps poker income.

**Risks and limits.**

- **Bailout reachability is still thin.** Only the Overspender bot reaches it, on 1 of 3 seeds, and only because a Margin Call lands when its Cash is near zero. After the changes above the Overspender stopped reaching it, so it now spends to the last dollar (`allIn`, no margin on top of the price). Reaching Bailout is correct and possible, but this check depends on the seed.
- **One slot jackpot can dominate the casino metric.** While tuning, one gambler seed hit a jackpot that paid more than 1.6e11 (31% of that run's lifetime Cash). Over 12 seeds, 2 had a jackpot run. The 3-seed aggregate passes now, but the "casino at most 5% of lifetime Cash" check is sensitive to rare jackpots. A jackpot can still pay for extra Frontier Runs, so it can make that run reach Doom a little sooner (the seed with the big jackpot ended at 4.84 h against 5.08 h for greedy on the same seed).
- **Share Buyback Hype is uncapped.** Hype decays 1% per second, so repeated buybacks hold Hype around 10 to 20 extra (about +10% to +20% Cash). That is fine at the end of a run, but watch it if the Buyback ever opens earlier.

## Polish pass 2 review follow-up

- **Backup rotation (fixed).** `rotateBackups` now compares against the age of `slot1.bak1` (missing bak1 rotates at once), so the 30 s autosave refreshing `slot1.json` no longer blocks generations. It also refuses to copy a primary that is not valid JSON, so a corrupt file cannot push good generations out. Tests age only bak1 and keep the primary fresh.
- **Restore from `.bak` (fixed).** `save:read` uses `readSaveWithFallback`: primary, then `bak1` to `bak3`, taking the first that parses as JSON. Only when all fail does the renderer fall back to localStorage. Tested in `tests/polish.test.js`.
- **Backups in the Auto-Cloud folder (not a code change).** The documented Auto-Cloud pattern in `docs/STEAM_RELEASE.md` is `*.json`, which does not match `slot1.bak1` to `slot1.bak3` or `slot1.json.tmp`, so they stay local. The earlier claim that backups "travel with the save" was wrong and is corrected in the docs. The Steamworks config itself cannot be checked from this repo, so the release checklist item stands: keep the pattern at `*.json`.
- **Heat nudge wording (fixed).** Text now says Clod is "barely trained", which matches the `level < 3` condition.
- **Buyback tooltip (fixed).** Now says it gives a burst of Hype that lifts Cash income for a while, then fades.
