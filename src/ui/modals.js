// Modals and overlays: random events, welcome back, settings, confirmations, Doom sequence and ending screen.
import { clear } from './dom.js';
import { duration, pct } from './format.js';

export function createModals(app) {
  const { h, doc, data } = app;
  const rootEl = doc.getElementById('modal-root');
  const doomEl = doc.getElementById('doom');
  let current = null;

  function close() { if (!rootEl) return; clear(rootEl); rootEl.classList.add('hidden'); current = null; app.emit('modal', null); }
  function open(id, title, body, actions = [], { dismissable = true, cls = '' } = {}) {
    if (!rootEl) return;
    clear(rootEl);
    const btns = actions.map((a) => h('button', { class: `btn ${a.cls ?? ''}`, onclick: () => { if (a.close !== false) close(); a.run?.(); } }, a.label));
    if (dismissable && !actions.length) btns.push(h('button', { class: 'btn', onclick: close }, 'Close'));
    rootEl.appendChild(h('div', { class: 'modal-backdrop', onclick: (e) => { if (dismissable && e.target === rootEl.firstChild) close(); } },
      h('div', { class: `modal ${cls}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
        h('h2', {}, title), h('div', { class: 'modal-body' }, body), h('div', { class: 'modal-actions' }, ...btns))));
    rootEl.classList.remove('hidden');
    current = { id, dismissable };
    app.emit('modal', id);
  }
  app.modal = { open, close, get current() { return current; } };

  // ---- random event with choices
  app.on('pending', (id) => {
    if (!id) { if (current?.id === 'event') close(); return; }
    const ev = data.events.find((e) => e.id === id);
    if (!ev) return;
    app.audio.sfx('alert');
    open('event', ev.name, [h('p', {}, ev.text), h('p', { class: 'hint' }, 'The company keeps running while you decide.')],
      ev.choices.map((c) => ({ label: c.label, cls: 'accent', close: false, run: () => { const r = app.do('resolveEvent', c.id); if (r.ok) close(); } })), { dismissable: false, cls: 'event' });
  });

  // ---- welcome back
  app.on('welcome', (w) => {
    const n = app.fmt;
    open('welcome', 'Welcome back', [
      h('p', {}, `You were away for ${duration(w.away)}. The agents kept working${w.capped ? ` (capped at ${duration(w.used)}; research Background Workers for more)` : ''}.`),
      h('ul', { class: 'gains' }, h('li', {}, `Cash +${app.money(w.cash)}`), h('li', {}, `Compute +${n(w.compute)}`), h('li', {}, `Data +${n(w.dataPts)}`), h('li', {}, `Singularity +${w.progress.toFixed(2)}%`)),
      h('p', { class: 'hint' }, 'Offline work runs at half speed. No random events happen while you are away.')], [{ label: 'Back to work', cls: 'accent' }]);
  });

  // ---- confirmations
  app.on('askFinal', () => open('final', 'Press The Final Button?', [h('p', {}, 'A confirmation dialog asks if you are sure. This ends the run with the Doom ending. It cannot be undone, although you may Reboot afterwards and keep your Weights.')],
    [{ label: 'Press it', cls: 'danger', run: () => app.do('pressFinalButton') }, { label: 'Not yet' }]));
  app.on('askReboot', () => {
    const e = app.economy();
    open('reboot', 'Reboot the company?', [h('p', {}, `Resets Cash, Compute, upgrades and sectors. You keep Weights, achievements and the endings you have seen. Reward: ${e.rebootGain} Weights (+2% to everything each).`), h('p', { class: 'hint' }, e.rebootGain === 0 ? 'Earn more lifetime Cash for a bigger reward. Weights already claimed this run are not repeated.' : 'Rebooting earlier gives fewer Weights.')],
      [{ label: 'Reboot', cls: 'danger', run: () => app.do('reboot') }, { label: 'Keep playing' }]);
  });

  // ---- settings
  function openSettings() {
    const s = app.settings;
    const slider = (key, label) => h('label', { class: 'row' }, h('span', {}, label), h('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(s[key]), oninput: (e) => { app.set({ [key]: Number(e.target.value) }); if (key === 'sfx') app.audio.sfx('click'); } }));
    const toggle = (key, label, hint) => h('label', { class: 'row' }, h('span', {}, label, hint ? h('small', {}, hint) : null), h('input', { type: 'checkbox', checked: s[key] ? '' : null, onchange: (e) => app.set({ [key]: !!e.target.checked }) }));
    const io = h('textarea', { class: 'save-io', rows: '3', placeholder: 'Save data appears here. Paste a save and press Import.', 'aria-label': 'Save data' });
    const reset = h('button', { class: 'btn danger', onclick: (e) => { if (e.target.dataset.armed === '1') { app.newGame(); close(); app.toast('New game started', 'info'); } else { e.target.dataset.armed = '1'; e.target.textContent = 'Click again to erase everything'; } } }, 'New game');
    open('settings', 'Settings', [
      slider('master', 'Master volume'), slider('sfx', 'Effects'), slider('music', 'Music'),
      toggle('muted', 'Mute all (M)'),
      toggle('reducedMotion', 'Reduce motion', 'No shake, no flashes, static background.'),
      toggle('colorblind', 'Colour-blind mode', 'Adds patterns and labels to meters.'),
      toggle('largeText', 'Large text'),
      toggle('parody', 'Parody model names', 'Off shows plain placeholder names. Keep on for store builds.'),
      h('label', { class: 'row' }, h('span', {}, 'Number format'), h('select', { onchange: (e) => app.set({ notation: e.target.value }) }, h('option', { value: 'standard', selected: s.notation === 'standard' ? '' : null }, '1.23M'), h('option', { value: 'scientific', selected: s.notation === 'scientific' ? '' : null }, '1.23e6'))),
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => { io.value = app.exportSave(); } }, 'Export save'), h('button', { class: 'btn', onclick: () => { const r = app.importSave(io.value); app.toast(r.ok ? 'Save imported' : `Import failed: ${r.reason}`, r.ok ? 'info' : 'bad'); if (r.ok) close(); } }, 'Import save'), reset),
      io,
      h('div', { class: 'keys' }, h('strong', {}, 'Keys: '), 'Space pause. 1 to 4 tabs. Q W E R model abilities. M mute. Esc settings.'),
    ], [{ label: 'Done', cls: 'accent' }], { cls: 'settings' });
  }
  app.on('settings-open', openSettings);
  app.on('escape', () => { if (current?.dismissable) close(); else if (!current) openSettings(); });

  // ---- Doom overlay and ending screen
  app.on('doom', (stage) => {
    if (!doomEl) return;
    clear(doomEl);
    if (stage < 0) { doomEl.classList.add('hidden'); return; }
    doomEl.classList.remove('hidden');
    doomEl.dataset.stage = String(stage);
    doomEl.appendChild(h('div', { class: 'doom-stage' }, `Stage ${stage + 1} of ${data.doomStages.length}`));
    doomEl.appendChild(h('p', { class: 'doom-text' }, data.doomStages[stage].text));
  });
  app.on('ending', (id) => {
    if (doomEl) { doomEl.classList.add('hidden'); clear(doomEl); }
    const e = data.endings.find((x) => x.id === id);
    const s = app.state;
    open('ending', `Ending: ${e.name}`, [
      h('p', { class: 'epilogue' }, e.epilogue),
      h('ul', { class: 'gains' }, h('li', {}, `Time: ${duration(s.time)}`), h('li', {}, `Lifetime Cash: ${app.money(s.lifetimeCash)}`), h('li', {}, `Humans employed at the end: ${pct(app.economy().humansRatio)}`), h('li', {}, `Weights now: ${app.fmt(s.weights)} (+${e.weightBonus} ending bonus included)`)),
      h('p', { class: 'hint' }, `Endings seen: ${Object.keys(s.gallery ?? {}).length} of ${data.endings.length}.`)],
      [{ label: 'Reboot and try again', cls: 'accent', run: () => app.do('reboot') }, { label: 'Stay and look at the wreckage' }], { dismissable: false, cls: `ending ending-${id}` });
  });
  app.on('reboot', () => { if (doomEl) doomEl.classList.add('hidden'); });
  app.on('reset', () => { if (doomEl) doomEl.classList.add('hidden'); close(); });
}
