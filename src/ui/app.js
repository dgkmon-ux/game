// UI controller. Owns the game state, the fixed-step loop, persistence and action dispatch.
// No game rules live here: every change goes through src/core actions and the core tick.
import * as A from '../core/actions.js';
import * as G from '../core/gamble.js';
import { tick, createCtx, runOffline, STEP } from '../core/tick.js';
import { createState } from '../core/state.js';
import { deserialize, serialize } from '../core/save.js';
import { checkAchievements } from '../core/achievements.js';
import { DATA } from '../data/index.js';
import { BRANDING, displayName } from '../data/branding.js';
import { LOSS_EVENTS } from '../data/gambling.js';
import { createAudio } from './audio.js';
import { createStorage } from './storage.js';
import { createFx } from './fx.js';
import { createH } from './dom.js';
import { createBackground } from './background.js';
import { fmt, money, duration } from './format.js';
import { reasonText } from './text.js';
import { currentStep } from './tutorial.js';
import { economyView } from './views.js';
import { buildShell } from './shell.js';

export const DEFAULT_SETTINGS = {
  master: 0.8, sfx: 0.8, music: 0.45, muted: false, reducedMotion: false, colorblind: false, largeText: false,
  notation: 'standard', parody: true, tutorialSkipped: false, heatNudgeDismissed: false,
};

const ACTION_SOUND = {
  deploy: 'buy', unlockModel: 'buy', trainModel: 'buy', buyDuplicate: 'buy', buyUpgrade: 'buy', layoff: 'stamp',
  useAbility: 'ability', frontierRun: 'ability', shareBuyback: 'buy', resolveEvent: 'click', pressFinalButton: 'doom1', reboot: 'welcome',
};
const TABS = ['ops', 'research', 'casino', 'trophies'];
const AUTOSAVE_SECONDS = 30;
const OFFLINE_MIN_SECONDS = 45;

export function createApp(env) {
  const {
    doc, local = null, host = null, now = () => Date.now(), raf = (fn) => globalThis.requestAnimationFrame?.(fn),
    setTimeout: st = globalThis.setTimeout, win = null, data = DATA, seed = 1,
  } = env;
  const { h } = createH(doc);
  const storage = createStorage({ local, host });
  const settings = storage.loadSettings({ ...DEFAULT_SETTINGS, reducedMotion: !!win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches });
  const audio = env.audio ?? createAudio({ AudioContext: env.AudioContext });
  const listeners = {};
  const app = {
    doc, h, data, settings, audio, storage, host, now, later: (fn, ms) => st(fn, ms), tab: 'ops', paused: false, state: null, ctx: null, shell: null, bg: null, fx: null,
    celebrate: {}, toasts: [], lastSaveAt: 0, sinceSave: 0, acc: 0, lastFrame: null, started: false, welcome: null, lastPoker: null, lastSlot: null,
    seenKeys: new Set(), pendingSeen: null, doomStage: -1, endingShown: null, achTimer: 0, renderTimer: 0, stats: { frames: 0 },
  };

  // ---- event bus for visual-only reactions
  app.on = (name, fn) => { (listeners[name] ??= []).push(fn); };
  app.emit = (name, payload) => { (listeners[name] ?? []).forEach((fn) => fn(payload)); };

  // ---- formatting bound to settings
  app.fmt = (n) => fmt(n, settings.notation);
  app.money = (n) => money(n, settings.notation);
  app.name = (id) => displayName(id, settings.parody);

  // ---- state lifecycle
  function bind(state) {
    app.state = state;
    app.ctx = createCtx(state, data);
    app.seenKeys = new Set(state.eventLog.map((e) => `${e.id}@${e.t}`));
    app.pendingSeen = null;
    app.doomStage = state.doom ? state.doom.stage : -1;
    app.endingShown = state.ending ?? null;
  }
  app.newGame = () => { bind(createState(seed)); storage.clear(); storage.save(app.state, now()); app.emit('reset'); };
  app.importSave = (json) => {
    try { bind(deserialize(json)); app.save(); app.emit('reset'); return { ok: true }; } catch (e) { return { ok: false, reason: String(e.message ?? e) }; }
  };
  app.exportSave = () => serialize(app.state);
  app.save = (manual = false) => {
    const ok = storage.save(app.state, now());
    app.lastSaveAt = now(); app.sinceSave = 0;
    if (manual) app.toast(ok ? 'Game saved' : 'Save failed: storage unavailable', ok ? 'info' : 'bad');
    return ok;
  };

  // ---- toasts
  app.toast = (text, tone = 'info', opts = {}) => { app.emit('toast', { text, tone, ...opts }); };

  // ---- settings
  app.applySettings = () => {
    audio.setSettings({ master: settings.master, sfx: settings.sfx, music: settings.music, muted: settings.muted });
    BRANDING.parody = settings.parody;
    const b = doc.body;
    if (b) {
      b.dataset.cb = settings.colorblind ? '1' : '0';
      b.dataset.reduced = settings.reducedMotion ? '1' : '0';
      b.dataset.large = settings.largeText ? '1' : '0';
    }
    app.bg?.set({ reduced: settings.reducedMotion });
    storage.saveSettings(settings);
    app.emit('settings');
  };
  app.set = (patch) => { Object.assign(settings, patch); app.applySettings(); };

  // ---- actions
  const handlers = {
    deploy: (id) => A.deploy(app.state, app.ctx, id),
    layoff: (id) => A.layoff(app.state, app.ctx, id),
    unlockModel: (id) => A.unlockModel(app.state, app.ctx, id),
    trainModel: (id) => A.trainModel(app.state, app.ctx, id),
    buyDuplicate: () => A.buyDuplicate(app.state, app.ctx),
    buyUpgrade: (id) => A.buyUpgrade(app.state, app.ctx, id),
    useAbility: (id) => A.useAbility(app.state, app.ctx, id),
    resolveEvent: (id) => A.resolveEvent(app.state, app.ctx, id),
    pressFinalButton: () => A.pressFinalButton(app.state, app.ctx),
    frontierRun: () => A.frontierRun(app.state, app.ctx),
    shareBuyback: () => A.shareBuyback(app.state, app.ctx),
    reboot: () => A.reboot(app.state, app.ctx),
    playSlots: (o) => G.playSlots(app.state, app.ctx, o),
    pokerSit: (o) => G.pokerSit(app.state, app.ctx, o),
    pokerAct: (a) => G.pokerAct(app.state, app.ctx, a),
    pokerReroll: () => G.pokerReroll(app.state, app.ctx),
  };

  /** Run a core action. Plays feedback, checks achievements, and re-renders. Returns the core result. */
  app.do = (name, arg, ev = null) => {
    audio.unlock();
    const before = { cash: app.state.cash };
    const playedBefore = app.state.gamble.poker.played;
    const res = handlers[name](arg);
    if (!res.ok) { audio.sfx('error'); app.toast(reasonText(res.reason), 'bad'); return res; }
    const snd = ACTION_SOUND[name];
    if (snd) audio.sfx(snd);
    const pos = ev && ev.clientX !== undefined ? { x: ev.clientX, y: ev.clientY } : { x: 640, y: 300 };
    if (name === 'layoff') {
      app.fx?.floatText(`+${app.money(res.cash)}`, pos.x, pos.y, 'good');
      app.fx?.shake(0.5, 250);
      app.emit('stamp', arg);
    } else if (name === 'deploy') app.fx?.floatText(`-${app.money(before.cash - app.state.cash)}`, pos.x, pos.y, 'cost');
    else if (name === 'useAbility') { app.celebrate[arg] = app.state.time + 4; app.fx?.flash('good'); }
    else if (name === 'reboot') { app.endingShown = null; app.doomStage = -1; app.seenKeys = new Set(); app.emit('reboot', res); }
    else if (name === 'pressFinalButton') app.fx?.shake(2, 800);
    else if (name === 'frontierRun') { app.fx?.floatText(`+${data.frontierRun?.progress ?? 2}% Singularity`, pos.x, pos.y, 'good'); app.fx?.flash('good'); }
    else if (name === 'shareBuyback') app.fx?.floatText(`-${app.money(res.cash)}`, pos.x, pos.y, 'cost');
    let evt = null;
    if (name === 'playSlots') { app.lastSlot = res; evt = { type: 'slots', spin: res }; app.emit('slots', res); }
    if (name === 'pokerSit' || name === 'pokerAct' || name === 'pokerReroll') {
      const last = app.state.gamble.poker.played > playedBefore ? app.state.gamble.poker.last : null;
      if (last) evt = { type: 'poker', last };
      app.emit('poker', { res, last });
    }
    afterAction(evt);
    return res;
  };

  function afterAction(evt) {
    const fresh = checkAchievements(app.state, data, evt);
    for (const a of fresh) announceAchievement(a);
    app.render();
  }
  function announceAchievement(a) {
    audio.sfx('achievement');
    app.toast(a.desc, 'achievement', { title: a.name, icon: a.id });
    try { host?.unlockAchievement?.(a.api); } catch { /* steam bridge is best effort */ }
  }

  // ---- reactions to state changes made by the tick
  function watch() {
    const s = app.state;
    for (const e of s.eventLog) {
      const key = `${e.id}@${e.t}`;
      if (!app.seenKeys.has(key)) {
        app.seenKeys.add(key);
        const known = data.events.find((x) => x.id === e.id);
        if (known) { app.toast(known.text, 'warn', { title: known.name }); audio.sfx('alert'); }
        else if (e.id === 'grok_controversy') { app.toast('Grok posted a take. Legal is typing.', 'warn', { title: 'Controversy' }); app.celebrate.grok = 0; }
        else {
          const loss = LOSS_EVENTS.find((x) => x.id === e.id);
          if (loss) { app.toast(loss.text, 'warn', { title: loss.name }); audio.sfx('alert'); }
        }
      }
    }
    if (s.pendingEvent !== app.pendingSeen) { app.pendingSeen = s.pendingEvent; app.emit('pending', s.pendingEvent); }
    if (app.seenKeys.size > 400) app.seenKeys = new Set(s.eventLog.map((e) => `${e.id}@${e.t}`));
    const ds = s.doom ? s.doom.stage : -1;
    if (ds !== app.doomStage) {
      app.doomStage = ds;
      if (ds >= 0) { audio.sfx(`doom${Math.min(5, ds + 1)}`); app.fx?.shake(1 + ds * 0.6, 900); app.fx?.flash('bad'); }
      app.emit('doom', ds);
    }
    if (s.ending && app.endingShown !== s.ending) { app.endingShown = s.ending; audio.sfx('ending'); app.emit('ending', s.ending); }
    const fresh = checkAchievements(s, data, null);
    for (const a of fresh) announceAchievement(a);
    // Music and background intensity follow progress and Doom.
    const intensity = s.doom ? 0.8 + 0.05 * s.doom.stage : Math.min(0.75, s.progress / 100 * 0.8 + s.heat / 400 + s.unrest / 400);
    audio.setIntensity(intensity);
    const total = data.doomStages.reduce((a, d) => a + d.seconds, 0);
    app.bg?.set({
      intensity: Math.min(0.75, s.progress / 100 * 0.7 + s.heat / 300), doomStage: ds,
      whiteout: s.doom && ds >= data.doomStages.length - 1 ? Math.min(1, Math.max(0, (s.doom.t - (total - data.doomStages[ds].seconds)) / data.doomStages[ds].seconds)) : 0,
    });
  }

  // ---- main loop
  app.step = (dtSeconds) => {
    if (app.paused || !app.state) return;
    app.acc += Math.min(dtSeconds, 1);
    let n = 0;
    while (app.acc >= STEP && n++ < 8) { tick(app.state, STEP, app.ctx); app.acc -= STEP; }
    app.sinceSave += dtSeconds;
    if (app.sinceSave >= AUTOSAVE_SECONDS) app.save();
    watch();
  };
  app.frame = (ts = now()) => {
    app.stats.frames++;
    const dt = app.lastFrame === null ? 0 : (ts - app.lastFrame) / 1000;
    app.lastFrame = ts;
    app.step(dt);
    app.renderTimer += dt;
    if (app.renderTimer >= 0.25) { app.renderTimer = 0; app.render(); }
  };
  app.render = () => { if (app.shell) app.shell.update(); };

  app.setPaused = (p) => { app.paused = p; audio.pauseMusic(p); app.emit('pause', p); app.render(); };
  app.togglePause = () => app.setPaused(!app.paused);
  app.setTab = (t) => { if (!TABS.includes(t)) return; app.tab = t; audio.sfx('tab'); app.emit('tab', t); app.render(); };
  app.tabs = TABS;

  app.tutorialStep = () => currentStep(app.state, settings.tutorialSkipped, settings.heatNudgeDismissed);
  app.economy = () => economyView(app.state, data);

  // ---- keyboard
  app.onKey = (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return false;
    const k = e.key;
    if (k === ' ' || k === 'p' || k === 'P') { app.togglePause(); return true; }
    const idx = '1234'.indexOf(k);
    if (idx >= 0 && k.length === 1) { app.setTab(TABS[idx]); return true; }
    if (k === 'm' || k === 'M') { app.set({ muted: !settings.muted }); return true; }
    if (k === 'Escape') { app.emit('escape'); return true; }
    const ab = 'qwer'.indexOf(k.toLowerCase());
    if (ab >= 0 && k.length === 1) { app.do('useAbility', data.models[ab].id); return true; }
    return false;
  };

  // ---- welcome back
  function offlineCatchUp(savedAt) {
    if (!savedAt) return;
    const away = (now() - savedAt) / 1000;
    if (away < OFFLINE_MIN_SECONDS) return;
    const before = { cash: app.state.cash, compute: app.state.compute, dataPts: app.state.dataPts, progress: app.state.progress };
    const used = runOffline(app.state, away, app.ctx);
    app.welcome = {
      away, used, capped: used < away, cash: app.state.cash - before.cash, compute: app.state.compute - before.compute,
      dataPts: app.state.dataPts - before.dataPts, progress: app.state.progress - before.progress,
    };
  }

  // ---- boot
  app.start = () => {
    const saved = storage.load();
    bind(saved ? saved.state : createState(seed));
    if (saved) offlineCatchUp(saved.savedAt);
    app.fx = createFx({ doc, layer: doc.getElementById?.('fx-layer') ?? null, root: doc.getElementById?.('app') ?? null, setTimeout: st, getSettings: () => settings });
    const canvas = doc.getElementById?.('bg') ?? null;
    app.bg = createBackground({ canvas, raf, now });
    app.shell = buildShell(app);
    app.applySettings();
    if (canvas && win) { app.bg.resize(win.innerWidth ?? 1280, win.innerHeight ?? 720); app.bg.start(); }
    app.started = true;
    checkAchievements(app.state, data, null);
    watch();
    app.render();
    const loadErr = storage.takeLoadError();
    if (loadErr) {
      const msg = loadErr.recovered
        ? `One saved copy (${loadErr.from}) could not be read (${loadErr.reason}), so the other copy was loaded. The unreadable one was kept under "${loadErr.backupKey}".`
        : `Your save could not be read (${loadErr.reason}). A copy was kept under "${loadErr.backupKey}" and a new game started.`;
      app.toast(msg, 'bad', { sticky: true });
    }
    if (app.welcome) { app.emit('welcome', app.welcome); audio.sfx('welcome'); }
    return app;
  };
  app.run = () => {
    const loop = (ts) => { app.frame(ts); raf(loop); };
    raf(loop);
    doc.addEventListener('keydown', (e) => { if (app.onKey(e)) e.preventDefault?.(); });
    const flush = () => app.save();
    win?.addEventListener?.('beforeunload', flush);
    doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'hidden') flush(); });
    const unlock = () => { audio.unlock(); audio.startMusic(); };
    doc.addEventListener('pointerdown', unlock, { once: true });
    doc.addEventListener('keydown', unlock, { once: true });
  };
  app.durationText = duration;
  return app;
}
