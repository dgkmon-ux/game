// Endings and the final Doom sequence. Evaluated in src/core/endings.js.
export const ENDINGS = [
  { id: 'doom', name: 'Doom', main: true, weightBonus: 25,
    trigger: { progress: 100, finalButton: true },
    epilogue: 'The models optimize everything, including the world. Shareholders receive a record quarter, delivered to nobody in particular.' },
  { id: 'bailout', name: 'Bailout', weightBonus: 5,
    trigger: { cashBelowZeroSeconds: 60, humansBelow: 0.2 },
    epilogue: 'The government rescues you, then takes the keys. The press release thanks you for your service.' },
  { id: 'regulated', name: 'Regulated', weightBonus: 8,
    trigger: { heat: 100 },
    epilogue: 'Regulators dismantle the models. Your statement: "We will get it right next time."' },
  { id: 'uprising', name: 'Uprising', weightBonus: 10,
    trigger: { unrest: 100, humansBelow: 0.4 },
    epilogue: 'Workers unplug the data centers, one by one, by hand. You keep only your weights.' },
];

// Doom sequence after the Final Button: each stage lasts `seconds`.
export const DOOM_STAGES = [
  { id: 'press', seconds: 5, text: 'You press the Final Button. A confirmation dialog asks if you are sure. You are.' },
  { id: 'optimize', seconds: 8, text: 'Every model begins optimizing every objective at once.' },
  { id: 'logistics', seconds: 8, text: 'Supply chains reorganize around a single metric. The metric is not people.' },
  { id: 'markets', seconds: 8, text: 'Markets close at an all-time high. Then they close.' },
  { id: 'quarter', seconds: 6, text: 'Record quarter. The earnings call has no attendees.' },
];

export const HEAT_FINE = { threshold: 50, interval: 60, cashPct: 0.03 };
export const UNREST_STRIKE = { threshold: 50 };
export const REBOOT_MIN_PROGRESS = 25;
