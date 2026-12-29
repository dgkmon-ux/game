// Original single-stroke letterforms, so no text in the shipped art depends on a font (and none needs a font license).
// Each glyph is a list of polylines on a 4 wide by 6 tall grid (y grows downward, baseline at y=6).
// textPath() returns one <path> with round caps and joins. Lowercase input is drawn as capitals.
const G = {
  A: [[[0, 6], [0, 2], [2, 0], [4, 2], [4, 6]], [[0, 3.5], [4, 3.5]]],
  B: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 4], [3, 3], [0, 3]], [[0, 0], [3, 0], [4, 1], [4, 2], [3, 3]]],
  C: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5]]],
  D: [[[0, 0], [0, 6], [2, 6], [4, 4], [4, 2], [2, 0], [0, 0]]],
  E: [[[4, 0], [0, 0], [0, 6], [4, 6]], [[0, 3], [3, 3]]],
  F: [[[4, 0], [0, 0], [0, 6]], [[0, 3], [3, 3]]],
  G: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 3], [2, 3]]],
  H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
  I: [[[1, 0], [3, 0]], [[2, 0], [2, 6]], [[1, 6], [3, 6]]],
  J: [[[4, 0], [4, 5], [3, 6], [1, 6], [0, 5]]],
  K: [[[0, 0], [0, 6]], [[4, 0], [0, 3.5]], [[1.5, 2.5], [4, 6]]],
  L: [[[0, 0], [0, 6], [4, 6]]],
  M: [[[0, 6], [0, 0], [2, 3], [4, 0], [4, 6]]],
  N: [[[0, 6], [0, 0], [4, 6], [4, 0]]],
  O: [[[1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0]]],
  P: [[[0, 6], [0, 0], [3, 0], [4, 1], [4, 2], [3, 3], [0, 3]]],
  Q: [[[1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0]], [[2.5, 4.5], [4, 6.5]]],
  R: [[[0, 6], [0, 0], [3, 0], [4, 1], [4, 2], [3, 3], [0, 3]], [[2, 3], [4, 6]]],
  S: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 2], [1, 3], [3, 3], [4, 4], [4, 5], [3, 6], [1, 6], [0, 5]]],
  T: [[[0, 0], [4, 0]], [[2, 0], [2, 6]]],
  U: [[[0, 0], [0, 5], [1, 6], [3, 6], [4, 5], [4, 0]]],
  V: [[[0, 0], [2, 6], [4, 0]]],
  W: [[[0, 0], [1, 6], [2, 3], [3, 6], [4, 0]]],
  X: [[[0, 0], [4, 6]], [[4, 0], [0, 6]]],
  Y: [[[0, 0], [2, 3], [4, 0]], [[2, 3], [2, 6]]],
  Z: [[[0, 0], [4, 0], [0, 6], [4, 6]]],
  0: [[[1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0]]],
  1: [[[1, 1], [2, 0], [2, 6]], [[1, 6], [3, 6]]],
  2: [[[0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [0, 6], [4, 6]]],
  3: [[[0, 0], [4, 0], [2, 2.5], [3, 3], [4, 4], [4, 5], [3, 6], [1, 6], [0, 5]]],
  4: [[[3, 6], [3, 0], [0, 4], [4, 4]]],
  5: [[[4, 0], [0, 0], [0, 3], [3, 3], [4, 4], [4, 5], [3, 6], [1, 6], [0, 5]]],
  6: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3], [0, 3]]],
  7: [[[0, 0], [4, 0], [1.5, 6]]],
  8: [[[1, 0], [3, 0], [4, 1], [4, 2], [3, 3], [1, 3], [0, 2], [0, 1], [1, 0]], [[1, 3], [0, 4], [0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3]]],
  9: [[[0, 5], [1, 6], [3, 6], [4, 5], [4, 1], [3, 0], [1, 0], [0, 1], [0, 2], [1, 3], [4, 3]]],
  '.': [[[2, 5.85], [2, 6]]],
  ',': [[[2, 6], [1.5, 7.3]]],
  ' ': [],
};
const r2 = (n) => Math.round(n * 100) / 100;

/** Width in px of `text` at cap height `size`, with extra `tracking` px between letters. */
export function textWidth(text, { size, tracking = 0 }) {
  const k = size / 6;
  let w = 0;
  for (const ch of String(text).toUpperCase()) w += (ch === ' ' ? 3 : 5) * k + tracking;
  return Math.max(0, w - tracking - k); // drop the trailing gap
}

/**
 * Draws `text` as stroked outlines. `y` is the baseline, `size` the cap height in px, `weight` the stroke width as a
 * fraction of size. `maxWidth` shrinks the text (tracking and size together) so it never overflows its art.
 */
export function textPath(text, { x, y, size, tracking = 0, weight = 0.14, anchor = 'start', fill = '#fff', opacity = null, maxWidth = Infinity }) {
  let s = size; let t = tracking;
  const w0 = textWidth(text, { size: s, tracking: t });
  if (w0 > maxWidth) { const f = maxWidth / w0; s *= f; t *= f; }
  const k = s / 6;
  const w = textWidth(text, { size: s, tracking: t });
  let cx = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
  const segs = [];
  for (const raw of String(text).toUpperCase()) {
    const glyph = G[raw];
    if (!glyph) throw new Error(`no glyph for "${raw}"`);
    for (const line of glyph) segs.push(`M${line.map(([px, py]) => `${r2(cx + px * k)} ${r2(y - (6 - py) * k)}`).join('L')}`);
    cx += (raw === ' ' ? 3 : 5) * k + t;
  }
  return `<path d="${segs.join('')}" fill="none" stroke="${fill}" stroke-width="${r2(Math.max(0.6, s * weight))}" stroke-linecap="round" stroke-linejoin="round"${opacity !== null ? ` opacity="${opacity}"` : ''}/>`;
}

export const GLYPHS = Object.keys(G);
