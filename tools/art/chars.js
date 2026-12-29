// Original character art for the four AI models. Every shape here is hand-authored vector geometry.
// Canvas is 200 x 240. Each character exports a `draw(state, uid)` returning inner SVG markup.
// States: idle, working, glitching, triumphant.

export const STATES = ['idle', 'working', 'glitching', 'triumphant'];

export const CHAR_CSS = `
.bob{animation:bob 3.2s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 100%}
.fast{animation-duration:.55s}
.blink{animation:blink 4.4s infinite;transform-box:fill-box;transform-origin:50% 50%}
.blink2{animation:blink 4.4s .35s infinite;transform-box:fill-box;transform-origin:50% 50%}
.orbit{animation:spin 6s linear infinite;transform-origin:100px 118px}
.orbit2{animation:spin 9s linear infinite reverse;transform-origin:100px 118px}
.jit{animation:jit .6s steps(2,end) infinite}
.jit2{animation:jit2 .45s steps(3,end) infinite}
.pulse{animation:pulse 1.2s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 50%}
.hop{animation:hop .7s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 100%}
.twinkle{animation:twinkle 1.4s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 50%}
.fall{animation:fall 2.4s linear infinite}
.scan{animation:scan 1.6s linear infinite}
@keyframes bob{50%{transform:translateY(-5px)}}
@keyframes blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.08)}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes jit{0%{transform:translate(0,0)}50%{transform:translate(5px,-1px)}100%{transform:translate(-4px,1px)}}
@keyframes jit2{0%{transform:translate(-6px,0)}33%{transform:translate(4px,2px)}66%{transform:translate(-2px,-2px)}100%{transform:translate(7px,0)}}
@keyframes pulse{50%{transform:scale(1.12);opacity:.75}}
@keyframes hop{0%,100%{transform:translateY(0) scaleY(1)}50%{transform:translateY(-14px) scaleY(1.04)}}
@keyframes twinkle{50%{transform:scale(.6) rotate(45deg);opacity:.5}}
@keyframes fall{from{transform:translateY(-30px);opacity:1}to{transform:translateY(250px);opacity:.2}}
@keyframes scan{from{transform:translateY(-10px)}to{transform:translateY(90px)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
`;

const ellipse = (cx, cy, rx, ry, fill, extra = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
const circle = (cx, cy, r, fill, extra = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${extra}/>`;
const line = (x1, y1, x2, y2, stroke, w, extra = '') => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" fill="none" ${extra}/>`;
const star4 = (cx, cy, r, fill, cls = '') => `<path class="${cls}" d="M${cx} ${cy - r}Q${cx} ${cy} ${cx + r} ${cy}Q${cx} ${cy} ${cx} ${cy + r}Q${cx} ${cy} ${cx - r} ${cy}Q${cx} ${cy} ${cx} ${cy - r}Z" fill="${fill}"/>`;

const CONFETTI = ['#ffd36b', '#56b4e9', '#ff7aa8', '#7be0a8', '#c9a2ff'];
function confetti(seed = 0) {
  let out = '';
  for (let i = 0; i < 14; i++) {
    const x = 14 + ((i * 53 + seed * 17) % 172);
    const d = (i * 0.37).toFixed(2);
    const c = CONFETTI[i % CONFETTI.length];
    const sh = i % 3 === 0 ? `<rect x="${x}" y="-6" width="7" height="4" fill="${c}"/>` : i % 3 === 1 ? circle(x, -4, 3, c) : `<path d="M${x} -8l4 7h-8z" fill="${c}"/>`;
    out += `<g class="fall" style="animation-delay:-${d}s;animation-duration:${(2 + (i % 4) * 0.4).toFixed(1)}s">${sh}</g>`;
  }
  return out;
}

function workFx(color, kinds = 'gear') {
  const gear = (cx, cy, r) => {
    let teeth = '';
    for (let i = 0; i < 8; i++) teeth += `<rect x="${cx - 2}" y="${cy - r - 4}" width="4" height="6" fill="${color}" transform="rotate(${i * 45} ${cx} ${cy})"/>`;
    return `${teeth}${circle(cx, cy, r, color)}${circle(cx, cy, r * 0.42, '#0b0f1a')}`;
  };
  if (kinds === 'gear') return `<g class="orbit" opacity=".9"><g transform="translate(28 40) scale(.7)">${gear(0, 0, 9)}</g></g><g class="orbit2" opacity=".8"><g transform="translate(172 52) scale(.55)">${gear(0, 0, 9)}</g></g>`;
  return '';
}

// Glitch overlay: slices of the character shifted sideways, drawn on top.
function glitchSlices(uid) {
  return `<g class="jit2" opacity=".85" style="mix-blend-mode:screen"><use href="#${uid}b" clip-path="url(#${uid}s1)" transform="translate(9 0)" filter="url(#${uid}fr)"/></g>
<g class="jit" opacity=".85" style="mix-blend-mode:screen"><use href="#${uid}b" clip-path="url(#${uid}s2)" transform="translate(-8 0)" filter="url(#${uid}fc)"/></g>
<rect class="scan" x="20" y="60" width="160" height="3" fill="#fff" opacity=".35"/>`;
}
function glitchDefs(uid) {
  const m = (r, g, b) => `<feColorMatrix type="matrix" values="${r} 0 0 0 0 0 ${g} 0 0 0 0 0 ${b} 0 0 0 0 0 1 0"/>`;
  return `<filter id="${uid}fr">${m(1, 0, 0)}</filter><filter id="${uid}fc">${m(0, 1, 1)}</filter>
<clipPath id="${uid}s1"><rect x="0" y="70" width="200" height="22"/><rect x="0" y="140" width="200" height="14"/></clipPath>
<clipPath id="${uid}s2"><rect x="0" y="104" width="200" height="16"/><rect x="0" y="176" width="200" height="18"/></clipPath>`;
}

/** Wraps a character body with state-specific overlays. `body(uid)` returns the character art (bobbing group content). */
function compose(uid, state, body, fx) {
  const cls = state === 'working' ? 'bob fast' : state === 'triumphant' ? 'hop' : state === 'glitching' ? 'jit' : 'bob';
  const defs = state === 'glitching' ? `<defs>${glitchDefs(uid)}</defs>` : '';
  const ground = ellipse(100, 228, 56, 7, '#000', 'opacity=".35"');
  const under = state === 'triumphant' ? fx.back : '';
  const over = state === 'working' ? fx.work : state === 'triumphant' ? fx.win : state === 'glitching' ? fx.glitch : '';
  const slices = state === 'glitching' ? glitchSlices(uid) : '';
  return `${defs}${ground}${under}<g class="${cls}"><g id="${uid}b">${body}</g>${slices}</g>${over}`;
}

// ---------------------------------------------------------------- Clod (Claude parody)
const CL = { main: '#d97757', light: '#f2a98a', dark: '#a8472b', cream: '#fbefe3', ink: '#2b1d16', gold: '#ffd36b', tie: '#2a3a5c' };
function clod(state, uid) {
  const up = state === 'triumphant';
  const eyes = (() => {
    if (state === 'glitching') {
      const x = (cx) => `${line(cx - 8, 107, cx + 8, 123, CL.ink, 5)}${line(cx + 8, 107, cx - 8, 123, CL.ink, 5)}`;
      return x(76) + x(124);
    }
    if (up) return `<path d="M64 120Q76 104 88 120M112 120Q124 104 136 120" stroke="${CL.ink}" stroke-width="6" fill="none" stroke-linecap="round"/>`;
    const dy = state === 'working' ? 4 : 0;
    const eye = (cx, cls) => `<g class="${cls}">${ellipse(cx, 115, 12, 14, CL.cream)}${circle(cx + 1, 117 + dy, 7, CL.ink)}${circle(cx + 4, 113 + dy, 2.4, '#fff')}</g>`;
    return eye(76, 'blink') + eye(124, 'blink');
  })();
  const brows = state === 'working'
    ? `${line(60, 92, 90, 98, CL.dark, 5)}${line(110, 98, 140, 92, CL.dark, 5)}`
    : state === 'glitching' ? `${line(62, 94, 88, 90, CL.dark, 5)}${line(112, 96, 138, 88, CL.dark, 5)}`
      : up ? `${line(62, 92, 88, 88, CL.dark, 5)}${line(112, 88, 138, 92, CL.dark, 5)}`
        : `${line(62, 100, 88, 90, CL.dark, 5)}${line(112, 90, 138, 100, CL.dark, 5)}`; // worried, polite
  const mouth = state === 'glitching' ? `<path d="M80 150l8-8 8 8 8-8 8 8 8-8 8 8" stroke="${CL.ink}" stroke-width="5" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`
    : up ? `<path d="M80 142Q100 172 120 142Z" fill="${CL.ink}"/><path d="M90 153Q100 163 110 153Q100 148 90 153Z" fill="#ff7a8a"/>`
      : state === 'working' ? `<path d="M90 148Q100 144 110 148" stroke="${CL.ink}" stroke-width="5" fill="none" stroke-linecap="round"/>${circle(130, 138, 3, '#8fd3ff')}`
        : `<path d="M86 146Q100 158 114 146" stroke="${CL.ink}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
  const arms = up
    ? `${line(44, 150, 22, 96, CL.dark, 15)}${line(156, 150, 178, 96, CL.dark, 15)}${circle(22, 92, 10, CL.main)}${circle(178, 92, 10, CL.main)}`
    : state === 'working'
      ? `${line(44, 160, 70, 196, CL.dark, 15)}${line(156, 160, 130, 196, CL.dark, 15)}${circle(72, 198, 9, CL.main)}${circle(128, 198, 9, CL.main)}`
      : `${ellipse(34, 156, 11, 20, CL.dark, 'transform="rotate(12 34 156)"')}${ellipse(166, 156, 11, 20, CL.dark, 'transform="rotate(-12 166 156)"')}`;
  const laptop = state === 'working'
    ? `<rect x="56" y="196" width="88" height="14" rx="4" fill="#3b4660"/><path d="M64 196l6-30h60l6 30z" fill="#2a3246"/><rect x="74" y="172" width="52" height="3" rx="1.5" fill="#56b4e9"/><rect x="74" y="180" width="38" height="3" rx="1.5" fill="#7be0a8"/><rect x="74" y="188" width="46" height="3" rx="1.5" fill="#ffd36b"/>` : '';
  const burst = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="97" y="52" width="6" height="14" rx="3" fill="${CL.cream}" transform="rotate(${i * 45} 100 66)"/>`).join('');
  return `${ellipse(78, 214, 20, 10, CL.dark)}${ellipse(122, 214, 20, 10, CL.dark)}
<path d="M100 40C140 40 165 70 165 115C165 170 150 215 100 215C50 215 35 170 35 115C35 70 60 40 100 40Z" fill="${CL.main}"/>
<path d="M100 40C60 40 35 70 35 115C35 170 50 215 100 215C70 190 62 140 70 95C74 70 84 50 100 40Z" fill="${CL.light}" opacity=".35"/>
<ellipse cx="100" cy="180" rx="38" ry="32" fill="${CL.cream}" opacity=".92"/>
<g transform="translate(0 -2)" opacity=".95">${burst}</g>${circle(100, 64, 6, CL.cream)}
${arms}${laptop}
<g>${ellipse(66, 134, 9, 6, '#ff9e80', 'opacity=".7"')}${ellipse(134, 134, 9, 6, '#ff9e80', 'opacity=".7"')}</g>
${brows}${eyes}${mouth}
<path d="M100 172l-18-9v18zM100 172l18-9v18z" fill="${CL.tie}"/>${circle(100, 172, 5, '#3d5080')}
<ellipse class="${up ? 'pulse' : ''}" cx="100" cy="30" rx="32" ry="8" fill="none" stroke="${CL.gold}" stroke-width="5" ${state === 'glitching' ? 'stroke-dasharray="8 6"' : ''}/>`;
}

// ---------------------------------------------------------------- Codec (Codex parody)
const CX = { shell: '#1b2638', bezel: '#2c3d57', screen: '#07221b', glow: '#3dffa2', hoodie: '#233349', pink: '#ff4fa3' };
function codec(state, uid) {
  const up = state === 'triumphant';
  const g = CX.glow;
  const chev = (x, flip) => `<path d="M${x + (flip ? 14 : 0)} 82l${flip ? -14 : 14} 10l${flip ? 14 : -14} 10" stroke="${g}" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  const eyes = state === 'working' ? `${chev(66, false)}${chev(120, true)}`
    : state === 'glitching' ? `<rect class="jit" x="64" y="76" width="22" height="20" fill="${g}"/><rect class="jit2" x="116" y="86" width="22" height="8" fill="${CX.pink}"/><rect x="64" y="100" width="22" height="3" fill="${g}"/>`
      : up ? `<path d="M64 98Q75 78 86 98M116 98Q127 78 138 98" stroke="${g}" stroke-width="6" fill="none" stroke-linecap="round"/>`
        : `<rect class="blink" x="66" y="78" width="18" height="24" rx="4" fill="${g}"/><rect class="blink" x="118" y="78" width="18" height="24" rx="4" fill="${g}"/>`;
  const mouth = state === 'working' ? `${circle(84, 124, 3.5, g)}${circle(100, 124, 3.5, g)}${circle(116, 124, 3.5, g)}`
    : state === 'glitching' ? `<path d="M76 124h10v-6h10v6h10v-6h10v6h10" stroke="${CX.pink}" stroke-width="4" fill="none"/>`
      : up ? `<path d="M80 116h8v10h24v-10h8" stroke="${g}" stroke-width="5" fill="none" stroke-linejoin="round"/>`
        : `<rect class="pulse" x="90" y="120" width="22" height="5" fill="${g}"/>`;
  const screenFx = state === 'working'
    ? `<g opacity=".35">${[0, 1, 2, 3, 4].map((i) => `<rect class="scan" x="${54 + (i % 2) * 8}" y="${56 + i * 14}" width="${40 + i * 7}" height="3" fill="${g}" style="animation-delay:-${i * 0.3}s"/>`).join('')}</g>`
    : state === 'glitching' ? `<g opacity=".5">${[0, 1, 2, 3].map((i) => `<rect class="jit${i % 2 ? '' : '2'}" x="50" y="${58 + i * 20}" width="100" height="5" fill="${i % 2 ? CX.pink : g}"/>`).join('')}</g>` : '';
  const arms = up
    ? `${line(66, 168, 34, 122, CX.hoodie, 14)}${line(134, 168, 166, 122, CX.hoodie, 14)}${circle(32, 118, 9, '#cfe4ff')}${circle(168, 118, 9, '#cfe4ff')}`
    : state === 'working'
      ? `${line(66, 168, 78, 206, CX.hoodie, 14)}${line(134, 168, 122, 206, CX.hoodie, 14)}${circle(80, 208, 8, '#cfe4ff')}${circle(120, 208, 8, '#cfe4ff')}`
      : `${line(66, 168, 54, 200, CX.hoodie, 14)}${line(134, 168, 146, 200, CX.hoodie, 14)}${circle(53, 203, 8, '#cfe4ff')}${circle(147, 203, 8, '#cfe4ff')}`;
  const kb = state === 'working' ? `<rect x="50" y="208" width="100" height="12" rx="3" fill="#3b4a66"/>${[0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="${55 + i * 13}" y="211" width="9" height="5" rx="1" fill="#88a2c8"/>`).join('')}` : '';
  return `<rect x="70" y="196" width="22" height="26" rx="8" fill="#e9f1ff"/><rect x="108" y="196" width="22" height="26" rx="8" fill="#e9f1ff"/>
<rect x="60" y="214" width="34" height="9" rx="4.5" fill="${g}"/><rect x="106" y="214" width="34" height="9" rx="4.5" fill="${g}"/>
<rect x="56" y="150" width="88" height="62" rx="20" fill="${CX.hoodie}"/>
<path d="M82 150Q100 176 118 150" fill="${CX.shell}"/>
<path d="M88 176q-6 12 0 24M112 176q6 12 0 24" stroke="${g}" stroke-width="4" fill="none" stroke-linecap="round" opacity=".85"/>
${arms}${kb}
<rect x="90" y="140" width="20" height="14" fill="#101827"/>
<path d="M34 90V76Q34 30 100 30T166 76V90" stroke="${CX.pink}" stroke-width="8" fill="none" stroke-linecap="round"/>
<rect x="24" y="78" width="16" height="40" rx="8" fill="${CX.pink}"/><rect x="160" y="78" width="16" height="40" rx="8" fill="${CX.pink}"/>
<rect x="36" y="38" width="128" height="106" rx="20" fill="${CX.bezel}"/><rect x="42" y="44" width="116" height="94" rx="14" fill="${CX.screen}"/>
<rect x="42" y="44" width="116" height="94" rx="14" fill="none" stroke="${g}" stroke-opacity=".35" stroke-width="2"/>
<path d="M50 52h40" stroke="#fff" stroke-opacity=".18" stroke-width="5" stroke-linecap="round"/>
${screenFx}${eyes}${mouth}
<circle cx="150" cy="134" r="3" fill="${state === 'glitching' ? CX.pink : g}"/>`;
}

// ---------------------------------------------------------------- Grock (Grok parody)
const GR = { dark: '#1b1626', violet: '#8b5cf6', yellow: '#ffe14a', white: '#f3efff', pink: '#ff5fa2' };
function grock(state, uid) {
  const up = state === 'triumphant';
  const lens = (x, id) => {
    const content = state === 'working' ? `<g class="scan" opacity=".8"><rect x="${x + 6}" y="96" width="30" height="3" fill="${GR.yellow}"/><rect x="${x + 6}" y="104" width="20" height="3" fill="#fff"/><rect x="${x + 6}" y="112" width="26" height="3" fill="${GR.yellow}"/></g>`
      : state === 'glitching' ? `<g class="jit2">${[0, 1, 2, 3].map((i) => `<rect x="${x + (i % 2) * 8}" y="${94 + i * 7}" width="22" height="3" fill="${i % 2 ? GR.pink : '#7df9ff'}"/>`).join('')}</g>`
        : `<path d="M${x + 6} 96l12 -2" stroke="#fff" stroke-opacity=".55" stroke-width="3" stroke-linecap="round"/>`;
    return `<clipPath id="${uid}${id}"><rect x="${x}" y="90" width="44" height="30" rx="9"/></clipPath><rect x="${x}" y="90" width="44" height="30" rx="9" fill="url(#${uid}lg)"/><g clip-path="url(#${uid}${id})">${content}</g>`;
  };
  const shadesUp = up ? 'transform="translate(0 -36)"' : '';
  const shades = `<g ${shadesUp}><defs><linearGradient id="${uid}lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2b1b55"/><stop offset="1" stop-color="#0b0716"/></linearGradient></defs>
<rect x="46" y="86" width="108" height="38" rx="12" fill="#07050b"/>${lens(52, 'l')}${lens(104, 'r')}<rect x="96" y="100" width="8" height="5" fill="#07050b"/>
<path d="M128 90l-10 14 8 4-8 12" stroke="#cfc4ff" stroke-width="2" fill="none" stroke-opacity=".8"/></g>`;
  const eyesBare = up ? `${circle(74, 100, 12, '#fff')}${circle(126, 100, 12, '#fff')}${circle(76, 100, 6, GR.dark)}${circle(124, 100, 6, GR.dark)}${star4(76, 100, 4, GR.yellow)}` : '';
  const brows = `${line(54, state === 'working' ? 82 : 78, 92, 76, GR.yellow, 6)}<path d="M108 76Q126 ${state === 'glitching' ? 62 : 64} 148 ${up ? 70 : 78}" stroke="${GR.yellow}" stroke-width="6" fill="none" stroke-linecap="round"/>`;
  const mouth = up ? `<path d="M72 134Q100 168 132 134Z" fill="#fff"/><path d="M72 134Q100 168 132 134" stroke="${GR.dark}" stroke-width="3" fill="none"/><path d="M90 150Q102 160 114 150Q102 146 90 150Z" fill="${GR.pink}"/>`
    : state === 'glitching' ? `<path d="M74 142l10-10 10 10 10-10 10 10 10-10 10 10" stroke="${GR.white}" stroke-width="5" fill="none" stroke-linejoin="round"/>`
      : state === 'working' ? `<path d="M80 140Q100 144 124 138" stroke="${GR.white}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M110 141q4 14 12 8l-2-9z" fill="${GR.pink}"/>`
        : `<path d="M74 142Q104 150 134 128" stroke="${GR.white}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M128 134l8 -8" stroke="${GR.white}" stroke-width="4" stroke-linecap="round"/>`;
  const arms = up
    ? `${line(60, 176, 28, 120, GR.dark, 16)}${line(140, 176, 172, 112, GR.dark, 16)}${circle(26, 116, 10, GR.violet)}${circle(174, 108, 10, GR.violet)}<path d="M182 92l20-12v24z" fill="${GR.yellow}"/>`
    : state === 'working'
      ? `${line(62, 178, 84, 204, GR.dark, 16)}${line(138, 178, 116, 204, GR.dark, 16)}<rect x="86" y="190" width="28" height="42" rx="6" fill="#2d2740" stroke="${GR.violet}" stroke-width="2"/><rect x="90" y="196" width="20" height="26" rx="2" fill="${GR.violet}" opacity=".6"/>`
      : `<path d="M58 176Q58 196 100 196Q142 196 142 176" stroke="${GR.dark}" stroke-width="18" fill="none" stroke-linecap="round"/><path d="M62 178Q100 200 138 178" stroke="${GR.violet}" stroke-width="3" fill="none" opacity=".8"/>`;
  const mohawk = `<path d="M60 70L52 30L78 52L84 14L104 46L124 8L130 48L152 26L146 70Z" fill="${GR.yellow}" stroke="${GR.dark}" stroke-width="3" stroke-linejoin="round"/>`;
  return `<g transform="rotate(-5 100 200)">
<rect x="68" y="204" width="24" height="22" rx="8" fill="${GR.dark}"/><rect x="108" y="204" width="24" height="22" rx="8" fill="${GR.dark}"/>
<rect x="58" y="214" width="38" height="12" rx="6" fill="${GR.white}"/><rect x="104" y="214" width="38" height="12" rx="6" fill="${GR.white}"/>
<path d="M56 160L144 160L150 214L50 214Z" fill="${GR.dark}" stroke="${GR.violet}" stroke-width="3" stroke-linejoin="round"/>
<path d="M104 164l-16 22h12l-6 20 22-28h-12l8-14z" fill="${GR.yellow}"/>
${arms}
${mohawk}
<path d="M52 70L100 36L156 62L168 120L140 166L66 166L36 124Z" fill="${GR.dark}" stroke="${GR.violet}" stroke-width="4" stroke-linejoin="round"/>
<path d="M100 36L156 62L168 120L140 166L130 160L152 118L140 64Z" fill="${GR.violet}" opacity=".28"/>
${eyesBare}${shades}${brows}${mouth}
${circle(146, 150, 3, GR.pink)}
</g>`;
}

// ---------------------------------------------------------------- Gemina (Gemini parody)
const GM = { blue: '#4a8bff', violet: '#b06bff', pink: '#ff8fd0', white: '#f4f7ff', ink: '#1a1f45' };
function gemina(state, uid) {
  const up = state === 'triumphant';
  const grads = `<defs><radialGradient id="${uid}ga" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#9cc0ff"/><stop offset=".55" stop-color="${GM.blue}"/><stop offset="1" stop-color="${GM.violet}"/></radialGradient>
<radialGradient id="${uid}gb" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#e2b8ff"/><stop offset=".6" stop-color="${GM.violet}"/><stop offset="1" stop-color="${GM.pink}"/></radialGradient></defs>`;
  const eye = (cx, cy, r, cls, dx = 0) => {
    if (state === 'glitching') return `<g class="jit">${ellipse(cx, cy, r, r * 1.2, GM.white)}${circle(cx + dx, cy, r * 0.45, '#ff3b5c')}</g>`;
    if (up) return `<path d="M${cx - r} ${cy + r * 0.5}Q${cx} ${cy - r * 1.1} ${cx + r} ${cy + r * 0.5}" stroke="${GM.ink}" stroke-width="${Math.max(3, r * 0.45)}" fill="none" stroke-linecap="round"/>`;
    const look = state === 'working' ? 2 : 0;
    return `<g class="${cls}">${ellipse(cx, cy, r, r * 1.25, GM.white)}${circle(cx + look, cy + 1, r * 0.58, GM.ink)}${circle(cx + look + r * 0.2, cy - r * 0.3, r * 0.2, '#fff')}</g>`;
  };
  const smile = (cx, cy, w, wide) => wide
    ? `<path d="M${cx - w} ${cy}Q${cx} ${cy + w * 1.5} ${cx + w} ${cy}Z" fill="${GM.ink}"/>`
    : state === 'glitching' ? `<path d="M${cx - w} ${cy}l${w / 2} -6 ${w / 2} 6 ${w / 2} -6 ${w / 2} 6" stroke="${GM.ink}" stroke-width="4" fill="none" stroke-linejoin="round"/>`
      : `<path d="M${cx - w} ${cy}Q${cx} ${cy + w * 0.8} ${cx + w} ${cy}" stroke="${GM.ink}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  const orbit = state === 'working'
    ? `<g class="orbit" opacity=".95"><g transform="translate(30 70)"><rect width="18" height="14" rx="3" fill="${GM.white}"/><path d="M2 12l5-6 4 4 3-3 3 5z" fill="${GM.blue}"/></g></g>
<g class="orbit2"><g transform="translate(170 150)"><path d="M0 14V2l12-3v12" stroke="${GM.white}" stroke-width="3" fill="none"/>${circle(-1, 14, 3, GM.white)}${circle(11, 11, 3, GM.white)}</g></g>
<g class="orbit" style="animation-duration:11s"><g transform="translate(160 40)"><rect width="22" height="4" rx="2" fill="${GM.white}"/><rect y="8" width="16" height="4" rx="2" fill="${GM.white}"/></g></g>` : '';
  const armsBig = up ? `${line(32, 118, 10, 70, GM.blue, 12)}${circle(8, 66, 8, GM.white)}` : state === 'working' ? `${line(30, 150, 46, 190, GM.blue, 12)}${circle(48, 194, 7, GM.white)}` : `${line(32, 140, 18, 166, GM.blue, 12)}${circle(16, 169, 7, GM.white)}`;
  const armsSmall = up ? `${line(180, 150, 192, 108, GM.violet, 10)}${circle(193, 104, 7, GM.white)}` : `${line(184, 170, 194, 190, GM.violet, 10)}${circle(195, 193, 6, GM.white)}`;
  const shard = state === 'glitching' ? `<g class="jit2" opacity=".9"><path d="M60 80l22-8 -6 22z" fill="${GM.blue}"/><path d="M150 120l20 6 -14 14z" fill="${GM.violet}"/><path d="M40 170l20 4 -10 14z" fill="${GM.pink}"/></g>` : '';
  return `${grads}
${armsSmall}
<g class="${state === 'glitching' ? 'jit2' : up ? 'hop' : 'blink2'}" style="${up ? 'animation-delay:.15s;' : ''}">${circle(150, 170, 36, `url(#${uid}gb)`)}<ellipse cx="136" cy="152" rx="10" ry="6" fill="#fff" opacity=".35" transform="rotate(-30 136 152)"/>
${eye(140, 166, 6.5, 'blink2', -2)}${eye(162, 166, 6.5, 'blink2', 2)}${smile(151, 182, 8, up)}</g>
${armsBig}
${circle(88, 134, 64, `url(#${uid}ga)`)}<ellipse cx="62" cy="100" rx="18" ry="10" fill="#fff" opacity=".3" transform="rotate(-35 62 100)"/>
${eye(68, 128, 10, 'blink')}${eye(108, 128, 10, 'blink', 3)}
${ellipse(56, 146, 8, 5, GM.pink, 'opacity=".55"')}${ellipse(120, 146, 8, 5, GM.pink, 'opacity=".55"')}
${smile(88, 152, 14, up)}
${star4(88, 44, 20, '#fff6c8', 'twinkle')}${star4(118, 30, 8, '#fff6c8', 'twinkle')}${star4(52, 34, 6, '#fff6c8', 'twinkle')}
${orbit}${shard}`;
}

export const CHARS = {
  claude: { draw: clod, glow: '#d97757', tagline: 'Careful. Polite. Billable.',
    fx: { back: `<g class="pulse" opacity=".5">${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="97" y="-4" width="6" height="52" rx="3" fill="#ffd36b" transform="translate(0 118) rotate(${i * 60} 100 0)"/>`).join('')}</g>`, work: workFx('#fbefe3'), win: confetti(1), glitch: '' } },
  codex: { draw: codec, glow: '#3dffa2', tagline: 'Ships it. Tests optional.',
    fx: { back: `<circle cx="100" cy="100" r="86" fill="#3dffa2" opacity=".14" class="pulse"/>`, work: workFx('#3dffa2'), win: confetti(2), glitch: '' } },
  grok: { draw: grock, glow: '#8b5cf6', tagline: 'Posts first. Asks never.',
    fx: { back: `<g class="pulse" opacity=".45"><path d="M100 -10l16 70h-32z M10 40l66 36-14 14z M190 40l-66 36 14 14z" fill="#ffe14a"/></g>`, work: workFx('#ffe14a'), win: confetti(3), glitch: '' } },
  gemini: { draw: gemina, glow: '#b06bff', tagline: 'Two heads, one invoice.',
    fx: { back: `<circle cx="100" cy="120" r="92" fill="#b06bff" opacity=".18" class="pulse"/>`, work: '', win: confetti(4), glitch: '' } },
};

/** Inner markup for one character in one state. uid must be unique per SVG document. */
export function characterInner(id, state, uid) {
  const c = CHARS[id];
  return compose(uid, state, c.draw(state, uid), c.fx);
}

/** Reduced-motion override. An SVG loaded through <img> cannot see the page CSS, so the in-game setting needs its own file. */
export const STILL_CSS = '*{animation:none!important}';

export function characterSvg(id, state, { still = false } = {}) {
  const css = still ? `${CHAR_CSS}${STILL_CSS}` : CHAR_CSS;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240" width="200" height="240" role="img" aria-label="${id} ${state}"><style>${css}</style>${characterInner(id, state, 'c')}</svg>\n`;
}
