// The debug handle exposes the live game state, including poker hole cards and the deck, so it exists only in a plain
// browser opened with ?debug. Packaged builds (Electron host present) never get it.
export function exposeDebug(win, app, host) {
  if (host) return false;
  let on = false;
  try { on = new URLSearchParams(win.location?.search ?? '').has('debug'); } catch { on = false; }
  if (!on) return false;
  win.__singularity = app;
  return true;
}
