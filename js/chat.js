import { CATEGORIES, OCCUPATIONS, LIMITS, TIMES, MINUTES, SAMPLE_PROFILE, NEEDS } from './taxonomy.js';
import { occupationGroup, suggest } from './engine.js';

const options = (pairs) => pairs.map(([id, label, description]) => ({ id, label, description }));

export const QUESTIONS = [
  { id: 'name', kind: 'text', prompt: () => 'Who are you caring for? A first name is enough.' },
  { id: 'stage', kind: 'single', prompt: (p) => `Which stage fits ${p.name}?`,
    options: options([
      ['early', 'Early', 'Mostly independent'],
      ['middle', 'Middle', 'Needs daily help'],
      ['late', 'Late', 'Needs full support'],
      ['unsure', 'Not sure'],
    ]) },
  { id: 'occupation', kind: 'single', prompt: (p) => `What work did ${p.name} do?`, options: OCCUPATIONS },
  { id: 'interests', kind: 'multi', prompt: (p) => `What does ${p.name} enjoy?`, options: CATEGORIES },
  { id: 'favorite', kind: 'text', optional: true, prompt: (p) => `One thing ${p.name} loved doing?` },
  { id: 'limits', kind: 'multi', prompt: (p) => `Anything to keep in mind?`, options: LIMITS },
  { id: 'budget', kind: 'single', prompt: () => 'What can we use?',
    options: options([['home', 'Things at home'], ['small', 'Small budget'], ['any', 'Anything']]) },
  { id: 'timeOfDay', kind: 'single', prompt: (p) => `Best time of day?`,
    options: TIMES.map((id) => ({ id, label: id === 'any' ? 'Any time' : id[0].toUpperCase() + id.slice(1) })) },
  { id: 'minutes', kind: 'single', prompt: () => 'How long?',
    options: MINUTES.map((id) => ({ id, label: `${id} min` })) },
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
  { id: 'short', label: '10 minutes', needs: ['short'] },
  { id: 'restless', label: 'Restless', needs: ['restless'] },
  { id: 'outdoor', label: 'Outdoors', needs: ['outdoor'] },
  { id: 'calm', label: 'Calming', needs: ['calm'] },
  { id: 'make', label: 'Make your own', needs: [] },
  { id: 'different', label: 'More ideas', needs: [] },
];

export function recipeSeed(profile) {
  if (profile.favorite?.trim()) return { text: profile.favorite, quoted: true };
  if (profile.occupation?.group !== 'other' && profile.occupation?.text?.trim()) {
    return { text: profile.occupation.text, quoted: true };
  }
  const interest = CATEGORIES.find(({ id }) => id === profile.interests?.[0]);
  return { text: interest?.label.toLowerCase() ?? 'a favorite pastime', quoted: false };
}

export function introTemplate(profile, picks, relaxed = [], needs = [], mention = '') {
  const qualities = [needs.includes('short') ? 'quick' : '',
    needs.includes('indoor') ? 'indoor' : needs.includes('outdoor') ? 'outdoor' : '',
    needs.includes('calm') ? 'calming' : ''].filter(Boolean);
  const ideas = picks.length + (qualities.length ? ' ' + qualities.join(' ') : '') + (picks.length === 1 ? ' idea' : ' ideas');
  const context = needs.includes('restless') ? 'for when ' + profile.name + ' is restless' : 'for ' + profile.name;
  return ideas + ' ' + context + (!needs.length && mention ? ', starting with "' + mention + '"' : '') + '.';
}

export function isCareQuestion(text) {
  return typeof text === 'string' && /\b(cure|cured|medicine|medication|medications|pill|pills|dose|dosage|diagnos\w*|symptom\w*|treatment|prescri\w*)\b/i.test(text);
}

export function careReply(text) {
  if (typeof text !== 'string') return null;
  const normalized = text.replace(/\u2019/g, "'");
  if (/\b(fell|fallen|has fallen|falling down|chok\w*|not breathing|can't breathe|cannot breathe|trouble breathing|chest pain|seizure\w*|unconscious|unresponsive|bleed\w*|overdos\w*|stroke|heart attack|collapsed|passed out|wander(ed|ing|s)? (off|away)|is missing|went missing|gone missing|can't find (him|her|them|mom|dad|my \w+)|ran away|got out of the house|hit me|hits me|hitting me|attacked me|violent|hurt (himself|herself|themselves|themself)|emergency|911)\b/i.test(normalized)) {
    return 'If someone is hurt or in danger, call 911 now. For caregiver support, call the AFA Helpline: 866-232-8484.';
  }
  if (/\b(give up|giving up|can't do this|cannot do this|can't go on|cannot go on|can't take it|cannot take it|end it all|end my life|kill|suicid\w*|hurt myself|harm myself|want to die|no reason to live|hopeless)\b/i.test(normalized)) {
    return 'You are not alone. If you are in crisis, call or text 988. For caregiver support, call the AFA Helpline: 866-232-8484.';
  }
  if (/\b(headache\w*|migraine\w*|pain|pains|painful|in pain|hurts|hurting|ache|aches|aching|sore|sick|ill|unwell|not feeling well|feels bad|fever\w*|temperature|nausea\w*|nauseous|vomit\w*|throwing up|threw up|dizzy|dizziness|cough\w*|a cold|has a cold|caught a cold|flu|infection\w*|uti|rash|swollen|swelling|constipat\w*|diarrhea|toothache|stomachache|stomach ache|earache|won't eat|not eating|won't drink|not drinking|dehydrat\w*)\b/i.test(normalized)) {
    return "Feeling unwell comes first. Check for pain, thirst or tiredness, and call the doctor if it doesn't pass. For quiet comfort, tap Calming.";
  }
  return isCareQuestion(normalized) ? 'I can only help with activity ideas. For care questions, call the AFA Helpline: 866-232-8484.' : null;
}

export function smallTalkReply(text) {
  if (typeof text !== 'string') return null;
  const message = text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().replace(/\s+/g, ' ');
  if (['hi', 'hello', 'hey', 'hi there', 'hello there', 'good morning', 'good afternoon', 'good evening'].includes(message)) {
    return 'Hello. Tap an option, or tell me how the day is going.';
  }
  if (['thanks', 'thank you', 'thanks so much', 'thank you so much', 'thx', 'ty', 'great thanks', 'ok thanks', 'okay thanks'].includes(message)) {
    return "You're welcome.";
  }
  return ['bye', 'goodbye', 'good night', 'see you'].includes(message) ? 'Take care.' : null;
}

export function isIdeasRequest(text) {
  return typeof text === 'string' && /\b(idea|ideas|suggest\w*|recommend\w*|activity|activities|something to do|what (should|can|could) (we|i) do|what to do|what now|anything)\b/i.test(text);
}

export function satisfiedNeeds(needs, picks) {
  if (!picks.length) return [];
  return needs.filter((need) => picks.every(({ activity }) => {
    switch (need) {
      case 'calm':
      case 'restless': return activity.goodFor.includes(need);
      case 'short': return activity.minutes[0] <= 10;
      case 'outdoor':
      case 'indoor': return activity.setting === need || activity.setting === 'either';
      default: return false;
    }
  }));
}

export function nextBatch(profile, request, feedback, shown, activities) {
  const baseline = suggest(profile, { ...request, exclude: [] }, feedback, activities);
  const excluded = suggest(profile, { ...request, exclude: shown }, feedback, activities);
  const needs = (request.needs ?? []).filter((need) => NEEDS.includes(need));
  const extra = excluded.relaxed.filter((preference) => !baseline.relaxed.includes(preference));
  const allowsExtra = extra.every((preference) => preference === 'timeOfDay'
    || (preference === 'minutes' && !needs.includes('short')));
  const cycle = excluded.exhausted || !allowsExtra || satisfiedNeeds(needs, excluded.picks).length !== needs.length;
  const result = cycle ? baseline : excluded;
  return { result, shown: [...new Set([...(cycle ? [] : shown), ...result.picks.map(({ activity }) => activity.id)])] };
}

export function answerLabel(question, value) {
  if (value === undefined) return '\u2014';
  if (question.id === 'occupation') return value.text;
  if (question.kind === 'multi') return value.map((id) => question.options.find((o) => o.id === id)?.label ?? id).join(', ') || 'None';
  if (question.kind === 'single') return question.options.find((o) => o.id === value)?.label ?? String(value);
  return value || 'Skipped';
}

export function sampleWalkthrough() {
  return QUESTIONS.map((question) => ({ question: question.prompt(SAMPLE_PROFILE), answer: answerLabel(question, SAMPLE_PROFILE[question.id]) }));
}
