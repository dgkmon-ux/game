// Asset URL helpers. Paths are relative to this module so they work from src/ui and from dist/src/ui.
import { cardName } from '../core/poker.js';

const BASE = new URL('../../assets/art/', import.meta.url).href;
const u = (rel) => `${BASE}${rel}`;

export const MODEL_STATES = ['idle', 'working', 'glitching', 'triumphant'];

export const art = {
  // still: the reduced-motion variant with every animation disabled inside the SVG.
  model: (id, state = 'idle', still = false) => u(`models/${id}_${state}${still ? '_still' : ''}.svg`),
  sector: (id) => u(`sectors/${id}.svg`),
  branch: (id) => u(`upgrades/${id}.svg`),
  resource: (id) => u(`resources/${id}.svg`),
  slot: (id) => u(`slots/${id}.svg`),
  card: (c) => u(`cards/${cardName(c)}.svg`),
  cardBack: () => u('cards/back.svg'),
  rival: (id) => u(`rivals/${id}.svg`),
  achievement: (id) => u(`achievements/${id}.svg`),
  ui: (name) => u(`ui/${name}.svg`),
  brand: (name) => u(`brand/${name}.svg`),
};

/** Every art path (relative to assets/art) the UI can request for the given data. Used by the build check and tests. */
export function referencedArt(data) {
  const out = new Set();
  const rel = (url) => url.slice(BASE.length);
  for (const m of data.models) for (const s of MODEL_STATES) for (const still of [false, true]) out.add(rel(art.model(m.id, s, still)));
  for (const s of data.sectors) out.add(rel(art.sector(s.id)));
  for (const b of new Set(data.upgrades.map((x) => x.branch))) out.add(rel(art.branch(b)));
  for (const r of ['cash', 'compute', 'data', 'hype', 'unrest', 'heat', 'progress', 'weights']) out.add(rel(art.resource(r)));
  for (const id of ['token', 'gpu', 'prompt', 'hallucination', 'agi', 'singularity']) out.add(rel(art.slot(id)));
  for (let c = 0; c < 52; c++) out.add(rel(art.card(c)));
  out.add(rel(art.cardBack()));
  for (const id of ['megacorp', 'initech', 'globex']) out.add(rel(art.rival(id)));
  for (const a of data.achievements) out.add(rel(art.achievement(a.id)));
  for (const n of ['lock', 'stamp_laidoff', 'spark']) out.add(rel(art.ui(n)));
  for (const n of ['logo', 'icon']) out.add(rel(art.brand(n)));
  return [...out].sort();
}
