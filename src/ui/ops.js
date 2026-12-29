// Operations screen: the four AI models and the eight job sectors.
import { art } from './assets.js';
import { modelViews, sectorViews } from './views.js';
import { costText } from './text.js';
import { pct, duration } from './format.js';
import { setText, setClass, setAttr, setDisabled } from './shell.js';

const ABILITY_KEYS = ['Q', 'W', 'E', 'R'];

/** Cosmetic mood for the character art. Reads state only. */
export function moodOf(app, mv, idx) {
  const s = app.state;
  if (!mv.unlocked) return 'idle';
  if ((app.celebrate[mv.id] ?? 0) > s.time) return 'triumphant';
  if (s.heat >= 85 || s.unrest >= 90) return 'glitching';
  if (mv.id === 'codex' && s.buffs.some((b) => b.kind === 'computeMult' && b.mult < 1)) return 'glitching';
  if (mv.id === 'grok' && s.eventLog.some((e) => e.id === 'grok_controversy' && s.time - e.t < 8)) return 'glitching';
  const agents = Object.values(s.sectors).reduce((a, x) => a + x.agents, 0);
  if (agents > 0 && (Math.floor(s.time / 8) + idx) % 3 !== 0) return 'working';
  return 'idle';
}

function buildModelCard(app, md, idx) {
  const { h } = app;
  const img = h('img', { class: 'model-art', src: art.model(md.id, 'idle', !!app.settings.reducedMotion), alt: '', width: 150, height: 180 });
  const name = h('div', { class: 'model-name' });
  const level = h('span', { class: 'model-level' });
  const role = h('div', { class: 'model-role' }, md.role);
  const btnUnlock = h('button', { class: 'btn accent', onclick: (e) => app.do('unlockModel', md.id, e) });
  const btnTrain = h('button', { class: 'btn', onclick: (e) => app.do('trainModel', md.id, e) });
  const cd = h('span', { class: 'cd' });
  const btnAbility = h('button', { class: 'btn ability', onclick: (e) => app.do('useAbility', md.id, e) }, h('span', { class: 'ab-name' }, md.ability.name), h('span', { class: 'ab-key' }, ABILITY_KEYS[idx]), cd);
  const btnDup = md.id === 'gemini' ? h('button', { class: 'btn', onclick: (e) => app.do('buyDuplicate', null, e) }) : null;
  const skills = h('div', { class: 'skills' }, ...md.skills.map((s) => h('span', { class: 'skill', 'data-tip': `Level ${s.level}: ${s.name}`, }, String(s.level))));
  const lockNote = h('div', { class: 'lock-note' });
  const el = h('article', { class: `model-card model-${md.id}` },
    h('div', { class: 'model-top' }, img, h('div', { class: 'model-info' }, h('div', { class: 'model-title' }, name, level), role, lockNote, skills)),
    h('div', { class: 'model-actions' }, btnUnlock, btnTrain, btnAbility, btnDup));
  return {
    el,
    update(mv) {
      const parody = app.name(md.id);
      setText(name, parody); setText(level, mv.unlocked ? `Lv ${mv.level}/${mv.maxLevel}` : 'Locked');
      setClass(el, 'locked', !mv.unlocked);
      const mood = moodOf(app, mv, idx);
      setAttr(img, 'src', art.model(md.id, mood, !!app.settings.reducedMotion));
      setAttr(img, 'alt', `${parody}, ${mood}`);
      setClass(img, 'silhouette', !mv.unlocked);
      setClass(btnUnlock, 'hidden', mv.unlocked);
      setText(btnUnlock, `Unlock ${costText(mv.unlockCost, app.settings.notation)}`);
      setDisabled(btnUnlock, !mv.canUnlock);
      setText(lockNote, mv.prevLocked ? 'Unlock the previous model first.' : '');
      setClass(btnTrain, 'hidden', !mv.unlocked);
      setText(btnTrain, mv.level >= mv.maxLevel ? 'Max level' : `Train ${costText(mv.trainCost, app.settings.notation)}`);
      setDisabled(btnTrain, !mv.canTrain);
      setClass(btnAbility, 'hidden', !mv.unlocked);
      setDisabled(btnAbility, !mv.abilityReady);
      setText(cd, mv.abilityReady ? 'Ready' : duration(mv.cooldown));
      setAttr(btnAbility, 'data-tip', `${mv.ability.desc} Cooldown ${duration(mv.abilityCooldownMax)}. Key ${ABILITY_KEYS[idx]}.`);
      if (btnDup) {
        setClass(btnDup, 'hidden', !mv.unlocked || mv.duplicates >= 1);
        setText(btnDup, `Run a twin ${costText(mv.duplicateCost, app.settings.notation)}`);
        setDisabled(btnDup, !mv.canDuplicate);
        setAttr(btnDup, 'data-tip', 'A second Gemini instance adds a Cash, Compute and Data bonus that grows every 10 levels.');
      }
      mv.skills.forEach((s, i) => { const sk = skills.children[i]; setClass(sk, 'owned', s.owned); setAttr(sk, 'data-tip', `Level ${s.level}: ${s.name}. ${s.text}${s.owned ? ' (active)' : ''}`); });
    },
  };
}

function buildSectorRow(app, sec) {
  const { h } = app;
  const bar = h('div', { class: 'bar-fill' });
  const barLabel = h('span', { class: 'bar-label' });
  const info = h('div', { class: 'sector-info' });
  const lockNote = h('div', { class: 'sector-lock' });
  const stamp = h('img', { class: 'stamp', src: art.ui('stamp_laidoff'), alt: '', width: 160, height: 60 });
  const btnDeploy = h('button', { class: 'btn accent', onclick: (e) => app.do('deploy', sec.id, e) });
  const btnLayoff = h('button', { class: 'btn danger', onclick: (e) => app.do('layoff', sec.id, e) });
  const el = h('div', { class: 'sector-row' },
    h('img', { class: 'sector-icon', src: art.sector(sec.id), alt: '', width: 48, height: 48 }),
    h('div', { class: 'sector-main' }, h('div', { class: 'sector-name' }, sec.name), h('div', { class: 'bar', role: 'progressbar', 'aria-label': `${sec.name} automation` }, bar, barLabel), info, lockNote),
    h('div', { class: 'sector-actions' }, btnDeploy, btnLayoff), stamp);
  app.on('stamp', (id) => { if (id !== sec.id) return; el.classList.remove('stamping'); el.classList.add('stamping'); app.later(() => el.classList.remove('stamping'), 900); });
  return {
    el,
    update(v) {
      const n = app.fmt;
      setClass(el, 'locked', !v.unlocked);
      bar.style.width = `${(v.automation * 100).toFixed(1)}%`;
      setText(barLabel, `${pct(v.automation, 1)} automated`);
      setAttr(bar.parentNode, 'aria-valuenow', String(Math.round(v.automation * 100)));
      setText(info, v.unlocked ? `${v.agents}/${v.agentsToFull} agents. ${n(v.humansLeft)} of ${n(v.humans)} humans employed.` : '');
      setText(lockNote, v.unlocked ? '' : `Locked. Needs ${v.lockedBy}.`);
      setClass(lockNote, 'hidden', v.unlocked);
      setText(btnDeploy, v.full ? 'Fully automated' : `Automate ${costText(v.deployCost, app.settings.notation)}`);
      setDisabled(btnDeploy, !v.canDeploy);
      setClass(btnLayoff, 'hidden', !v.unlocked);
      setText(btnLayoff, v.layoffCount > 0 ? `Layoff ${n(v.layoffCount)} (+${app.money(v.layoffCash)})` : 'Layoff');
      setDisabled(btnLayoff, v.layoffCount <= 0);
      setAttr(btnLayoff, 'data-tip', 'One-time payout. Raises Heat, Unrest and Hype in proportion to the share of the workforce.');
    },
  };
}

export function buildOps(app) {
  const { h, data } = app;
  const cards = data.models.map((md, i) => buildModelCard(app, md, i));
  const rows = data.sectors.map((s) => buildSectorRow(app, { id: s.id, name: s.name }));
  const finalBtn = h('button', { class: 'btn final', onclick: () => app.emit('askFinal') }, 'THE FINAL BUTTON');
  const finalNote = h('div', { class: 'final-note' });
  const finalBox = h('section', { class: 'final-box hidden' }, h('h2', {}, 'It is built.'), finalNote, finalBtn);
  const el = h('div', { class: 'ops' },
    finalBox,
    h('section', { class: 'panel models' }, h('h2', {}, 'Models'), h('div', { class: 'model-grid' }, ...cards.map((c) => c.el))),
    h('section', { class: 'panel sectors' }, h('h2', {}, 'Sectors'), h('div', { class: 'sector-list' }, ...rows.map((r) => r.el))));
  return {
    el,
    update(e) {
      const mv = modelViews(app.state, data);
      cards.forEach((c, i) => c.update(mv[i]));
      const sv = sectorViews(app.state, data);
      rows.forEach((r, i) => r.update(sv[i]));
      setClass(finalBox, 'hidden', !e.finalButton);
      setText(finalNote, e.canPressFinal ? 'Singularity Progress is at 100%. Nothing is stopping you except you.' : `Reach 100% Singularity Progress first (now ${e.progress.toFixed(1)}%).`);
      setDisabled(finalBtn, !e.canPressFinal);
    },
  };
}
