// Tiny DOM builder. Takes a document-like object so a minimal fake DOM can drive it in tests.
export function createH(doc) {
  const text = (s) => doc.createTextNode(String(s));
  function append(el, kid) {
    if (kid === null || kid === undefined || kid === false) return;
    if (Array.isArray(kid)) { kid.forEach((k) => append(el, k)); return; }
    el.appendChild(typeof kid === 'object' ? kid : text(kid));
  }
  /** h('button', { class: 'btn', onclick: fn, title: 'x', dataset: {id: 1}, style: {...}, text: 'hi' }, ...children) */
  function h(tag, props = {}, ...kids) {
    const el = doc.createElement(tag);
    for (const [k, v] of Object.entries(props ?? {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = String(v);
      else if (k === 'style') Object.assign(el.style, v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    kids.forEach((k) => append(el, k));
    return el;
  }
  return { h, text };
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
}
