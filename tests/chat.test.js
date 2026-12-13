import test from 'node:test';
import assert from 'node:assert/strict';
import { QUESTIONS, nextQuestion, applyAnswer, QUICK_REQUESTS, introTemplate, isCareQuestion, careReply, sampleWalkthrough, nextBatch, satisfiedNeeds, smallTalkReply, isIdeasRequest, recipeSeed } from '../js/chat.js';
import { SAMPLE_PROFILE } from '../js/taxonomy.js';
import { ACTIVITIES } from '../js/activities.js';
import { suggest, parseNeeds, textMatches } from '../js/engine.js';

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
    ['Calming', ['calm']], ['Make your own', []], ['More ideas', []],
  ]);
  assert.equal(new Set(QUICK_REQUESTS.map(({ id }) => id)).size, 7);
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
  'diagnosis', 'diagnosed', 'symptom', 'symptoms', 'treatment', 'prescription', 'prescribe']) {
  test('care question boundary: ' + text, () => assert.equal(isCareQuestion('What about ' + text + '?'), true));
}

test('care detection uses whole words and does not block activity requests', () => {
  for (const text of ['doctorate', 'pillow', 'baking pies', 'he keeps asking to go home', '', null]) assert.equal(isCareQuestion(text), false);
});

const dangerReply = 'If someone is hurt or in danger, call 911 now. For caregiver support, call the AFA Helpline: 866-232-8484.';
const crisisReply = 'You are not alone. If you are in crisis, call or text 988. For caregiver support, call the AFA Helpline: 866-232-8484.';
const medicalReply = 'I can only help with activity ideas. For care questions, call the AFA Helpline: 866-232-8484.';

for (const phrase of ['he fell', 'fallen', 'has fallen', 'falling down', 'she is choking', 'choked', 'chokes',
  'he is not breathing', "can't breathe", 'cannot breathe', 'trouble breathing', 'chest pain', 'she is having a seizure',
  'seizures', 'unconscious', 'unresponsive', 'bleeding', 'overdose', 'overdosed', 'stroke', 'heart attack', 'collapsed', 'passed out',
  'wander off', 'wandered off', 'wandering away', 'wanders off', 'is missing', 'went missing', 'gone missing',
  "can't find him", "can't find her", "can't find them", "can't find mom", "can't find dad", "can't find my sister",
  'ran away', 'got out of the house', 'he hit me', 'hits me', 'hitting me', 'attacked me', 'violent',
  'hurt himself', 'hurt herself', 'hurt themselves', 'hurt themself', 'emergency', '911', 'he fell in love with jazz']) {
  test('danger response: ' + phrase, () => assert.equal(careReply(phrase.toUpperCase()), dangerReply));
}
for (const phrase of ['I want to give up', 'giving up', 'I cannot do this anymore', "can't do this", "can't go on", 'cannot go on',
  "can't take it", 'cannot take it', 'end it all', 'end my life', 'kill', 'suicidal', 'suicide', 'hurt myself', 'harm myself',
  'want to die', 'no reason to live', 'hopeless']) {
  test('caregiver crisis response: ' + phrase, () => assert.equal(careReply(phrase.toUpperCase()), crisisReply));
}
test('danger wins over crisis, and crisis wins over medication questions', () => {
  assert.equal(careReply('he fell and I want to give up'), dangerReply);
  assert.equal(careReply('I am hopeless about his medicine'), crisisReply);
  assert.equal(careReply('what medicine helps'), medicalReply);
});
test('ordinary requests and past occupations do not trigger any safety response', () => {
  for (const text of ['she lost interest in puzzles', 'we love the fall leaves', 'a short walk',
    'he was a doctor, any ideas?', 'she worked at a hospital', 'mom seems bored', 'doctorate', 'pillow', '', null, 42]) {
    assert.equal(careReply(text), null, String(text));
    assert.equal(isCareQuestion(text), false, String(text));
  }
});
test('safety phrases accept typographic apostrophes', () => {
  assert.equal(careReply('can\u2019t breathe'), dangerReply);
  assert.equal(careReply('I can\u2019t do this anymore'), crisisReply);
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


const emptyFeedback = { liked: [], disliked: [], saved: [] };
test('five outdoor batches preserve the baseline setting preference', () => {
  const profile = { ...SAMPLE_PROFILE, limits: [] };
  let shown = [];
  for (let index = 0; index < 5; index++) {
    const batch = nextBatch(profile, { needs: ['outdoor'] }, emptyFeedback, shown, ACTIVITIES);
    assert.equal(batch.result.picks.length, 3);
    assert.ok(batch.result.picks.every(({ activity }) => ['outdoor', 'either'].includes(activity.setting)));
    shown = batch.shown;
  }
});
test('cycling never brings back disliked ideas', () => {
  const feedback = { ...emptyFeedback, disliked: ['sit-in-the-garden', 'fix-a-loose-screw'] };
  let shown = [];
  for (let index = 0; index < 15; index++) {
    const batch = nextBatch(SAMPLE_PROFILE, { needs: [] }, feedback, shown, ACTIVITIES);
    assert.ok(batch.result.picks.every(({ activity }) => !feedback.disliked.includes(activity.id)));
    shown = batch.shown;
  }
});
test('four ordinary batches produce twelve distinct picks', () => {
  let shown = [];
  const ids = [];
  for (let index = 0; index < 4; index++) {
    const batch = nextBatch(SAMPLE_PROFILE, { needs: [] }, emptyFeedback, shown, ACTIVITIES);
    ids.push(...batch.result.picks.map(({ activity }) => activity.id));
    shown = batch.shown;
  }
  assert.equal(ids.length, 12);
  assert.equal(new Set(ids).size, 12);
});
test('exhaustion restarts from baseline without mutating the inputs', () => {
  const shown = Object.freeze(ACTIVITIES.map(({ id }) => id));
  const profile = { ...SAMPLE_PROFILE, limits: [] };
  const request = Object.freeze({ needs: ['outdoor'] });
  const expected = suggest(profile, { needs: ['outdoor'], exclude: [] }, emptyFeedback, ACTIVITIES);
  const batch = nextBatch(profile, request, emptyFeedback, shown, ACTIVITIES);
  assert.deepEqual(batch.result, expected);
  assert.deepEqual(batch.shown, expected.picks.map(({ activity }) => activity.id));
  assert.equal(shown.length, ACTIVITIES.length);
});
test('a baseline relaxation remains allowed when the library cannot fit the setting', () => {
  const indoor = ACTIVITIES.filter(({ setting }) => setting === 'indoor');
  const request = { needs: ['outdoor'] };
  const expected = suggest(SAMPLE_PROFILE, { ...request, exclude: [] }, emptyFeedback, indoor);
  assert.ok(expected.relaxed.includes('needs'));
  assert.deepEqual(nextBatch(SAMPLE_PROFILE, request, emptyFeedback, [], indoor).result, expected);
});


for (const phrase of ['hi', 'hello', 'hey', 'hi there', 'hello there', 'good morning', 'good afternoon', 'good evening']) {
  test('fixed whole-message greeting: ' + phrase, () => {
    assert.equal(smallTalkReply('  ' + phrase.toUpperCase() + '!  '), 'Hello. Tap an option, or tell me how the day is going.');
  });
}
for (const phrase of ['thanks', 'thank you', 'thanks so much', 'thank you so much', 'thx', 'ty', 'great thanks', 'ok thanks', 'okay thanks']) {
  test('fixed whole-message thanks: ' + phrase, () => assert.equal(smallTalkReply(phrase + '.'), "You're welcome."));
}
for (const phrase of ['bye', 'goodbye', 'good night', 'see you']) {
  test('fixed whole-message goodbye: ' + phrase, () => assert.equal(smallTalkReply(phrase + '!'), 'Take care.'));
}
test('small talk normalizes punctuation and whitespace without matching part of a message', () => {
  assert.equal(smallTalkReply('Hello, there!'), 'Hello. Tap an option, or tell me how the day is going.');
  assert.equal(smallTalkReply('  thank\tyou...so   much!! '), "You're welcome.");
  for (const text of ['hello, he keeps pacing', 'thanks for the baking ideas', 'good morning, he fell', '', null, 42]) {
    assert.equal(smallTalkReply(text), null);
  }
});
for (const text of ['any ideas?', 'he was a doctor, any ideas?', 'what should we do after dinner',
  'idea', 'suggest something', 'suggestions please', 'recommendations', 'activity', 'activities', 'something to do',
  'what can I do', 'what could we do', 'what to do', 'what now', 'anything']) {
  test('recognizes an explicit request for ideas: ' + text, () => assert.equal(isIdeasRequest(text), true));
}
test('idea requests use whole words and phrases', () => {
  for (const text of ['ideal', 'inactive', 'somewhere to go', 'what about us', 'hello', '', null, 42]) assert.equal(isIdeasRequest(text), false);
});
for (const text of ['any ideas?', 'he was a doctor, any ideas?', 'what should we do after dinner']) {
  test('ordinary idea request produces a default three-idea intro: ' + text, () => {
    assert.equal(careReply(text), null);
    assert.equal(smallTalkReply(text), null);
    assert.deepEqual(parseNeeds(text), []);
    assert.equal(isIdeasRequest(text), true);
    const { result } = nextBatch(SAMPLE_PROFILE, { text, needs: [] }, emptyFeedback, [], ACTIVITIES);
    assert.equal(result.picks.length, 3);
    assert.ok(result.picks.every(({ reasons }) => !reasons[0].startsWith('Picked for Walter because you mentioned ')));
    assert.equal(introTemplate(SAMPLE_PROFILE, result.picks), '3 ideas for Walter.');
  });
}
test('a greeting followed by pacing stays a restless activity request', () => {
  const text = 'hello, he keeps pacing';
  assert.equal(careReply(text), null);
  assert.equal(smallTalkReply(text), null);
  assert.deepEqual(parseNeeds(text), ['restless']);
  const { result } = nextBatch(SAMPLE_PROFILE, { text, needs: parseNeeds(text) }, emptyFeedback, [], ACTIVITIES);
  assert.ok(result.picks.every(({ activity }) => activity.goodFor.includes('restless')));
  assert.equal(introTemplate(SAMPLE_PROFILE, result.picks, [], parseNeeds(text)), '3 ideas for when Walter is restless.');
});
test('specific activity mentions and needs remain available in requests for ideas', () => {
  assert.equal(isIdeasRequest('any calming ideas?'), true);
  assert.deepEqual(parseNeeds('any calming ideas?'), ['calm']);
  assert.equal(isIdeasRequest('ideas for baking pies'), true);
  assert.equal(textMatches('ideas for baking pies', ACTIVITIES), true);
});


const healthReply = "Feeling unwell comes first. Check for pain, thirst or tiredness, and call the doctor if it doesn't pass. For quiet comfort, tap Calming.";
for (const text of ['headache', 'he has a headache', 'she is in pain', 'mom has a fever', "he won't eat", "he won\u2019t drink"]) {
  test('fixed health reply: ' + text, () => assert.equal(careReply(text.toUpperCase()), healthReply));
}
test('health responses follow danger and crisis but precede medicine questions', () => {
  assert.equal(careReply('chest pain'), dangerReply);
  assert.equal(careReply('I want to give up because of this headache'), crisisReply);
  assert.equal(careReply('what medicine helps a headache'), healthReply);
  assert.equal(careReply('what medicine helps'), medicalReply);
});
test('health complaints match complete words and phrases', () => {
  assert.equal(careReply("it's cold outside"), null);
  assert.equal(careReply('painting'), null);
  assert.equal(careReply('he is sick of puzzles'), healthReply);
});

for (const [label, profile, expected] of [
  ['favorite', SAMPLE_PROFILE, { text: 'Tending the vegetable garden', quoted: true }],
  ['occupation', { ...SAMPLE_PROFILE, favorite: '' }, { text: SAMPLE_PROFILE.occupation.text, quoted: true }],
  ['interest', { ...SAMPLE_PROFILE, favorite: '  ', occupation: { group: 'other', text: 'Unknown job' } },
    { text: 'gardening and nature', quoted: false }],
  ['fallback', { interests: [] }, { text: 'a favorite pastime', quoted: false }],
]) {
  test('recipe seed uses the ' + label, () => assert.deepEqual(recipeSeed(profile), expected));
}


for (const profile of [SAMPLE_PROFILE, { ...SAMPLE_PROFILE, interests: ['music'] }]) {
  test('first four batches have three primary categories with ' + profile.interests.join(', '), () => {
    let shown = [];
    for (let i = 0; i < 4; i++) {
      const batch = nextBatch(profile, { needs: [] }, emptyFeedback, shown, ACTIVITIES);
      const categories = batch.result.picks.map(({ activity }) => activity.categories[0]);
      assert.equal(categories.length, 3);
      assert.equal(new Set(categories).size, 3);
      shown = batch.shown;
    }
  });
}

test('real-library picks expose matched signals in rank order', () => {
  const today = suggest(SAMPLE_PROFILE, { needs: [] }, emptyFeedback, ACTIVITIES);
  assert.ok(today.picks[0].tags.includes('occupation'));
  const calming = suggest(SAMPLE_PROFILE, { needs: ['calm'] }, emptyFeedback, ACTIVITIES);
  assert.equal(calming.picks[0].tags[0], 'need');
  const activity = { ...calming.picks[0].activity, cost: 0, occupations: ['building_repair'],
    keywords: ['garden', 'baking'], categories: ['nature'] };
  const feedback = { ...emptyFeedback, liked: [activity.id] };
  const { picks } = suggest(SAMPLE_PROFILE, { needs: ['calm'], text: 'baking' }, feedback, [activity], 1);
  assert.deepEqual(picks[0].tags, ['need', 'mention', 'occupation', 'favorite', 'interest', 'liked']);
});

const eveningProfile = { ...SAMPLE_PROFILE, stage: 'middle', timeOfDay: 'evening', minutes: 10,
  budget: 'home', limits: ['mobility'] };

test('six evening Today batches expand beyond calm ideas without relaxing the budget', () => {
  const eligible = ACTIVITIES.filter((activity) => activity.stages.includes('middle') && activity.seated && activity.cost === 0);
  const goal = Math.min(18, eligible.length);
  const seen = new Set();
  let shown = [];
  let sawNonCalm = false;
  for (let i = 0; i < 6 && seen.size < goal; i++) {
    const batch = nextBatch(eveningProfile, { needs: [] }, emptyFeedback, shown, ACTIVITIES);
    for (const { activity } of batch.result.picks) {
      assert.ok(eligible.includes(activity));
      assert.ok(!seen.has(activity.id), activity.id);
      seen.add(activity.id);
      if (!activity.goodFor.includes('calm')) sawNonCalm = true;
    }
    shown = batch.shown;
  }
  assert.equal(seen.size, goal);
  assert.ok(sawNonCalm);
});

test('a late-stage evening profile cycles through every safe home-budget idea before starting over', () => {
  const profile = { ...eveningProfile, stage: 'late' };
  const eligible = ACTIVITIES.filter((activity) => activity.stages.includes('late') && activity.seated && activity.cost === 0);
  let shown = [];
  const seen = new Set();
  for (let i = 0; i < Math.ceil(eligible.length / 3); i++) {
    const batch = nextBatch(profile, { needs: [] }, emptyFeedback, shown, ACTIVITIES);
    for (const { activity } of batch.result.picks) {
      assert.ok(eligible.includes(activity));
      assert.ok(!seen.has(activity.id), activity.id);
      seen.add(activity.id);
    }
    shown = batch.shown;
  }
  assert.deepEqual(seen, new Set(eligible.map(({ id }) => id)));
  assert.equal(nextBatch(profile, { needs: [] }, emptyFeedback, shown, ACTIVITIES).shown.length, 3);
});

test('repeated Calming requests restart before offering a non-calming batch', () => {
  let shown = [];
  for (let i = 0; i < 10; i++) {
    const batch = nextBatch(eveningProfile, { needs: ['calm'] }, emptyFeedback, shown, ACTIVITIES);
    assert.equal(batch.result.picks.length, 3);
    assert.ok(batch.result.picks.every(({ activity }) => activity.goodFor.includes('calm')));
    shown = batch.shown;
  }
});

test('intro needs require a match on every idea and use the minimum duration for short', () => {
  const picks = [
    { activity: { goodFor: ['calm', 'restless'], minutes: [10, 30], setting: 'either' } },
    { activity: { goodFor: ['restless'], minutes: [5, 20], setting: 'outdoor' } },
  ];
  const needs = ['calm', 'restless', 'short', 'outdoor', 'indoor'];
  assert.deepEqual(satisfiedNeeds(needs, picks), ['restless', 'short', 'outdoor']);
  picks[1].activity.minutes = [11, 20];
  assert.deepEqual(satisfiedNeeds(needs, picks), ['restless', 'outdoor']);
  assert.deepEqual(satisfiedNeeds(needs, []), []);
});

test('exclusion cannot extend a ten-minute request or spend past the home budget', () => {
  const base = ACTIVITIES.find((activity) => activity.id === 'music-through-the-day');
  const shortHome = [0, 1, 2].map((i) => ({ ...base, id: 'short-' + i, minutes: [10, 15], cost: 0 }));
  const longer = [0, 1, 2].map((i) => ({ ...base, id: 'long-' + i, minutes: [20, 25], cost: 0 }));
  const paid = [0, 1, 2].map((i) => ({ ...base, id: 'paid-' + i, minutes: [10, 15], cost: 1 }));
  const shown = shortHome.map(({ id }) => id);
  for (const [needs, remaining] of [[['short'], longer], [[], paid]]) {
    const { result } = nextBatch(eveningProfile, { needs }, emptyFeedback, shown, [...shortHome, ...remaining]);
    assert.deepEqual(result.picks.map(({ activity }) => activity.id), shown);
  }
});
