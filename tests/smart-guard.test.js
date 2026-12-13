import test from 'node:test';
import assert from 'node:assert/strict';
import { validNeeds, validIntro, validLabel, validReply } from '../js/smart-guard.js';

test('validNeeds accepts only an object containing known needs', () => {
  assert.deepEqual(validNeeds({ needs: ['calm', 'indoor'] }), ['calm', 'indoor']);
  assert.deepEqual(validNeeds({ needs: [] }), []);
  assert.deepEqual(validNeeds({ needs: ['calm', 'calm'] }), ['calm']);
  for (const value of [{ needs: ['fly'] }, 'calm', null, [], {}, { needs: 'calm' },
    { needs: [null] }, { needs: ['calm', 'unknown'] }]) assert.equal(validNeeds(value), null);
});

test('validIntro accepts plain text containing the name and trims whitespace', () => {
  assert.equal(validIntro('Walter may enjoy these.', 'Walter'), 'Walter may enjoy these.');
  assert.equal(validIntro('  Walter may enjoy these.  ', 'Walter'), 'Walter may enjoy these.');
  assert.equal(validIntro('Share these moments with Walter. Enjoy a familiar activity together.', 'Walter'),
    'Share these moments with Walter. Enjoy a familiar activity together.');
});

test('validIntro rejects missing names, empty, long, and non-string output', () => {
  for (const value of ['', '   ', 'Enjoy these activities.', 'Walter' + 'x'.repeat(395), null, 42]) {
    assert.equal(validIntro(value, 'Walter'), null);
  }
  assert.equal(validIntro('Walter', ''), null);
});

for (const word of ['cure', 'slow', 'prevent', 'reverse', 'treat', 'medical', 'dose', 'diagnosis']) {
  test('validIntro rejects banned word: ' + word, () => {
    assert.equal(validIntro('Walter may ' + word + ' the disease.', 'Walter'), null);
  });
}

for (const unsafe of ['<', '>', 'http://example.com', 'https://example.com', 'www.example.com']) {
  test('validIntro rejects markup or URL: ' + unsafe, () => {
    assert.equal(validIntro('Walter may enjoy this ' + unsafe, 'Walter'), null);
  });
}

for (const pronoun of ['he', 'she', 'his', 'her', 'him', 'hers', 'himself', 'herself', 'they', 'them', 'their', 'theirs', 'themselves']) {
  test('validIntro rejects person pronoun: ' + pronoun, () => {
    assert.equal(validIntro('Walter may enjoy this. ' + pronoun.toUpperCase() + ' can join.', 'Walter'), null);
  });
}

test('pronoun matching uses whole words and accepts a literal name', () => {
  assert.equal(validIntro('Heather may enjoy these moments together.', 'Heather'),
    'Heather may enjoy these moments together.');
  assert.equal(validIntro('A.J. may enjoy a familiar moment.', 'A.J.'), 'A.J. may enjoy a familiar moment.');
});


test('validLabel accepts one known need or none', () => {
  for (const label of ['short', 'restless', 'calm', 'outdoor', 'indoor']) {
    assert.equal(validLabel({ label }), label);
  }
  assert.equal(validLabel({ label: 'none' }), '');
});

test('validLabel rejects everything outside the one-label contract', () => {
  for (const value of [null, [], 'calm', {}, { label: 'fly' }, { label: [] },
    { label: ['calm'] }, { label: 'CALM' }, { needs: ['calm'] }]) assert.equal(validLabel(value), null);
});


for (const claim of ['improve memory and keep the mind sharp', 'ease symptoms and help the brain heal',
  'therapy-like', 'Walter can do this with herself, himself, they, them, their']) {
  test('validIntro rejects reviewer example: ' + claim, () => {
    assert.equal(validIntro('Walter may ' + claim + '.', 'Walter'), null);
  });
}

for (const word of ['improvement', 'memory', 'memories', 'brain', 'healing', 'therapy', 'symptoms',
  'sharp', 'disease', 'dementia', 'Alzheimer', 'cognitive', 'decline']) {
  test('validIntro rejects additional claim root: ' + word, () => {
    assert.equal(validIntro('Walter may enjoy ' + word + '.', 'Walter'), null);
  });
}

for (const word of ['walk', 'walking', 'outside', 'outdoors', 'drive', 'driving', 'stairs',
  'cook', 'cooking', 'stove', 'knife', 'tool', 'tools']) {
  test('intro can mention ' + word + ' only when a picked title contains that word', () => {
    const text = 'Walter may enjoy ' + word + '.';
    assert.equal(validIntro(text, 'Walter'), null);
    assert.equal(validIntro(text, 'Walter', ['Fold towels']), null);
    assert.equal(validIntro(text, 'Walter', ['An idea about ' + word.toUpperCase()]), text);
  });
}

test('picked-title allowance uses whole words', () => {
  assert.equal(validIntro('Walter may enjoy walking.', 'Walter', ['Walk together']), null);
  assert.equal(validIntro('Walter may enjoy a walkway.', 'Walter', []), 'Walter may enjoy a walkway.');
});


test('validReply accepts and trims a short caregiver reply', () => {
  assert.equal(validReply('  That sounds hard. Try a familiar moment with Walter.  ', []), 'That sounds hard. Try a familiar moment with Walter.');
});

test('validReply rejects empty, long and non-string responses', () => {
  for (const text of ['', ' ', 'x'.repeat(301), null, 42]) assert.equal(validReply(text, []), null);
});

for (const text of ['<b>hello</b>', 'hello >', 'http://example.com', 'www.example.com',
  'Improve memory.', 'Brain healing.', 'She may enjoy this.', 'Their favorite music.']) {
  test('validReply rejects unsafe reply: ' + text, () => assert.equal(validReply(text, []), null));
}

for (const word of ['walk', 'walking', 'outside', 'outdoors', 'drive', 'driving', 'stairs', 'cook', 'cooking', 'stove', 'knife', 'tool', 'tools']) {
  test('validReply limits ' + word + ' to picked titles', () => {
    assert.equal(validReply('Try ' + word + '.', []), null);
    assert.equal(validReply('Try ' + word + '.', ['An idea about ' + word.toUpperCase()]), 'Try ' + word + '.');
  });
}


test('reply retains every medical and pronoun restriction of the earlier guard', () => {
  for (const word of ['cure', 'slow', 'prevent', 'reverse', 'treat', 'medical', 'dose', 'diagnosis',
    'improvement', 'memory', 'memories', 'brain', 'healing', 'therapy-like', 'symptoms', 'sharp',
    'disease', 'dementia', 'Alzheimer', 'cognitive', 'decline', 'he', 'she', 'his', 'her', 'him',
    'hers', 'himself', 'herself', 'they', 'them', 'their', 'theirs', 'themselves']) {
    assert.equal(validReply('Walter and ' + word.toUpperCase() + '.', []), null, word);
  }
  assert.equal(validReply('Heather may enjoy music together.', []), 'Heather may enjoy music together.');
  assert.equal(validReply('x'.repeat(300), []), 'x'.repeat(300));
  assert.equal(validReply('Try walking.', ['Walk together']), null);
});


test('reply rejects the wrong-person description from real-model review', () => {
  assert.equal(validReply('It can be frustrating when a child wants to leave.', []), null);
  assert.equal(validReply('Try these ideas with the patient.', []), null);
});

for (const word of ['child', 'children', 'kid', 'kids', 'baby', 'toddler', 'infant', 'boy', 'girl',
  'patient', 'patients', 'senile', 'demented', 'crazy', 'suffer', 'suffers', 'suffering', 'victim']) {
  test('reply rejects disrespectful or wrong-person word: ' + word, () => {
    assert.equal(validReply('A moment with ' + word.toUpperCase() + '.', []), null);
  });
}

test('reply context restrictions match whole words', () => {
  assert.equal(validReply('Patiently share music with Walter.', []), 'Patiently share music with Walter.');
});
