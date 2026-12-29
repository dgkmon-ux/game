// Minimal fake DOM, just enough for src/ui to build and update every screen under node:test.
class FakeText { constructor(t) { this.nodeType = 3; this.data = String(t); this.parentNode = null; } get textContent() { return this.data; } set textContent(v) { this.data = String(v); } }

class ClassList {
  constructor(el) { this.el = el; this.set = new Set(); }
  add(...c) { c.forEach((x) => x && this.set.add(x)); this.sync(); }
  remove(...c) { c.forEach((x) => this.set.delete(x)); this.sync(); }
  contains(c) { return this.set.has(c); }
  toggle(c, f) { const on = f ?? !this.set.has(c); on ? this.set.add(c) : this.set.delete(c); this.sync(); return on; }
  sync() { this.el._class = [...this.set].join(' '); }
}

export class FakeElement {
  constructor(tag, doc) {
    this.nodeType = 1; this.tagName = tag.toUpperCase(); this.ownerDocument = doc; this.children = []; this.parentNode = null;
    this.attributes = {}; this.style = { setProperty() {} }; this.dataset = {}; this.listeners = {}; this.classList = new ClassList(this); this._class = '';
    this.value = ''; this.checked = false; this.width = 0; this.height = 0;
  }
  get className() { return this._class; }
  set className(v) { this.classList.set = new Set(String(v).split(/\s+/).filter(Boolean)); this._class = [...this.classList.set].join(' '); }
  get firstChild() { return this.children[0] ?? null; }
  get lastChild() { return this.children[this.children.length - 1] ?? null; }
  get id() { return this.attributes.id ?? ''; }
  setAttribute(k, v) { this.attributes[k] = String(v); if (k === 'value') this.value = String(v); }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  removeAttribute(k) { delete this.attributes[k]; }
  hasAttribute(k) { return k in this.attributes; }
  appendChild(n) { if (n.parentNode) n.parentNode.removeChild(n); n.parentNode = this; this.children.push(n); return n; }
  append(...ns) { ns.forEach((n) => this.appendChild(typeof n === 'string' ? new FakeText(n) : n)); }
  removeChild(n) { const i = this.children.indexOf(n); if (i >= 0) this.children.splice(i, 1); n.parentNode = null; return n; }
  remove() { this.parentNode?.removeChild(this); }
  get textContent() { return this.children.map((c) => c.textContent).join(''); }
  set textContent(v) { this.children.forEach((c) => { c.parentNode = null; }); this.children = []; if (v !== '') this.appendChild(new FakeText(v)); }
  addEventListener(t, fn) { (this.listeners[t] ??= []).push(fn); }
  dispatch(type, extra = {}) { const ev = { type, target: this, clientX: 10, clientY: 10, preventDefault() {}, ...extra }; (this.listeners[type] ?? []).forEach((fn) => fn(ev)); return ev; }
  click() { return this.dispatch('click'); }
  getContext() { return null; }
  // Tiny selector support: '.class', 'tag', '#id'.
  matches(sel) { if (sel[0] === '.') return this.classList.contains(sel.slice(1)); if (sel[0] === '#') return this.id === sel.slice(1); return this.tagName === sel.toUpperCase(); }
  querySelectorAll(sel) { const out = []; const walk = (n) => { for (const c of n.children) { if (c.nodeType === 1) { if (c.matches(sel)) out.push(c); walk(c); } } }; walk(this); return out; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
}

export function createFakeDocument(ids = ['bg', 'app', 'doom', 'fx-layer', 'toasts', 'modal-root']) {
  const doc = {
    listeners: {}, visibilityState: 'visible',
    createElement: (t) => new FakeElement(t, doc),
    createTextNode: (t) => new FakeText(t),
    addEventListener(t, fn) { (this.listeners[t] ??= []).push(fn); },
    getElementById(id) { return doc.body.querySelector(`#${id}`); },
  };
  doc.body = new FakeElement('body', doc);
  for (const id of ids) { const e = doc.createElement(id === 'bg' ? 'canvas' : 'div'); e.setAttribute('id', id); doc.body.appendChild(e); }
  return doc;
}

export const textOf = (el) => el.textContent;
export function findAll(el, pred) { const out = []; const walk = (n) => { if (n.nodeType === 1) { if (pred(n)) out.push(n); n.children.forEach(walk); } }; walk(el); return out; }
export const byText = (root, tag, re) => findAll(root, (n) => n.tagName === tag.toUpperCase() && re.test(n.textContent));

export function createFakeLocalStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, _m: m };
}

/** Manual timer queue: nothing runs until flush() is called. */
export function createTimers() {
  const q = [];
  return { setTimeout: (fn, ms) => { q.push({ fn, ms }); return q.length; }, flush(n = 50) { let i = 0; while (q.length && i++ < n) q.shift().fn(); }, get pending() { return q.length; } };
}
