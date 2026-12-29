// Display names layer. Internal ids stay stable; swap `parody` to rename.
const REAL = {
  claude: 'Claude', codex: 'Codex', grok: 'Grok', gemini: 'Gemini',
};
const PARODY = {
  claude: 'Clod', codex: 'Codec', grok: 'Grock', gemini: 'Gemina',
};
export const BRANDING = { parody: true, real: REAL, parodyNames: PARODY };

export function displayName(id, parody = BRANDING.parody) {
  const table = parody ? PARODY : REAL;
  return table[id] ?? id;
}
