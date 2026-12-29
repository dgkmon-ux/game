// Persistence. localStorage is the portable default; when the Electron host is present it also mirrors the save to disk
// (which Steam Auto-Cloud syncs, see docs/STEAM_RELEASE.md).
import { serialize, deserialize } from '../core/save.js';

export const SAVE_KEY = 'singularity-inc.save';
export const META_KEY = 'singularity-inc.meta';
export const SETTINGS_KEY = 'singularity-inc.settings';

export const BACKUP_KEY = 'singularity-inc.save.backup';
export const BACKUP_GENERATIONS = 3;
/** Keys of the rotating backups, newest first: BACKUP_KEY, then BACKUP_KEY.2 and BACKUP_KEY.3. */
export const backupKeys = () => Array.from({ length: BACKUP_GENERATIONS }, (_, i) => (i === 0 ? BACKUP_KEY : `${BACKUP_KEY}.${i + 1}`));

/** The disk mirror stores { savedAt, save } so the newer of disk and localStorage can win. Bare saves from older builds still read. */
function unwrapDisk(raw) {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw);
    if (o && typeof o === 'object' && typeof o.save === 'string' && Number.isFinite(o.savedAt)) return { json: o.save, savedAt: o.savedAt };
  } catch { /* fall through to raw */ }
  return { json: raw, savedAt: 0 };
}

export function createStorage({ local, host = null }) {
  const get = (k) => { try { return local?.getItem(k) ?? null; } catch { return null; } };
  const set = (k, v) => { try { local?.setItem(k, v); return true; } catch { return false; } };
  let loadError = null;
  return {
    save(state, nowMs) {
      const json = serialize(state);
      const ok = set(SAVE_KEY, json);
      set(META_KEY, JSON.stringify({ savedAt: nowMs }));
      try { host?.writeSave?.(JSON.stringify({ savedAt: nowMs, save: json })); } catch { /* disk mirror is best effort */ }
      return ok;
    },
    /**
     * Returns { state, savedAt } or null. Reads both localStorage and the disk mirror (the Steam Cloud copy) and loads the newer one.
     * An unreadable save is copied to BACKUP_KEY before the game starts fresh, and takeLoadError() reports it once.
     */
    load() {
      loadError = null;
      const candidates = [];
      const localJson = get(SAVE_KEY);
      if (localJson) {
        let savedAt = 0;
        try { savedAt = Number(JSON.parse(get(META_KEY) ?? '{}').savedAt) || 0; } catch { savedAt = 0; }
        candidates.push({ json: localJson, savedAt, from: 'local' });
      }
      if (host?.readSave) {
        let disk = null;
        try { disk = unwrapDisk(host.readSave()); } catch { disk = null; }
        if (disk) candidates.push({ ...disk, from: 'disk' });
      }
      candidates.sort((x, y) => y.savedAt - x.savedAt); // stable: localStorage wins ties
      let result = null;
      const failed = [];
      for (const c of candidates) {
        if (result) { try { deserialize(c.json); } catch (e) { c.error = e; failed.push(c); } continue; }
        try { result = { state: deserialize(c.json), savedAt: c.savedAt || null }; } catch (e) { c.error = e; failed.push(c); }
      }
      // Any unreadable copy is kept (a newer-build cloud save or a corrupt string would otherwise be overwritten by the next save).
      if (failed.length) {
        const first = failed[0];
        const keys = backupKeys();
        if (get(BACKUP_KEY) !== first.json) for (let i = keys.length - 1; i > 0; i--) { const prev = get(keys[i - 1]); if (prev !== null) set(keys[i], prev); } // shift older copies down
        set(BACKUP_KEY, first.json);
        loadError = { reason: String(first.error?.message ?? 'unreadable'), backupKey: BACKUP_KEY, from: first.from, recovered: !!result };
      }
      return result;
    },
    takeLoadError() { const e = loadError; loadError = null; return e; },
    clear() { try { local?.removeItem(SAVE_KEY); local?.removeItem(META_KEY); } catch { /* ignore */ } },
    loadSettings(defaults) { try { return { ...defaults, ...JSON.parse(get(SETTINGS_KEY) ?? '{}') }; } catch { return { ...defaults }; } },
    saveSettings(s) { return set(SETTINGS_KEY, JSON.stringify(s)); },
  };
}
