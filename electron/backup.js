'use strict';
// Rotating save backups for the disk mirror. Keeps slot1.json plus up to 3 older generations: slot1.bak1 (newest) to slot1.bak3.
// A new generation is only started when the current file is at least `minAgeMs` old, so the 30 second autosave
// cannot push every good copy out within two minutes.
const fs = require('node:fs');

const GENERATIONS = 3;

function rotateBackups(file, { now = Date.now(), minAgeMs = 5 * 60 * 1000, generations = GENERATIONS } = {}) {
  let st;
  try { st = fs.statSync(file); } catch { return false; } // nothing to back up yet
  if (now - st.mtimeMs < minAgeMs) return false;
  const base = file.replace(/\.json$/, '');
  const bak = (n) => `${base}.bak${n}`;
  try {
    for (let n = generations; n >= 2; n--) { if (fs.existsSync(bak(n - 1))) fs.renameSync(bak(n - 1), bak(n)); }
    fs.copyFileSync(file, bak(1));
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

module.exports = { rotateBackups, writeSaveWithBackups, GENERATIONS };
