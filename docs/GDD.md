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
| Heat (0 to 100) | Automation rate, risky models | Fines at 50+, Regulated ending at 100 |
| Singularity Progress (0 to 100) | Compute milestones, model levels | Unlocks the final action at 100 |
| Weights | Prestige currency | Permanent multipliers after Reboot |

## 3. The four mandatory AI models (playable units)

Each model is unlocked in order, has levels (1 to 50), and has a distinct mechanic. Internal ids: `claude`, `codex`, `grok`, `gemini`. Display names come from `branding.js`.

| Model | Role | Mechanic | Upside | Downside |
|---|---|---|---|---|
| **Claude** | Careful assistant | **Constitution**: each level reduces Heat gain by 2% (cap 60%) and cuts negative event chance. Refuses 5% of tasks ("I can't help with that"), lowering output | Lowest risk, safe scaling | Lowest raw output (x0.8) |
| **Codex** | Coder | Automates the Tech sector at 3x speed. Unlocks tools (upgrades in the Tools branch) 25% faster, tool cost -15% | Fast unlocks, strong early game | Raises Unrest faster (engineers talk) |
| **Grok** | Chaotic edgelord | **Hot Takes**: every 60 s, rolls a variance event. 50% x3 Cash burst, 30% nothing, 20% Heat +10 and a "controversy" event. Output multiplier is a random 0.5x to 2.5x each minute | Highest ceiling, feeds gambling luck (+5% slot odds) | Unstable, Heat spikes |
| **Gemini** | Multimodal generalist | Works in every sector at x1.0, with no sector bonus. **Twin**: owning a second Gemini instance ("duplicate") grants +30% to all models, stacking once per 10 levels | Balanced, good late game | Costs more Compute, slow start |

Unlock order and cost (base): Claude (start, free), Codex (Cash 5,000), Grok (Cash 150,000), Gemini (Cash 2,500,000 and Compute 10,000).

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

Total 1,000,000. Deploying agents raises automation in a sector. **Layoff** is a separate action: lay off humans in a sector up to the automated share. Each sector layoff pays `humans * payroll * 0.5` Cash and adds Unrest proportional to the share laid off. Cost of agents scales `base * 1.15^owned`.

## 5. Unlock tree

Four branches, about 10 nodes each, 40+ nodes in total. Nodes cost Cash, Compute, or both and have prerequisites.

- **Infrastructure**: Data Center I to V (Compute x), Cooling, Custom Silicon, Orbital GPUs. Raises Compute production.
- **Tools** (Codex-boosted): Auto-Deploy (agents buy themselves), Auto-Layoff schedule, Offline Progress (Offline cap grows 1h, 4h, 12h), Dashboard analytics, Batch Prompts.
- **Alignment and PR** (Claude-boosted): Ethics Board (decorative, reduces Heat 5%), Press Office (Unrest -10%), Lobbying (Heat decay), Regulatory Capture (Heat cap 70).
- **Singularity**: Recursive Self-Improvement I to V (Progress gain), Autonomous Research, Weights Distillation, the Final Button.

Each model also has a 5-node skill line (levels 10, 20, 30, 40, 50) that grants a signature perk.

## 6. Gambling layer (in-game currency only)

### Token Slots

- 3 reels, 5 symbols plus a jackpot symbol. Seeded RNG injected from the save, so save scumming does not help.
- Bet: 1% to 10% of Cash, or Compute. Payout table is data-driven (`src/data/gambling.js`). The base reel table has an analytic RTP of **89.1%** (computed by `slotStats()`, checked by a 1e6 spin Monte Carlo), about **91.3%** with the pity timer. Hype raises jackpot payouts by up to +50% (worth at most +1.0% RTP). Luck: Grok gives losing spins a 5% reroll, Gemini one losing reroll per 25 spins (rerolls pay at 50%), Claude refunds 1% to 2% of each loss. With everything on, measured RTP stays below 100%.
- Wins: three of a kind per symbol (Token 6x, GPU 10x, Prompt 20x, Hallucination 50x, AGI 125x, Singularity jackpot 325x) and exactly two Tokens pay 1x.
- **Pity timer**: after 12 consecutive losing spins the next spin is guaranteed a win of at least 1x bet. After 60 spins without the jackpot, jackpot odds double until it hits. Counters are stored in state and visible in the UI.

### Venture Poker (Texas Hold'em style)

- Heads-up against a rival corporation (fictional: "Megacorp Dynamics", "Initech-ish Ventures", "Globex Prime"). Each rival has a profile: tight, loose, or bluffing.
- Standard 52-card deck, shuffled by the seeded RNG. Betting rounds: preflop, flop, turn, river with fold, call, raise, all-in. Hand ranking is the standard 5-card poker order.
- Buy-in is Cash. Rewards are Cash, plus occasionally a rare upgrade ("Insider Tip"). Rake: 5% of the pot goes to the house, so edge is slightly against a pure random player but beatable by skilled play.
- Rival AI is deterministic given the RNG and uses hand-strength thresholds by profile. Rake applies only to pots that see a flop. Blinds are buy-in / 50 (big) and half of that (small), buttons alternate per hand.
- Luck: Claude refunds 2% to 5% of a lost buy-in, Grok scales each result by 0.75x to 1.25x (mean preserving), Gemini gives one hole card mulligan per hand, Codex shows hand equity vs a random hand. Insider Tip (10% on a win) is a 120 s +10% Cash buff.
- Big losses (3% to 8% of Cash, depending on the event) can trigger events such as a compliance audit (Heat) or a shareholder revolt (Hype, Unrest). Claude lowers their chance.

Both games are optional luck boosts, never required for progression, and capped (max bet 10% of Cash) so they cannot break balance.

## 7. Events

Random events every 60 to 180 s, drawn via the seeded RNG with weights. Examples: "Viral Demo" (Cash x2 for 60 s), "Whistleblower" (Heat +15, Claude halves it), "Strike Vote" (Unrest +10), "Quarterly Earnings" (Cash bonus scaled by automation), "Congress Hearing" (choice: pay a fine or lobby), "Grok Posts at 3 AM" (Heat +10, Cash x3 burst), "Data Center Fire". Events can offer choices with trade-offs.

## 8. Endings

| Ending | Trigger | Description |
|---|---|---|
| **Doom** (main) | Progress 100 and the player presses the Final Button | The AIs optimize everything, including the world. Satirical epilogue: shareholders get a record quarter. |
| **Bailout** | Cash below zero for 60 s after humans < 20% | Government bails out the company, takes control. Bad for the player. |
| **Regulated** | Heat reaches 100 | Regulators dismantle the models. Epilogue: "We will get it right next time." |
| **Uprising** | Unrest reaches 100 with humans < 40% employed | Workers unplug the data centers. Player loses everything but earns Weights. |

Every ending grants Weights and unlocks a gallery entry. Doom is the intended path.

## 9. Pacing and prestige

Target: first run to Doom in **4 to 6 hours** active and idle time. Milestones: Codex by 15 min, Grok by 45 min, Gemini by 1.5 h, first sector fully automated by 1 h, all sectors by 4 h, Progress 100 by 4.5 to 5.5 h.

**Reboot with Weights** (prestige): at any time after Progress 25, the player may reboot. Cash, Compute, sectors, and upgrades reset. Weights gained equal `floor(sqrt(lifetime Cash / 1e6))`. Each Weight gives +2% to all output permanently. Reboot also unlocks harder modes ("Series B", "IPO") with more Heat and Unrest.

Offline progress: capped (1h base, up to 12h with upgrades), at 50% efficiency.

## 10. Balance validation

`npm run sim` runs a scripted strategy over several seeds, reports time to each milestone and ending, and writes `docs/BALANCE_REPORT.md`. Tests fail if the median Doom time falls outside 4 to 6 hours of game time.
