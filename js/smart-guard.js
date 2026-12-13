import { NEEDS } from './taxonomy.js';

export function validNeeds(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.needs)
    || !value.needs.every((need) => NEEDS.includes(need))) return null;
  return [...new Set(value.needs)];
}

export function validIntro(text, name) {
  if (typeof text !== 'string' || typeof name !== 'string' || !name.trim()) return null;
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 400 || !trimmed.includes(name)
    || /\b(cure|slow|prevent|reverse|treat|medic|dose|diagnos)/i.test(trimmed)
    || /[<>]|\bhttp|www\./i.test(trimmed)
    || /\b(he|she|his|her|him)\b/i.test(trimmed)) return null;
  return trimmed;
}

export function validLabel(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value.label === 'none' ? '' : NEEDS.includes(value.label) ? value.label : null;
}
