// Brand art: logo, app icon, and Steam capsule mockups (616x353, 460x215, 231x87, 600x900, 3840x1240).
import { CHAR_CSS, characterInner } from './chars.js';

export const BRAND = { title: 'SINGULARITY INC.', tagline: 'Automate everyone. Then everything.', sub: 'A satirical idle game about AI, layoffs and the end of the world.' };

/** Eclipse emblem centred at cx,cy with radius r. */
function emblem(cx, cy, r, u) {
  return `<defs><radialGradient id="${u}e" cx=".5" cy=".5" r=".5"><stop offset=".6" stop-color="#ffefb0"/><stop offset=".8" stop-color="#ff9f1a"/><stop offset="1" stop-color="#ff3b5c" stop-opacity="0"/></radialGradient></defs>
<g transform="translate(${cx} ${cy}) scale(${r / 50})"><circle r="50" fill="url(#${u}e)" opacity=".85"/><circle r="31" fill="#05060b" stroke="#ffe9a8" stroke-width="3"/>
<path d="M-24 22h8v-12h6v12h6v-22h8v22h6v-8h8v8h8" stroke="#ffd36b" stroke-width="3" fill="none" stroke-linejoin="round" transform="translate(-0 0) scale(.9)"/>
<ellipse rx="46" ry="12" fill="none" stroke="#ffd36b" stroke-width="3" transform="rotate(-22)"/></g>`;
}

function skyline(w, h, y0, seed = 3, color = '#070a14', lit = '#ffd36b') {
  let out = ''; let x = 0; let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  while (x < w) {
    const bw = 28 + rnd() * 60; const bh = 40 + rnd() * h * 0.55;
    out += `<rect x="${x.toFixed(0)}" y="${(y0 - bh).toFixed(0)}" width="${bw.toFixed(0)}" height="${(bh + 200).toFixed(0)}" fill="${color}"/>`;
    for (let wy = y0 - bh + 8; wy < y0 - 6; wy += 14) for (let wx = x + 6; wx < x + bw - 8; wx += 12) if (rnd() > 0.72) out += `<rect x="${wx.toFixed(0)}" y="${wy.toFixed(0)}" width="5" height="7" fill="${lit}" opacity="${(0.3 + rnd() * 0.6).toFixed(2)}"/>`;
    x += bw + 2 + rnd() * 6;
  }
  return out;
}

function backdrop(w, h, u, horizon = 0.78) {
  const stars = Array.from({ length: Math.round(w * h / 9000) }, (_, i) => `<circle cx="${((i * 977) % w)}" cy="${((i * 613) % (h * 0.6)).toFixed(0)}" r="${i % 5 === 0 ? 1.6 : 0.9}" fill="#fff" opacity="${0.25 + (i % 4) * 0.15}"/>`).join('');
  return `<defs><linearGradient id="${u}sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070a18"/><stop offset=".55" stop-color="#1a1740"/><stop offset=".85" stop-color="#6a1f4d"/><stop offset="1" stop-color="#ff5a3c"/></linearGradient>
<radialGradient id="${u}halo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff9f1a" stop-opacity=".55"/><stop offset="1" stop-color="#ff9f1a" stop-opacity="0"/></radialGradient></defs>
<rect width="${w}" height="${h}" fill="url(#${u}sky)"/>${stars}<circle cx="${w * 0.5}" cy="${h * 0.42}" r="${Math.min(w, h) * 0.42}" fill="url(#${u}halo)"/>
<g>${skyline(w, h * 0.5, h * horizon, 7)}</g>`;
}

function logoMarkup(x, y, scale, u, { stack = false } = {}) {
  const word = `<text x="${stack ? 0 : 70}" y="${stack ? 70 : 38}" font-family="Impact,'Arial Black','Segoe UI',sans-serif" font-weight="900" font-size="46" letter-spacing="3" fill="#f4f7ff" ${stack ? 'text-anchor="middle"' : ''}>SINGULARITY</text>
<text x="${stack ? 0 : 70}" y="${stack ? 104 : 72}" font-family="'Segoe UI',Arial,sans-serif" font-weight="800" font-size="30" letter-spacing="12" fill="#ffd36b" ${stack ? 'text-anchor="middle"' : ''}>INC.</text>`;
  return `<g transform="translate(${x} ${y}) scale(${scale})">${stack ? emblem(0, -34, 46, u) : emblem(30, 40, 30, u)}${word}</g>`;
}

const LINEUP = [['claude', 'idle'], ['codex', 'working'], ['grok', 'triumphant'], ['gemini', 'idle']];
function lineup(x, y, w, h, u, order = LINEUP) {
  const cw = w / order.length;
  return order.map(([id, st], i) => `<svg x="${x + i * cw}" y="${y}" width="${cw}" height="${h}" viewBox="0 0 200 240" overflow="visible">${characterInner(id, st, `${u}${i}`)}</svg>`).join('');
}

function wrap(w, h, body, label) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${label}"><style>${CHAR_CSS}</style>${body}</svg>\n`;
}

function capsule(w, h, kind) {
  const u = `k${kind}`;
  const tagSize = Math.max(9, Math.round(w / 38));
  const tag = `<text x="${w / 2}" y="${h - Math.max(6, h * 0.035)}" text-anchor="middle" font-family="'Segoe UI',Arial,sans-serif" font-weight="700" font-size="${tagSize}" letter-spacing="2" fill="#f4f7ff" opacity=".9">${BRAND.tagline.toUpperCase()}</text>`;
  if (kind === 'small') {
    return wrap(w, h, `${backdrop(w, h, u, 0.9)}${logoMarkup(10, 8, 0.72, u)}${lineup(w - 120, h * 0.18, 116, 70, `${u}c`, LINEUP.slice(0, 2))}`, 'Small capsule');
  }
  if (kind === 'header') {
    return wrap(w, h, `${backdrop(w, h, u)}${logoMarkup(18, 16, 1.0, u)}${lineup(w * 0.42, h * 0.16, w * 0.58, h * 0.8, `${u}c`)}${tag}`, 'Header capsule');
  }
  if (kind === 'main') {
    return wrap(w, h, `${backdrop(w, h, u)}${logoMarkup(24, 22, 1.35, u)}${lineup(w * 0.36, h * 0.2, w * 0.64, h * 0.8, `${u}c`)}${tag}`, 'Main capsule');
  }
  if (kind === 'library') {
    return wrap(w, h, `${backdrop(w, h, u, 0.74)}${logoMarkup(w / 2, 150, 1.6, u, { stack: true })}${lineup(20, h * 0.42, w - 40, 380, `${u}c`)}<text x="${w / 2}" y="${h - 60}" text-anchor="middle" font-family="'Segoe UI',Arial,sans-serif" font-weight="700" font-size="26" letter-spacing="3" fill="#f4f7ff">${BRAND.tagline.toUpperCase()}</text><text x="${w / 2}" y="${h - 28}" text-anchor="middle" font-family="'Segoe UI',Arial,sans-serif" font-size="18" fill="#c9d3ee">${BRAND.sub}</text>`, 'Library capsule');
  }
  // hero 3840x1240: wide, characters on the right third, logo on the left
  return wrap(w, h, `${backdrop(w, h, u, 0.86)}${logoMarkup(300, 360, 4.2, u)}${lineup(w * 0.5, h * 0.12, w * 0.46, h * 0.88, `${u}c`)}`, 'Library hero');
}

function logoSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 110" width="520" height="110" role="img" aria-label="Singularity Inc. logo">${logoMarkup(10, 12, 1.0, 'lg')}<text x="80" y="102" font-family="'Segoe UI',Arial,sans-serif" font-size="14" letter-spacing="2" fill="#c9d3ee">${BRAND.tagline.toUpperCase()}</text></svg>\n`;
}

function iconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" role="img" aria-label="Singularity Inc. app icon"><defs><linearGradient id="ib" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a1740"/><stop offset="1" stop-color="#6a1f4d"/></linearGradient></defs><rect width="256" height="256" rx="56" fill="url(#ib)"/><rect x="6" y="6" width="244" height="244" rx="50" fill="none" stroke="#ffd36b" stroke-opacity=".6" stroke-width="3"/>${emblem(128, 118, 96, 'ic')}<path d="M40 232h176" stroke="#ff5a3c" stroke-width="8" stroke-linecap="round" opacity=".8"/></svg>\n`;
}

export function generate(emit) {
  emit('brand/logo.svg', logoSvg(), 'Brand and Steam store art', 'Logo with eclipse emblem');
  emit('brand/icon.svg', iconSvg(), 'Brand and Steam store art', 'App icon (export to 256, 512, ico, icns, Steam client icon)');
  emit('brand/capsule_main_616x353.svg', capsule(616, 353, 'main'), 'Brand and Steam store art', 'Steam main capsule mockup 616x353');
  emit('brand/capsule_header_460x215.svg', capsule(460, 215, 'header'), 'Brand and Steam store art', 'Steam header capsule mockup 460x215');
  emit('brand/capsule_small_231x87.svg', capsule(231, 87, 'small'), 'Brand and Steam store art', 'Steam small capsule mockup 231x87');
  emit('brand/capsule_library_600x900.svg', capsule(600, 900, 'library'), 'Brand and Steam store art', 'Steam library capsule mockup 600x900');
  emit('brand/hero_3840x1240.svg', capsule(3840, 1240, 'hero'), 'Brand and Steam store art', 'Steam library hero mockup 3840x1240');
}
