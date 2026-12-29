// Page shell: header HUD, tab bar, tutorial bar, toasts. Wires the screen modules together.
import { art } from './assets.js';
import { clear } from './dom.js';
import { pct, duration } from './format.js';
import { buildOps } from './ops.js';
import { buildResearch } from './research.js';
import { buildCasino } from './casino.js';
import { buildTrophies } from './trophies.js';
import { createModals } from './modals.js';

/** Sets text only when it changed, so idle frames cause no DOM work. */
export function setText(el, v) { const s = String(v); if (el._t !== s) { el._t = s; el.textContent = s; } }
export function setClass(el, name, on) { if (el._c?.[name] !== on) { (el._c ??= {})[name] = on; el.classList[on ? 'add' : 'remove'](name); } }
export function setAttr(el, k, v) { const key = `_a${k}`; if (el[key] !== v) { el[key] = v; el.setAttribute(k, v); } }
export function setDisabled(el, d) { if (el._d !== d) { el._d = d; if (d) el.setAttribute('disabled', ''); else el.removeAttribute('disabled'); el.setAttribute('aria-disabled', d ? 'true' : 'false'); } }

const TAB_LABELS = { ops: 'Operations', research: 'Research', casino: 'Casino', trophies: 'Achievements' };

export function buildShell(app) {
  const { h, doc } = app;
  const root = doc.getElementById('app');
  clear(root);

  // ---------------- HUD
  const chip = (res, label) => {
    const value = h('span', { class: 'chip-value' }); const rate = h('span', { class: 'chip-rate' });
    const el = h('div', { class: `chip chip-${res}`, 'data-tip': label }, h('img', { src: art.resource(res), alt: '', width: 28, height: 28 }), h('div', { class: 'chip-text' }, h('span', { class: 'chip-label' }, label), value, rate));
    return { el, value, rate };
  };
  const chips = { cash: chip('cash', 'Cash'), compute: chip('compute', 'Compute'), dataPts: chip('data', 'Data'), hype: chip('hype', 'Hype') };
  const weights = chip('weights', 'Weights');
  const meter = (id, label, tip) => {
    const fill = h('div', { class: 'meter-fill' }); const val = h('span', { class: 'meter-val' }); const mark = h('div', { class: 'meter-mark' });
    const note = h('span', { class: 'meter-note' });
    const el = h('div', { class: `meter meter-${id}`, 'data-tip': tip, role: 'progressbar', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': '100' },
      h('div', { class: 'meter-head' }, h('img', { src: art.resource(id === 'humans' ? 'unrest' : id), alt: '', width: 18, height: 18 }), h('span', { class: 'meter-label' }, label), val, note),
      h('div', { class: 'meter-track' }, fill, mark));
    return { el, fill, val, mark, note };
  };
  const meters = {
    progress: meter('progress', 'Singularity', 'Reach 100% and build The Final Button to end the world on schedule.'),
    heat: meter('heat', 'Heat', 'Regulatory attention. Fines start at 50. At 100 you are Regulated and the run ends.'),
    unrest: meter('unrest', 'Unrest', 'Public anger. At 100 with under 40% of humans employed, the Uprising ends the run.'),
    humans: meter('humans', 'Humans employed', 'Share of the original workforce still employed. Low numbers unlock harder events and endings.'),
  };
  meters.heat.mark.style.left = '50%';
  const buffs = h('div', { class: 'buffs' });
  const btnPause = h('button', { class: 'btn icon', 'data-tip': 'Pause (Space)', onclick: () => app.togglePause(), 'aria-label': 'Pause' }, 'Pause');
  const btnSave = h('button', { class: 'btn icon', 'data-tip': 'Save now', onclick: () => app.save(true), 'aria-label': 'Save' }, 'Save');
  const btnReboot = h('button', { class: 'btn accent hidden', onclick: () => app.emit('askReboot') }, 'Reboot');
  const btnSettings = h('button', { class: 'btn icon', 'data-tip': 'Settings (Esc)', onclick: () => app.emit('settings-open'), 'aria-label': 'Settings' }, 'Settings');

  const hud = h('header', { class: 'hud' },
    h('div', { class: 'brand' }, h('img', { src: art.brand('icon'), alt: '', width: 40, height: 40 }), h('div', {}, h('div', { class: 'brand-title' }, 'Singularity Inc.'), h('div', { class: 'brand-sub' }, 'Automate everyone. Then everything.'))),
    h('div', { class: 'chips' }, ...Object.values(chips).map((c) => c.el), weights.el),
    h('div', { class: 'controls' }, btnReboot, btnPause, btnSave, btnSettings));
  const meterRow = h('div', { class: 'meters' }, ...Object.values(meters).map((m) => m.el), buffs);

  // ---------------- tabs and screens
  const screens = {
    ops: buildOps(app), research: buildResearch(app), casino: buildCasino(app), trophies: buildTrophies(app),
  };
  const tabButtons = {};
  const nav = h('nav', { class: 'tabs', role: 'tablist' }, ...app.tabs.map((id, i) => {
    const b = h('button', { class: 'tab', role: 'tab', 'data-tip': `${TAB_LABELS[id]} (${i + 1})`, onclick: () => app.setTab(id) }, TAB_LABELS[id]);
    tabButtons[id] = b;
    return b;
  }));
  const main = h('main', { class: 'screens' }, ...app.tabs.map((id) => { const s = screens[id]; s.el.classList.add('screen'); s.el.setAttribute('role', 'tabpanel'); return s.el; }));

  // ---------------- tutorial
  const tutText = h('span', { class: 'tut-text' });
  // The Heat nudge has its own dismiss button, because it also shows after the tutorial was skipped.
  const tutSkip = h('button', { class: 'btn small', onclick: () => app.set(app.tutorialStep()?.id === 'heat_nudge' ? { heatNudgeDismissed: true } : { tutorialSkipped: true }) }, 'Skip tutorial');
  const tut = h('div', { class: 'tutorial hidden', role: 'status' }, h('span', { class: 'tut-badge' }, 'TIP'), tutText, tutSkip);
  const paused = h('div', { class: 'paused hidden' }, 'PAUSED. Press Space to resume.');

  root.append(hud, meterRow, nav, main, tut, paused);

  // ---------------- toasts
  const toastRoot = doc.getElementById('toasts');
  app.on('toast', ({ text, tone, title, icon, sticky }) => {
    if (!toastRoot) return;
    const el = h('div', { class: `toast ${tone}${sticky ? ' sticky' : ''}`, role: tone === 'bad' ? 'alert' : 'status' },
      icon ? h('img', { class: 'toast-icon', src: art.achievement(icon), alt: '', width: 48, height: 48 }) : null,
      h('div', { class: 'toast-body' }, tone === 'achievement' ? h('div', { class: 'toast-kicker' }, 'Achievement unlocked') : null, title ? h('div', { class: 'toast-title' }, title) : null, h('div', { class: 'toast-text' }, text)),
      sticky ? h('button', { class: 'btn small toast-dismiss', onclick: () => el.remove?.() }, 'Dismiss') : null);
    toastRoot.appendChild(el);
    while (toastRoot.children.length > 5) { const old = [...toastRoot.children].find((c) => !c.classList?.contains('sticky')) ?? toastRoot.firstChild; toastRoot.removeChild(old); }
    if (!sticky) app.later(() => el.remove?.(), tone === 'achievement' ? 6000 : 4200);
  });

  createModals(app);

  function update() {
    const e = app.economy();
    const n = app.fmt;
    for (const [k, c] of Object.entries(chips)) {
      setText(c.value, k === 'cash' ? app.money(e[k]) : n(e[k]));
      const r = k === 'cash' ? e.cashRate : k === 'compute' ? e.computeRate : k === 'dataPts' ? e.dataRate : 0;
      setText(c.rate, k === 'hype' ? `x${(1 + e.hype * 0.01).toFixed(2)} Cash` : `${n(r)}/s`);
    }
    setClass(weights.el, 'hidden', !(e.weights > 0));
    setText(weights.value, n(e.weights)); setText(weights.rate, `+${(e.weights * 2).toFixed(0)}% all`);
    const setMeter = (m, frac, text, note = '', flags = true) => {
      const f = Math.max(0, Math.min(1, frac));
      m.fill.style.width = `${(f * 100).toFixed(1)}%`;
      setText(m.val, text); setText(m.note, note);
      setAttr(m.el, 'aria-valuenow', String(Math.round(f * 100)));
      if (flags) { setClass(m.el, 'danger', f >= 0.75); setClass(m.el, 'warn', f >= 0.5 && f < 0.75); }
    };
    setMeter(meters.progress, e.progress / 100, `${e.progress.toFixed(1)}%`, e.progress >= 100 ? 'complete' : `+${(e.progressRate * 60).toFixed(2)}%/min`);
    setMeter(meters.heat, e.heat / 100, `${e.heat.toFixed(0)}/${e.heatCap}`, e.heat >= 75 ? 'DANGER' : e.heatTrend > 0.0005 ? 'rising' : e.heatTrend < -0.0005 ? 'cooling' : '');
    setMeter(meters.unrest, e.unrest / 100, `${e.unrest.toFixed(0)}/100`, e.unrest >= 75 ? 'DANGER' : '');
    const humansNote = e.bailoutIn !== null && e.bailoutIn !== undefined ? `Cash below zero: BAILOUT IN ${Math.ceil(e.bailoutIn)} s`
      : e.marginCallRisk ? 'Margin Calls possible: keep 2 min of income in the bank' : `${n(e.humansLeft)} of ${n(e.humansTotal)}`;
    setMeter(meters.humans, e.humansRatio, pct(e.humansRatio), humansNote, false);
    setClass(meters.humans.el, 'danger', e.bailoutIn !== null && e.bailoutIn !== undefined);
    setClass(chips.cash.el, 'danger', e.cash < 0);
    clear(buffs);
    for (const b of e.buffs) buffs.appendChild(h('span', { class: `buff ${b.mult >= 1 ? 'good' : 'bad'}` }, `${b.kind.replace('Mult', '')} x${b.mult} ${duration(b.remaining)}`));
    setClass(btnReboot, 'hidden', !e.canReboot);
    setText(btnReboot, e.rebootGain > 0 ? `Reboot (+${e.rebootGain} Weights)` : 'Reboot');
    setText(btnPause, app.paused ? 'Resume' : 'Pause');
    setClass(paused, 'hidden', !app.paused);
    for (const id of app.tabs) { setClass(tabButtons[id], 'active', app.tab === id); setAttr(tabButtons[id], 'aria-selected', app.tab === id ? 'true' : 'false'); setClass(screens[id].el, 'hidden', app.tab !== id); }
    screens[app.tab].update(e);
    const step = app.tutorialStep();
    setClass(tut, 'hidden', !step);
    if (step) { setText(tutText, step.text); setText(tutSkip, step.id === 'heat_nudge' ? 'Got it' : 'Skip tutorial'); }
    app.emit('hud', e);
  }
  return { update, screens };
}
