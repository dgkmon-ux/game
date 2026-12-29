// Procedural audio: every sound is synthesized with WebAudio. No samples, no files.
// createAudio() is safe without WebAudio (tests, old browsers): every method becomes a no-op.

const MIDI = (n) => 440 * 2 ** ((n - 69) / 12);

export const SFX_NAMES = [
  'click', 'tab', 'buy', 'error', 'stamp', 'spin', 'reelStop', 'slotWin', 'jackpot', 'slotLose', 'deal', 'chip',
  'pokerWin', 'pokerLose', 'alert', 'achievement', 'ability', 'doom1', 'doom2', 'doom3', 'doom4', 'doom5', 'ending', 'welcome',
];

export const DEFAULT_AUDIO = { master: 0.8, sfx: 0.8, music: 0.45, muted: false };

export function createAudio(opts = {}) {
  const Ctor = opts.AudioContext ?? globalThis.AudioContext ?? globalThis.webkitAudioContext;
  const setIv = opts.setInterval ?? globalThis.setInterval;
  const clearIv = opts.clearInterval ?? globalThis.clearInterval;
  const settings = { ...DEFAULT_AUDIO };
  let ctx = null; let master = null; let sfxBus = null; let musicBus = null; let musicLp = null; let noiseBuf = null;
  let timer = null; let musicOn = false; let intensity = 0; let step = 0; let nextTime = 0; let lastSfx = null;

  function ensure() {
    if (!Ctor) return null;
    if (!ctx) {
      ctx = new Ctor();
      const comp = ctx.createDynamicsCompressor();
      master = ctx.createGain(); sfxBus = ctx.createGain(); musicBus = ctx.createGain(); musicLp = ctx.createBiquadFilter();
      musicLp.type = 'lowpass'; musicLp.frequency.value = 1400;
      sfxBus.connect(master); musicBus.connect(musicLp); musicLp.connect(master); master.connect(comp); comp.connect(ctx.destination);
      // 1 s of noise from a private LCG (no Math.random so playback is reproducible).
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); let s = 22222;
      for (let i = 0; i < d.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = (s / 4294967296) * 2 - 1; }
      applyVolumes();
    }
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
    return ctx;
  }

  function applyVolumes() {
    if (!ctx) return;
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(settings.muted ? 0 : settings.master, t, 0.03);
    sfxBus.gain.setTargetAtTime(settings.sfx, t, 0.03);
    musicBus.gain.setTargetAtTime(settings.music * 0.6, t, 0.05);
  }

  // ---- building blocks
  function tone(t, { f, f2 = null, dur = 0.15, type = 'sine', gain = 0.25, attack = 0.004, bus = sfxBus, lp = null, detune = 0 }) {
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2 !== null) o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t + dur);
    if (detune) o.detune.value = detune;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out = o;
    if (lp) { const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = lp; o.connect(flt); out = flt; }
    out.connect(g); g.connect(bus);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(t, { dur = 0.1, gain = 0.2, type = 'bandpass', f = 1500, f2 = null, q = 1, attack = 0.002, bus = sfxBus }) {
    const src = ctx.createBufferSource(); const flt = ctx.createBiquadFilter(); const g = ctx.createGain();
    src.buffer = noiseBuf; src.loop = true;
    flt.type = type; flt.Q.value = q; flt.frequency.setValueAtTime(f, t);
    if (f2 !== null) flt.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt); flt.connect(g); g.connect(bus);
    src.start(t); src.stop(t + dur + 0.05);
  }
  const seq = (t, notes, gap, o) => notes.forEach((f, i) => tone(t + i * gap, { f, ...o }));

  const SFX = {
    click: (t) => { tone(t, { f: 900, f2: 600, dur: 0.05, type: 'triangle', gain: 0.22 }); noise(t, { dur: 0.02, gain: 0.08, type: 'highpass', f: 5000 }); },
    tab: (t) => tone(t, { f: 520, f2: 700, dur: 0.07, type: 'triangle', gain: 0.18 }),
    buy: (t) => { seq(t, [660, 880, 1320], 0.055, { dur: 0.1, type: 'square', gain: 0.1, lp: 3200 }); tone(t + 0.16, { f: 2093, dur: 0.35, type: 'sine', gain: 0.12 }); },
    error: (t) => { tone(t, { f: 170, f2: 110, dur: 0.16, type: 'sawtooth', gain: 0.16, lp: 900 }); tone(t + 0.1, { f: 140, f2: 90, dur: 0.18, type: 'sawtooth', gain: 0.16, lp: 900 }); },
    stamp: (t) => {
      tone(t, { f: 140, f2: 38, dur: 0.22, type: 'sine', gain: 0.9 });
      noise(t, { dur: 0.12, gain: 0.5, type: 'lowpass', f: 900, f2: 200 });
      noise(t + 0.015, { dur: 0.05, gain: 0.3, type: 'bandpass', f: 2600, q: 8 });
    },
    spin: (t) => { for (let i = 0; i < 14; i++) noise(t + i * 0.065, { dur: 0.03, gain: 0.07, type: 'bandpass', f: 1500 + (i % 3) * 400, q: 6 }); },
    reelStop: (t) => { tone(t, { f: 240, f2: 150, dur: 0.07, type: 'square', gain: 0.14, lp: 1200 }); noise(t, { dur: 0.03, gain: 0.12, type: 'highpass', f: 3000 }); },
    slotWin: (t) => seq(t, [523, 659, 784, 1047], 0.08, { dur: 0.2, type: 'triangle', gain: 0.2 }),
    jackpot: (t) => {
      const pent = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760, 2093, 2349];
      seq(t, pent, 0.07, { dur: 0.3, type: 'sawtooth', gain: 0.08, lp: 3800 });
      for (let i = 0; i < 10; i++) noise(t + 0.2 + i * 0.1, { dur: 0.2, gain: 0.06, type: 'highpass', f: 6000 + i * 200 });
      tone(t + 0.9, { f: 80, f2: 40, dur: 0.6, type: 'sine', gain: 0.6 });
      [523, 659, 784, 1047].forEach((f) => tone(t + 0.9, { f, dur: 1.4, type: 'triangle', gain: 0.14 }));
    },
    slotLose: (t) => tone(t, { f: 320, f2: 190, dur: 0.24, type: 'sawtooth', gain: 0.1, lp: 800 }),
    deal: (t) => { noise(t, { dur: 0.08, gain: 0.25, type: 'bandpass', f: 3200, f2: 1100, q: 1.5 }); tone(t + 0.05, { f: 300, f2: 220, dur: 0.05, type: 'triangle', gain: 0.06 }); },
    chip: (t) => { noise(t, { dur: 0.025, gain: 0.3, type: 'bandpass', f: 4500, q: 12 }); noise(t + 0.04, { dur: 0.025, gain: 0.25, type: 'bandpass', f: 4000, q: 12 }); tone(t, { f: 2400, f2: 1800, dur: 0.04, type: 'sine', gain: 0.07 }); },
    pokerWin: (t) => seq(t, [392, 523, 659, 784], 0.1, { dur: 0.3, type: 'triangle', gain: 0.18 }),
    pokerLose: (t) => seq(t, [330, 262, 208], 0.13, { dur: 0.28, type: 'sawtooth', gain: 0.09, lp: 700 }),
    alert: (t) => { seq(t, [880, 660, 880, 660], 0.12, { dur: 0.1, type: 'square', gain: 0.09, lp: 2400 }); },
    achievement: (t) => { seq(t, [784, 988, 1175, 1568], 0.09, { dur: 0.7, type: 'sine', gain: 0.16 }); noise(t + 0.3, { dur: 0.5, gain: 0.04, type: 'highpass', f: 7000 }); },
    ability: (t) => { tone(t, { f: 200, f2: 1400, dur: 0.28, type: 'sawtooth', gain: 0.12, lp: 2600 }); seq(t + 0.24, [1760, 2349, 2794], 0.05, { dur: 0.2, type: 'sine', gain: 0.1 }); },
    ending: (t) => { [55, 82.4, 110, 138.6].forEach((f) => tone(t, { f, dur: 5, type: 'sawtooth', gain: 0.1, attack: 1.2, lp: 500 })); noise(t, { dur: 4.5, gain: 0.25, type: 'lowpass', f: 120, f2: 800, attack: 1.5 }); },
    welcome: (t) => seq(t, [523, 784, 1047], 0.14, { dur: 0.9, type: 'sine', gain: 0.12 }),
  };
  for (let s = 1; s <= 5; s++) {
    SFX[`doom${s}`] = (t) => {
      tone(t, { f: 110 - s * 8, f2: 28, dur: 1.6 + s * 0.2, type: 'sine', gain: 0.55 });
      noise(t, { dur: 1.8 + s * 0.2, gain: 0.18 + s * 0.05, type: 'lowpass', f: 160 + s * 60, f2: 60, attack: 0.1 });
      tone(t, { f: 90 + s * 15, f2: 260 + s * 220, dur: 1.8, type: 'sawtooth', gain: 0.05 + s * 0.012, attack: 0.9, lp: 1200 + s * 400 });
      if (s >= 3) [0, 6].forEach((semi) => tone(t, { f: MIDI(45 + semi), dur: 2, type: 'square', gain: 0.05, lp: 700, attack: 0.3 }));
      if (s === 5) noise(t + 1.2, { dur: 1.4, gain: 0.5, type: 'highpass', f: 800, attack: 0.6 });
    };
  }

  // ---- adaptive music: eighth-note grid, 16 steps per chord, 4 chords per loop
  const CALM = { roots: [45, 41, 48, 43], minor: [true, false, false, false] };
  const DARK = { roots: [45, 46, 41, 40], minor: [true, false, true, false] };
  function scheduleStep(i, t) {
    const prog = intensity >= 0.6 ? DARK : CALM;
    const chord = Math.floor(i / 16) % 4; const inChord = i % 16;
    const root = prog.roots[chord]; const third = prog.minor[chord] ? 3 : 4;
    const tones = [root, root + third, root + 7];
    const spb = 60 / tempo() / 2;
    if (inChord === 0) {
      tones.forEach((n, k) => {
        [-6, 6].forEach((d) => tone(t, { f: MIDI(n + 12), dur: spb * 16, type: 'sawtooth', gain: 0.022, attack: spb * 5, bus: musicBus, lp: 500 + intensity * 900, detune: d + k }));
      });
      tone(t, { f: MIDI(root - 12), dur: spb * 16, type: 'sine', gain: 0.1, attack: 0.4, bus: musicBus });
    }
    if (intensity > 0.12 && [0, 3, 6, 8, 11, 14].includes(inChord)) tone(t, { f: MIDI(root), dur: spb * 1.6, type: 'triangle', gain: 0.09 + intensity * 0.05, bus: musicBus });
    if (intensity > 0.28 && (i * 7 + chord) % 3 !== 1) tone(t, { f: MIDI(tones[i % 3] + 24), dur: spb * 1.2, type: 'triangle', gain: 0.035, bus: musicBus });
    if (intensity > 0.45 && inChord % 2 === 1) noise(t, { dur: 0.04, gain: 0.025 + intensity * 0.02, type: 'highpass', f: 7000, bus: musicBus });
    if (intensity > 0.58 && inChord % 4 === 0) tone(t, { f: 120, f2: 42, dur: 0.16, type: 'sine', gain: 0.22, bus: musicBus });
    if (intensity > 0.82 && inChord === 0) tone(t, { f: MIDI(root + 18), dur: spb * 15, type: 'sawtooth', gain: 0.018, attack: 1, bus: musicBus, lp: 900, detune: 25 });
  }
  const tempo = () => 78 + intensity * 42;

  function pump() {
    if (!ctx || !musicOn) return;
    const ahead = ctx.currentTime + 0.35;
    if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;
    let guard = 0;
    while (nextTime < ahead && guard++ < 16) {
      scheduleStep(step, nextTime);
      nextTime += 60 / tempo() / 2;
      step = (step + 1) % 64;
    }
    musicLp.frequency.setTargetAtTime(900 + intensity * 4200, ctx.currentTime, 0.4);
  }

  return {
    get available() { return !!Ctor; },
    get settings() { return { ...settings }; },
    /** Call from a user gesture (browsers block audio before one). */
    unlock() { return ensure() !== null; },
    setSettings(p) { Object.assign(settings, p); applyVolumes(); },
    setIntensity(x) { intensity = Math.max(0, Math.min(1, x)); },
    get intensity() { return intensity; },
    startMusic() {
      if (!ensure() || musicOn) return;
      musicOn = true; nextTime = ctx.currentTime + 0.1; step = 0;
      timer = setIv(pump, 100);
    },
    stopMusic() { musicOn = false; if (timer !== null) { clearIv(timer); timer = null; } },
    pauseMusic(p) { if (p) { if (timer !== null) { clearIv(timer); timer = null; } } else if (musicOn && timer === null && ctx) { nextTime = ctx.currentTime + 0.1; timer = setIv(pump, 100); } },
    sfx(name) {
      const fn = SFX[name];
      if (!fn || !ensure() || settings.muted) return false;
      lastSfx = name;
      fn(ctx.currentTime + 0.005);
      return true;
    },
    get lastSfx() { return lastSfx; },
    pump,
  };
}
