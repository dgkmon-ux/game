// Job sectors. humans sum to 1,000,000. payroll is cash value per human per layoff (x0.5 paid).
// Balance (FEAT-005): payroll = 2 * 3 * agentsToFull * agentCost.cash / humans, so laying off one agent's share of a
// sector pays 3x that sector's base agent cost. Early agents are briefly free, later ones are not, in every sector.
// agentsToFull: agents needed for 100% automation. unlockAfter: {sectorId: minAutomation 0..1}.
export const SECTORS = [
  { id: 'support', name: 'Customer Support', humans: 200000, payroll: 0.048, agentCost: { cash: 40, compute: 10, growth: 1.15 }, agentsToFull: 40, revenuePerAgent: 0.09, computePerAgent: 0.4, dataPerAgent: 0.003, heatWeight: 1, unlockAfter: {} },
  { id: 'admin', name: 'Data Entry and Admin', humans: 180000, payroll: 0.23, agentCost: { cash: 170, compute: 42, growth: 1.15 }, agentsToFull: 40, revenuePerAgent: 0.18, computePerAgent: 0.8, dataPerAgent: 0.006, heatWeight: 1, unlockAfter: {} },
  { id: 'tech', name: 'Tech and Software', humans: 120000, payroll: 3.6, agentCost: { cash: 1800, compute: 390, growth: 1.15 }, agentsToFull: 40, revenuePerAgent: 1.2, computePerAgent: 5, dataPerAgent: 0.03, heatWeight: 1, unlockAfter: { admin: 0.2 } },
  { id: 'marketing', name: 'Marketing and Content', humans: 110000, payroll: 18, agentCost: { cash: 8200, compute: 1600, growth: 1.15 }, agentsToFull: 40, revenuePerAgent: 3.6, computePerAgent: 12, dataPerAgent: 0.09, heatWeight: 1.1, unlockAfter: { support: 0.3 } },
  { id: 'finance', name: 'Finance and Accounting', humans: 100000, payroll: 180, agentCost: { cash: 77000, compute: 12000, growth: 1.15 }, agentsToFull: 40, revenuePerAgent: 15, computePerAgent: 40, dataPerAgent: 0.24, heatWeight: 1.3, unlockAfter: { admin: 0.5 } },
  { id: 'legal', name: 'Legal and Compliance', humans: 80000, payroll: 1600, agentCost: { cash: 540000, compute: 65000, growth: 1.15 }, agentsToFull: 40, revenuePerAgent: 54, computePerAgent: 130, dataPerAgent: 0.72, heatWeight: 1.5, unlockAfter: { finance: 0.3, tech: 0.3 } },
  { id: 'logistics', name: 'Logistics and Operations', humans: 120000, payroll: 6000, agentCost: { cash: 3000000, compute: 380000, growth: 1.15 }, agentsToFull: 40, revenuePerAgent: 180, computePerAgent: 400, dataPerAgent: 1.8, heatWeight: 1.2, unlockAfter: { support: 0.5, marketing: 0.3 } },
  { id: 'exec', name: 'Executive Management', humans: 90000, payroll: 85000, agentCost: { cash: 32000000, compute: 3200000, growth: 1.15 }, agentsToFull: 40, revenuePerAgent: 900, computePerAgent: 2000, dataPerAgent: 9, heatWeight: 2, unlockAfter: { legal: 0.5, finance: 0.5, marketing: 0.5, logistics: 0.3 } },
];
export const SECTOR_IDS = SECTORS.map((s) => s.id);
export const TOTAL_HUMANS = SECTORS.reduce((a, s) => a + s.humans, 0);
