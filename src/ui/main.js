// Browser and Electron entry point.
import { createApp } from './app.js';
import { exposeDebug } from './debug.js';

let local = null;
try { local = window.localStorage; } catch { local = null; }
const app = createApp({
  doc: document, win: window, local, host: window.singularityHost ?? null,
  raf: (fn) => window.requestAnimationFrame(fn), now: () => Date.now(),
});
app.start();
app.run();
window.addEventListener('resize', () => app.bg.resize(window.innerWidth, window.innerHeight));
exposeDebug(window, app, window.singularityHost);
