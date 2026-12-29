import { SAVE_VERSION, createState } from './state.js';

// Migration table: key is the version being migrated FROM.
const MIGRATIONS = {
  1(s) {
    // v1 had no gemini duplicates, no cooldowns, and called Data 'data'.
    for (const m of Object.values(s.models ?? {})) {
      m.duplicates ??= 0;
      m.cooldown ??= 0;
    }
    s.dataPts = s.data ?? 0;
    delete s.data;
    s.version = 2;
    return s;
  },
};

export function serialize(state) {
  return JSON.stringify(state);
}

export function deserialize(json) {
  let s = JSON.parse(json);
  if (typeof s !== 'object' || s === null || typeof s.version !== 'number') {
    throw new Error('Invalid save: missing version');
  }
  if (s.version > SAVE_VERSION) throw new Error(`Save version ${s.version} is newer than supported ${SAVE_VERSION}`);
  while (s.version < SAVE_VERSION) {
    const step = MIGRATIONS[s.version];
    if (!step) throw new Error(`No migration from version ${s.version}`);
    s = step(s);
  }
  // Fill any fields added since by merging onto a fresh state.
  const base = createState(s.seed ?? 1);
  return { ...base, ...s, timers: { ...base.timers, ...s.timers } };
}
