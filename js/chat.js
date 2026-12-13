import { CATEGORIES, OCCUPATIONS, LIMITS, TIMES, MINUTES } from './taxonomy.js';
import { occupationGroup } from './engine.js';

const options = (pairs) => pairs.map(([id, label, description]) => ({ id, label, description }));

export const QUESTIONS = [
  { id: 'name', kind: 'text', prompt: () => 'What first name or nickname should we use?' },
  { id: 'stage', kind: 'single', prompt: (p) => `What stage best describes ${p.name}'s needs? It is okay to be unsure.`,
    options: options([
      ['early', 'Early', 'Often independent, with some support for daily tasks.'],
      ['middle', 'Middle', 'More help with daily routines and communication.'],
      ['late', 'Late', 'Extensive support; focus on comfort and connection.'],
      ['unsure', 'Not sure', 'We will use gentle, middle-stage ideas to begin.'],
    ]) },
  { id: 'occupation', kind: 'single', prompt: (p) => `What kind of work did ${p.name} do? Tap a group or type a job.`, options: OCCUPATIONS },
  { id: 'interests', kind: 'multi', prompt: (p) => `What has ${p.name} enjoyed? Choose any that fit, then tap Continue.`, options: CATEGORIES },
  { id: 'favorite', kind: 'text', optional: true, prompt: (p) => `What is one activity ${p.name} especially loved before Alzheimer's? You can skip this.` },
  { id: 'limits', kind: 'multi', prompt: (p) => `What should we keep in mind for ${p.name}? Choose any that fit.`, options: LIMITS },
  { id: 'budget', kind: 'single', prompt: () => 'What materials and budget work best?',
    options: options([['home', 'Things we already have'], ['small', 'A small budget'], ['any', 'Anything']]) },
  { id: 'timeOfDay', kind: 'single', prompt: (p) => `What time of day is usually best for ${p.name}?`,
    options: TIMES.map((id) => ({ id, label: id === 'any' ? 'Any time' : id[0].toUpperCase() + id.slice(1) })) },
  { id: 'minutes', kind: 'single', prompt: () => 'How long would you like an activity to last?',
    options: MINUTES.map((id) => ({ id, label: `About ${id} minutes` })) },
];

function answerValue(question, value) {
  if (question.id === 'occupation') {
    if (typeof value === 'string' && value.trim()) {
      const chip = OCCUPATIONS.find(({ id }) => id === value);
      return { group: chip?.id ?? occupationGroup(value), text: chip?.label ?? value };
    }
    if (value && OCCUPATIONS.some(({ id }) => id === value.group) && typeof value.text === 'string') {
      return { group: value.group, text: value.text };
    }
  } else if (question.kind === 'text') {
    if (typeof value === 'string' && (question.optional || value.trim())) return value;
  } else if (question.kind === 'multi') {
    if (Array.isArray(value) && value.every((id) => question.options.some((o) => o.id === id))) return [...new Set(value)];
  } else if (question.options.some(({ id }) => id === value)) return value;
  throw new TypeError(`Choose a valid answer for ${question.id}.`);
}

export function nextQuestion(profile) {
  return QUESTIONS.find((question) => {
    if (!profile || !Object.hasOwn(profile, question.id)) return true;
    try { answerValue(question, profile[question.id]); return false; }
    catch { return true; }
  }) ?? null;
}

export function applyAnswer(profile, questionId, value) {
  const question = QUESTIONS.find(({ id }) => id === questionId);
  if (!question) throw new TypeError('Unknown profile question.');
  return { ...profile, [questionId]: answerValue(question, value) };
}

export const QUICK_REQUESTS = [
  { id: 'today', label: 'Ideas for today', needs: [] },
  { id: 'short', label: 'We have 10 minutes', needs: ['short'] },
  { id: 'restless', label: 'Feeling restless', needs: ['restless'] },
  { id: 'outdoor', label: 'Something outdoors', needs: ['outdoor'] },
  { id: 'calm', label: 'Something calming', needs: ['calm'] },
  { id: 'different', label: 'Show me different ones', needs: [] },
];

export function introTemplate(profile, picks, relaxed = [], needs = [], mention = '') {
  const count = picks.length;
  const qualities = [needs.includes('short') ? 'quick' : '', needs.includes('calm') ? 'calming' : ''].filter(Boolean);
  const ideas = count + (qualities.length ? ' ' + qualities.join(' and ') : '') + (count === 1 ? ' idea' : ' ideas');
  let context = 'for ' + profile.name;
  if (needs.includes('restless')) {
    context = 'for when ' + profile.name + ' seems restless';
    if (needs.includes('indoor')) context += ', while staying in';
    else if (needs.includes('outdoor')) context += ', with time outside';
  } else if (needs.includes('indoor') && needs.includes('outdoor')) context = 'for time inside or outside with ' + profile.name;
  else if (needs.includes('indoor')) context = 'for staying in with ' + profile.name;
  else if (needs.includes('outdoor')) context = 'for time outside with ' + profile.name;
  else if (!needs.length) context = mention ? 'for ' + profile.name + ', starting with what you mentioned' : 'for a good moment with ' + profile.name;
  const opening = count ? 'Here ' + (count === 1 ? 'is ' : 'are ') + ideas + ' ' + context + '.'
    : "Let's find another good moment with " + profile.name + '.';
  const preferences = { timeOfDay: 'time of day preference', minutes: 'time limit', budget: 'budget preference', needs: 'indoor or outdoor preference' };
  return [opening, ...relaxed.map((key) => 'I loosened the ' + (preferences[key] ?? 'activity preference') + ' to find enough ideas.')].join(' ');
}
