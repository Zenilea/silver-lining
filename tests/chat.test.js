import test from 'node:test';
import assert from 'node:assert/strict';
import { QUESTIONS, nextQuestion, applyAnswer, QUICK_REQUESTS, introTemplate } from '../js/chat.js';
import { SAMPLE_PROFILE } from '../js/taxonomy.js';

test('answering the questions in order builds the sample profile', () => {
  let profile = null;
  for (const [id, value] of Object.entries(SAMPLE_PROFILE)) {
    assert.equal(nextQuestion(profile).id, id);
    profile = applyAnswer(profile, id, id === 'occupation' ? value.text : value);
  }
  assert.deepEqual(profile, SAMPLE_PROFILE);
  assert.equal(nextQuestion(profile), null);
  assert.deepEqual(QUESTIONS.map(({ id }) => id), Object.keys(SAMPLE_PROFILE));
});

test('answers preserve HTML as ordinary text and do not mutate the profile', () => {
  const name = '<img src=x onerror=alert(1)>';
  const original = { ...SAMPLE_PROFILE };
  assert.equal(applyAnswer(original, 'name', name).name, name);
  assert.equal(original.name, 'Walter');
  assert.equal(applyAnswer({}, 'favorite', name).favorite, name);
  assert.deepEqual(applyAnswer({}, 'occupation', name).occupation, { group: 'other', text: name });
});

test('occupation chips keep their group and typed occupations use the engine mapper', () => {
  assert.deepEqual(applyAnswer({}, 'occupation', 'office_finance').occupation,
    { group: 'office_finance', text: 'Office and finance' });
  assert.deepEqual(applyAnswer({}, 'occupation', 'Building superintendent').occupation,
    { group: 'building_repair', text: 'Building superintendent' });
});

test('empty optional and multi answers are complete, and editing changes one field', () => {
  const profile = { ...SAMPLE_PROFILE, favorite: '', interests: [], limits: [] };
  assert.equal(nextQuestion(profile), null);
  assert.deepEqual(applyAnswer(profile, 'minutes', 10), { ...profile, minutes: 10 });
  assert.equal(QUESTIONS.find(({ id }) => id === 'favorite').optional, true);
});

test('invalid answers cannot advance the chat', () => {
  for (const [id, value] of [['name', '  '], ['stage', 'unknown'], ['minutes', 11],
    ['interests', ['unknown']], ['limits', 'mobility'], ['budget', 'unknown']]) {
    assert.throws(() => applyAnswer({}, id, value));
  }
  assert.throws(() => applyAnswer({}, 'unknown', 'anything'));
});

test('quick requests have the required order and needs', () => {
  assert.deepEqual(QUICK_REQUESTS.map(({ label, needs }) => [label, needs]), [
    ['Ideas for today', []], ['We have 10 minutes', ['short']],
    ['Feeling restless', ['restless']], ['Something outdoors', ['outdoor']],
    ['Something calming', ['calm']], ['Show me different ones', []],
  ]);
  assert.equal(new Set(QUICK_REQUESTS.map(({ id }) => id)).size, 6);
});

test('intro mentions the person and names every relaxed preference in plain language', () => {
  const intro = introTemplate(SAMPLE_PROFILE, [{}, {}, {}], ['timeOfDay', 'minutes', 'budget', 'needs']);
  assert.ok(intro.includes('Walter'));
  for (const word of ['time of day', 'time limit', 'budget', 'indoor or outdoor']) assert.ok(intro.includes(word));
  assert.doesNotMatch(intro, /\b(cure|slow|prevent|reverse|treat)/i);
  assert.doesNotMatch(introTemplate(SAMPLE_PROFILE, [], []), /\b(cure|slow|prevent|reverse|treat)/i);
});


for (const [needs, mention, expected] of [
  [['calm'], '', 'Here are 3 calming ideas for Walter.'],
  [['restless'], '', 'Here are 3 ideas for when Walter seems restless.'],
  [['short'], '', 'Here are 3 quick ideas for Walter.'],
  [['outdoor'], '', 'Here are 3 ideas for time outside with Walter.'],
  [['indoor'], '', 'Here are 3 ideas for staying in with Walter.'],
  [['short', 'indoor'], '', 'Here are 3 quick ideas for staying in with Walter.'],
  [[], 'baking', 'Here are 3 ideas for Walter, starting with what you mentioned.'],
  [[], '', 'Here are 3 ideas for a good moment with Walter.'],
]) {
  test('intro acknowledges ' + (needs.join('+') || mention || 'today'), () => {
    assert.equal(introTemplate(SAMPLE_PROFILE, [{}, {}, {}], [], needs, mention), expected);
  });
}

test('request intro uses the actual count and preserves relaxed preferences', () => {
  const text = introTemplate(SAMPLE_PROFILE, [{}], ['minutes'], ['short', 'indoor']);
  assert.equal(text, 'Here is 1 quick idea for staying in with Walter. I loosened the time limit to find enough ideas.');
  assert.doesNotMatch(text, /\b(he|she|his|her|him|cure|slow|prevent|reverse|treat)\b/i);
});
