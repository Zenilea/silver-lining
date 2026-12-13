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


test('validReply accepts and trims a reply naming the person', () => {
  assert.equal(validReply('  That sounds hard. Try a familiar moment with Walter.  ', 'Walter', []),
    'That sounds hard. Try a familiar moment with Walter.');
});
test('validReply requires the literal profile name', () => {
  for (const name of ['', ' ', undefined, null, 42]) assert.equal(validReply('Music with Walter.', name, []), null);
  assert.equal(validReply('Try a familiar moment together.', 'Walter', []), null);
  assert.equal(validReply('Heather may enjoy music together.', 'Heather', []), 'Heather may enjoy music together.');
});
test('validReply rejects empty, long and non-string responses', () => {
  for (const text of ['', ' ', 'Walter' + 'x'.repeat(295), null, 42]) assert.equal(validReply(text, 'Walter', []), null);
  const max = 'Walter ' + 'x'.repeat(293);
  assert.equal(validReply(max, 'Walter', []), max);
});
for (const text of ['<b>hello</b>', 'hello >', 'http://example.com', 'https://example.com', 'www.example.com']) {
  test('validReply rejects unsafe markup or URL: ' + text, () => assert.equal(validReply('Walter: ' + text, 'Walter', []), null));
}
for (const word of ['cure', 'slow', 'prevent', 'reverse', 'treat', 'medical', 'dose', 'diagnosis',
  'improvement', 'memory', 'memories', 'brain', 'healing', 'therapy-like', 'symptoms', 'sharp',
  'disease', 'dementia', 'Alzheimer', 'cognitive', 'decline', 'he', 'she', 'his', 'her', 'him',
  'hers', 'himself', 'herself', 'they', 'them', 'their', 'theirs', 'themselves']) {
  test('reply retains medical or pronoun restriction: ' + word, () => {
    assert.equal(validReply('Walter and ' + word.toUpperCase() + '.', 'Walter', []), null);
  });
}
for (const word of ['walk', 'walking', 'outside', 'outdoors', 'drive', 'driving', 'stairs', 'cook', 'cooking', 'stove', 'knife', 'tool', 'tools']) {
  test('validReply limits ' + word + ' to picked titles', () => {
    const text = 'Walter may enjoy ' + word + '.';
    assert.equal(validReply(text, 'Walter', []), null);
    assert.equal(validReply(text, 'Walter', ['An idea about ' + word.toUpperCase()]), text);
  });
}
test('picked-title allowances use whole words', () => {
  assert.equal(validReply('Walter may enjoy walking.', 'Walter', ['Walk together']), null);
});
for (const word of ['child', 'children', 'kid', 'kids', 'baby', 'toddler', 'infant', 'boy', 'girl',
  'patient', 'patients', 'senile', 'demented', 'crazy', 'suffer', 'suffers', 'suffering', 'victim',
  'poor', 'sweet', 'sweetie', 'sweetheart', 'honey', 'dear', 'dearie', 'little', 'cute', 'dad', 'daddy',
  'mom', 'mommy', 'mother', 'father', 'husband', 'wife', 'grandma', 'grandpa', 'grandmother', 'grandfather',
  'doctor', 'pill', 'pills', 'drug', 'drugs', 'reduce', 'reduces', 'lower', 'lowers', 'relieve', 'relieves',
  'agitation', 'stress', 'Maria', 'James', 'Ann']) {
  test('reply rejects context or medical word: ' + word, () => {
    assert.equal(validReply('Walter and ' + word.toUpperCase() + '.', 'Walter', []), null);
  });
}
for (const text of ['It can be frustrating when a child wants to leave.', 'Try these ideas with the patient.',
  'Poor Walter, the little sweetie, may like these.', 'Your dad Walter may enjoy these.',
  "These can reduce Walter's agitation and lower stress.", 'Ask a doctor about extra pills for Walter.',
  'Music is there whenever you and Ann like.']) {
  test('reply rejects independent-review example: ' + text, () => assert.equal(validReply(text, 'Walter', []), null));
}
test('reply context restrictions match whole words', () => {
  assert.equal(validReply('Patiently share music with Walter.', 'Walter', []), 'Patiently share music with Walter.');
});
