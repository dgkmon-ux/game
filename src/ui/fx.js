// Game feel helpers: floating text, screen shake, flashes. All respect the reduced-motion setting.
export function createFx({ doc, layer, root, setTimeout: st = globalThis.setTimeout, getSettings }) {
  const reduced = () => !!getSettings().reducedMotion;
  const make = (cls, text) => { const el = doc.createElement('div'); el.className = cls; if (text !== undefined) el.textContent = text; return el; };
  return {
    floatText(text, x, y, tone = 'good') {
      if (reduced() || !layer) return;
      const el = make(`float ${tone}`, text);
      el.style.left = `${Math.round(x)}px`; el.style.top = `${Math.round(y)}px`;
      layer.appendChild(el);
      st(() => el.remove?.(), 1200);
    },
    shake(strength = 1, ms = 400) {
      if (reduced() || !root) return;
      root.style.setProperty?.('--shake', String(strength));
      root.classList.add('shake');
      st(() => root.classList.remove('shake'), ms);
    },
    flash(tone = 'warn') {
      if (reduced() || !layer) return;
      const el = make(`flash ${tone}`);
      layer.appendChild(el);
      st(() => el.remove?.(), 500);
    },
    pulse(el) {
      if (reduced() || !el) return;
      el.classList.remove('pop'); el.classList.add('pop');
      st(() => el.classList.remove('pop'), 300);
    },
  };
}
