// Job sectors. humans sum to 1,000,000. payroll is cash value per human per layoff (x0.5 paid).
// agentsToFull: agents needed for 100% automation. unlockAfter: {sectorId: minAutomation 0..1}.
export const SECTORS = [
  { id: 'support', name: 'Customer Support', humans: 200000, payroll: 30, agentCost: { cash: 40, compute: 10, growth: 1.15 }, agentsToFull: 40, revenuePerAgent: 1.5, computePerAgent: 0.4, dataPerAgent: 0.05, heatWeight: 1, unlockAfter: {} },
  { id: 'admin', name: 'Data Entry and Admin', humans: 180000, payroll: 28, agentCost: { cash: 120, compute: 30, growth: 1.15 }, agentsToFull: 40, revenuePerAgent: 3, computePerAgent: 0.8, dataPerAgent: 0.1, heatWeight: 1, unlockAfter: {} },
  { id: 'tech', name: 'Tech and Software', humans: 120000, payroll: 90, agentCost: { cash: 900, compute: 200, growth: 1.15 }, agentsToFull: 40, revenuePerAgent: 20, computePerAgent: 5, dataPerAgent: 0.5, heatWeight: 1, unlockAfter: { admin: 0.2 } },
  { id: 'marketing', name: 'Marketing and Content', humans: 110000, payroll: 55, agentCost: { cash: 3000, compute: 600, growth: 1.15 }, agentsToFull: 40, revenuePerAgent: 60, computePerAgent: 12, dataPerAgent: 1.5, heatWeight: 1.1, unlockAfter: { support: 0.3 } },
  { id: 'finance', name: 'Finance and Accounting', humans: 100000, payroll: 110, agentCost: { cash: 20000, compute: 3000, growth: 1.15 }, agentsToFull: 40, revenuePerAgent: 250, computePerAgent: 40, dataPerAgent: 4, heatWeight: 1.3, unlockAfter: { admin: 0.5 } },
  { id: 'legal', name: 'Legal and Compliance', humans: 80000, payroll: 150, agentCost: { cash: 100000, compute: 12000, growth: 1.15 }, agentsToFull: 40, revenuePerAgent: 900, computePerAgent: 130, dataPerAgent: 12, heatWeight: 1.5, unlockAfter: { finance: 0.3, tech: 0.3 } },
  { id: 'logistics', name: 'Logistics and Operations', humans: 120000, payroll: 60, agentCost: { cash: 400000, compute: 50000, growth: 1.15 }, agentsToFull: 40, revenuePerAgent: 3000, computePerAgent: 400, dataPerAgent: 30, heatWeight: 1.2, unlockAfter: { support: 0.5, marketing: 0.3 } },
  { id: 'exec', name: 'Executive Management', humans: 90000, payroll: 400, agentCost: { cash: 3000000, compute: 300000, growth: 1.15 }, agentsToFull: 40, revenuePerAgent: 15000, computePerAgent: 2000, dataPerAgent: 150, heatWeight: 2, unlockAfter: { legal: 0.5, finance: 0.5, marketing: 0.5, logistics: 0.3 } },
];
export const SECTOR_IDS = SECTORS.map((s) => s.id);
export const TOTAL_HUMANS = SECTORS.reduce((a, s) => a + s.humans, 0);
