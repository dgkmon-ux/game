// Achievements and endings gallery.
import { art } from './assets.js';
import { duration } from './format.js';
import { setText, setClass } from './shell.js';

export function buildTrophies(app) {
  const { h, data } = app;
  const summary = h('div', { class: 'ach-summary' });
  const tiles = data.achievements.map((a) => {
    const img = h('img', { src: art.achievement(a.id), alt: '', width: 56, height: 56 });
    const name = h('div', { class: 'ach-name' }, a.name); const desc = h('div', { class: 'ach-desc' }, a.desc);
    return { a, el: h('div', { class: 'ach locked' }, img, h('div', {}, name, desc)) };
  });
  const endings = data.endings.map((e) => ({ e, el: h('div', { class: 'ending-row locked' }, h('strong', {}, e.name), h('p', {}, e.epilogue)) }));
  const stats = h('div', { class: 'stats' });
  const el = h('div', { class: 'trophies' },
    h('section', { class: 'panel' }, h('h2', {}, 'Achievements'), summary, h('div', { class: 'ach-grid' }, ...tiles.map((t) => t.el))),
    h('section', { class: 'panel' }, h('h2', {}, 'Endings seen'), h('div', { class: 'ending-list' }, ...endings.map((x) => x.el)), stats));
  return {
    el,
    update() {
      const s = app.state;
      const got = tiles.filter((t) => s.achievements?.[t.a.id]).length;
      setText(summary, `${got} of ${tiles.length} unlocked`);
      tiles.forEach((t) => setClass(t.el, 'locked', !s.achievements?.[t.a.id]));
      endings.forEach((x) => { const seen = !!s.gallery?.[x.e.id]; setClass(x.el, 'locked', !seen); });
      setText(stats, `Runs: ${s.runs}. Weights: ${app.fmt(s.weights)}. This run: ${duration(s.time)}. Lifetime Cash: ${app.money(s.lifetimeCash)}.`);
    },
  };
}
