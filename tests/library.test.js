import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTIVITIES } from '../js/activities.js';
import { SOURCES } from '../js/sources.js';
import {
  STAGES, CATEGORIES, OCCUPATIONS, LIMITS, BUDGETS, SAMPLE_PROFILE,
} from '../js/taxonomy.js';
import { suggest } from '../js/engine.js';

const EMPTY = { liked: [], disliked: [], saved: [] };
const REQ = { needs: [], exclude: [] };
const catIds = CATEGORIES.map((c) => c.id);
const occIds = OCCUPATIONS.map((o) => o.id);
const limitIds = LIMITS.map((l) => l.id);
const GOOD_FOR = ['restless', 'calm', 'short'];

const subsets = (arr) => arr.reduce((acc, x) => acc.concat(acc.map((s) => [...s, x])), [[]]);
const texts = (a) => [a.title, a.summary, ...a.steps, ...Object.values(a.adapt), ...(a.variations ?? []), a.safety ?? '', ...a.materials];

test('ids are unique and kebab-case', () => {
  const ids = ACTIVITIES.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
});

test('every field is present with the right type', () => {
  assert.ok(ACTIVITIES.length >= 36);
  for (const a of ACTIVITIES) {
    const m = a.id;
    for (const k of ['id', 'title', 'summary', 'source', 'setting']) assert.equal(typeof a[k], 'string', `${m}.${k}`);
    for (const k of ['steps', 'categories', 'occupations', 'stages', 'materials', 'goodFor', 'keywords']) {
      assert.ok(Array.isArray(a[k]), `${m}.${k}`);
      assert.ok(a[k].every((x) => typeof x === 'string' && x.length > 0), `${m}.${k} items`);
    }
    for (const k of ['seated', 'needsHands', 'needsVision', 'needsHearing']) assert.equal(typeof a[k], 'boolean', `${m}.${k}`);
    assert.ok(a.adapt && typeof a.adapt === 'object', `${m}.adapt`);
    assert.ok(a.safety === null || (typeof a.safety === 'string' && a.safety.length > 0), `${m}.safety`);
    assert.ok([0, 1, 2].includes(a.cost), `${m}.cost`);
    assert.ok(['indoor', 'outdoor', 'either'].includes(a.setting), `${m}.setting`);
    assert.ok(Array.isArray(a.minutes) && a.minutes.length === 2 && a.minutes.every(Number.isInteger), `${m}.minutes`);
    assert.ok(a.steps.length >= 3 && a.steps.length <= 6, `${m} steps 3-6`);
    const words = a.title.split(/\s+/).length;
    assert.ok(words >= 2 && words <= 6, `${m} title length`);
    assert.ok(a.keywords.length >= 3 && a.keywords.length <= 8, `${m} keywords 3-8`);
    assert.ok(a.keywords.every((k) => k === k.toLowerCase()), `${m} keywords lowercase`);
    assert.ok(a.categories.length >= 1 && a.stages.length >= 1, `${m} categories and stages`);
  }
});

test('vocabulary values exist in the taxonomy', () => {
  for (const a of ACTIVITIES) {
    for (const c of a.categories) assert.ok(catIds.includes(c), `${a.id} category ${c}`);
    for (const o of a.occupations) assert.ok(occIds.includes(o), `${a.id} occupation ${o}`);
    for (const s of a.stages) assert.ok(STAGES.includes(s), `${a.id} stage ${s}`);
    for (const g of a.goodFor) assert.ok(GOOD_FOR.includes(g), `${a.id} goodFor ${g}`);
  }
});

test('source is a key of SOURCES and sources are complete', () => {
  for (const a of ACTIVITIES) assert.ok(Object.hasOwn(SOURCES, a.source), `${a.id} source`);
  assert.deepEqual(Object.keys(SOURCES).sort(), ['afa_guide', 'afa_stages', 'alz_assoc', 'nia']);
  for (const [k, s] of Object.entries(SOURCES)) {
    assert.equal(s.id, k);
    assert.ok(s.short && s.apa);
    assert.ok(s.url === null || /^https:\/\//.test(s.url));
  }
});

test('every activity has two distinct variations of reasonable length', () => {
  for (const a of ACTIVITIES) {
    assert.ok(Array.isArray(a.variations) && a.variations.length === 2, `${a.id} variations`);
    for (const v of a.variations) {
      assert.ok(typeof v === 'string' && v.trim().length > 0 && v.length <= 140, `${a.id}: ${v}`);
      assert.ok(v.split(/s+/).length <= 18, `${a.id} too many words: ${v}`);
      assert.doesNotMatch(v, /^try/i, `${a.id}: starts with try`);
    }
    assert.notEqual(a.variations[0], a.variations[1], `${a.id} distinct`);
    for (const v of a.variations) assert.ok(!a.steps.includes(v) && !Object.values(a.adapt).includes(v), `${a.id} repeats text`);
  }
});

test('adapt covers stages and minutes are ordered', () => {
  for (const a of ACTIVITIES) {
    assert.deepEqual(Object.keys(a.adapt).sort(), [...a.stages].sort(), `${a.id} adapt`);
    for (const t of Object.values(a.adapt)) assert.ok(typeof t === 'string' && t.length > 0);
    assert.ok(a.minutes[0] <= a.minutes[1], `${a.id} minutes`);
  }
});

test('coverage: stages, seated free ideas, categories, occupations, short ideas', () => {
  for (const s of STAGES) {
    const inStage = ACTIVITIES.filter((a) => a.stages.includes(s));
    assert.ok(inStage.length >= 3, `${s} has 3`);
    assert.ok(inStage.filter((a) => a.seated && a.cost === 0).length >= 3, `${s} has 3 seated free`);
  }
  for (const c of catIds) assert.ok(ACTIVITIES.some((a) => a.categories.includes(c)), `category ${c}`);
  for (const o of occIds.filter((x) => x !== 'other')) {
    assert.ok(ACTIVITIES.some((a) => a.occupations.includes(o)), `occupation ${o}`);
  }
  assert.ok(ACTIVITIES.some((a) => a.seated && a.cost === 0 && a.stages.includes('middle')
    && a.categories[0] === 'repair' && a.occupations.includes('building_repair')));
  assert.ok(ACTIVITIES.filter((a) => a.minutes[0] <= 10).length >= 8);
});

test('Walter gets a repair activity first', () => {
  const r = suggest(SAMPLE_PROFILE, REQ, EMPTY, ACTIVITIES);
  assert.ok(r.picks[0].activity.categories.includes('repair'));
});

test('every stage x limit subset x budget returns three picks that respect the filters', () => {
  for (const stage of [...STAGES, 'unsure']) {
    for (const limits of subsets(limitIds)) {
      for (const budget of BUDGETS) {
        const profile = { ...SAMPLE_PROFILE, stage, limits, budget, minutes: 10 };
        const { picks } = suggest(profile, REQ, EMPTY, ACTIVITIES);
        const label = `${stage} [${limits}] ${budget}`;
        assert.equal(picks.length, 3, label);
        const eff = stage === 'unsure' ? 'middle' : stage;
        for (const { activity: a } of picks) {
          assert.ok(a.stages.includes(eff), `${label} stage ${a.id}`);
          if (limits.includes('mobility')) assert.ok(a.seated, `${label} seated ${a.id}`);
          if (limits.includes('hands')) assert.ok(!a.needsHands, `${label} hands ${a.id}`);
          if (limits.includes('vision')) assert.ok(!a.needsVision, `${label} vision ${a.id}`);
          if (limits.includes('hearing')) assert.ok(!a.needsHearing, `${label} hearing ${a.id}`);
        }
      }
    }
  }
});

test('no claim words and no pronouns for the person', () => {
  for (const a of ACTIVITIES) {
    for (const t of texts(a)) {
      assert.doesNotMatch(t, /\b(cure|slow|prevent|reverse|treat)/i, `${a.id}: ${t}`);
      assert.doesNotMatch(t, /\b(he|she|his|her|hers|him|they|them|their|theirs)\b/i, `${a.id}: ${t}`);
    }
  }
});

test('late-stage activities keep to no real tools or heat', () => {
  const risky = /\b(screwdriver|knife|knives|stove|oven|broom|flame|power tool)/i;
  for (const a of ACTIVITIES.filter((x) => x.stages.includes('late'))) {
    for (const t of [...a.steps, ...a.materials, a.adapt.late]) assert.doesNotMatch(t, risky, `${a.id}: ${t}`);
  }
});
