'use strict';
// Steam bridge. steamworks.js is a native module installed only on a networked build machine, so the require is guarded:
// without it (dev sandbox, tests, non-Steam launch) every call is a safe no-op and unlocks are queued locally.
const fs = require('node:fs');
const path = require('node:path');

// The app id comes from the release build (electron/steam-appid.json, written by `npm run build` from STEAM_APP_ID, required with --release) or STEAM_APP_ID.
// There is no fallback: without an id Steam stays disabled, so a shipped build can never talk to Spacewar (480).
function readAppId(env = process.env, file = path.join(__dirname, 'steam-appid.json')) {
  let id = Number(env.STEAM_APP_ID);
  if (!Number.isInteger(id) || id <= 0) {
    try { id = Number(JSON.parse(fs.readFileSync(file, 'utf8')).appId); } catch { id = NaN; }
  }
  return Number.isInteger(id) && id > 0 ? id : null;
}
const APP_ID = readAppId();

/**
 * createSteam({ load, queueFile }) returns { available, unlock, flush, queued }.
 * `load` is injectable for tests and defaults to a guarded require of steamworks.js.
 */
function createSteam({ load, queueFile = null, appId = APP_ID } = {}) {
  let client = null;
  try {
    const mod = load ? load() : require('steamworks.js');
    client = mod && appId ? mod.init(appId) : null;
  } catch { client = null; }

  let queue = [];
  try { if (queueFile && fs.existsSync(queueFile)) queue = JSON.parse(fs.readFileSync(queueFile, 'utf8')); } catch { queue = []; }
  const persist = () => { try { if (queueFile) { fs.mkdirSync(path.dirname(queueFile), { recursive: true }); fs.writeFileSync(queueFile, JSON.stringify(queue)); } } catch { /* best effort */ } };

  function tryActivate(id) {
    try { return !!client && client.achievement.activate(id) !== false; } catch { return false; }
  }
  const api = {
    get available() { return client !== null; },
    get queued() { return [...queue]; },
    /** Unlocks an achievement by API name. Queues it when Steam is not running so it can replay later. */
    unlock(id) {
      if (typeof id !== 'string' || !/^ACH_[A-Z0-9_]+$/.test(id)) return false;
      if (tryActivate(id)) return true;
      if (!queue.includes(id)) { queue.push(id); persist(); }
      return false;
    },
    /** Replays queued unlocks once Steam is available. */
    flush() {
      if (!client) return 0;
      const left = queue.filter((id) => !tryActivate(id));
      const done = queue.length - left.length;
      queue = left; persist();
      return done;
    },
  };
  return api;
}

module.exports = { createSteam, readAppId, APP_ID };
