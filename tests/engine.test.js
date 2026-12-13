import test from 'node:test';
import assert from 'node:assert/strict';
import { suggest, parseNeeds, occupationGroup } from '../js/engine.js';
import {
  STAGES, CATEGORIES, OCCUPATIONS, LIMITS, BUDGETS, TIMES, MINUTES,
  NEEDS, NEED_KEYWORDS, SAMPLE_PROFILE,
} from '../js/taxonomy.js';
import { FIXTURES } from './fixtures.js';

const empty = { liked: [], disliked: [], saved: [] };
const request = { needs: [], exclude: [] };
const profile = (overrides = {}) => ({ ...SAMPLE_PROFILE, ...overrides });
const ids = (result) => result.picks.map(({ activity }) => activity.id);
const options = (overrides = {}) => ({ ...FIXTURES[7], ...overrides });

test('shared vocabulary and sample profile match the public contract', () => {
  assert.deepEqual(STAGES, ['early', 'middle', 'late']);
  assert.deepEqual(CATEGORIES, [
    ['music', 'Music'], ['repair', 'Fixing and building'],
    ['cooking', 'Cooking and baking'], ['nature', 'Gardening and nature'],
    ['arts', 'Arts and crafts'], ['games', 'Games and puzzles'],
    ['reading', 'Reading and news'], ['reminiscence', 'Photos and memories'],
    ['nurturing', 'Pets and nurturing'], ['movement', 'Movement'],
    ['household', 'Household tasks'], ['outings', 'Outings'],
    ['sensory', 'Sensory and relaxation'], ['conversation', 'Conversation and stories'],
  ].map(([id, label]) => ({ id, label })));
  assert.deepEqual(OCCUPATIONS.map(({ id }) => id), [
    'building_repair', 'office_finance', 'teaching', 'health_caring',
    'homemaking', 'cooking_food', 'farming_gardening', 'music_arts',
    'military_public', 'sales_retail', 'driving_mechanics', 'other',
  ]);
  assert.ok(OCCUPATIONS.every(({ label, keywords }) => label && Array.isArray(keywords)));
  assert.deepEqual(LIMITS, [
    { id: 'mobility', label: 'Uses a walker or wheelchair' },
    { id: 'hands', label: 'Limited use of hands' },
    { id: 'vision', label: 'Low vision' },
    { id: 'hearing', label: 'Hard of hearing' },
  ]);
  assert.deepEqual(BUDGETS, ['home', 'small', 'any']);
  assert.deepEqual(TIMES, ['morning', 'afternoon', 'evening', 'any']);
  assert.deepEqual(MINUTES, [10, 20, 30, 60]);
  assert.deepEqual(NEEDS, ['short', 'restless', 'calm', 'outdoor', 'indoor']);
  assert.ok(NEEDS.every((need) => Array.isArray(NEED_KEYWORDS[need])));
  assert.deepEqual(SAMPLE_PROFILE, {
    name: 'Walter', stage: 'middle',
    occupation: { group: 'building_repair', text: 'Building maintenance supervisor' },
    interests: ['nature', 'music'], favorite: 'Tending the vegetable garden',
    limits: ['mobility'], budget: 'home', timeOfDay: 'morning', minutes: 30,
  });
});

test('walter gets a repair activity first', () => {
  const { activity } = suggest(SAMPLE_PROFILE, request, empty, FIXTURES).picks[0];
  assert.ok(activity.categories.includes('repair'));
  assert.equal(activity.seated, true);
});

test('stage and limits are never broken', () => {
  for (const stage of STAGES) {
    for (let mask = 0; mask < 16; mask++) {
      const limits = LIMITS.filter((_, i) => mask & (1 << i)).map(({ id }) => id);
      const result = suggest(profile({ stage, limits, minutes: 10 }), request, empty, FIXTURES);
      assert.equal(result.picks.length, 3, `${stage}: ${limits}`);
      for (const { activity } of result.picks) {
        assert.ok(activity.stages.includes(stage));
        if (limits.includes('mobility')) assert.ok(activity.seated);
        for (const [limit, field] of [['hands', 'needsHands'], ['vision', 'needsVision'], ['hearing', 'needsHearing']]) {
          if (limits.includes(limit)) assert.equal(activity[field], false);
        }
      }
    }
  }
});

test('disliked and excluded never return', () => {
  const disliked = ['repair-sort', 'garden-plan'];
  const exclude = ['music-listen', 'fabric-textures'];
  const result = suggest(SAMPLE_PROFILE, { needs: [], exclude }, { ...empty, disliked }, FIXTURES);
  assert.equal(result.picks.length, 3);
  assert.ok(ids(result).every((id) => ![...disliked, ...exclude].includes(id)));
});

test('picks choose a new primary category before repeating one', () => {
  const activities = ['a', 'b', 'c'].map((id) => options({ id, categories: ['repair'], occupations: ['building_repair'] }));
  activities.push(options({ id: 'd', categories: ['sensory'] }));
  const result = suggest(SAMPLE_PROFILE, request, empty, activities);
  assert.deepEqual(ids(result), ['a', 'd', 'b']);
});

test('relaxes soft filters in order and reports them', () => {
  const activities = [
    options({ id: 'a', categories: ['sensory'] }),
    options({ id: 'b', categories: ['conversation'], goodFor: ['restless'], minutes: [20, 30], cost: 1 }),
    options({ id: 'c', categories: ['nature'], setting: 'outdoor', cost: 2 }),
  ];
  const result = suggest(profile({ minutes: 10, budget: 'home', timeOfDay: 'evening' }),
    { needs: ['indoor'], exclude: [] }, empty, activities);
  assert.equal(result.picks.length, 3);
  assert.deepEqual(result.relaxed, ['timeOfDay', 'minutes', 'budget', 'needs']);
  assert.equal(result.exhausted, false);
});

test('exhausted when nothing is left', () => {
  const result = suggest(SAMPLE_PROFILE, { needs: [], exclude: FIXTURES.map(({ id }) => id) }, empty, FIXTURES);
  assert.deepEqual(result.picks, []);
  assert.equal(result.exhausted, true);
  assert.equal(suggest(SAMPLE_PROFILE, request, empty, FIXTURES.slice(0, 1)).exhausted, true);
});

test('headline reason contains the name', () => {
  const result = suggest(SAMPLE_PROFILE, request, empty, FIXTURES, FIXTURES.length);
  assert.ok(result.picks.length > 0);
  for (const { reasons } of result.picks) {
    assert.ok(reasons[0].includes(SAMPLE_PROFILE.name));
    for (const reason of reasons) {
      assert.doesNotMatch(reason, /\b(he|she|his|her|him|they|their|cure|slow|prevent|reverse|treat)\b/i);
    }
  }
  const htmlName = '<img src=x onerror=alert(1)>';
  assert.ok(suggest(profile({ name: htmlName }), request, empty, FIXTURES).picks[0].reasons[0].includes(htmlName));
});

test('unsure stage behaves as middle', () => {
  assert.deepEqual(suggest(profile({ stage: 'unsure' }), request, empty, FIXTURES),
    suggest(profile({ stage: 'middle' }), request, empty, FIXTURES));
});

test('parseNeeds matches keywords in NEEDS order', () => {
  assert.deepEqual(parseNeeds("he's pacing and it's raining"), ['restless', 'indoor']);
  assert.deepEqual(parseNeeds(''), []);
  assert.deepEqual(parseNeeds('RAIN, rain, calm, outdoors, only 10 minutes'), ['short', 'calm', 'outdoor', 'indoor']);
  assert.deepEqual(parseNeeds('A trained painter'), []);
});

test('occupationGroup maps familiar jobs and falls back to other', () => {
  for (const job of ['Building superintendent', 'maintenance', 'carpenter', 'plumber', 'electrician', 'handyman', 'contractor', 'builder', 'construction', 'engineer']) {
    assert.equal(occupationGroup(job), 'building_repair', job);
  }
  assert.equal(occupationGroup('accountant'), 'office_finance');
  assert.equal(occupationGroup('retired MECHANIC'), 'driving_mechanics');
  assert.equal(occupationGroup('zzz'), 'other');
  assert.equal(occupationGroup(''), 'other');
});

test('soft filters hold when enough activities fit', () => {
  const fitting = FIXTURES.filter((a) => a.cost === 0 && a.minutes[0] <= 10 && a.setting !== 'outdoor');
  const activities = [...fitting,
    options({ id: 'costly', cost: 2, occupations: ['building_repair'] }),
    options({ id: 'long', minutes: [20, 30], occupations: ['building_repair'] }),
    options({ id: 'outside', setting: 'outdoor', occupations: ['building_repair'] }),
  ];
  const result = suggest(profile({ minutes: 60 }), { needs: ['short', 'indoor'], exclude: [] }, empty, activities);
  assert.deepEqual(result.relaxed, []);
  assert.ok(result.picks.every(({ activity: a }) => a.cost === 0 && a.minutes[0] <= 10 && a.setting !== 'outdoor'));
  const small = suggest(profile({ budget: 'small' }), request, empty,
    [options({ id: 'one', cost: 1 }), options({ id: 'two', cost: 2 })], 1);
  assert.deepEqual(ids(small), ['one']);
  const outdoors = suggest(SAMPLE_PROFILE, { needs: ['outdoor'], exclude: [] }, empty,
    [options({ id: 'either', setting: 'either' }), options({ id: 'inside' })], 1);
  assert.deepEqual(ids(outdoors), ['either']);
});

test('ranking puts requested needs before occupation, favorite, interests, and liked categories', () => {
  const activities = [
    options({ id: 'occupation', categories: ['repair'], occupations: ['building_repair'] }),
    options({ id: 'favorite', categories: ['games'], keywords: ['vegetable', 'garden'] }),
    options({ id: 'interest', categories: ['music'] }),
    options({ id: 'need', categories: ['movement'], goodFor: ['restless'] }),
    options({ id: 'liked-category', categories: ['arts'], goodFor: [] }),
    options({ id: 'neutral', categories: ['reading'], goodFor: [] }),
  ];
  const liked = options({ id: 'past-like', categories: ['arts'] });
  const result = suggest(SAMPLE_PROFILE, { needs: ['restless'], exclude: ['past-like'] },
    { ...empty, liked: ['past-like'] }, [...activities, liked], 6);
  assert.deepEqual(ids(result), ['need', 'occupation', 'favorite', 'interest', 'liked-category', 'neutral']);
  const competitor = options({ id: 'combined', categories: ['music', 'arts', 'nature'],
    keywords: ['vegetable', 'garden'], goodFor: ['restless', 'calm', 'short'] });
  assert.equal(ids(suggest(SAMPLE_PROFILE, { needs: ['restless', 'calm', 'short'], exclude: [] },
    empty, [activities[0], competitor], 1))[0], 'combined');
});

test('evening favors calm and ties break by id deterministically without mutation', () => {
  const activities = [options({ id: 'z' }), options({ id: 'a' }), options({ id: 'b', goodFor: ['restless'] })];
  const evening = profile({ timeOfDay: 'evening' });
  const snapshot = JSON.stringify({ evening, request, empty, activities });
  assert.deepEqual(ids(suggest(evening, request, empty, activities, 1)), ['a']);
  assert.deepEqual(ids(suggest(evening, request, empty, [...activities].reverse(), 1)), ['a']);
  assert.equal(JSON.stringify({ evening, request, empty, activities }), snapshot);
  assert.deepEqual(suggest(evening, request, empty, activities, 0), { picks: [], relaxed: [], exhausted: false });
});


test('calm requests beat a non-calm occupation match and lead the reasons', () => {
  const activities = FIXTURES.map((activity) => activity.id === 'repair-sort'
    ? { ...activity, goodFor: [] } : activity);
  assert.equal(ids(suggest(SAMPLE_PROFILE, request, empty, activities))[0], 'repair-sort');
  const { picks } = suggest(SAMPLE_PROFILE, { needs: ['calm'] }, empty, activities);
  assert.ok(picks[0].activity.goodFor.includes('calm'));
  assert.ok(picks[0].reasons[0].includes('Walter'));
  assert.match(picks[0].reasons[0], /calm/);
});

test('restless requests beat a non-restless occupation match', () => {
  assert.equal(FIXTURES.find(({ id }) => id === 'repair-sort').goodFor.includes('restless'), false);
  const { picks } = suggest(SAMPLE_PROFILE, { needs: ['restless'] }, empty, FIXTURES);
  assert.ok(picks[0].activity.goodFor.includes('restless'));
  assert.ok(picks[0].reasons[0].includes('Walter'));
  assert.match(picks[0].reasons[0], /restless/);
});

test('requested need count comes first and occupation breaks equal need counts', () => {
  const activities = [
    options({ id: 'one', occupations: ['building_repair'], goodFor: ['calm'] }),
    options({ id: 'two', goodFor: ['calm', 'short'] }),
    options({ id: 'three', occupations: ['building_repair'], goodFor: ['calm', 'short'] }),
  ];
  assert.equal(ids(suggest(SAMPLE_PROFILE, { needs: ['calm', 'short'] }, empty, activities, 1))[0], 'three');
  assert.equal(ids(suggest(SAMPLE_PROFILE, { needs: ['calm', 'short'] }, empty, activities.slice(0, 2), 1))[0], 'two');
});

test('matched needs each have a named reason and setting reasons lead', () => {
  for (const setting of ['indoor', 'outdoor']) {
    const activity = options({ id: setting, setting: 'either', goodFor: ['restless', 'calm', 'short'] });
    const { picks } = suggest(SAMPLE_PROFILE, { needs: [setting, 'restless', 'calm', 'short'] }, empty, [activity], 1);
    const reasons = picks[0].reasons;
    for (const word of ['restless', 'calm', 'ten minutes']) {
      assert.ok(reasons.some((reason) => reason.includes(word) && reason.includes('Walter')));
    }
    assert.match(reasons[0], setting === 'indoor' ? /indoors/ : /outside/);
    assert.ok(reasons[0].includes('Walter'));
    for (const reason of reasons) {
      assert.doesNotMatch(reason, /\b(he|she|his|her|him|they|their|cure|slow|prevent|reverse|treat)\b/i);
    }
  }
  const { picks } = suggest(SAMPLE_PROFILE, { needs: ['outdoor'] }, empty,
    [options({ id: 'inside', setting: 'indoor' })], 1);
  assert.ok(picks[0].reasons.every((reason) => !reason.includes('outside')));
});

test('favorite matches singular and plural words and quotes the original text', () => {
  const activities = [options({ id: 'z-match', keywords: ['vegetables'] }), options({ id: 'a-neutral' })];
  const { picks } = suggest(SAMPLE_PROFILE, request, empty, activities, 1);
  assert.equal(picks[0].activity.id, 'z-match');
  assert.equal(picks[0].reasons[0], 'Close to something Walter loved: "Tending the vegetable garden".');
  const plural = suggest(profile({ favorite: 'Gardens' }), request, empty,
    [options({ id: 'garden', keywords: ['garden'] })], 1);
  assert.equal(plural.picks[0].reasons[0], 'Close to something Walter loved: "Gardens".');
  const raw = '<b>vegetable garden</b>';
  const original = suggest(profile({ favorite: raw }), request, empty, activities, 1);
  assert.equal(original.picks[0].reasons[0], `Close to something Walter loved: "${raw}".`);
});

test('favorite ignores words of three letters or fewer', () => {
  const activities = [options({ id: 'z-stopwords', keywords: ['the', 'in', 'and'] }), options({ id: 'a-neutral' })];
  for (const favorite of ['the', 'the in and']) {
    const { picks } = suggest(profile({ favorite }), request, empty, activities, 2);
    assert.equal(picks[0].activity.id, 'a-neutral');
    assert.ok(picks.every(({ reasons }) => reasons.every((reason) => !reason.includes('Close to something'))));
  }
});

test('incomplete saved data uses safe defaults without mutation', () => {
  const partial = { name: 'Ana', stage: 'early' };
  const snapshot = JSON.stringify(partial);
  const result = suggest(partial, {}, {}, FIXTURES);
  assert.equal(result.picks.length, 3);
  assert.ok(result.picks.every(({ reasons }) => reasons[0].includes('Ana')));
  assert.equal(JSON.stringify(partial), snapshot);
  const defaults = { ...partial, favorite: '', interests: [], limits: [],
    occupation: { group: 'other', text: '' }, budget: 'any', minutes: 60 };
  assert.deepEqual(result, suggest(defaults, request, empty, FIXTURES));
  for (const favorite of [null, 42, {}, []]) {
    assert.deepEqual(suggest({ ...partial, favorite }, {}, {}, FIXTURES), result);
  }
  assert.deepEqual(suggest({ ...partial, budget: 'unknown' }, {}, {}, FIXTURES), result);
  const activities = [options({ id: 'sixty', minutes: [60, 60], cost: 2 })];
  assert.deepEqual(suggest(partial, {}, {}, activities, 1).relaxed, []);
});


for (const [text, expected] of [
  ['mom seems bored', ['restless']], ['any ideas for a snowy morning', ['indoor']],
  ['he seems worried', ['calm']], ['we are stuck in the house', ['indoor']],
  ['the sun is out', ['outdoor']],
]) {
  test('common caregiver phrase: ' + text, () => assert.deepEqual(parseNeeds(text), expected));
}

test('extended needs still match whole words and phrases', () => {
  assert.deepEqual(parseNeeds('nervously untired snowylike sunshiney fastidious'), []);
  assert.deepEqual(parseNeeds('we are short on time before bed in bad weather'), ['short', 'calm', 'indoor']);
  assert.deepEqual(parseNeeds('he will not stop getting up'), []);
});


test('malformed physical limits use every limit instead of dropping protection', () => {
  for (const limits of ['mobility', null, undefined, 7, {}]) {
    const { picks } = suggest(profile({ limits }), request, empty, FIXTURES);
    assert.ok(picks.length);
    for (const { activity } of picks) {
      assert.equal(activity.seated, true);
      assert.equal(activity.needsHands, false);
      assert.equal(activity.needsVision, false);
      assert.equal(activity.needsHearing, false);
    }
  }
});

test('illness and temperament do not imply indoor weather', () => {
  assert.deepEqual(parseNeeds('he has a cold'), []);
  assert.deepEqual(parseNeeds('hot-headed'), []);
  assert.deepEqual(parseNeeds('it is really hot out there'), ['indoor']);
  for (const text of ['too hot', 'too cold', 'hot outside', 'cold out', 'cold outside', 'freezing', 'heat wave']) {
    assert.ok(parseNeeds(text).includes('indoor'), text);
  }
});
