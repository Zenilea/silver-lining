import { QUESTIONS, applyAnswer } from './chat.js';

const KEY = 'silverlining.v1';
const freshState = () => ({ profile: null, feedback: { liked: [], disliked: [], saved: [] },
  shown: [], requests: [], smart: { on: false, size: 'small' } });

// Some browsers throw even when the localStorage property is read.
function defaultStorage() {
  try { return globalThis.localStorage; } catch { return undefined; }
}

const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const strings = (value) => Array.isArray(value) && value.every((item) => typeof item === 'string');

function validState(state) {
  if (!object(state) || !Object.hasOwn(state, 'profile')) return false;
  if (state.profile !== null) {
    if (!object(state.profile)) return false;
    for (const [id, value] of Object.entries(state.profile)) {
      if (!QUESTIONS.some((question) => question.id === id)) return false;
      try { applyAnswer({}, id, value); } catch { return false; }
      if (id === 'occupation' && !object(value)) return false;
    }
  }
  return object(state.feedback) && ['liked', 'disliked', 'saved'].every((key) => strings(state.feedback[key]))
    && strings(state.shown) && Array.isArray(state.requests)
    && state.requests.every((r) => object(r) && typeof r.text === 'string' && typeof r.date === 'string')
    && object(state.smart) && typeof state.smart.on === 'boolean' && ['small', 'better'].includes(state.smart.size);
}

export function loadState(storage = defaultStorage()) {
  try {
    const state = JSON.parse(storage?.getItem(KEY) ?? 'null');
    return validState(state) ? state : freshState();
  } catch { return freshState(); }
}

export function saveState(state, storage = defaultStorage()) {
  try {
    if (!storage) return false;
    storage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch { return false; }
}

export function clearState(storage = defaultStorage()) {
  try {
    if (!storage) return false;
    storage.removeItem(KEY);
    return true;
  } catch { return false; }
}
