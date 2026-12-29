// Achievement table. `api` is the Steam API name (see docs/STEAM_RELEASE.md). `test` is declarative so it
// stays data: evaluated by src/core/achievements.js. `icon` is a glyph key used by tools/gen-art.js.
export const ACHIEVEMENTS = [
  { id: 'first_prompt', api: 'ACH_FIRST_PROMPT', name: 'Hello, World', desc: 'Earn your first Compute.', icon: 'chip', test: { type: 'time', min: 2 } },
  { id: 'first_layoff', api: 'ACH_FIRST_LAYOFF', name: 'Restructuring', desc: 'Lay off your first employees.', icon: 'stamp', test: { type: 'anyLaidOff' } },
  { id: 'all_models', api: 'ACH_ALL_MODELS', name: 'Full Model Zoo', desc: 'Unlock all four models.', icon: 'zoo', test: { type: 'allModels' } },
  { id: 'sector_tech', api: 'ACH_SECTOR_TECH', name: 'Ship It', desc: 'Fully automate Tech and Software.', icon: 'code', test: { type: 'sectorFull', sector: 'tech' } },
  { id: 'sector_all', api: 'ACH_SECTOR_ALL', name: 'Nobody Left', desc: 'Fully automate every sector.', icon: 'office', test: { type: 'sectorFull', sector: '*' } },
  { id: 'poker_win', api: 'ACH_POKER_WIN', name: 'Bluff Detected', desc: 'Win a Venture Poker hand with a pair or worse, or because the rival folded.', icon: 'cards', test: { type: 'pokerLowWin' } },
  { id: 'slots_jackpot', api: 'ACH_SLOTS_JACKPOT', name: 'Jackpot Tokens', desc: 'Hit the Token Slots jackpot.', icon: 'jackpot', test: { type: 'jackpot' } },
  { id: 'pity', api: 'ACH_PITY', name: 'The House Felt Bad', desc: 'Trigger the Token Slots pity timer (it refunds your stake).', icon: 'clover', test: { type: 'pity' } },
  { id: 'unrest_max', api: 'ACH_UNREST_MAX', name: 'Pitchforks', desc: 'Reach maximum Unrest and survive.', icon: 'fist', test: { type: 'unrestMax' } },
  { id: 'reboot', api: 'ACH_REBOOT', name: 'Reboot with Weights', desc: 'Reboot for the first time.', icon: 'reboot', test: { type: 'runs', min: 1 } },
  { id: 'end_doom', api: 'ACH_ENDING_DOOM', name: 'World End', desc: 'Reach the Doom ending.', icon: 'globe', test: { type: 'ending', id: 'doom' } },
  { id: 'end_bailout', api: 'ACH_ENDING_BAILOUT', name: 'Too Big to Fail', desc: 'Reach the Bailout ending.', icon: 'bank', test: { type: 'ending', id: 'bailout' } },
  { id: 'end_regulated', api: 'ACH_ENDING_REGULATED', name: 'Compliance Complete', desc: 'Reach the Regulated ending.', icon: 'gavel', test: { type: 'ending', id: 'regulated' } },
  { id: 'end_uprising', api: 'ACH_ENDING_UPRISING', name: 'Return to Sender', desc: 'Reach the Uprising ending.', icon: 'pitchfork', test: { type: 'ending', id: 'uprising' } },
  { id: 'all_endings', api: 'ACH_ALL_ENDINGS', name: 'Completionist', desc: 'Reach every ending.', icon: 'trophy', test: { type: 'allEndings' } },
];
