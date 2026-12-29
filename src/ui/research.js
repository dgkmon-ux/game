// Research screen: the four upgrade branches.
import { art } from './assets.js';
import { upgradeViews } from './views.js';
import { costText } from './text.js';
import { setText, setClass, setAttr, setDisabled } from './shell.js';

const BRANCH_TITLE = { infrastructure: 'Infrastructure', tools: 'Tools', alignment: 'Alignment and PR', singularity: 'Singularity' };
const BRANCH_BLURB = {
  infrastructure: 'More Compute. More heat in the building, none in the quarterly report.',
  tools: 'Faster agents, automation, offline workers. Codex gets a discount here.',
  alignment: 'Make the regulators and the public feel heard, on paper.',
  singularity: 'The actual plan.',
};

export function buildResearch(app) {
  const { h, data } = app;
  const nodes = new Map();
  const branches = [...new Set(data.upgrades.map((u) => u.branch))];
  const cols = branches.map((b) => {
    const list = h('div', { class: 'upgrade-list' });
    for (const u of data.upgrades.filter((x) => x.branch === b)) {
      const status = h('div', { class: 'up-status' });
      const cost = h('div', { class: 'up-cost' });
      const btn = h('button', { class: 'upgrade', onclick: (e) => app.do('buyUpgrade', u.id, e) },
        h('img', { src: art.branch(b), alt: '', width: 36, height: 36 }),
        h('div', { class: 'up-body' }, h('div', { class: 'up-name' }, u.name), cost, status));
      nodes.set(u.id, { btn, cost, status });
      list.appendChild(btn);
    }
    return h('section', { class: `panel branch branch-${b}` }, h('h2', {}, BRANCH_TITLE[b] ?? b), h('p', { class: 'branch-blurb' }, BRANCH_BLURB[b] ?? ''), list);
  });
  const el = h('div', { class: 'research' }, ...cols);
  return {
    el,
    update() {
      for (const v of upgradeViews(app.state, data)) {
        const n = nodes.get(v.id);
        setClass(n.btn, 'owned', v.owned); setClass(n.btn, 'locked', !v.owned && !v.available);
        setText(n.cost, v.owned ? 'Owned' : costText(v.cost, app.settings.notation));
        const note = v.owned ? v.effects.join(', ') : v.requires.length ? `Requires ${v.requires.join(', ')}` : v.progressNeeded ? `Needs ${v.progressNeeded}% Singularity` : v.effects.join(', ');
        setText(n.status, note);
        setAttr(n.btn, 'data-tip', `${v.name}: ${v.effects.join(', ')}`);
        setDisabled(n.btn, v.owned || !v.canBuy);
      }
    },
  };
}
