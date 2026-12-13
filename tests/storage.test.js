import test from 'node:test';
import assert from 'node:assert/strict';
import { loadState, saveState, clearState } from '../js/storage.js';
import { SAMPLE_PROFILE } from '../js/taxonomy.js';

const defaults = () => ({ profile: null, feedback: { liked: [], disliked: [], saved: [] },
  shown: [], requests: [], smart: { on: false, size: 'small' } });
const fakeStorage = () => {
  const data = new Map();
  return { getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) };
};

test('state round trips under the required key and clear removes only that key', () => {
  const storage = fakeStorage();
  const state = { ...defaults(), profile: SAMPLE_PROFILE,
    feedback: { liked: ['one'], disliked: ['two'], saved: ['one'] }, shown: ['one', 'two'],
    requests: [{ text: '<b>More ideas</b>', date: '2026-12-13T12:00:00.000Z' }] };
  storage.setItem('unrelated', 'keep');
  assert.equal(saveState(state, storage), true);
  assert.deepEqual(JSON.parse(storage.getItem('silverlining.v1')), state);
  assert.deepEqual(loadState(storage), state);
  assert.equal(clearState(storage), true);
  assert.deepEqual(loadState(storage), defaults());
  assert.equal(storage.getItem('unrelated'), 'keep');
});

test('missing, corrupt, old and wrong-shaped data return a fresh default', () => {
  const storage = fakeStorage();
  for (const raw of [null, '{', 'null', '[]', '{}', JSON.stringify({ profile: SAMPLE_PROFILE }),
    JSON.stringify({ ...defaults(), profile: { name: 7 } }),
    JSON.stringify({ ...defaults(), profile: { ...SAMPLE_PROFILE, occupation: { group: 'bad', text: '' } } }),
    JSON.stringify({ ...defaults(), profile: { ...SAMPLE_PROFILE, stage: 'invalid' } }),
    JSON.stringify({ ...defaults(), feedback: { liked: [], disliked: [], saved: 'bad' } }),
    JSON.stringify({ ...defaults(), requests: [{}] }),
    JSON.stringify({ ...defaults(), shown: [12] }),
    JSON.stringify({ ...defaults(), smart: { on: true, size: 'invalid' } })]) {
    if (raw === null) storage.removeItem('silverlining.v1');
    else storage.setItem('silverlining.v1', raw);
    assert.deepEqual(loadState(storage), defaults(), String(raw));
  }
  const first = loadState(storage);
  first.feedback.liked.push('mutation');
  assert.deepEqual(loadState(storage), defaults());
});

test('partial profiles resume without making empty optional answers incomplete', () => {
  const storage = fakeStorage();
  for (const profile of [{}, { name: 'Ana', stage: 'unsure' },
    { ...SAMPLE_PROFILE, favorite: '', interests: [], limits: [] }]) {
    const state = { ...defaults(), profile };
    saveState(state, storage);
    assert.deepEqual(loadState(storage), state);
  }
});

test('unavailable or throwing storage never breaks loading, saving, or clearing', () => {
  const blocked = { getItem() { throw Error('blocked'); },
    setItem() { throw Error('quota'); }, removeItem() { throw Error('blocked'); } };
  for (const storage of [undefined, null, blocked]) {
    assert.deepEqual(loadState(storage), defaults());
    assert.equal(saveState(defaults(), storage), false);
    assert.equal(clearState(storage), false);
  }
});

test('a throwing localStorage getter is also safe', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Error('blocked'); } });
  try {
    assert.deepEqual(loadState(), defaults());
    assert.equal(saveState(defaults()), false);
    assert.equal(clearState(), false);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  }
});
