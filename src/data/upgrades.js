// Unlock tree: 4 branches x 10+ nodes. Effects are aggregated in src/core/economy.js (getModifiers).
// Gating: requires (all must be owned), requiresModel (model unlocked), minProgress (Singularity %).
const n = (id, name, branch, cash, compute, requires, effects, extra = {}) => ({
  id, name, branch, cost: { cash, compute }, requires, effects, ...extra,
});

export const BRANCHES = ['infrastructure', 'tools', 'alignment', 'singularity'];

export const UPGRADES = [
  // Infrastructure
  n('dc1', 'Data Center I', 'infrastructure', 500, 0, [], [{ t: 'computeMult', v: 1.4 }]),
  n('dc2', 'Data Center II', 'infrastructure', 6000, 0, ['dc1'], [{ t: 'computeMult', v: 1.4 }]),
  n('cooling', 'Liquid Cooling', 'infrastructure', 25000, 0, ['dc2'], [{ t: 'computeMult', v: 1.2 }, { t: 'heatGainMult', v: 0.97 }]),
  n('dc3', 'Data Center III', 'infrastructure', 90000, 0, ['dc2'], [{ t: 'computeMult', v: 1.5 }]),
  n('custom_silicon', 'Custom Silicon', 'infrastructure', 400000, 5000, ['dc3'], [{ t: 'computeMult', v: 1.5 }]),
  n('dc4', 'Data Center IV', 'infrastructure', 1500000, 20000, ['dc3', 'cooling'], [{ t: 'computeMult', v: 1.5 }]),
  n('nuclear_plant', 'Private Nuclear Plant', 'infrastructure', 6000000, 60000, ['dc4'], [{ t: 'computeMult', v: 1.6 }, { t: 'heatBase', v: 0.0005 }]),
  n('dc5', 'Data Center V', 'infrastructure', 25000000, 200000, ['dc4', 'custom_silicon'], [{ t: 'computeMult', v: 1.6 }]),
  n('orbital_gpus', 'Orbital GPUs', 'infrastructure', 120000000, 1000000, ['dc5', 'nuclear_plant'], [{ t: 'computeMult', v: 2 }]),
  n('dyson_swarm', 'Dyson Swarm (Pilot)', 'infrastructure', 900000000, 8000000, ['orbital_gpus'], [{ t: 'computeMult', v: 2.5 }], { minProgress: 40 }),

  // Tools (Codex discounts these)
  n('agents', 'Agents', 'tools', 300, 20, [], [{ t: 'cashMult', v: 1.15 }]),
  n('browser_tool', 'Browser Tool', 'tools', 2500, 100, ['agents'], [{ t: 'cashMult', v: 1.2 }]),
  n('code_interpreter', 'Code Interpreter', 'tools', 8000, 400, ['agents'], [{ t: 'computeMult', v: 1.2 }]),
  n('memory', 'Memory', 'tools', 20000, 1000, ['browser_tool'], [{ t: 'dataMult', v: 1.5 }]),
  n('mcp_plugins', 'MCP Plugins', 'tools', 60000, 3000, ['code_interpreter', 'memory'], [{ t: 'cashMult', v: 1.25 }]),
  n('batch_prompts', 'Batch Prompts', 'tools', 150000, 6000, ['agents'], [{ t: 'deployCostMult', v: 0.85 }]),
  n('auto_deploy', 'Auto-Deploy', 'tools', 400000, 15000, ['batch_prompts'], [{ t: 'autoDeploy', v: 1 }]),
  n('auto_layoff', 'Auto-Layoff Schedule', 'tools', 1200000, 30000, ['auto_deploy', 'mcp_plugins'], [{ t: 'autoLayoff', v: 1 }]),
  n('dashboard', 'Dashboard Analytics', 'tools', 3000000, 50000, ['mcp_plugins'], [{ t: 'cashMult', v: 1.2 }, { t: 'hypeMult', v: 1.2 }]),
  n('auto_train', 'Training Cron Jobs', 'tools', 2000000, 50000, ['auto_deploy'], [{ t: 'autoTrain', v: 1 }]),
  n('offline1', 'Background Workers', 'tools', 800000, 20000, ['agents'], [{ t: 'offlineHours', v: 3 }]),
  n('offline2', 'Follow-the-Sun Clusters', 'tools', 20000000, 300000, ['offline1', 'dashboard'], [{ t: 'offlineHours', v: 8 }]),

  // Alignment and PR (Claude-boosted)
  n('ethics_board', 'Ethics Board (Decorative)', 'alignment', 4000, 0, [], [{ t: 'heatGainMult', v: 0.95 }]),
  n('press_office', 'Press Office', 'alignment', 12000, 0, ['ethics_board'], [{ t: 'unrestGainMult', v: 0.9 }]),
  n('lobbying', 'Lobbying', 'alignment', 80000, 0, ['press_office'], [{ t: 'heatDecay', v: 0.002 }]),
  n('pr_firm', 'Crisis PR Retainer', 'alignment', 250000, 0, ['press_office'], [{ t: 'unrestDecay', v: 0.01 }]),
  n('compliance_theater', 'Compliance Theater', 'alignment', 700000, 0, ['lobbying'], [{ t: 'heatGainMult', v: 0.9 }]),
  n('think_tank', 'Friendly Think Tank', 'alignment', 2000000, 0, ['pr_firm', 'lobbying'], [{ t: 'unrestGainMult', v: 0.85 }, { t: 'heatDecay', v: 0.001 }]),
  n('reg_capture', 'Regulatory Capture', 'alignment', 8000000, 0, ['compliance_theater', 'think_tank'], [{ t: 'heatCap', v: 70 }]),
  n('revolving_door', 'Revolving Door', 'alignment', 20000000, 0, ['reg_capture'], [{ t: 'heatDecay', v: 0.003 }]),
  n('safety_summit', 'Host an AI Safety Summit', 'alignment', 60000000, 0, ['revolving_door'], [{ t: 'heatGainMult', v: 0.85 }, { t: 'hypeMult', v: 1.2 }]),
  n('basic_income_pledge', 'Universal Basic Pledge', 'alignment', 150000000, 0, ['safety_summit'], [{ t: 'unrestDecay', v: 0.02 }]),
  // Late-game vanity spending: small perks that never speed up the ending, so surplus Cash has somewhere to go.
  n('company_yacht', 'Company Yacht', 'alignment', 1500000000, 0, ['basic_income_pledge'], [{ t: 'hypeMult', v: 1.15 }], { minProgress: 40 }),
  n('founder_statue', 'Statue of the Founder', 'alignment', 4000000000, 0, ['company_yacht'], [{ t: 'weightsMult', v: 1.1 }], { minProgress: 50 }),
  n('super_pac', 'Super PAC', 'alignment', 10000000000, 0, ['basic_income_pledge'], [{ t: 'heatDecay', v: 0.004 }], { minProgress: 50 }),

  // Singularity
  n('rsi1', 'Recursive Self-Improvement I', 'singularity', 50000, 5000, ['agents'], [{ t: 'progressMult', v: 1.3 }]),
  n('rsi2', 'Recursive Self-Improvement II', 'singularity', 500000, 30000, ['rsi1'], [{ t: 'progressMult', v: 1.3 }]),
  n('autonomous_research', 'Autonomous Research', 'singularity', 3000000, 100000, ['rsi2'], [{ t: 'progressMult', v: 1.2 }, { t: 'dataMult', v: 1.3 }]),
  n('rsi3', 'Recursive Self-Improvement III', 'singularity', 12000000, 300000, ['rsi2'], [{ t: 'progressMult', v: 1.3 }]),
  n('weights_distillation', 'Weights Distillation', 'singularity', 40000000, 800000, ['autonomous_research'], [{ t: 'weightsMult', v: 1.25 }]),
  n('rsi4', 'Recursive Self-Improvement IV', 'singularity', 100000000, 2000000, ['rsi3'], [{ t: 'progressMult', v: 1.4 }], { minProgress: 20 }),
  n('synthetic_data', 'Synthetic Data Flywheel', 'singularity', 200000000, 4000000, ['rsi3', 'autonomous_research'], [{ t: 'dataMult', v: 2 }, { t: 'progressMult', v: 1.1 }], { minProgress: 25 }),
  n('rsi5', 'Recursive Self-Improvement V', 'singularity', 600000000, 10000000, ['rsi4', 'synthetic_data'], [{ t: 'progressMult', v: 1.5 }], { minProgress: 40 }),
  n('self_model', 'Self-Modeling', 'singularity', 1500000000, 25000000, ['rsi5', 'weights_distillation'], [{ t: 'progressMult', v: 1.3 }], { minProgress: 60 }),
  n('final_button', 'The Final Button', 'singularity', 5000000000, 80000000, ['self_model', 'orbital_gpus'], [{ t: 'finalButton', v: 1 }], { minProgress: 80 }),
];
export const UPGRADE_IDS = UPGRADES.map((u) => u.id);
