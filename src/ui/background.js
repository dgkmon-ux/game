// Animated world-ending background on a 2D canvas. Pure drawing: `drawScene` takes a context and parameters.
// intensity 0..1 climbs with Singularity Progress; doomStage -1 (none) to 4 pushes it to the extreme; whiteout 0..1 ends a Doom run.

const lerp = (a, b, t) => a + (b - a) * t;
const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const mix = (a, b, t) => { const A = hex(a); const B = hex(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`; };

function lcg(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

export function makeScene(w, h) {
  const r = lcg(1337);
  const buildings = [];
  let x = -20;
  while (x < w + 20) {
    const bw = 24 + r() * 56; const bh = h * (0.08 + r() * 0.3);
    buildings.push({ x, w: bw, h: bh, seed: Math.floor(r() * 1e6), layer: r() > 0.55 ? 1 : 0 });
    x += bw * (0.7 + r() * 0.5);
  }
  const stars = Array.from({ length: 90 }, () => ({ x: r() * w, y: r() * h * 0.6, s: 0.5 + r() * 1.5, p: r() * 6.28 }));
  const rain = Array.from({ length: 70 }, () => ({ x: r() * w, y: r() * h, v: 40 + r() * 120, ch: Math.floor(r() * 10), a: 0.2 + r() * 0.5 }));
  const ash = Array.from({ length: 60 }, () => ({ x: r() * w, y: r() * h, v: 10 + r() * 40, d: r() * 20 - 10, s: 1 + r() * 2.5 }));
  const cracks = Array.from({ length: 7 }, () => ({ x: r() * w, a: r() }));
  return { w, h, buildings, stars, rain, ash, cracks };
}

/**
 * Draws one frame. p = { t seconds, intensity 0..1, doomStage -1..4, whiteout 0..1, reduced bool }.
 * Tiers: 0 calm dusk, ~0.2 data rain, ~0.4 red sky, ~0.6 ash, ~0.8 cracks, doom stages add glitch bars and a white-out.
 */
export function drawScene(c, sc, p) {
  const { w, h } = sc;
  const i = Math.max(p.intensity, p.doomStage >= 0 ? 0.7 + p.doomStage * 0.075 : 0);
  const t = p.reduced ? 0 : p.t;
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, mix('#070a18', '#1a0306', i));
  sky.addColorStop(0.6, mix('#13204a', '#7a1208', i));
  sky.addColorStop(1, mix('#2a2a5e', '#ff6a1a', i));
  c.fillStyle = sky; c.fillRect(0, 0, w, h);

  // stars fade as the sky burns
  c.fillStyle = '#fff';
  for (const s of sc.stars) {
    c.globalAlpha = Math.max(0, (0.25 + 0.2 * Math.sin(t * 1.3 + s.p)) * (1 - i * 1.1));
    c.fillRect(s.x, s.y, s.s, s.s);
  }
  c.globalAlpha = 1;

  // eclipse: a sun that grows and is swallowed by a black disc
  const ex = w * 0.5; const ey = h * 0.36; const er = Math.min(w, h) * (0.09 + i * 0.12);
  const corona = c.createRadialGradient(ex, ey, er * 0.6, ex, ey, er * (2.4 + i * 2));
  corona.addColorStop(0, `rgba(255,${Math.round(lerp(190, 70, i))},40,${0.35 + i * 0.4})`);
  corona.addColorStop(1, 'rgba(255,80,40,0)');
  c.fillStyle = corona; c.beginPath(); c.arc(ex, ey, er * (2.4 + i * 2), 0, 6.283); c.fill();
  c.fillStyle = mix('#ffe9a8', '#ff5a1a', i); c.beginPath(); c.arc(ex, ey, er, 0, 6.283); c.fill();
  c.fillStyle = '#05060b'; c.beginPath(); c.arc(ex + er * lerp(0.9, 0.08, Math.min(1, i * 1.2)), ey - er * 0.05, er * 0.96, 0, 6.283); c.fill();

  // data rain (green-teal to red)
  if (i > 0.1) {
    c.font = '14px monospace';
    const n = Math.floor(sc.rain.length * Math.min(1, (i - 0.1) * 1.6));
    for (let k = 0; k < n; k++) {
      const d = sc.rain[k];
      const y = (d.y + t * d.v) % (h + 40) - 20;
      c.fillStyle = mix('#3dffa2', '#ff3b5c', i);
      c.globalAlpha = d.a * Math.min(1, i * 2);
      c.fillText(String((d.ch + Math.floor(t * 2 + k)) % 10), d.x, y);
    }
    c.globalAlpha = 1;
  }

  // skyline, two layers; windows go dark as intensity rises
  const base = h * 0.92;
  for (const layer of [0, 1]) {
    c.fillStyle = layer === 0 ? mix('#0a0e1d', '#12030a', i) : mix('#05070f', '#080204', i);
    for (const b of sc.buildings) {
      if (b.layer !== layer) continue;
      const bh = b.h * (layer ? 1.15 : 0.85);
      c.fillRect(b.x, base - bh, b.w, bh + 40);
      const lit = lcg(b.seed);
      for (let wy = base - bh + 8; wy < base - 8; wy += 12) {
        for (let wx = b.x + 5; wx < b.x + b.w - 7; wx += 10) {
          const on = lit() > 0.45 + i * 0.5;
          if (!on) continue;
          const flick = !p.reduced && i > 0.5 && Math.sin(t * 6 + wx + wy) > 0.8;
          c.fillStyle = flick ? '#ff3b5c' : mix('#ffd36b', '#ff5a3c', i);
          c.globalAlpha = 0.35 + 0.4 * lit();
          c.fillRect(wx, wy, 4, 6);
        }
      }
      c.globalAlpha = 1;
      c.fillStyle = layer === 0 ? mix('#0a0e1d', '#12030a', i) : mix('#05070f', '#080204', i);
    }
  }

  // cracks of light through the ground
  if (i > 0.7) {
    c.strokeStyle = `rgba(255,${Math.round(lerp(160, 60, i))},40,${(i - 0.7) * 3})`;
    c.lineWidth = 2;
    for (const k of sc.cracks) {
      c.beginPath(); c.moveTo(k.x, base);
      let x = k.x; let y = base;
      for (let s = 0; s < 6; s++) { x += Math.sin(k.a * 40 + s) * 24; y -= 10 + 14 * k.a * (1 + Math.sin(t + s) * 0.2); c.lineTo(x, y); }
      c.stroke();
    }
  }

  // ash
  if (i > 0.5) {
    c.fillStyle = 'rgba(220,200,190,0.5)';
    const n = Math.floor(sc.ash.length * Math.min(1, (i - 0.5) * 2.2));
    for (let k = 0; k < n; k++) { const a = sc.ash[k]; c.fillRect((a.x + Math.sin(t + k) * a.d + w) % w, (a.y + t * a.v) % h, a.s, a.s); }
  }

  // Doom glitch bars
  if (p.doomStage >= 2 && !p.reduced) {
    const bars = 3 + p.doomStage * 2;
    for (let k = 0; k < bars; k++) {
      const y = ((Math.sin(t * 3 + k * 9.1) * 0.5 + 0.5) * h) | 0;
      c.fillStyle = k % 2 ? 'rgba(255,59,92,0.18)' : 'rgba(61,255,162,0.14)';
      c.fillRect(0, y, w, 3 + (k % 4) * 3);
    }
  }

  // vignette
  const vg = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,0,0,${0.55 + i * 0.25})`);
  c.fillStyle = vg; c.fillRect(0, 0, w, h);

  if (p.whiteout > 0) { c.fillStyle = `rgba(255,255,255,${Math.min(1, p.whiteout)})`; c.fillRect(0, 0, w, h); }
}

/** Binds a canvas to the render loop. `raf` and `now` are injected so tests never touch the real clock. */
export function createBackground({ canvas, raf, now, scale = 0.5 }) {
  const c = canvas?.getContext?.('2d');
  const params = { intensity: 0, doomStage: -1, whiteout: 0, reduced: false };
  let scene = null; let running = false; let t0 = null;
  function resize(w, h) {
    canvas.width = Math.max(2, Math.floor(w * scale)); canvas.height = Math.max(2, Math.floor(h * scale));
    scene = makeScene(canvas.width, canvas.height);
  }
  function frame() {
    if (!running) return;
    const nowMs = now();
    t0 ??= nowMs;
    if (c && scene) drawScene(c, scene, { ...params, t: (nowMs - t0) / 1000 });
    raf(frame);
  }
  return {
    params, resize,
    set(p) { Object.assign(params, p); },
    start() { if (!c || running) return; running = true; raf(frame); },
    stop() { running = false; },
    drawOnce(t = 0) { if (c && scene) drawScene(c, scene, { ...params, t }); },
  };
}
