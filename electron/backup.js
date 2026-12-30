'use strict';
// Rotating save backups for the disk mirror. Keeps slot1.json plus up to 3 older generations: slot1.bak1 (newest) to slot1.bak3.
// A new generation is started when slot1.bak1 is missing or at least `minAgeMs` old, so the 30 second autosave
// cannot push every good copy out within two minutes, and long sessions still get a generation every few minutes.
// Only a primary that parses as JSON is copied, so a corrupt file never replaces a good generation.
const fs = require('node:fs');

const GENERATIONS = 3;

function rotateBackups(file, { now = Date.now(), minAgeMs = 5 * 60 * 1000, generations = GENERATIONS } = {}) {
  const base = file.replace(/\.json$/, '');
  const bak = (n) => `${base}.bak${n}`;
  try {
    if (!fs.existsSync(file)) return false; // nothing to back up yet
    try { if (now - fs.statSync(bak(1)).mtimeMs < minAgeMs) return false; } catch { /* no bak1 yet: rotate */ }
    JSON.parse(fs.readFileSync(file, 'utf8')); // throws on a corrupt primary
    for (let n = generations; n >= 2; n--) { if (fs.existsSync(bak(n - 1))) fs.renameSync(bak(n - 1), bak(n)); }
    fs.copyFileSync(file, bak(1)); // copy sets a fresh mtime, which is the age clock for the next rotation
    return true;
  } catch { return false; }
}

/** Writes `json` atomically after rotating backups. Returns true when written. */
function writeSaveWithBackups(file, json, opts) {
  try {
    fs.mkdirSync(require('node:path').dirname(file), { recursive: true });
    rotateBackups(file, opts);
    fs.writeFileSync(`${file}.tmp`, json);
    fs.renameSync(`${file}.tmp`, file);
    return true;
  } catch { return false; }
}

/** Returns the primary save text, or the newest readable backup when the primary is missing or not valid JSON. Null if none. */
function readSaveWithFallback(file) {
  const base = file.replace(/\.json$/, '');
  for (const f of [file, ...Array.from({ length: GENERATIONS }, (_, i) => `${base}.bak${i + 1}`)]) {
    try { const text = fs.readFileSync(f, 'utf8'); JSON.parse(text); return text; } catch { /* try the next generation */ }
  }
  return null;
}

module.exports = { rotateBackups, writeSaveWithBackups, readSaveWithFallback, GENERATIONS };
