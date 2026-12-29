// Original icon art: sectors, upgrade branches, resources, slot symbols, achievement badges, rival avatars, UI bits.
import { textPath } from './glyphs.js';
import { ACHIEVEMENTS } from '../../src/data/achievements.js';

// 64 x 64 glyph tiles share one drawing language: dark gradient tile, hue border, white glyph with hue accents.

const W = '#f4f7ff';
const sw = (c, w = 4) => `fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;

/** Glyph drawings in a 64 box. h = hue (accent colour). */
export const GLYPHS = {
  headset: (h) => `<path d="M16 37V31a16 16 0 0 1 32 0v6" ${sw(W)}/><rect x="11" y="33" width="9" height="15" rx="4" fill="${h}"/><rect x="44" y="33" width="9" height="15" rx="4" fill="${h}"/><path d="M48 46q0 8-14 8" ${sw(W, 3)}/><circle cx="33" cy="54" r="3.5" fill="${W}"/>`,
  grid: (h) => `<rect x="14" y="14" width="36" height="36" rx="5" ${sw(W, 3)}/><rect x="14" y="14" width="36" height="9" rx="4" fill="${h}"/><path d="M26 14v36M38 14v36M14 32h36M14 41h36" stroke="${W}" stroke-width="2" stroke-opacity=".8"/>`,
  code: (h) => `<path d="M25 20L12 32l13 12M39 20l13 12-13 12" ${sw(W, 5)}/><path d="M36 17l-8 30" ${sw(h, 4)}/>`,
  megaphone: (h) => `<path d="M12 27h10l20-11v32L22 37H12z" fill="${W}"/><rect x="17" y="37" width="7" height="13" rx="3" fill="${h}"/><path d="M47 25q6 7 0 14M52 20q10 12 0 24" ${sw(h, 3)}/>`,
  coin: (h) => `<circle cx="32" cy="32" r="19" fill="${h}" stroke="${W}" stroke-width="3"/><path d="M38 25c-2-4-13-4-13 2s13 3 13 9-11 6-14 2M32 19v26" ${sw('#1a1f2e', 4)}/>`,
  scales: (h) => `<path d="M32 13v37M21 51h22M15 22h34" ${sw(W, 4)}/><path d="M15 22l-7 15h14zM49 22l-7 15h14z" fill="${h}" stroke="${W}" stroke-width="2.5" stroke-linejoin="round"/><circle cx="32" cy="13" r="3.5" fill="${W}"/>`,
  truck: (h) => `<rect x="9" y="20" width="27" height="22" rx="3" fill="${W}"/><path d="M36 27h10l9 9v6H36z" fill="${h}"/><circle cx="20" cy="46" r="6" fill="#1a1f2e" stroke="${W}" stroke-width="3"/><circle cx="46" cy="46" r="6" fill="#1a1f2e" stroke="${W}" stroke-width="3"/><path d="M15 28h14M15 34h9" stroke="#1a1f2e" stroke-width="3" stroke-linecap="round"/>`,
  tie: (h) => `<path d="M26 14h12l-3 8h-6z" fill="${W}"/><path d="M29 22h6l6 26-9 7-9-7z" fill="${h}" stroke="${W}" stroke-width="2.5" stroke-linejoin="round"/><path d="M18 14l8 0M38 14l8 0" ${sw(W, 3)}/>`,
  rack: (h) => `${[0, 1, 2].map((i) => `<rect x="12" y="${12 + i * 14}" width="40" height="11" rx="3.5" ${sw(W, 3)}/><circle cx="20" cy="${17.5 + i * 14}" r="2.2" fill="${h}"/><path d="M30 ${17.5 + i * 14}h16" stroke="${W}" stroke-opacity=".6" stroke-width="2.5" stroke-linecap="round"/>`).join('')}`,
  gear: (h) => `${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="29" y="9" width="6" height="10" rx="2" fill="${W}" transform="rotate(${i * 45} 32 32)"/>`).join('')}<circle cx="32" cy="32" r="17" fill="${W}"/><circle cx="32" cy="32" r="7" fill="#1a1f2e"/><circle cx="32" cy="32" r="3" fill="${h}"/>`,
  shield: (h) => `<path d="M32 10l18 7v14c0 13-8 19-18 24-10-5-18-11-18-24V17z" fill="${h}" stroke="${W}" stroke-width="3" stroke-linejoin="round"/><path d="M23 32l7 7 12-14" ${sw(W, 5)}/>`,
  spiral: (h) => `<ellipse cx="32" cy="32" rx="25" ry="9" ${sw(h, 4)} transform="rotate(-25 32 32)"/><circle cx="32" cy="32" r="12" fill="#05060b" stroke="${W}" stroke-width="2.5"/><path d="M32 32m-5 0a5 5 0 1 1 5 5" ${sw(W, 2.5)}/><path d="M10 40q14 10 36-8" ${sw(W, 2)} opacity=".6"/>`,
  banknote: (h) => `<rect x="9" y="19" width="46" height="26" rx="4" fill="${h}" stroke="${W}" stroke-width="3"/><circle cx="32" cy="32" r="7" ${sw(W, 3)}/><circle cx="17" cy="32" r="2.5" fill="${W}"/><circle cx="47" cy="32" r="2.5" fill="${W}"/>`,
  chip: (h) => `${[0, 1, 2, 3].map((i) => `<path d="M${24 + i * 5.3} 9v8M${24 + i * 5.3} 47v8M9 ${24 + i * 5.3}h8M47 ${24 + i * 5.3}h8" stroke="${W}" stroke-width="3" stroke-linecap="round"/>`).join('')}<rect x="17" y="17" width="30" height="30" rx="5" fill="${h}" stroke="${W}" stroke-width="3"/><rect x="25" y="25" width="14" height="14" rx="2" fill="#1a1f2e"/>`,
  db: (h) => `<ellipse cx="32" cy="17" rx="18" ry="7" fill="${W}"/><path d="M14 17v28c0 4 8 7 18 7s18-3 18-7V17" fill="${h}" stroke="${W}" stroke-width="3"/><path d="M14 31c0 4 8 7 18 7s18-3 18-7" ${sw(W, 2.5)}/>`,
  flame: (h) => `<path d="M32 8c3 10 15 15 15 29a15 15 0 0 1-30 0c0-7 4-10 6-15 3 3 3 6 4 8 2-7 2-14 5-22z" fill="${h}" stroke="${W}" stroke-width="3" stroke-linejoin="round"/><path d="M32 54a7 7 0 0 1-7-7c0-5 5-7 7-12 3 4 7 7 7 12a7 7 0 0 1-7 7z" fill="${W}" opacity=".85"/>`,
  pitchfork: (h) => `<path d="M32 22v34" ${sw(W, 4)}/><path d="M16 12v14q0 8 16 8t16-8V12M32 12v22" ${sw(h, 4)}/><path d="M16 12l-3 4M32 12v-2M48 12l3 4" ${sw(W, 3)}/>`,
  thermo: (h) => `<rect x="26" y="9" width="12" height="35" rx="6" fill="${W}"/><circle cx="32" cy="46" r="10" fill="${h}" stroke="${W}" stroke-width="3"/><rect x="29.5" y="20" width="5" height="26" rx="2.5" fill="${h}"/><path d="M42 16h8M42 24h6M42 32h8" stroke="${W}" stroke-width="2.5" stroke-linecap="round"/>`,
  rocket: (h) => `<path d="M32 8c9 6 12 16 10 28H22C20 24 23 14 32 8z" fill="${W}"/><circle cx="32" cy="26" r="5" fill="${h}"/><path d="M22 36l-8 8 3 5 7-3zM42 36l8 8-3 5-7-3z" fill="${h}"/><path d="M27 40q5 14 10 0z" fill="#ffb347"/>`,
  weight: (h) => `<path d="M24 26l-8 22h32l-8-22z" fill="${h}" stroke="${W}" stroke-width="3" stroke-linejoin="round"/><path d="M25 26a7 7 0 0 1 14 0" ${sw(W, 4)}/><path d="M24 38h16" stroke="${W}" stroke-width="3" stroke-linecap="round" opacity=".8"/>`,
  stamp: (h) => `<rect x="12" y="40" width="40" height="9" rx="3" fill="${W}"/><path d="M24 40V28a8 8 0 1 1 16 0v12z" fill="${h}" stroke="${W}" stroke-width="3" stroke-linejoin="round"/><path d="M14 54h36" ${sw(h, 3)}/>`,
  zoo: (h) => `${[[14, 14], [36, 14], [14, 36], [36, 36]].map(([x, y], i) => `<rect x="${x}" y="${y}" width="15" height="15" rx="4" fill="${i % 2 ? h : W}"/>`).join('')}`,
  office: (h) => `<rect x="14" y="12" width="36" height="42" rx="3" ${sw(W, 3)}/>${[0, 1, 2].map((r) => [0, 1].map((c) => `<rect x="${21 + c * 14}" y="${19 + r * 11}" width="8" height="6" rx="1" fill="${(r + c) % 2 ? '#2b3550' : h}"/>`).join('')).join('')}<rect x="27" y="44" width="10" height="10" fill="${W}"/>`,
  cards: (h) => `<rect x="14" y="14" width="26" height="36" rx="4" fill="${W}" transform="rotate(-12 27 32)"/><rect x="26" y="14" width="26" height="36" rx="4" fill="${h}" stroke="${W}" stroke-width="2.5" transform="rotate(10 39 32)"/><path d="M39 26l5 6-5 6-5-6z" fill="${W}" transform="rotate(10 39 32)"/>`,
  jackpot: (h) => `<path d="M32 6l7 16 17 2-13 11 4 17-15-9-15 9 4-17L8 24l17-2z" fill="${h}" stroke="${W}" stroke-width="3" stroke-linejoin="round"/><path d="M26 27h12l-8 16" ${sw('#1a1f2e', 4)}/>`,
  clover: (h) => `${[[24, 24], [40, 24], [24, 40], [40, 40]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="${h}" stroke="${W}" stroke-width="2.5"/>`).join('')}<path d="M32 32L44 54" ${sw(W, 4)}/>`,
  reboot: (h) => `<path d="M48 22a19 19 0 1 0 3 14" ${sw(W, 5)}/><path d="M50 10v14H36z" fill="${h}"/>`,
  globe: (h) => `<circle cx="32" cy="32" r="21" fill="#17335c" stroke="${W}" stroke-width="3"/><path d="M14 28c8-4 8 4 16 0s8 4 14 0M20 44c8-4 10 2 24-2" ${sw('#3bbf74', 4)}/><path d="M36 11l-6 14 8 6-9 10 5 12" ${sw(h, 3.5)}/>`,
  bank: (h) => `<path d="M10 24L32 10l22 14z" fill="${h}" stroke="${W}" stroke-width="2.5" stroke-linejoin="round"/>${[0, 1, 2, 3].map((i) => `<rect x="${14 + i * 10}" y="28" width="6" height="19" fill="${W}"/>`).join('')}<rect x="9" y="49" width="46" height="6" rx="2" fill="${W}"/>`,
  gavel: (h) => `<rect x="14" y="14" width="26" height="14" rx="4" fill="${h}" stroke="${W}" stroke-width="3" transform="rotate(35 27 21)"/><path d="M34 32l16 16" ${sw(W, 6)}/><rect x="10" y="50" width="26" height="6" rx="3" fill="${W}"/>`,
  trophy: (h) => `<path d="M20 12h24v14c0 9-6 14-12 14s-12-5-12-14z" fill="${h}" stroke="${W}" stroke-width="3" stroke-linejoin="round"/><path d="M20 16h-8c0 8 3 12 9 13M44 16h8c0 8-3 12-9 13" ${sw(W, 3)}/><path d="M32 40v8M22 52h20" ${sw(W, 4)}/>`,
};
GLYPHS.fist = GLYPHS.pitchfork;

function tile(glyph, hue, uid, extra = '') {
  return `<defs><linearGradient id="${uid}t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hue}" stop-opacity=".38"/><stop offset="1" stop-color="#0b0f1a"/></linearGradient></defs>
<rect x="2" y="2" width="60" height="60" rx="14" fill="#0e1424"/><rect x="2" y="2" width="60" height="60" rx="14" fill="url(#${uid}t)" stroke="${hue}" stroke-width="2.5"/>
<path d="M10 9h30" stroke="#fff" stroke-opacity=".18" stroke-width="3" stroke-linecap="round"/>${GLYPHS[glyph](hue)}${extra}`;
}
const svg64 = (inner, label) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="${label}">${inner}</svg>\n`;

export const SECTOR_ART = {
  support: ['headset', '#56b4e9'], admin: ['grid', '#8fd3c4'], tech: ['code', '#3dffa2'], marketing: ['megaphone', '#ff7aa8'],
  finance: ['coin', '#ffd36b'], legal: ['scales', '#c9a2ff'], logistics: ['truck', '#f4a261'], exec: ['tie', '#ff5d5d'],
};
export const BRANCH_ART = { infrastructure: ['rack', '#56b4e9'], tools: ['gear', '#3dffa2'], alignment: ['shield', '#c9a2ff'], singularity: ['spiral', '#ffd36b'] };
export const RESOURCE_ART = {
  cash: ['banknote', '#3dd68c'], compute: ['chip', '#56b4e9'], data: ['db', '#c9a2ff'], hype: ['flame', '#ff9f43'],
  unrest: ['pitchfork', '#ff6b6b'], heat: ['thermo', '#ff7a45'], progress: ['rocket', '#ffd36b'], weights: ['weight', '#8fd3c4'],
};

// ---------------------------------------------------------------- slot symbols (128 box)
const frame = (uid, c1, c2, glow) => `<defs><radialGradient id="${uid}bg" cx=".5" cy=".35" r=".9"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient></defs><rect x="4" y="4" width="120" height="120" rx="22" fill="url(#${uid}bg)" stroke="${glow}" stroke-width="3"/><path d="M18 14h54" stroke="#fff" stroke-opacity=".22" stroke-width="5" stroke-linecap="round"/>`;
export const SLOT_ART = {
  token: (u) => `${frame(u, '#3a2f12', '#14100a', '#ffd36b')}<defs><linearGradient id="${u}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset=".5" stop-color="#ffc940"/><stop offset="1" stop-color="#b9770e"/></linearGradient></defs><path d="M64 20l37 21v42l-37 21-37-21V41z" fill="url(#${u}g)" stroke="#fff3b0" stroke-width="3" stroke-linejoin="round"/><path d="M64 34l25 14v32l-25 14-25-14V48z" fill="none" stroke="#8a5a0b" stroke-width="3"/><path d="M52 52h24M64 52v26" stroke="#7a4c08" stroke-width="7" stroke-linecap="round"/><circle cx="90" cy="34" r="3" fill="#fff"/>`,
  gpu: (u) => `${frame(u, '#12351f', '#08110c', '#3dffa2')}<rect x="12" y="38" width="104" height="54" rx="7" fill="#0f2a1c" stroke="#3dffa2" stroke-width="3"/>${[44, 84].map((cx) => `<circle cx="${cx}" cy="65" r="19" fill="#06130c" stroke="#7dffc4" stroke-width="3"/>${[0, 1, 2, 3, 4].map((i) => `<path d="M${cx} ${65}q10-4 9-17q-10 4-9 17z" fill="#3dffa2" transform="rotate(${i * 72} ${cx} 65)"/>`).join('')}<circle cx="${cx}" cy="65" r="4" fill="#0f2a1c"/>`).join('')}<path d="M20 92v8M34 92v8M48 92v8M62 92v8M76 92v8M90 92v8M104 92v8" stroke="#ffd36b" stroke-width="4" stroke-linecap="round"/><rect x="100" y="42" width="12" height="6" rx="2" fill="#3dffa2"/>`,
  prompt: (u) => `${frame(u, '#14284d', '#080f1f', '#56b4e9')}<path d="M20 28h88a8 8 0 0 1 8 8v40a8 8 0 0 1-8 8H58L38 104V84h-18a8 8 0 0 1-8-8V36a8 8 0 0 1 8-8z" fill="#1c3a6e" stroke="#8fc7ff" stroke-width="3" stroke-linejoin="round"/><path d="M30 46l12 8-12 8" fill="none" stroke="#56b4e9" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><rect x="50" y="60" width="26" height="6" rx="3" fill="#8fc7ff"/><rect x="84" y="46" width="12" height="20" fill="#fff"/><path d="M50 74h30" stroke="#8fc7ff" stroke-opacity=".5" stroke-width="4" stroke-linecap="round"/>`,
  hallucination: (u) => `${frame(u, '#3a1a4d', '#10081a', '#c9a2ff')}<path d="M34 100V70q-2-8 6-8h8V40q0-5 5-5t5 5v20h4V32q0-5 5-5t5 5v28h4V36q0-5 5-5t5 5v26h4V44q0-5 5-5t5 5v40q0 20-22 20H52q-18 0-18-4z" fill="#f2c9a5" stroke="#7b4a2b" stroke-width="3" stroke-linejoin="round" transform="translate(-6 -4)"/><path d="M26 66q-6-8 2-12l10 10z" fill="#f2c9a5" stroke="#7b4a2b" stroke-width="3" stroke-linejoin="round"/><path d="M106 70q8-4 10 2l-8 8z" fill="#f2c9a5" stroke="#7b4a2b" stroke-width="3" stroke-linejoin="round"/><circle cx="64" cy="82" r="7" fill="#fff"/><circle cx="64" cy="82" r="3" fill="#6f2dbd"/><path d="M36 106q-2 10 2 14M92 106q-3 8 0 14" stroke="#c9a2ff" stroke-width="4" stroke-linecap="round"/>`,
  agi: (u) => `${frame(u, '#4a1d3a', '#12060e', '#ff7aa8')}<defs><radialGradient id="${u}b" cx=".5" cy=".4" r=".6"><stop offset="0" stop-color="#fff7d6"/><stop offset="1" stop-color="#ffb347"/></radialGradient></defs><circle cx="64" cy="54" r="30" fill="url(#${u}b)" stroke="#fff" stroke-width="3"/><path d="M52 66q4-12 12-4t12-4M64 50v14" stroke="#b9560b" stroke-width="4" fill="none" stroke-linecap="round"/><rect x="52" y="84" width="24" height="12" rx="4" fill="#cfd6e6"/><path d="M56 98h16" stroke="#cfd6e6" stroke-width="5" stroke-linecap="round"/><path d="M64 14v-6M30 26l-5-4M98 26l5-4M20 54h-6M108 54h6" stroke="#ffe08a" stroke-width="4" stroke-linecap="round"/><rect x="18" y="98" width="92" height="20" rx="5" fill="#ff5d8f" stroke="#fff" stroke-width="2"/><path d="M30 108h14M54 104v8M62 104v8M70 104v8M84 104h12" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
  singularity: (u) => `${frame(u, '#2a1608', '#050309', '#ffd36b')}<defs><radialGradient id="${u}d" cx=".5" cy=".5" r=".5"><stop offset=".55" stop-color="#ffefb0"/><stop offset=".75" stop-color="#ff9f1a"/><stop offset="1" stop-color="#7a1e00" stop-opacity="0"/></radialGradient></defs><ellipse cx="64" cy="64" rx="52" ry="19" fill="url(#${u}d)" transform="rotate(-18 64 64)"/><circle cx="64" cy="64" r="25" fill="#030207" stroke="#ffe9a8" stroke-width="3"/><path d="M26 74q38 28 78-18" fill="none" stroke="#ffefb0" stroke-width="4" stroke-linecap="round"/><ellipse cx="64" cy="64" rx="52" ry="19" fill="none" stroke="#ffd36b" stroke-width="2.5" stroke-dasharray="3 7" transform="rotate(-18 64 64)"/><path d="M96 24l3 7 7 3-7 3-3 7-3-7-7-3 7-3zM26 98l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fff6c8"/>`,
};

// ---------------------------------------------------------------- achievement badges and misc UI
export const BADGE_HUE = {
  first_prompt: '#56b4e9', first_layoff: '#ff7a45', all_models: '#c9a2ff', sector_tech: '#3dffa2', sector_all: '#8fd3c4', poker_win: '#ff7aa8',
  slots_jackpot: '#ffd36b', pity: '#7be0a8', unrest_max: '#ff6b6b', reboot: '#56b4e9', end_doom: '#ff3b5c', end_bailout: '#ffd36b',
  end_regulated: '#c9a2ff', end_uprising: '#ff9f43', all_endings: '#ffd36b',
};
export function badge(glyph, hue, uid) {
  return `<defs><linearGradient id="${uid}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hue}"/><stop offset="1" stop-color="#0b0f1a"/></linearGradient></defs>
<path d="M32 3l25 14.5v29L32 61 7 46.5v-29z" fill="url(#${uid}g)" stroke="#f4f7ff" stroke-width="2.5" stroke-linejoin="round"/>
<path d="M32 8l20 11.5v25L32 56 12 44.5v-25z" fill="#0b0f1a" fill-opacity=".72" stroke="${hue}" stroke-width="1.5"/>
<g transform="translate(10 10) scale(.66)">${GLYPHS[glyph](hue)}</g>`;
}

export function rivalAvatar(id) {
  const base = `<defs><linearGradient id="${id}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c2a4a"/><stop offset="1" stop-color="#0b0f1a"/></linearGradient></defs><rect x="2" y="2" width="92" height="92" rx="18" fill="url(#${id}bg)" stroke="#3a4a72" stroke-width="2.5"/>`;
  if (id === 'megacorp') return `${base}<path d="M14 94c2-22 16-30 34-30s32 8 34 30z" fill="#2c3550"/><path d="M48 66l-8 8 8 20 8-20z" fill="#e9eefc"/><path d="M48 70l-4 6 4 14 4-14z" fill="#ff5d5d"/><path d="M30 30l18-12 18 12v26l-18 10-18-10z" fill="#9fb4d8" stroke="#e9eefc" stroke-width="3" stroke-linejoin="round"/><path d="M30 30l18 10 18-10M48 40v26" stroke="#e9eefc" stroke-width="2.5" fill="none"/><path d="M36 48h10M52 48h10" stroke="#0b0f1a" stroke-width="4" stroke-linecap="round"/>`;
  if (id === 'initech') return `${base}<path d="M14 94c2-22 16-28 34-28s32 6 34 28z" fill="#6b7aa3"/><path d="M44 68h8l2 26h-12z" fill="#ffd36b"/><circle cx="48" cy="42" r="21" fill="#f2c9a5"/><path d="M27 38q2-20 21-20t21 20q-10-8-21-8t-21 8z" fill="#5b3a22"/><circle cx="40" cy="44" r="7" fill="#fff" stroke="#222" stroke-width="2.5"/><circle cx="56" cy="44" r="7" fill="#fff" stroke="#222" stroke-width="2.5"/><path d="M47 44h2" stroke="#222" stroke-width="2.5"/><circle cx="40" cy="44" r="2" fill="#222"/><circle cx="56" cy="44" r="2" fill="#222"/><path d="M40 56q8 5 16 0" stroke="#7b3b2b" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  return `${base}<path d="M14 94c2-22 16-28 34-28s32 6 34 28z" fill="#3b2a4f"/><path d="M40 66l8 10 8-10z" fill="#e9eefc"/><circle cx="48" cy="40" r="23" fill="#1c6dd0"/><path d="M30 34q10 4 14-6 8 6 14 2 6 10 12 10M28 48q12-4 16 6 10-2 14-8 8 4 12 2" fill="none" stroke="#3bbf74" stroke-width="5" stroke-linejoin="round"/><path d="M36 38l8 3M60 38l-8 3" stroke="#0b0f1a" stroke-width="4" stroke-linecap="round"/><path d="M36 52q12 10 24 0" fill="#0b0f1a"/><path d="M40 53l3 4 3-4M50 53l3 4 3-4" fill="#fff"/>`;
}

function generateBase(emit) {
  for (const [id, [g, hue]] of Object.entries(SECTOR_ART)) emit(`sectors/${id}.svg`, svg64(tile(g, hue, 's'), id), 'Sector icons', `${id} sector icon`);
  for (const [id, [g, hue]] of Object.entries(BRANCH_ART)) emit(`upgrades/${id}.svg`, svg64(tile(g, hue, 'u'), id), 'Upgrade branch icons', `${id} upgrade branch icon`);
  for (const [id, [g, hue]] of Object.entries(RESOURCE_ART)) emit(`resources/${id}.svg`, svg64(tile(g, hue, 'r'), id), 'Resource icons', `${id} resource icon`);
  for (const [id, fn] of Object.entries(SLOT_ART)) emit(`slots/${id}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128" role="img" aria-label="${id}">${fn('x')}</svg>\n`, 'Slot symbols', `Token Slots symbol ${id}`);
}

export function generate(emit) {
  generateBase(emit);
  for (const a of ACHIEVEMENTS) emit(`achievements/${a.id}.svg`, svg64(badge(a.icon, BADGE_HUE[a.id], 'b'), a.name), 'Achievement icons', `${a.name} badge (grayscale applied in UI for the locked variant)`);
  for (const id of ['megacorp', 'initech', 'globex']) emit(`rivals/${id}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96" role="img" aria-label="${id}">${rivalAvatar(id)}</svg>\n`, 'Poker rival avatars', `${id} rival portrait`);
  emit('ui/lock.svg', svg64(`<rect x="14" y="28" width="36" height="28" rx="6" fill="#2b3550" stroke="#8a93a8" stroke-width="3"/><path d="M22 28v-6a10 10 0 0 1 20 0v6" fill="none" stroke="#8a93a8" stroke-width="5" stroke-linecap="round"/><circle cx="32" cy="42" r="4" fill="#8a93a8"/>`, 'locked'), 'UI pieces', 'Padlock for locked content');
  emit('ui/stamp_laidoff.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 90" width="240" height="90" role="img" aria-label="Laid off stamp"><g transform="rotate(-8 120 45)" fill="none" stroke="#ff3b5c" stroke-width="5"><rect x="8" y="8" width="224" height="74" rx="8"/><rect x="15" y="15" width="210" height="60" rx="5" stroke-width="2"/></g>${textPath('LAID OFF', { x: 120, y: 58, size: 29, tracking: 5, weight: 0.2, anchor: 'middle', fill: '#ff3b5c', maxWidth: 176 }).replace('/>', ' transform="rotate(-8 120 45)"/>')}</svg>\n`, 'UI pieces', 'Layoff stamp animation graphic');
  emit('ui/spark.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32"><path d="M16 2Q16 16 30 16Q16 16 16 30Q16 16 2 16Q16 16 16 2Z" fill="#ffe9a8"/></svg>\n`, 'UI pieces', 'Sparkle particle');
}
