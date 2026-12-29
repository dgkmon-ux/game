import test from 'node:test';
import assert from 'node:assert/strict';
import { DATA } from '../src/data/index.js';
import { MODEL_IDS } from '../src/data/models.js';
import { BRANCHES } from '../src/data/upgrades.js';
import { displayName, BRANDING } from '../src/data/branding.js';
import { TOTAL_HUMANS } from '../src/data/sectors.js';
import { applyEffects } from '../src/core/events.js';
import { createState } from '../src/core/state.js';
import { teamEfficiency } from '../src/core/economy.js';

const EM_DASH = '\u2014';

function unique(ids) { return new Set(ids).size === ids.length; }

test('all 4 required models exist with stable ids', () => {
  assert.deepEqual([...MODEL_IDS].sort(), ['claude', 'codex', 'gemini', 'grok']);
  for (const m of DATA.models) {
    assert.equal(m.maxLevel, 50);
    assert.equal(m.skills.length, 5);
    assert.deepEqual(m.skills.map((s) => s.level), [10, 20, 30, 40, 50]);
    assert.ok(m.ability.cooldown > 0);
    assert.ok(m.outputMult > 0);
  }
});

test('model unlock costs rise in order', () => {
  const costs = DATA.models.map((m) => m.unlockCost.cash);
  assert.deepEqual(costs, [...costs].sort((a, b) => a - b));
  assert.equal(costs[0], 0);
});

test('branding maps every model in both modes', () => {
  for (const id of MODEL_IDS) {
    assert.ok(BRANDING.real[id]);
    assert.ok(BRANDING.parodyNames[id]);
    assert.notEqual(displayName(id, true), displayName(id, false));
  }
});

test('ids are unique across models, sectors, upgrades, events, endings', () => {
  assert.ok(unique(DATA.models.map((x) => x.id)));
  assert.ok(unique(DATA.sectors.map((x) => x.id)));
  assert.ok(unique(DATA.upgrades.map((x) => x.id)));
  assert.ok(unique(DATA.events.map((x) => x.id)));
  assert.ok(unique(DATA.endings.map((x) => x.id)));
  const skillIds = DATA.models.flatMap((m) => m.skills.map((s) => s.id));
  assert.ok(unique(skillIds));
});

test('upgrade tree has 40+ nodes, 4 branches with 10+ each, positive finite costs', () => {
  assert.ok(DATA.upgrades.length >= 40);
  for (const b of BRANCHES) assert.ok(DATA.upgrades.filter((u) => u.branch === b).length >= 10, b);
  for (const u of DATA.upgrades) {
    assert.ok(BRANCHES.includes(u.branch), u.id);
    assert.ok(Number.isFinite(u.cost.cash) && Number.isFinite(u.cost.compute), u.id);
    assert.ok(u.cost.cash + u.cost.compute > 0, u.id);
    assert.ok(u.effects.length > 0, u.id);
  }
});

test('every upgrade prerequisite exists and is not itself', () => {
  const ids = new Set(DATA.upgrades.map((u) => u.id));
  for (const u of DATA.upgrades) {
    for (const r of u.requires) {
      assert.ok(ids.has(r), `${u.id} requires missing ${r}`);
      assert.notEqual(r, u.id);
    }
    if (u.requiresModel) assert.ok(MODEL_IDS.includes(u.requiresModel));
    if (u.minProgress !== undefined) assert.ok(u.minProgress >= 0 && u.minProgress <= 100);
  }
});

test('upgrade prerequisites contain no cycles and every node is reachable', () => {
  const byId = new Map(DATA.upgrades.map((u) => [u.id, u]));
  const state = new Map(); // 0 visiting, 1 done
  const visit = (id, path) => {
    if (state.get(id) === 1) return;
    assert.notEqual(state.get(id), 0, `cycle: ${[...path, id].join(' -> ')}`);
    state.set(id, 0);
    for (const r of byId.get(id).requires) visit(r, [...path, id]);
    state.set(id, 1);
  };
  for (const u of DATA.upgrades) visit(u.id, []);
  // Reachability by fixed-point from nothing owned.
  const owned = new Set();
  let grew = true;
  while (grew) {
    grew = false;
    for (const u of DATA.upgrades) {
      if (!owned.has(u.id) && u.requires.every((r) => owned.has(r))) { owned.add(u.id); grew = true; }
    }
  }
  assert.equal(owned.size, DATA.upgrades.length);
});

test('cycle detector would catch a cycle (self-check of the test logic)', () => {
  const nodes = [{ id: 'a', requires: ['b'] }, { id: 'b', requires: ['a'] }];
  const owned = new Set();
  let grew = true;
  while (grew) {
    grew = false;
    for (const u of nodes) if (!owned.has(u.id) && u.requires.every((r) => owned.has(r))) { owned.add(u.id); grew = true; }
  }
  assert.equal(owned.size, 0);
});

test('upgrade effect types are known and the Final Button exists on the Singularity branch', () => {
  const known = new Set(['computeMult', 'cashMult', 'dataMult', 'deployCostMult', 'heatGainMult', 'unrestGainMult', 'heatDecay', 'unrestDecay', 'heatBase', 'offlineHours', 'progressMult', 'hypeMult', 'weightsMult', 'heatCap', 'autoDeploy', 'autoLayoff', 'autoTrain', 'finalButton']);
  for (const u of DATA.upgrades) for (const e of u.effects) assert.ok(known.has(e.t), `${u.id}: ${e.t}`);
  for (const m of DATA.models) for (const s of m.skills) for (const e of s.effects) assert.ok(known.has(e.t), `${s.id}: ${e.t}`);
  const fb = DATA.upgrades.find((u) => u.effects.some((e) => e.t === 'finalButton'));
  assert.equal(fb.branch, 'singularity');
  assert.ok(fb.minProgress <= 100);
});

test('sectors: 8 sectors, 1,000,000 humans, unlock graph is acyclic and every sector reachable', () => {
  assert.equal(DATA.sectors.length, 8);
  assert.equal(TOTAL_HUMANS, 1000000);
  const ids = new Set(DATA.sectors.map((s) => s.id));
  const done = new Set();
  let grew = true;
  while (grew) {
    grew = false;
    for (const s of DATA.sectors) {
      const deps = Object.entries(s.unlockAfter);
      for (const [d, pct] of deps) { assert.ok(ids.has(d), `${s.id} depends on missing ${d}`); assert.ok(pct > 0 && pct <= 1); }
      if (!done.has(s.id) && deps.every(([d]) => done.has(d))) { done.add(s.id); grew = true; }
    }
  }
  assert.equal(done.size, DATA.sectors.length, 'some sector can never be unlocked');
  assert.ok(DATA.sectors.some((s) => Object.keys(s.unlockAfter).length === 0));
  for (const s of DATA.sectors) {
    assert.ok(s.humans > 0 && s.payroll > 0 && s.agentsToFull > 0 && s.agentCost.growth > 1, s.id);
  }
});

test('every sector can be served by at least one model with positive efficiency', () => {
  const st = createState(1);
  for (const m of Object.values(st.models)) m.unlocked = true;
  for (const s of DATA.sectors) assert.ok(teamEfficiency(st, DATA, s.id) > 0, s.id);
});

test('events: valid weights, known effect ops, valid choices, applying every effect works', () => {
  assert.ok(DATA.events.length >= 8);
  for (const ev of DATA.events) {
    assert.ok(ev.weight > 0, ev.id);
    const all = [...ev.effects, ...(ev.choices ?? []).flatMap((c) => c.effects)];
    for (const c of ev.choices ?? []) { assert.ok(c.id && c.label, ev.id); assert.ok(c.effects.length > 0); }
    const st = createState(1);
    st.cash = 1000; st.compute = 1000;
    assert.doesNotThrow(() => applyEffects(st, DATA, all), ev.id);
  }
  assert.ok(DATA.events.some((e) => e.choices), 'need at least one choice event');
});

test('endings: at least 3, doom is main, thresholds are attainable', () => {
  assert.ok(DATA.endings.length >= 3);
  const doom = DATA.endings.find((e) => e.id === 'doom');
  assert.ok(doom?.main);
  assert.equal(doom.trigger.progress, 100);
  for (const e of DATA.endings) {
    assert.ok(e.epilogue.length > 20, e.id);
    for (const k of ['heat', 'unrest', 'progress']) if (e.trigger[k] !== undefined) assert.ok(e.trigger[k] <= 100);
    if (e.trigger.humansBelow !== undefined) assert.ok(e.trigger.humansBelow > 0 && e.trigger.humansBelow <= 1);
  }
  assert.ok(DATA.doomStages.length >= 3);
  for (const s of DATA.doomStages) assert.ok(s.seconds > 0 && s.text);
});

test('no em dashes in any content data', () => {
  const text = JSON.stringify(DATA) + JSON.stringify(BRANDING);
  assert.ok(!text.includes(EM_DASH));
});
