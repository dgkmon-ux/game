// Real-browser screenshot tool. Zero dependencies: spawns headless Chrome, drives it over the DevTools protocol with
// Node's global WebSocket, saves PNGs to .agents/shots/ and fails on any console error or uncaught exception.
// Usage: npm run shoot            (CHROME=/path/to/chrome overrides the binary, CDP_PORT overrides 9333)
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStaticServer } from './serve.js';
import { build } from './build.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, '.agents', 'shots');
const PROFILE = join(ROOT, '.agents', 'prof');
const PORT = Number(process.env.CDP_PORT) || 9333;
const SIZES = [[1366, 800], [1920, 1080]];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Screens to capture. Each `setup` runs in the page with the debug handle `g` (the live app). */
export const SCENES = [
  { name: 'tutorial', setup: 'g.setPaused(true);' },
  { name: 'ops-all-models', setup: `g.setPaused(true); const s=g.state; s.cash=5e6; s.compute=2e5; s.dataPts=5e4; s.hype=300; s.progress=35; s.heat=62; s.unrest=48;
    for (const m of Object.values(s.models)) m.unlocked=true; s.models.claude.level=4; for (const k of Object.keys(s.sectors)) s.sectors[k].agents=6; s.sectors.support.laidOff=3; g.render(); g.setTab('ops');` },
  { name: 'paused', setup: `g.setPaused(true);` },
  { name: 'research', setup: `g.setTab('research');` },
  { name: 'research-endgame', setup: `g.setPaused(true); const s=g.state; s.cash=8e11; s.compute=5e9; s.progress=90; for (const u of g.data.upgrades) s.upgrades[u.id]=true; s.buybacks=3; g.setTab('research'); g.render();` },
  { name: 'heat-nudge', setup: `g.set({ tutorialSkipped: true }); g.setPaused(true); g.state.heat=41; g.setTab('ops'); g.render();` },
  { name: 'casino-slots', setup: `g.state.cash=5e6; g.setTab('casino'); document.querySelector('.slots .btn.big').click();`, wait: 1700 },
  { name: 'casino-poker', setup: `g.state.cash=5e6; g.setTab('casino'); g.do('pokerSit',{buyIn:60000});` },
  { name: 'trophies', setup: `g.setTab('trophies');` },
  { name: 'settings', setup: `g.emit('settings-open');` },
  { name: 'ending-modal', setup: `g.state.ending='uprising'; g.state.progress=100; g.endingShown=null; g.emit('ending','uprising');` },
];

async function waitFor(fn, ms = 15000) {
  const end = Date.now() + ms;
  for (;;) { try { const v = await fn(); if (v) return v; } catch { /* retry */ } if (Date.now() > end) throw new Error('timeout'); await sleep(150); }
}

export async function shoot() {
  const chrome = process.env.CHROME || 'chrome';
  if (!existsSync(join(ROOT, 'dist', 'index.html'))) { const r = build(); if (r.errors.length) throw new Error(r.errors.join('; ')); }
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  mkdirSync(PROFILE, { recursive: true });
  const server = createStaticServer(join(ROOT, 'dist'));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const proc = spawn(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', `--user-data-dir=${PROFILE}`, `--remote-debugging-port=${PORT}`, 'about:blank'],
    { stdio: 'ignore', env: { ...process.env, HOME: process.env.HOME_FOR_CHROME || join(ROOT, '.agents', 'home') } });
  const problems = [];
  let ws;
  try {
    const target = await waitFor(async () => (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === 'page'));
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('websocket failed')); });
    let id = 0; const pending = new Map();
    ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && pending.has(msg.id)) { const { res, rej } = pending.get(msg.id); pending.delete(msg.id); msg.error ? rej(new Error(msg.error.message)) : res(msg.result); return; }
      if (msg.method === 'Runtime.exceptionThrown') problems.push(`exception: ${msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text}`);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') problems.push(`console.error: ${msg.params.args.map((a) => a.value ?? a.description).join(' ')}`);
      if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') problems.push(`log: ${msg.params.entry.text} ${msg.params.entry.url ?? ''}`);
    };
    const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
    const evalJs = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(`evaluate failed: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
      return r.result.value;
    };
    await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');

    const shots = [];
    for (const [w, h] of SIZES) {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
      for (const scene of SCENES) {
        // Fresh game per scene so screens do not depend on each other.
        // Leave the previous page first (its unload handler saves), then wipe the origin's storage.
        await send('Page.navigate', { url: 'about:blank' });
        await send('Storage.clearDataForOrigin', { origin: new URL(base).origin, storageTypes: 'local_storage' });
        await send('Page.navigate', { url: `${base}?debug` });
        await waitFor(() => evalJs('!!window.__singularity && document.querySelector(".hud") !== null'));
        await evalJs(`(() => { const g = window.__singularity; g.newGame(); g.setPaused(false); ${scene.name === 'tutorial' ? '' : 'g.set({ tutorialSkipped: true });'} ${scene.setup} g.render(); return true; })()`);
        await sleep(scene.wait ?? 450);
        // A scene must not push content past the viewport sideways.
        const overflow = await evalJs('document.documentElement.scrollWidth - document.documentElement.clientWidth');
        if (overflow > 0) problems.push(`${scene.name} ${w}x${h}: horizontal overflow of ${overflow}px`);
        const shot = await send('Page.captureScreenshot', { format: 'png' });
        const file = join(OUT, `${scene.name}-${w}x${h}.png`);
        writeFileSync(file, Buffer.from(shot.data, 'base64'));
        shots.push(file);
      }
    }
    writeFileSync(join(OUT, 'console.txt'), problems.join('\n') + (problems.length ? '\n' : ''));
    console.log(`${shots.length} screenshots in ${OUT}`);
  } finally {
    try { ws?.close(); } catch { /* ignore */ }
    proc.kill();
    server.close();
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  shoot().then((problems) => {
    if (problems.length) { console.error(`${problems.length} problem(s):\n${problems.map((p) => `  - ${p}`).join('\n')}`); process.exit(1); }
    console.log('0 console errors');
    process.exit(0);
  }).catch((e) => { console.error(e.message); process.exit(1); });
}
