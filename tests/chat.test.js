import test from 'node:test';
import assert from 'node:assert/strict';
import { QUESTIONS, nextQuestion, applyAnswer, QUICK_REQUESTS, introTemplate, isCareQuestion, careReply, sampleWalkthrough } from '../js/chat.js';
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
    ['Ideas for today', []], ['10 minutes', ['short']],
    ['Restless', ['restless']], ['Outdoors', ['outdoor']],
    ['Calming', ['calm']], ['More ideas', []],
  ]);
  assert.equal(new Set(QUICK_REQUESTS.map(({ id }) => id)).size, 6);
});

test('short intros keep the name and claim rules without preference explanations', () => {
  const intro = introTemplate(SAMPLE_PROFILE, [{}, {}, {}], ['timeOfDay', 'minutes', 'budget', 'needs']);
  assert.equal(intro, '3 ideas for Walter.');
  assert.doesNotMatch(intro, /\b(cure|slow|prevent|reverse|treat)/i);
  assert.doesNotMatch(introTemplate(SAMPLE_PROFILE, [], []), /\b(cure|slow|prevent|reverse|treat)/i);
});

for (const [needs, mention, expected] of [
  [['calm'], '', '3 calming ideas for Walter.'],
  [['restless'], '', '3 ideas for when Walter is restless.'],
  [['short'], '', '3 quick ideas for Walter.'],
  [['outdoor'], '', '3 outdoor ideas for Walter.'],
  [['indoor'], '', '3 indoor ideas for Walter.'],
  [['short', 'indoor'], '', '3 quick indoor ideas for Walter.'],
  [[], 'baking', '3 ideas for Walter, starting with "baking".'],
  [[], '', '3 ideas for Walter.'],
]) {
  test('intro acknowledges ' + (needs.join('+') || mention || 'today'), () => {
    assert.equal(introTemplate(SAMPLE_PROFILE, [{}, {}, {}], [], needs, mention), expected);
  });
}

test('request intro uses the actual count and drops preference explanations', () => {
  const text = introTemplate(SAMPLE_PROFILE, [{}], ['minutes'], ['short', 'indoor']);
  assert.equal(text, '1 quick indoor idea for Walter.');
  assert.doesNotMatch(text, /\b(he|she|his|her|him|cure|slow|prevent|reverse|treat)\b/i);
});


test('setting and restless combine in a short intro', () => {
  assert.equal(introTemplate(SAMPLE_PROFILE, [{}, {}, {}], [], ['indoor', 'restless']), '3 indoor ideas for when Walter is restless.');
});

for (const text of ['cure', 'cured', 'medicine', 'medication', 'medications', 'pill', 'pills', 'dose', 'dosage',
  'doctor', 'diagnosis', 'diagnosed', 'symptom', 'symptoms', 'treatment', 'prescription', 'prescribe', 'hospital', 'emergency', '911']) {
  test('care question boundary: ' + text, () => assert.equal(isCareQuestion('What about ' + text + '?'), true));
}

test('care detection uses whole words and does not block activity requests', () => {
  for (const text of ['doctorate', 'pillow', 'baking pies', 'he keeps asking to go home', '', null]) assert.equal(isCareQuestion(text), false);
});

test('care replies give only the helpline and the exact emergency prefix', () => {
  const base = 'I can only help with activity ideas. For care questions, call the AFA Helpline: 866-232-8484.';
  assert.equal(careReply('what medicine helps'), base);
  assert.equal(careReply('This is an emergency'), 'If this is an emergency, call 911. ' + base);
  assert.equal(careReply('Call 911'), 'If this is an emergency, call 911. ' + base);
  assert.equal(careReply('baking'), null);
});


test('question prompts and compact options match the one-turn flow', () => {
  assert.deepEqual(QUESTIONS.map((q) => q.prompt(SAMPLE_PROFILE)), [
    'Who are you caring for? A first name is enough.', 'Which stage fits Walter?',
    'What work did Walter do?', 'What does Walter enjoy?', 'One thing Walter loved doing?',
    'Anything to keep in mind?', 'What can we use?', 'Best time of day?', 'How long?',
  ]);
  assert.deepEqual(QUESTIONS.find((q) => q.id === 'stage').options.map(({ label, description }) => [label, description]), [
    ['Early', 'Mostly independent'], ['Middle', 'Needs daily help'], ['Late', 'Needs full support'], ['Not sure', undefined],
  ]);
  assert.deepEqual(QUESTIONS.find((q) => q.id === 'budget').options.map((o) => o.label), ['Things at home', 'Small budget', 'Anything']);
  assert.deepEqual(QUESTIONS.find((q) => q.id === 'minutes').options.map((o) => o.label), ['10 min', '20 min', '30 min', '60 min']);
});


test('sample walkthrough has nine complete, consistently labelled exchanges', () => {
  const steps = sampleWalkthrough();
  assert.equal(steps.length, 9);
  assert.equal(steps[0].question, 'Who are you caring for? A first name is enough.');
  assert.equal(steps[0].answer, 'Walter');
  assert.deepEqual(steps.map((step) => step.answer), [
    'Walter', 'Middle', 'Building maintenance supervisor', 'Gardening and nature, Music',
    'Tending the vegetable garden', 'Uses a walker or wheelchair', 'Things at home', 'Morning', '30 min',
  ]);
  assert.ok(steps.every(({ question, answer }) => question.trim() && answer.trim()));
  steps[0].answer = 'Changed';
  assert.equal(sampleWalkthrough()[0].answer, 'Walter');
});
