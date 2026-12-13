import { NEEDS } from './taxonomy.js';

export function validNeeds(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.needs)
    || !value.needs.every((need) => NEEDS.includes(need))) return null;
  return [...new Set(value.needs)];
}

export function validIntro(text, name, titles = []) {
  if (typeof name !== 'string' || !name.trim()) return null;
  const trimmed = safeText(text, titles, 400);
  return trimmed && trimmed.includes(name) ? trimmed : null;
}

export function validReply(text, titles = []) {
  if (typeof text === 'string' && /\b(child|children|kid|kids|baby|toddler|infant|boy|girl|patient|patients|senile|demented|crazy|suffer|suffers|suffering|victim)\b/i.test(text)) return null;
  return safeText(text, titles, 300);
}

function safeText(text, titles, maxLength) {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > maxLength
    || /\b(cure|slow|prevent|reverse|treat|medic|dose|diagnos|improv|memory|memories|brain|heal|therap|symptom|sharp|disease|dementia|alzheimer|cognit|decline)/i.test(trimmed)
    || /[<>]|\bhttp|www\./i.test(trimmed)
    || /\b(he|she|his|her|him|hers|himself|herself|they|them|their|theirs|themselves)\b/i.test(trimmed)) return null;
  const titleWords = new Set((Array.isArray(titles) ? titles : [])
    .flatMap((title) => typeof title === 'string' ? title.toLowerCase().match(/\b[a-z]+\b/g) ?? [] : []));
  const restricted = trimmed.match(/\b(walk|walking|outside|outdoors|drive|driving|stairs|cook|cooking|stove|knife|tool|tools)\b/gi) ?? [];
  if (restricted.some((word) => !titleWords.has(word.toLowerCase()))) return null;
  return trimmed;
}

export function validLabel(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value.label === 'none' ? '' : NEEDS.includes(value.label) ? value.label : null;
}
