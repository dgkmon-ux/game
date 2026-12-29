// Gambling content tables. Rules and numbers live here so balance changes need no logic edits.
// RTP of the reel table is computed analytically in src/core/slots.js (slotStats), never hand-typed.

export const GAMBLE_LIMITS = {
  minBetPct: 0.01,       // bet floor as a share of the staked resource
  maxBetPct: 0.10,       // bet cap as a share of the staked resource
  currencies: ['cash', 'compute'],
};

export const SLOTS = {
  // Symbols are weighted per reel. Jackpot symbol is 'singularity'.
  symbols: [
    { id: 'token',       name: 'Token',          glyph: 'TKN', weight: 34, triple: 6 },
    { id: 'gpu',         name: 'GPU',            glyph: 'GPU', weight: 24, triple: 10 },
    { id: 'prompt',      name: 'Prompt',         glyph: 'PRM', weight: 18, triple: 20 },
    { id: 'hallucination', name: 'Hallucination', glyph: 'HAL', weight: 12, triple: 50 },
    { id: 'agi',         name: 'AGI (Soon)',     glyph: 'AGI', weight: 8, triple: 125 },
    { id: 'singularity', name: 'Singularity',    glyph: 'SNG', weight: 4, triple: 325, jackpot: true },
  ],
  // Exactly two Tokens anywhere on the line pay this multiple of the bet.
  pairToken: 1,
  pity: {
    loseStreak: 12,          // consecutive losing spins before a guaranteed win
    guaranteedMult: 1,       // minimum payout of the guaranteed win
    jackpotSpins: 60,        // spins without a jackpot before jackpot odds double
  },
  // Jackpot payout grows with Hype: mult * (1 + min(hypeBonusCap, hype / hypeBonusScale)).
  hypeBonusScale: 200,
  hypeBonusCap: 0.5,
  luck: {
    luckPayFactor: 0.5,      // rerolled results pay at this fraction, so luck stays bounded
    geminiRerollEvery: 25,   // spins needed to recharge Gemini's single reroll
    claudeRefundBase: 0.01,  // Claude refunds this share of each loss ...
    claudeRefundPerLevel: 0.0003,
    claudeRefundCap: 0.02,   // ... up to this cap
  },
};

export const POKER = {
  buyInBlinds: 50,           // big blind = buy-in / this
  rakePct: 0.05,             // taken from pots that see a flop
  maxRaisesPerStreet: 4,
  insiderTipChance: 0.1,
  insiderTip: { kind: 'cashMult', mult: 1.1, duration: 120 },
  grokVariance: 0.25,        // Grok scales the net result by 1 +/- this, mean preserving
  claudeRefundBase: 0.02,
  claudeRefundPerLevel: 0.0006,
  claudeRefundCap: 0.05,
  rivals: [
    { id: 'megacorp', name: 'Megacorp Dynamics', profile: 'tight' },
    { id: 'initech', name: 'Initech-ish Ventures', profile: 'loose' },
    { id: 'globex', name: 'Globex Prime', profile: 'bluffing' },
  ],
  profiles: {
    tight:    { raiseAt: 0.72, callAt: 0.42, bluff: 0.03 },
    loose:    { raiseAt: 0.62, callAt: 0.28, bluff: 0.08 },
    bluffing: { raiseAt: 0.66, callAt: 0.34, bluff: 0.25 },
  },
};

// Gambling losses can trigger these. First one whose roll passes fires. Effects use src/core/events.js effect types.
export const LOSS_EVENTS = [
  { id: 'gambling_audit', name: 'Compliance Notices the Slot Machine', minLossPct: 0.05, chance: 0.35,
    text: 'An auditor asks why "R&D" has a casino line item.', effects: [{ t: 'heat', v: 4, claudeScale: 0.5 }] },
  { id: 'shareholder_revolt', name: 'Shareholder Revolt', minLossPct: 0.08, chance: 0.3,
    text: 'Investors read the ledger. The ledger reads back.', effects: [{ t: 'hype', v: -8 }, { t: 'unrest', v: 2 }] },
  { id: 'leaked_chat', name: 'Leaked Group Chat', minLossPct: 0.03, chance: 0.2,
    text: 'Someone screenshots the "all in on 7s" message.', effects: [{ t: 'hype', v: -4 }] },
];
