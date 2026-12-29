// Number and time formatting. Pure.
const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

/** fmt(1234567) -> "1.23M". notation: 'standard' | 'scientific'. */
export function fmt(n, notation = 'standard') {
  if (!Number.isFinite(n)) return n > 0 ? 'Infinity' : n < 0 ? '-Infinity' : '0';
  const neg = n < 0;
  const a = Math.abs(n);
  let out;
  if (a < 1000) out = a >= 100 ? a.toFixed(0) : a >= 10 ? a.toFixed(1).replace(/\.0$/, '') : a.toFixed(2).replace(/\.?0+$/, '') || '0';
  else if (notation === 'scientific' || a >= 1e36) out = a.toExponential(2).replace('+', '');
  else {
    const tier = Math.min(SUFFIX.length - 1, Math.floor(Math.log10(a) / 3));
    const v = a / 10 ** (tier * 3);
    out = (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + SUFFIX[tier];
  }
  return neg ? `-${out}` : out;
}

export const money = (n, notation) => `${n < 0 ? '-' : ''}$${fmt(Math.abs(n), notation)}`;
export const rate = (n, notation) => `${n < 0 ? '' : '+'}${fmt(n, notation)}/s`;
export const pct = (x, digits = 0) => `${(x * 100).toFixed(digits)}%`;

export function duration(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}
