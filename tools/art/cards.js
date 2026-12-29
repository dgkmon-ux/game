// Original poker card art: 52 faces plus a back. Four-colour deck (distinct hue AND distinct suit shape) for colour-blind players.
// File names follow src/core/poker.js cardName(): rank char + suit char, e.g. As, Td, 7c.

const RANKS = '23456789TJQKA';
const SUITS = 'cdhs';
export const SUIT_COLOR = { c: '#2f9e44', d: '#1c7ed6', h: '#d6336c', s: '#1c2430' };
export const SUIT_NAME = { c: 'Clubs', d: 'Diamonds', h: 'Hearts', s: 'Spades' };
const SUIT_PATH = {
  s: 'M50 4C50 4 8 34 8 62C8 80 24 90 38 84C42 82 45 80 46 78C45 90 40 96 32 98L68 98C60 96 55 90 54 78C55 80 58 82 62 84C76 90 92 80 92 62C92 34 50 4 50 4Z',
  h: 'M50 94C20 70 6 52 6 34C6 18 18 6 33 6C41 6 47 11 50 19C53 11 59 6 67 6C82 6 94 18 94 34C94 52 80 70 50 94Z',
  d: 'M50 3L90 50L50 97L10 50Z',
  c: 'M50 4A20 20 0 0 0 36 38A20 20 0 1 0 46 70L40 97L60 97L54 70A20 20 0 1 0 64 38A20 20 0 0 0 50 4Z',
};
const suit = (s, x, y, size, rot = false) => `<path d="${SUIT_PATH[s]}" fill="${SUIT_COLOR[s]}" transform="translate(${x - size / 2} ${y - size / 2}) scale(${size / 100})${rot ? ` rotate(180 50 50)` : ''}"/>`;

const COLS = { l: 32, m: 50, r: 68 };
const PIPS = {
  2: [['m', 32], ['m', 108]], 3: [['m', 32], ['m', 70], ['m', 108]],
  4: [['l', 32], ['r', 32], ['l', 108], ['r', 108]], 5: [['l', 32], ['r', 32], ['m', 70], ['l', 108], ['r', 108]],
  6: [['l', 32], ['r', 32], ['l', 70], ['r', 70], ['l', 108], ['r', 108]],
  7: [['l', 32], ['r', 32], ['m', 51], ['l', 70], ['r', 70], ['l', 108], ['r', 108]],
  8: [['l', 32], ['r', 32], ['m', 51], ['l', 70], ['r', 70], ['m', 89], ['l', 108], ['r', 108]],
  9: [['l', 32], ['r', 32], ['l', 57], ['r', 57], ['m', 70], ['l', 83], ['r', 83], ['l', 108], ['r', 108]],
  10: [['l', 32], ['r', 32], ['m', 44], ['l', 57], ['r', 57], ['l', 83], ['r', 83], ['m', 96], ['l', 108], ['r', 108]],
};

function face(rank, s) {
  const c = SUIT_COLOR[s];
  const frame = `<rect x="24" y="24" width="52" height="92" rx="6" fill="${c}" fill-opacity=".1" stroke="${c}" stroke-width="2"/><path d="M24 70h52" stroke="${c}" stroke-opacity=".35" stroke-width="1.5"/>`;
  const half = (flip) => {
    const inner = rank === 'K'
      ? `<path d="M34 58l4-14 6 8 6-12 6 12 6-8 4 14z" fill="#ffd36b" stroke="${c}" stroke-width="2" stroke-linejoin="round"/><rect x="34" y="58" width="32" height="5" fill="${c}"/>`
      : rank === 'Q'
        ? `<path d="M34 60q16-26 32 0z" fill="#ffd36b" stroke="${c}" stroke-width="2" stroke-linejoin="round"/><circle cx="50" cy="40" r="5" fill="${c}"/><path d="M50 30l2 5h-4z" fill="#ffd36b"/>`
        : `<path d="M32 58c0-18 12-26 28-22l8-4-2 10c4 6 4 12 4 16z" fill="#ffd36b" stroke="${c}" stroke-width="2" stroke-linejoin="round"/><path d="M60 36l10-12" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`;
    return `<g ${flip ? 'transform="rotate(180 50 70)"' : ''}>${inner}</g>`;
  };
  return `${frame}${half(false)}${half(true)}${suit(s, 50, 70, 16)}`;
}

function cardSvg(rank, s) {
  const label = rank === 'T' ? '10' : rank;
  const fs = label.length > 1 ? 17 : 21;
  let center;
  if (rank === 'A') center = suit(s, 50, 70, 54);
  else if ('JQK'.includes(rank)) center = face(rank, s);
  else center = PIPS[rank === 'T' ? 10 : Number(rank)].map(([col, y]) => suit(s, COLS[col], y, 21, y > 70)).join('');
  const idx = (rot) => `<g ${rot ? 'transform="rotate(180 50 70)"' : ''}><text x="11" y="25" font-family="Georgia,'Times New Roman',serif" font-weight="700" font-size="${fs}" fill="${SUIT_COLOR[s]}" ${label.length > 1 ? 'letter-spacing="-1.5"' : ''}>${label}</text>${suit(s, 16, 36, 12)}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140" width="100" height="140" role="img" aria-label="${label} of ${SUIT_NAME[s]}"><defs><linearGradient id="p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e4e9f5"/></linearGradient></defs>
<rect x="2" y="2" width="96" height="136" rx="9" fill="url(#p)" stroke="#9aa6c4" stroke-width="2"/>${idx(false)}${idx(true)}${center}</svg>\n`;
}

function backSvg() {
  let lines = '';
  for (let i = -6; i < 14; i++) lines += `<path d="M${i * 10} 0l60 140" stroke="#3a4f86" stroke-width="1" opacity=".45"/><path d="M${i * 10 + 60} 0l-60 140" stroke="#3a4f86" stroke-width="1" opacity=".45"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140" width="100" height="140" role="img" aria-label="Card back"><defs><linearGradient id="bk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a2a55"/><stop offset="1" stop-color="#0b1022"/></linearGradient><clipPath id="cl"><rect x="8" y="8" width="84" height="124" rx="6"/></clipPath></defs>
<rect x="2" y="2" width="96" height="136" rx="9" fill="#f4f7ff" stroke="#9aa6c4" stroke-width="2"/><rect x="8" y="8" width="84" height="124" rx="6" fill="url(#bk)"/><g clip-path="url(#cl)">${lines}</g>
<rect x="8" y="8" width="84" height="124" rx="6" fill="none" stroke="#ffd36b" stroke-width="2"/>
<circle cx="50" cy="70" r="22" fill="#05060b" stroke="#ffd36b" stroke-width="3"/><ellipse cx="50" cy="70" rx="33" ry="11" fill="none" stroke="#ffd36b" stroke-width="3" transform="rotate(-25 50 70)"/><circle cx="50" cy="70" r="9" fill="#ffd36b"/></svg>\n`;
}

export function generate(emit) {
  for (const s of SUITS) for (const r of RANKS) emit(`cards/${r}${s}.svg`, cardSvg(r, s), 'Poker cards', `${r === 'T' ? '10' : r} of ${SUIT_NAME[s]}`);
  emit('cards/back.svg', backSvg(), 'Poker cards', 'Card back');
}
