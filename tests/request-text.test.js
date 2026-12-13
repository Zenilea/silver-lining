import test from 'node:test';
import assert from 'node:assert/strict';
import { suggest, textMatches } from '../js/engine.js';
import { SAMPLE_PROFILE } from '../js/taxonomy.js';
import { ACTIVITIES } from '../js/activities.js';

const feedback = { liked: [], disliked: [], saved: [] };
const profile = { ...SAMPLE_PROFILE, limits: [] };

test('a typed baking request ranks cooking ahead of the former occupation', () => {
  const result = suggest(profile, { text: 'she loved baking pies' }, feedback, ACTIVITIES);
  assert.ok(result.picks[0].activity.categories.includes('cooking'));
  assert.equal(result.picks[0].reasons[0], 'Picked for Walter because you mentioned "baking".');
});

test('short, missing and non-string request text leave suggestions unchanged', () => {
  const expected = suggest(profile, {}, feedback, ACTIVITIES);
  for (const text of ['the', '', undefined, null, 42, {}]) {
    assert.deepEqual(suggest(profile, { text }, feedback, ACTIVITIES), expected);
    assert.equal(textMatches(text, ACTIVITIES), false);
  }
  assert.equal(textMatches('zzzz qqqq', ACTIVITIES), false);
});

test('request text matches keyword words only, with singular matching', () => {
  assert.equal(textMatches('BAKING pies', ACTIVITIES), true);
  const activity = { ...ACTIVITIES[0], id: 'keyword-match', title: 'Paint flowers', keywords: ['neutral'] };
  assert.equal(textMatches('FLOWERS', [activity]), false);
  activity.keywords = ['flower'];
  assert.equal(textMatches('FLOWERS', [activity]), true);
  assert.equal(textMatches('flowering', [activity]), false);
  const { picks } = suggest(profile, { text: 'FLOWERS paint' }, feedback, [activity], 1);
  assert.equal(picks[0].reasons[0], 'Picked for Walter because you mentioned "flowers".');
});

test('need matches rank before text matches and multiple text matches outrank one', () => {
  const base = ACTIVITIES[0];
  const activities = [
    { ...base, id: 'text', title: 'Baking pies', keywords: ['baking', 'pies'], occupations: [], goodFor: [] },
    { ...base, id: 'need', title: 'Quiet moment', keywords: ['quiet'], occupations: [], goodFor: ['calm'] },
    { ...base, id: 'one-word', title: 'Baking time', keywords: ['baking'], occupations: [], goodFor: [] },
  ];
  assert.equal(suggest(profile, { needs: ['calm'], text: 'baking pies' }, feedback, activities, 1).picks[0].activity.id, 'need');
  assert.equal(suggest(profile, { text: 'baking pies' }, feedback, activities, 1).picks[0].activity.id, 'text');
});

test('request matches do not relax stage, limits, disliked, or excluded filters', () => {
  const result = suggest({ ...profile, stage: 'late', limits: ['hands', 'vision', 'hearing', 'mobility'] },
    { text: 'baking pies', exclude: [ACTIVITIES[0].id] }, { ...feedback, disliked: [ACTIVITIES[1].id] }, ACTIVITIES);
  assert.equal(result.picks.length, 3);
  for (const { activity } of result.picks) {
    assert.ok(activity.stages.includes('late') && activity.seated);
    assert.ok(!activity.needsHands && !activity.needsVision && !activity.needsHearing);
    assert.ok(![ACTIVITIES[0].id, ACTIVITIES[1].id].includes(activity.id));
  }
});


test('singular and plural repetitions count as one request word', () => {
  const activities = [
    { ...ACTIVITIES[0], id: 'a-garden', title: 'Garden time', keywords: ['garden'] },
    { ...ACTIVITIES[0], id: 'z-flower', title: 'Flower time', keywords: ['flower'] },
  ];
  assert.equal(suggest(profile, { text: 'flowers flower garden' }, feedback, activities, 1).picks[0].activity.id, 'a-garden');
});


test('everyday words do not create activity mentions', () => {
  const text = 'Mom had a hard time with everything today';
  assert.equal(textMatches(text, ACTIVITIES), false);
  assert.deepEqual(suggest(profile, { text }, feedback, ACTIVITIES), suggest(profile, {}, feedback, ACTIVITIES));
  for (const word of ['with', 'make', 'into', 'together', 'play', 'hand', 'hands', 'keep', 'morning', 'family', 'friend', 'friends']) {
    assert.equal(textMatches(word, ACTIVITIES), false, word);
  }
});

test('stopwords win even when explicitly listed as activity keywords', () => {
  const activity = { ...ACTIVITIES[0], keywords: ['time', 'family', 'hand', 'friend', 'activity'] };
  assert.equal(textMatches('time family hands friends activities', [activity]), false);
});

test('a specific piano mention still ranks music first', () => {
  const { picks } = suggest(profile, { text: 'he used to play the piano' }, feedback, ACTIVITIES);
  assert.ok(picks[0].activity.categories.includes('music'));
  assert.equal(picks[0].reasons[0], 'Picked for Walter because you mentioned "piano".');
});
