import test from 'node:test';
import assert from 'node:assert/strict';
import { validNeeds, validIntro, validLabel } from '../js/smart-guard.js';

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

for (const pronoun of ['he', 'she', 'his', 'her', 'him']) {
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
