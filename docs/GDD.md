# Game Design Document: Singularity Inc. (working title)

## 1. Premise

A satirical corporate management idle game. The player runs a fictional company, "Singularity Inc.", whose product is AI models. Every quarter the models replace more of the human workforce, shareholders cheer, and the world drifts toward a final Singularity event. All companies, people, and events are fictional. See `RISKS.md` for naming and disclaimers.

Tone: dry corporate satire. The player is the butt of the joke.

## 2. Core loop

1. Earn **Compute** (passive, from deployed models) and **Cash** (from product revenue and layoffs).
2. Spend Cash and Compute to **Deploy** AI agents into **job sectors**, replacing human workers.
3. **Layoffs** convert remaining human payroll into one-time Cash, but raise **Unrest**.
4. Automation and visible layoffs raise **Regulation Heat**. Too much Heat triggers fines, audits, and the Regulated ending.
5. Buy upgrades from the unlock tree, gamble for luck windfalls, and push **Singularity Progress** to 100%.
6. When Progress is full, choose the final action: end the world (Doom).

### Resources

| Resource | Source | Use |
|---|---|---|
| Compute | Deployed agents, per second | Deploy agents, train models, unlock tools |
| Cash | Revenue, layoffs, gambling | Buy upgrades, pay fines, fund gambling |
| Humans | Starts at 1,000,000 across sectors | Replaced by agents. Zero humans in all sectors is a milestone |
| Unrest (0 to 100) | Layoffs, bad events | At high values, strikes slow revenue. At 100 the Uprising ending can trigger |
| Heat (0 to 100) | Automation rate, risky models. Decays 0.008 per second (about 29 per hour) | Fines at 50+, Regulated ending at 100 |
| Singularity Progress (0 to 100) | Compute milestones, model levels | Unlocks the final action at 100 |
| Weights | Prestige currency | Permanent multipliers after Reboot |

## 3. The four mandatory AI models (playable units)

Each model is unlocked in order, has levels (1 to 50), and has a distinct mechanic. Internal ids: `claude`, `codex`, `grok`, `gemini`. Display names come from `branding.js`.

| Model | Role | Mechanic | Upside | Downside |
|---|---|---|---|---|
| **Claude** | Careful assistant | **Constitution**: each level reduces Heat gain by 2% (cap 60%) and cuts negative event chance. Refuses 5% of tasks ("I can't help with that"), lowering output. Specialist in Legal (1.6x) and Finance (1.4x) | Lowest risk, safe scaling, protects against Grok controversies | Lowest raw output (x0.8) |
| **Codex** | Coder | Automates the Tech sector at 3x speed (also Admin 1.2x, Logistics 1.4x). Unlocks tools (upgrades in the Tools branch) 25% faster, tool cost -15% | Fast unlocks, strong early game | Raises Unrest faster (engineers talk) |
| **Grok** | Chaotic edgelord | **Hot Takes**: every 60 s, rolls a variance event. 50% Cash burst (15 s of income at x3), 30% nothing, 20% Heat +6 (reduced by Heat gain reducers such as Constitution) and a "controversy" event. Output multiplier is a random 0.4x to 1.6x each minute. Specialist in Marketing (1.6x) and Executive (1.4x) | Highest ceiling, feeds gambling luck (+5% slot odds) | Unstable, Heat spikes |
| **Gemini** | Multimodal generalist | Works in every sector at x1.0, with no sector bonus. **Twin**: owning a second Gemini instance ("duplicate") grants +30% to all models, stacking once per 10 levels | Balanced, good late game | Costs more Compute, slow start |

**Team rule (FEAT-005):** every unlocked model works every sector at once and their efficiencies add up. Training cost grows 1.22x per level, so spreading levels across all four models beats stacking one. Measured output share for an active player: Claude 17%, Codex 24%, Grok 38%, Gemini 21% (`docs/BALANCE_REPORT.md`).

Unlock order and cost (base): Claude (start, free), Codex (Cash 5,000), Grok (Cash 120,000), Gemini (Cash 2,500,000 and Compute 10,000).

## 4. Job sectors

Eight sectors, each with a human headcount, a payroll, and an automation percentage (0 to 100):

1. Customer Support (200,000 humans)
2. Data Entry and Admin (180,000)
3. Tech and Software (120,000)
4. Marketing and Content (110,000)
5. Finance and Accounting (100,000)
6. Legal and Compliance (80,000)
7. Logistics and Operations (120,000)
8. Executive Management (90,000, last to go, high Cash and Heat)

Total 1,000,000. Deploying agents raises automation in a sector. **Layoff** is a separate action: lay off humans in a sector up to the automated share. Each sector layoff pays `humans * payroll * 0.5` Cash and adds Unrest proportional to the share laid off. Payroll is derived from the sector's agent cost (`2 * 3 * agentsToFull * agentCost.cash / humans`), so one agent's share of layoffs pays 3x that sector's base agent cost: the first agents of each sector are briefly self-funding, later ones are not. Cost of agents scales `base * 1.15^owned`.

## 5. Unlock tree

Four branches, about 10 nodes each, 40+ nodes in total. Nodes cost Cash, Compute, or both and have prerequisites.

- **Infrastructure**: Data Center I to V (Compute x), Cooling, Custom Silicon, Orbital GPUs. Raises Compute production.
- **Tools** (Codex-boosted): Auto-Deploy (agents buy themselves; once under 30% of humans remain it keeps 120 s of income in the bank so a single Margin Call does not cause a Bailout), Training Cron Jobs (Auto-Train: every 10 s, trains the cheapest model the player has already trained by hand at least once, keeping a 1.5x Cash cushion and the same Margin Call reserve as Auto-Deploy), Auto-Layoff schedule, Offline Progress (Offline cap grows 1h, 4h, 12h), Dashboard analytics, Batch Prompts.
- **Alignment and PR** (Claude-boosted): Ethics Board (decorative, reduces Heat 5%), Press Office (Unrest -10%), Lobbying (Heat decay), Regulatory Capture (Heat cap 70). Late vanity nodes for surplus Cash, none of which speed up the ending: Company Yacht (1.5e9, +15% Hype gain), Statue of the Founder (4e9, +10% Weights on reboot), Super PAC (1e10, faster Heat decay).
- **Singularity**: Recursive Self-Improvement I to V (Progress gain), Autonomous Research, Weights Distillation, the Final Button.
- **Frontier Training Run** (repeatable, top of the Singularity branch): from 10% Progress, spend Cash and Compute (2e7 and 4e5, x1.8 per run) for +1.5% Progress, up to 20 runs. It is the late-game sink for surplus Cash.
- **Share Buyback** (repeatable, top of the Alignment branch): opens once The Final Button is built. Costs 120 s of current Cash income (at least 1e8) for +10 Hype and -2 Heat. It never adds Progress, so it only soaks up Cash while the player waits for Progress 100.

Each model also has a 5-node skill line (levels 10, 20, 30, 40, 50) that grants a signature perk.

## 6. Gambling layer (in-game currency only)

### Token Slots

- 3 reels, 5 symbols plus a jackpot symbol. Seeded RNG injected from the save, so save scumming does not help.
- Bet: 1% to 10% of Cash, or Compute. Payout table is data-driven (`src/data/gambling.js`). The base reel table has an analytic RTP of **89.1%** (computed by `slotStats()`, checked by a 1e6 spin Monte Carlo), about **91.3%** with the pity timer. Hype raises jackpot payouts by up to +50% (worth at most +1.0% RTP). Luck: Grok gives losing spins a 5% reroll, Gemini one losing reroll per 25 spins (rerolls pay at 30%), Claude refunds 0.5% to 1% of each loss. With everything on, measured RTP stays below 100% under every betting policy (97% to 98%, `npm run sim`).
- Wins: three of a kind per symbol (Token 6x, GPU 10x, Prompt 20x, Hallucination 50x, AGI 125x, Singularity jackpot 325x) and exactly two Tokens pay 1x.
- **Pity timer**: after 12 consecutive losing spins the next spin is guaranteed a win of at least 1x the average bet of that losing streak (so raising the bet right before the pity spin gains nothing). After 60 spins without the jackpot, jackpot odds double until it hits. Counters are stored in state and visible in the UI.

### Venture Poker (Texas Hold'em style)

- Heads-up against a rival corporation (fictional: "Megacorp Dynamics", "Initech-ish Ventures", "Globex Prime"). Each rival has a profile: tight, loose, or bluffing.
- Standard 52-card deck, shuffled by the seeded RNG. Betting rounds: preflop, flop, turn, river with fold, call, raise, all-in. Hand ranking is the standard 5-card poker order.
- Buy-in is Cash. Rewards are Cash, plus occasionally a rare upgrade ("Insider Tip"). Rake: 5% of the pot goes to the house, so edge is slightly against a pure random player but beatable by skilled play.
- Rival AI is deterministic given the RNG and uses hand-strength thresholds by profile. Each profile has one readable leak, named in the UI: tight over-folds when raised, loose calls with almost anything, bluffing bluffs half the time. Measured: skilled play wins 0.6% to 2.0% of the buy-in per hand, random play loses 0.3% to 1.6%.
- **Credit line:** rivals stop dealing once poker winnings in a 10 minute window exceed 120 s of Cash income (at least 2,000). The setup screen shows what is left. Rake applies only to pots that see a flop. Blinds are buy-in / 50 (big) and half of that (small), buttons alternate per hand.
- Luck: Claude refunds 2% to 5% of a lost buy-in, Grok scales each result by 0.75x to 1.25x (mean preserving), Gemini gives one hole card mulligan per hand, Codex shows hand equity vs a random hand. Insider Tip (10% on a win) is a 120 s +10% Cash buff.
- **Table Read** (skill reward): winning a hand in which you raised at least once gives +5 Hype (scaled by Hype gain) and 30 s of Data production (at least 5 Data), at most once every 5 minutes. It pays no Cash, so the credit line still caps poker income.
- Big losses (3% to 8% of Cash, depending on the event) can trigger events such as a compliance audit (Heat) or a shareholder revolt (Hype, Unrest). Claude lowers their chance.

Both games are optional luck boosts, never required for progression, and capped (max bet 10% of Cash) so they cannot break balance.

## 7. Events

Random events every 60 to 180 s, drawn via the seeded RNG with weights. Examples: "Viral Demo" (Cash x2 for 60 s), "Whistleblower" (Heat +15, Claude halves it), "Strike Vote" (Unrest +10), "Quarterly Earnings" (Cash bonus scaled by automation), "Congress Hearing" (choice: pay a fine or lobby), "Grok Posts at 3 AM" (Heat +10, Cash x3 burst), "Data Center Fire", "Margin Call" (under 20% humans: lenders take 90 s of income back; the HUD warns and shows a Bailout countdown when Cash is negative). Events can offer choices with trade-offs.

## 8. Endings

| Ending | Trigger | Description |
|---|---|---|
| **Doom** (main) | Progress 100 and the player presses the Final Button | The AIs optimize everything, including the world. Satirical epilogue: shareholders get a record quarter. |
| **Bailout** | Cash below zero for 60 s after humans < 20% | Government bails out the company, takes control. Bad for the player. |
| **Regulated** | Heat reaches 100 | Regulators dismantle the models. Epilogue: "We will get it right next time." |
| **Uprising** | Unrest reaches 100 with humans < 40% employed | Workers unplug the data centers. Player loses everything but earns Weights. |

Every ending grants Weights and unlocks a gallery entry. Doom is the intended path.

## 9. Pacing and prestige

Target: first run to Doom in **4 to 6 hours** of active play (measured: 5.22 h median). Milestones: Codex by 15 min, Grok by 45 min, Gemini by 1.5 h, first sector fully automated by 1 h, all sectors by 4 h, Progress 100 by 4.5 to 5.5 h.

**Reboot with Weights** (prestige): at any time after Progress 25, the player may reboot. Cash, Compute, sectors, and upgrades reset. Weights gained equal `floor(sqrt(lifetime Cash / 1e9))` (`BALANCE.weightsCashScale`), plus the ending bonus. Measured: first Doom about 42 Weights, second run about 3.0 h, third about 2.0 h. Each Weight gives +2% to all output permanently. Reboot also unlocks harder modes ("Series B", "IPO") with more Heat and Unrest.

Offline progress: capped (1h base, up to 12h with upgrades), at 50% efficiency. A player who checks in every 30 minutes reaches Doom in about 9.5 h (was 11.0 h before Auto-Train).

Tutorial: after the opening steps, a separate Heat nudge appears whenever Heat is 30 or more and Clod is below level 3, even if the tutorial was skipped. It points to training Clod and its Constitution ability, and has its own "Got it" dismiss button.

## 10. Balance validation

`npm run sim` runs 11 bot strategies (greedy, train-only-one-model for each model, gambler, casual, passive, and one bot per non-Doom ending) over several seeds, audits slots and poker, plays three prestige runs, and writes `docs/BALANCE_REPORT.md` with before and after numbers. It exits 1 if a target is missed. Targets added in the second pass: greedy Grok unlock at 40 to 50 min, greedy median unspent Cash at most 3e9, passive bot median Doom at most 10 h. `tests/balance.test.js` fails if the median Doom time falls outside 4 to 6 hours of game time or a model exceeds 60% of output. Design reasoning: `docs/CRITIQUE.md`.
