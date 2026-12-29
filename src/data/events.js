// Random events. Effect ops (see src/core/events.js):
//  cash {v}, cashPct {v}, cashPerAutomation {v} (v * automation% * cash/s * 60), compute {v},
//  cashSeconds {v} (v seconds of Cash income), computePct {v}, heat {v, claudeScale}, unrest {v}, hype {v}, buff {kind, mult, duration}
// 'negative: true' events are rarer when Claude is trained (Constitution).
export const EVENT_INTERVAL = { min: 60, max: 180 };

export const EVENTS = [
  { id: 'viral_demo', name: 'Viral Demo', weight: 10, text: 'A demo goes viral. Nobody asks how it works.', effects: [{ t: 'buff', kind: 'cashMult', mult: 2, duration: 60 }, { t: 'hype', v: 15 }] },
  { id: 'quarterly_earnings', name: 'Quarterly Earnings', weight: 8, minAutomation: 0.1, text: 'Analysts reward you for headcount reductions.', effects: [{ t: 'cashPerAutomation', v: 1 }, { t: 'hype', v: 10 }] },
  { id: 'whistleblower', name: 'Whistleblower', weight: 6, negative: true, minAutomation: 0.2, text: 'A former employee talks to the press.', effects: [{ t: 'heat', v: 15, claudeScale: 0.5 }, { t: 'unrest', v: 3 }] },
  { id: 'strike_vote', name: 'Strike Vote', weight: 6, negative: true, minAutomation: 0.15, text: 'Workers vote to strike, in a building you no longer staff.', effects: [{ t: 'unrest', v: 10 }],
    choices: [
      { id: 'negotiate', label: 'Negotiate (pay 5% of Cash)', effects: [{ t: 'cashPct', v: -0.05 }, { t: 'unrest', v: -6 }] },
      { id: 'ignore', label: 'Ignore it', effects: [{ t: 'unrest', v: 6 }] },
    ] },
  { id: 'congress_hearing', name: 'Congress Hearing', weight: 5, negative: true, minAutomation: 0.25, text: 'A senator asks whether the model has feelings. Then asks for a donation.',
    effects: [],
    choices: [
      { id: 'pay_fine', label: 'Settle (pay 10% of Cash)', effects: [{ t: 'cashPct', v: -0.1 }, { t: 'heat', v: -8 }] },
      { id: 'lobby', label: 'Lobby (pay 4% of Cash, Heat +5)', effects: [{ t: 'cashPct', v: -0.04 }, { t: 'heat', v: 5 }] },
    ] },
  { id: 'grok_3am', name: 'Grok Posts at 3 AM', weight: 5, requiresModel: 'grok', text: 'Grok posts a take. Engagement soars. Legal does not sleep.', effects: [{ t: 'heat', v: 10 }, { t: 'buff', kind: 'cashMult', mult: 3, duration: 30 }] },
  { id: 'datacenter_fire', name: 'Data Center Fire', weight: 3, negative: true, minCompute: 2000, text: 'A cooling pump takes an unscheduled retirement.',
    effects: [{ t: 'computePct', v: -0.15 }],
    choices: [
      { id: 'insured', label: 'File a claim (+2% Cash, Hype -5)', effects: [{ t: 'cashPct', v: 0.02 }, { t: 'hype', v: -5 }] },
      { id: 'rebuild', label: 'Rebuild immediately (pay 3% of Cash)', effects: [{ t: 'cashPct', v: -0.03 }, { t: 'computePct', v: 0.15 }] },
    ] },
  { id: 'class_action', name: 'Class Action Lawsuit', weight: 5, negative: true, minAutomation: 0.3, text: 'Several million people allege their jobs were taken without a coupon.',
    effects: [],
    choices: [
      { id: 'settle', label: 'Settle (pay 8% of Cash)', effects: [{ t: 'cashPct', v: -0.08 }] },
      { id: 'fight', label: 'Fight it (Heat +8, Unrest +4)', effects: [{ t: 'heat', v: 8 }, { t: 'unrest', v: 4 }] },
    ] },
  { id: 'model_leak', name: 'Weights Leak', weight: 4, negative: true, minProgress: 5, text: 'Someone posts your weights on a forum. Compute rivals approve.',
    effects: [{ t: 'heat', v: 6, claudeScale: 0.5 }, { t: 'hype', v: 10 }] },
  { id: 'vc_dinner', name: 'VC Dinner', weight: 6, text: 'An investor wires money after hearing the word "agentic".', effects: [{ t: 'cashPerAutomation', v: 0.5 }, { t: 'cash', v: 2000 }] },
  { id: 'open_source_drama', name: 'Open Source Drama', weight: 4, text: 'The community forks your tooling. You hire their best maintainer.', effects: [{ t: 'compute', v: 500 }, { t: 'hype', v: 5 }] },
  { id: 'rolling_blackout', name: 'Rolling Blackout', weight: 3, negative: true, minCompute: 20000, text: 'The grid asks you to stop using the grid.', effects: [{ t: 'buff', kind: 'computeMult', mult: 0.5, duration: 45 }, { t: 'unrest', v: 2 }] },
  { id: 'margin_call', name: 'Margin Call', weight: 5, negative: true, maxHumans: 0.2, text: 'Lenders notice you have no customers left, only agents. They want the last 90 seconds of income back, with interest.', effects: [{ t: 'cashSeconds', v: -90 }] },
  { id: 'rebrand', name: 'Rebrand', weight: 4, minAutomation: 0.4, text: 'Layoffs are now called "talent liberation".', effects: [{ t: 'unrest', v: -8 }, { t: 'cash', v: -1000 }] },
];
