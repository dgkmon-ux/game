// Persistence. localStorage is the portable default; when the Electron host is present it also mirrors the save to disk
// (which Steam Auto-Cloud syncs, see docs/STEAM_RELEASE.md).
import { serialize, deserialize } from '../core/save.js';

export const SAVE_KEY = 'singularity-inc.save';
export const META_KEY = 'singularity-inc.meta';
export const SETTINGS_KEY = 'singularity-inc.settings';

export function createStorage({ local, host = null }) {
  const get = (k) => { try { return local?.getItem(k) ?? null; } catch { return null; } };
  const set = (k, v) => { try { local?.setItem(k, v); return true; } catch { return false; } };
  return {
    save(state, nowMs) {
      const json = serialize(state);
      const ok = set(SAVE_KEY, json);
      set(META_KEY, JSON.stringify({ savedAt: nowMs }));
      try { host?.writeSave?.(json); } catch { /* disk mirror is best effort */ }
      return ok;
    },
    /** Returns { state, savedAt } or null. A corrupt save yields null so the game starts fresh instead of crashing. */
    load() {
      let json = get(SAVE_KEY);
      if (!json && host?.readSave) { try { json = host.readSave(); } catch { json = null; } }
      if (!json) return null;
      try {
        const meta = JSON.parse(get(META_KEY) ?? '{}');
        return { state: deserialize(json), savedAt: Number(meta.savedAt) || null };
      } catch { return null; }
    },
    clear() { try { local?.removeItem(SAVE_KEY); local?.removeItem(META_KEY); } catch { /* ignore */ } },
    loadSettings(defaults) { try { return { ...defaults, ...JSON.parse(get(SETTINGS_KEY) ?? '{}') }; } catch { return { ...defaults }; } },
    saveSettings(s) { return set(SETTINGS_KEY, JSON.stringify(s)); },
  };
}
