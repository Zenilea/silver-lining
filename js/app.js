import { SAMPLE_PROFILE } from './taxonomy.js';
import { ACTIVITIES } from './activities.js';
import { SOURCES } from './sources.js';
import { parseNeeds, textMatches } from './engine.js';
import { QUESTIONS, QUICK_REQUESTS, nextQuestion, applyAnswer, introTemplate, careReply, answerLabel, sampleWalkthrough, nextBatch, satisfiedNeeds, smallTalkReply, isIdeasRequest, recipeSeed } from './chat.js';
import { loadState, saveState, clearState } from './storage.js';
import * as smart from './smart.js';

let state = loadState();
if (state.smart.size !== 'better') {
  state.smart.size = 'better';
  saveState(state);
}
let turn = null;
let editing = null;
let selected = [];
let lastRequest = null;
let route = '';
let walkthrough = null;
let lastQuick = null;
let requestSequence = 0;
let smartReady = false;
let smartLoading = false;
let smartLoadPending = false;
let smartRemoving = false;
let smartSupport = null;
let supportCheck = null;
let smartOperation = 0;
let smartProgress = 0;
let smartNotice = '';
let sheetPick = null;
let sheetTrigger = null;
let sheetRoute = '';
const log = document.querySelector('#chat-log');
const optionBox = document.querySelector('#chat-options');
const input = document.querySelector('#chat-input');
const nav = document.querySelector('.bottom-nav');
const sheet = document.querySelector('#idea-sheet');
const progress = document.querySelector('#chat-progress');
const sampleControls = document.querySelector('#sample-controls');
const labels = { name: 'Name', stage: 'Stage', occupation: 'Past work', interests: 'Interests',
  favorite: 'Favorite', limits: 'Keep in mind', budget: 'Materials', timeOfDay: 'Time of day', minutes: 'Length' };

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function button(text, action, className) {
  const node = el('button', text, className);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
const iconPaths = {
  music: 'M9 18V5l11-2v13M9 8l11-2M9 18c0 2-5 3-5 0s5-3 5 0m11-2c0 2-5 3-5 0s5-3 5 0',
  repair: 'M14 5a6 6 0 0 0-7 7l-4 5a2.2 2.2 0 0 0 4 3l5-5a6 6 0 0 0 7-7l-4 3-3-3 2-3Z',
  cooking: 'M4 11h16a8 8 0 0 1-16 0ZM7 20h10M7 7V4m5 3V3m5 4V4',
  nature: 'M20 3C7 2 2 9 6 15s15 2 14-12ZM4 21 15 10',
  arts: 'm14 4 6-1-1 6-8 8-4-4 7-9ZM7 13c-5 0-1 7-5 8 8 1 10-4 5-8Z',
  games: 'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3ZM7 7h.01M17 7h.01M12 12h.01M7 17h.01M17 17h.01',
  reading: 'M12 5C8 2 4 3 2 4v15c4-2 7-1 10 1 3-2 6-3 10-1V4c-2-1-6-2-10 1Zm0 0v15',
  reminiscence: 'M6 5h14v15H6ZM3 16V2h14M9 16l3-4 3 3 2-2 3 4M10 9h.01',
  nurturing: 'M12 21S2 15 2 8c0-6 7-7 10-2 3-5 10-4 10 2 0 7-10 13-10 13Z',
  movement: 'M12 3h.01M5 8l7 3 7-3m-7 3v5m0 0-5 6m5-6 5 6',
  household: 'm3 11 9-8 9 8M5 10v11h14V10M9 21v-8h6v8',
  outings: 'M12 22s8-8 8-14a8 8 0 0 0-16 0c0 6 8 14 8 14ZM9 8a3 3 0 1 0 6 0 3 3 0 0 0-6 0',
  sensory: 'M8 12a4 4 0 1 0 8 0 4 4 0 0 0-8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  conversation: 'M20 4H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3v4l5-4h8a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2ZM7 9h10M7 13h6',
  heart: 'M12 21S2 15 2 8c0-6 7-7 10-2 3-5 10-4 10 2 0 7-10 13-10 13Z',
  sparkle: 'M12 2c0 6-4 10-10 10 6 0 10 4 10 10 0-6 4-10 10-10-6 0-10-4-10-10Z',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v6l4 2',
  pulse: 'M2 13h5l3-9 4 16 3-7h5',
  sun: 'M8 12a4 4 0 1 0 8 0 4 4 0 0 0-8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  leaf: 'M20 3C7 2 2 9 6 15s15 2 14-12ZM4 21 15 10',
  chat: 'M20 4H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3v4l5-4h8a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Z',
  person: 'M8 7a4 4 0 1 0 8 0 4 4 0 0 0-8 0M3 22v-3a9 9 0 0 1 18 0v3',
  edit: 'm15 3 6 6M4 14 17 1l6 6L10 20l-8 2 2-8Z',
  recipe: 'm3 16 10-10 4 4L7 20l-5 1 1-5Zm8-8 4 4M19 2q0 3 3 3-3 0-3 3 0-3-3-3 3 0 3-3Z',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 8v6m0-10h.01',
  back: 'm15 4-8 8 8 8', send: 'M12 20V4m-6 6 6-6 6 6',
  shuffle: 'M3 6h3c5 0 7 12 12 12h3m-4-4 4 4-4 4M3 18h3c5 0 7-12 12-12h3m-4-4 4 4-4 4',
};
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('line-icon');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', iconPaths[name]);
  svg.append(path);
  return svg;
}
for (const [index, name] of ['chat', 'heart', 'person', 'edit', 'info'].entries()) {
  const link = nav.querySelectorAll('a')[index];
  const label = link.textContent.trim().replace(/^[^A-Za-z]+/, '');
  link.replaceChildren(icon(name), el('span', label));
}
document.querySelector('.send-button').replaceChildren(icon('send'));
document.querySelector('#more-ideas').append(icon('shuffle'));
document.querySelector('.header-sparkle').append(icon('sparkle'));
function notice(text) {
  const node = document.querySelector('#storage-notice');
  node.textContent = text;
  node.hidden = !text;
}
function persist() {
  state.smart.size = 'better';
  const saved = saveState(state);
  notice(saved ? '' : 'Storage unavailable. Changes may be lost when you close this page.');
  return saved;
}
function go(destination) {
  if (location.hash === '#/' + destination) renderRoute();
  else location.hash = '#/' + destination;
}
function activeQuestion() {
  return editing ? QUESTIONS.find(({ id }) => id === editing) : nextQuestion(state.profile);
}
function resetTurn() {
  ++requestSequence;
  selected = editing && activeQuestion()?.kind === 'multi' ? [...(state.profile?.[editing] ?? [])] : [];
  turn = { assistant: activeQuestion() ? activeQuestion().prompt(state.profile ?? {})
    : state.profile.name + ' is all set. What would help right now?', picks: [] };
}
function renderChat() {
  if (walkthrough) { renderWalkthrough(); return; }
  sampleControls.hidden = true;
  const focusedRequest = document.activeElement?.dataset.requestId;
  if (!turn) resetTurn();
  optionBox.remove();
  progress.remove();
  log.replaceChildren();
  const question = activeQuestion();
  const heading = el('div', undefined, 'chat-heading');
  const title = el('h1', question ? question.prompt(state.profile ?? {}) : 'Ideas for ' + state.profile.name);
  title.id = 'chat-title';
  title.tabIndex = -1;
  progress.hidden = false;
  progress.textContent = question ? (QUESTIONS.indexOf(question) + 1) + ' of ' + QUESTIONS.length
    : new Date().toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
  heading.append(title, progress);
  log.append(heading);
  if (turn.user) log.append(el('div', turn.user, 'bubble user'));
  const response = el('div', undefined, question ? 'question-reply' : 'suggestion-reply');
  const message = turn.thinking ? 'Thinking\u2026' : turn.assistant;
  if (!question || message !== question.prompt(state.profile ?? {})) {
    const assistant = el('div', message, 'assistant-message' + (turn.thinking ? ' thinking' : ''));
    if (turn.smart && !turn.thinking) assistant.append(el('span', 'Smart mode', 'smart-tag'));
    response.append(assistant);
  }
  response.append(optionBox);
  if (!question && !turn.picks?.length && !turn.user && !turn.thinking) {
    response.append(el('p', 'Tap one for a new idea.', 'empty-chat-hint'));
  }
  if (!question && turn.recipe) {
    response.append(recipeCard(turn.recipe));
    if (turn.picks.length) response.append(el('h2', 'Or start from one of these.', 'metadata recipe-ideas-title'));
  }
  if (!question) for (const pick of turn.picks ?? []) response.append(ideaRow(pick));
  log.append(response);
  renderOptions();
  if (focusedRequest) [...optionBox.querySelectorAll('button')].find((chip) => chip.dataset.requestId === focusedRequest)?.focus({ preventScroll: true });
  document.querySelector('#more-slot').hidden = Boolean(question) || !turn.picks?.length;
  updateComposer();
  log.scrollTop = 0;
}
function updateComposer() {
  if (walkthrough) { document.querySelector('#smart-chat-pill').hidden = true; return; }
  const question = activeQuestion();
  document.querySelector('#chat-form').hidden = Boolean(question && question.kind !== 'text' && question.id !== 'occupation');
  const on = smartReady && state.smart.on && !question;
  document.querySelector('#smart-chat-pill').hidden = !on;
  input.placeholder = question?.id === 'occupation' ? 'Type a job or tap an option'
    : question?.kind === 'text' ? 'Type an answer' : question ? 'Tap an option' : on ? 'Type anything\u2026' : 'Type or tap an option';
}
function renderOptions() {
  const previousScroll = optionBox.scrollLeft;
  const question = activeQuestion();
  optionBox.replaceChildren();
  optionBox.classList.toggle('quick-requests', !question);
  optionBox.tabIndex = question ? -1 : 0;
  optionBox.setAttribute('aria-label', question ? 'Answer options' : 'Quick options. Scroll sideways for more.');
  if (!question) {
    const shortLabels = ['Today', '10 min', 'Restless', 'Outdoors', 'Calming', 'Make your own'];
    const icons = ['sparkle', 'clock', 'pulse', 'sun', 'leaf', 'recipe'];
    for (const [index, request] of QUICK_REQUESTS.slice(0, -1).entries()) {
      const chip = button('', () => requestIdeas(request), 'quick-choice');
      const circle = el('span', undefined, 'quick-circle');
      circle.append(icon(icons[index]));
      chip.append(circle, el('span', shortLabels[index], 'quick-label'));
      chip.setAttribute('aria-pressed', String(lastQuick === request.id));
      chip.dataset.requestId = request.id;
      optionBox.append(chip);
    }
    optionBox.hidden = false;
    optionBox.scrollLeft = previousScroll;
    return;
  }
  for (const option of question.options ?? []) {
    const chip = button(option.label, () => {
      if (question.kind !== 'multi') { answer(question, option.id); return; }
      selected = selected.includes(option.id) ? selected.filter((id) => id !== option.id) : [...selected, option.id];
      chip.setAttribute('aria-pressed', String(selected.includes(option.id)));
      chip.textContent = (selected.includes(option.id) ? '\u2713 ' : '') + option.label;
    }, question.id === 'stage' ? 'stage-chip' : '');
    if (option.description) chip.append(el('span', option.description, 'chip-description'));
    if (question.kind === 'multi') {
      chip.setAttribute('aria-pressed', String(selected.includes(option.id)));
      if (selected.includes(option.id)) chip.textContent = '\u2713 ' + option.label;
    }
    optionBox.append(chip);
  }
  if (question.kind === 'multi') {
    if (question.id === 'limits') optionBox.append(button('None', () => answer(question, [])));
    optionBox.append(button('Continue', () => answer(question, selected), 'primary'));
  }
  if (question.optional) optionBox.append(button('Skip', () => answer(question, ''), 'primary'));
  if (editing) optionBox.append(button('Cancel', () => { editing = null; turn = null; go('profile'); }));
  optionBox.hidden = !optionBox.childNodes.length;
}
function answer(question, value) {
  try { state.profile = applyAnswer(state.profile, question.id, value); }
  catch { turn.assistant = 'Please tap an option.'; renderChat(); return; }
  input.value = '';
  persist();
  if (editing) { editing = null; turn = null; go('profile'); }
  else { resetTurn(); renderChat(); }
}

async function requestIdeas(request, typedText) {
  const sequence = ++requestSequence;
  const profile = structuredClone(state.profile);
  const typed = typedText !== undefined;
  if (typed) lastQuick = null;
  else if (request.id !== 'different') lastQuick = request.id;
  const previous = request.id === 'different' ? lastRequest : null;
  const recipe = request.id === 'make' ? recipeSeed(profile) : null;
  const text = typedText ?? (recipe ? profile.favorite ?? '' : previous?.text ?? '');
  turn = { user: typed ? text : undefined, assistant: '', picks: [] };
  if (typed) {
    state.requests.push({ text, date: new Date().toISOString() });
    persist();
    const care = careReply(text);
    if (care) { turn.assistant = care; renderChat(); return; }
    const smallTalk = smallTalkReply(text);
    if (smallTalk) { turn.assistant = smallTalk; renderChat(); return; }
  }
  let needs = typed ? parseNeeds(text) : [...(previous?.needs ?? request.needs)];
  const mentioned = textMatches(text, ACTIVITIES);
  const asksForIdeas = typed && !needs.length && isIdeasRequest(text);
  const plainIdeas = asksForIdeas && !mentioned;
  if (typed) {
    if (!needs.length && !mentioned && !plainIdeas && !(smartReady && state.smart.on)) {
      turn.assistant = "I didn't catch that. Tap an option, or turn on Smart mode in Profile to chat in your own words.";
      renderChat();
      return;
    }
    if (smartReady && state.smart.on && !plainIdeas) {
      turn.thinking = true;
      renderChat();
      if (!needs.length && !mentioned) {
        const parsed = await smart.parseRequest(text).catch(() => null);
        if (sequence !== requestSequence) return;
        if (smartReady && state.smart.on && parsed?.length) needs = parsed;
      }
    }
  }
  let batch = nextBatch(profile, { text, needs }, state.feedback, state.shown, ACTIVITIES);
  let result = batch.result;
  // A generic request can mention a library word that fits none of the chosen ideas.
  const genericTemplate = plainIdeas || (asksForIdeas && !result.picks.some(({ tags }) => tags.includes('mention')));
  const modelReply = typed && smartReady && state.smart.on && !genericTemplate;
  let reply = null;
  if (modelReply && result.picks.length) reply = await smart.reply(profile, result.picks, text).catch(() => null);
  if (sequence !== requestSequence) return;
  if (!smartReady || !state.smart.on) reply = null;
  // A Saved dismissal can happen while the model is replying in another screen.
  if (result.picks.some(({ activity }) => state.feedback.disliked.includes(activity.id))) {
    batch = nextBatch(profile, { text, needs }, state.feedback, state.shown, ACTIVITIES);
    result = batch.result;
    reply = null;
  }
  const mention = mentioned ? result.picks.map(({ reasons }) => reasons[0]?.match(/because you mentioned "([^"]+)"\.$/)?.[1]).find(Boolean) ?? '' : '';
  const introNeeds = satisfiedNeeds(needs, result.picks);
  lastRequest = { needs: [...needs], text };
  state.shown = batch.shown;
  persist();
  const assistant = recipe ? 'Make a new activity for ' + profile.name + '.'
    : reply ?? introTemplate(profile, result.picks, [], introNeeds, mention);
  turn = { user: typed ? text : undefined, assistant, recipe,
    smart: Boolean(reply), picks: result.picks, needs, mention };
  renderChat();
}

function recipeCard(seed) {
  const card = el('section', undefined, 'recipe-card');
  const steps = el('ol');
  const familiar = seed.quoted ? '"' + seed.text + '"' : seed.text;
  for (const step of ['Start from something familiar: ' + familiar + '.',
    'Pick one small part of it, with one or two steps.',
    'Set it up, start it together, and give one direction at a time.',
    'Watch for enjoyment. If it frustrates, stop and try again later.']) steps.append(el('li', step));
  card.append(el('h2', 'A simple recipe'), steps, el('p', "From Alzheimer's Association and NIA guidance.", 'metadata'));
  return card;
}

const TAG_LABELS = { mention: 'You asked', occupation: 'Past work', favorite: 'A favorite',
  interest: 'Interest', liked: 'Like one you liked' };

function ideaRow(pick) {
  const { activity, tags = [] } = pick;
  const row = button('', () => openSheet(pick, row), 'idea-row');
  row.dataset.activityId = activity.id;
  row.setAttribute('aria-haspopup', 'dialog');
  const category = activity.categories[0];
  const bubble = el('span', undefined, 'category-icon');
  bubble.append(icon(category));
  const text = el('span', undefined, 'idea-row-text');
  const metadata = el('span', undefined, 'row-metadata');
  const bar = el('span', undefined, 'category-bar color-' + categoryColor(category));
  bar.setAttribute('aria-hidden', 'true');
  metadata.append(bar, el('span', activity.minutes[0] + '\u2013' + activity.minutes[1] + ' min'));
  const tag = tags.find((signal) => signal !== 'need');
  if (tag) metadata.append(el('span', TAG_LABELS[tag], 'idea-tag'));
  text.append(el('strong', activity.title), metadata, el('span', activity.summary, 'idea-summary'));
  const heart = el('span', undefined, 'saved-heart');
  heart.setAttribute('aria-hidden', 'true');
  heart.classList.toggle('is-saved', state.feedback.saved.includes(activity.id));
  heart.append(icon('heart'));
  if (state.feedback.saved.includes(activity.id)) row.setAttribute('aria-label', activity.title + ', saved');
  row.append(bubble, text, heart);
  return row;
}
function categoryColor(category) {
  return { music: 'violet', repair: 'cyan', cooking: 'yellow', nature: 'green', arts: 'cyan', games: 'violet',
    reading: 'yellow', reminiscence: 'violet', nurturing: 'green', movement: 'green', household: 'cyan',
    outings: 'yellow', sensory: 'cyan', conversation: 'violet' }[category];
}
function positionSheet() {
  if (!sheet.open) return;
  const rect = document.querySelector('#app').getBoundingClientRect();
  sheet.style.left = Math.max(0, rect.left) + 'px';
  sheet.style.top = Math.max(0, rect.top) + 'px';
  sheet.style.width = rect.width + 'px';
  sheet.style.height = rect.height + 'px';
  sheet.style.maxHeight = rect.height + 'px';
}
function openSheet(pick, trigger) {
  sheetPick = pick;
  sheetTrigger = trigger;
  sheetRoute = route;
  renderSheet();
  sheet.showModal();
  positionSheet();
}
function renderSheet() {
  const { activity, reasons, tags = [] } = sheetPick;
  sheet.replaceChildren();
  const page = el('div', undefined, 'sheet-page');
  sheet.append(page);
  const toolbar = el('div', undefined, 'sheet-toolbar');
  const close = button('', () => sheet.close(), 'icon-button sheet-close');
  close.setAttribute('aria-label', 'Back');
  close.append(icon('back'));
  close.autofocus = true;
  const save = button('', () => {
    const on = !state.feedback.saved.includes(activity.id);
    state.feedback.saved = on ? [...state.feedback.saved, activity.id] : state.feedback.saved.filter((id) => id !== activity.id);
    persist();
    save.setAttribute('aria-pressed', String(on));
    save.setAttribute('aria-label', on ? 'Unsave idea' : 'Save idea');
    for (const row of document.querySelectorAll('.idea-row')) {
      if (row.dataset.activityId !== activity.id) continue;
      row.querySelector('.saved-heart').classList.toggle('is-saved', on);
      if (on) row.setAttribute('aria-label', activity.title + ', saved');
      else row.removeAttribute('aria-label');
    }
    if (route === 'saved') renderSaved();
  }, 'icon-button sheet-save');
  const saved = state.feedback.saved.includes(activity.id);
  save.setAttribute('aria-pressed', String(saved));
  save.setAttribute('aria-label', saved ? 'Unsave idea' : 'Save idea');
  save.append(icon('heart'));
  toolbar.append(close, save);
  const emblem = el('div', undefined, 'detail-emblem');
  emblem.setAttribute('aria-hidden', 'true');
  const disc = el('div', undefined, 'detail-disc');
  disc.append(icon(activity.categories[0]));
  emblem.append(disc);
  const title = el('h2', activity.title);
  title.id = 'idea-sheet-title';
  const intro = el('div', undefined, 'detail-intro');
  intro.append(emblem, title, el('p', activity.summary));
  const personalTags = tags.filter((tag) => tag !== 'need');
  if (personalTags.length) {
    // The mention reason leads. All other personal reasons follow the need reasons.
    const reason = personalTags[0] === 'mention' ? reasons[0] : reasons.at(-personalTags.length);
    intro.append(el('p', reason, 'metadata personal-reason'));
  }
  intro.append(el('p', activity.minutes[0] + '\u2013' + activity.minutes[1] + ' min \u00b7 ' + activity.materials.join(', '), 'metadata'));
  page.append(toolbar, intro, el('h3', 'Steps'));
  const steps = el('ol', undefined, 'detail-steps');
  for (const step of activity.steps) steps.append(el('li', step));
  page.append(steps);
  if (Array.isArray(activity.variations) && activity.variations.length) {
    const section = el('section', undefined, 'variations');
    const list = el('ul', undefined, 'variation-list');
    for (const variation of activity.variations) {
      const item = el('li');
      item.append(icon('sparkle'), el('span', variation));
      list.append(item);
    }
    section.append(el('h3', 'Change it up'), list);
    page.append(section);
  }
  const stage = state.profile.stage === 'unsure' ? 'middle' : state.profile.stage;
  const adaptation = el('div', undefined, 'adaptation');
  adaptation.append(el('h3', 'At this stage'), el('p', activity.adapt[stage] ?? 'No adaptation for this stage.'));
  page.append(adaptation);
  if (activity.safety) {
    const safety = el('div', undefined, 'safety');
    safety.append(el('h3', 'Safety'), el('p', activity.safety));
    page.append(safety);
  }
  page.append(el('p', SOURCES[activity.source].short, 'source'));
  const actions = el('div', undefined, 'sheet-actions');
  const liked = state.feedback.liked.includes(activity.id);
  const like = button(liked ? '\u2713 Liked it' : 'Liked it', () => {
    if (!state.feedback.liked.includes(activity.id)) state.feedback.liked.push(activity.id);
    persist();
    like.textContent = '\u2713 Liked it';
    like.setAttribute('aria-pressed', 'true');
  }, 'like-button');
  like.setAttribute('aria-pressed', String(liked));
  actions.append(like, button('Not for us', () => {
    if (!state.feedback.disliked.includes(activity.id)) state.feedback.disliked.push(activity.id);
    state.feedback.liked = state.feedback.liked.filter((id) => id !== activity.id);
    state.feedback.saved = state.feedback.saved.filter((id) => id !== activity.id);
    if (turn?.picks?.some((pick) => pick.activity.id === activity.id)) {
      ++requestSequence;
      turn.picks = turn.picks.filter((pick) => pick.activity.id !== activity.id);
      turn.smart = false;
      turn.thinking = false;
      if (!turn.picks.length) turn.recipe = null;
      if (!turn.recipe) turn.assistant = turn.picks.length ? introTemplate(state.profile, turn.picks, [], satisfiedNeeds(turn.needs ?? [], turn.picks), turn.mention ?? '') : '';
      if (!turn.picks.length) turn.user = undefined;
    }
    persist();
    sheet.close();
    if (route === 'chat') renderChat();
    else renderSaved();
  }));
  page.append(actions);
}
sheet.addEventListener('click', (event) => {
  if (event.target !== sheet) return;
  const rect = sheet.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) sheet.close();
});
sheet.addEventListener('close', () => {
  const trigger = sheetTrigger;
  const id = sheetPick?.activity.id;
  requestAnimationFrame(() => {
    if (sheet.open || route !== sheetRoute) return;
    const replacement = [...document.querySelectorAll('#' + route + ' .idea-row')].find((row) => row.dataset.activityId === id);
    (trigger?.isConnected ? trigger : replacement ?? document.querySelector('#' + route + ' .idea-row') ?? nav.querySelector('[aria-current]'))?.focus({ preventScroll: true });
  });
});

function trySample() {
  const different = state.profile && QUESTIONS.some(({ id }) => JSON.stringify(state.profile[id]) !== JSON.stringify(SAMPLE_PROFILE[id]));
  if (different && !confirm('Replace the current profile with Walter? Saved and liked ideas and activity history will be cleared.')) return false;
  cancelWalkthrough();
  ++requestSequence;
  editing = null;
  walkthrough = { steps: sampleWalkthrough(), index: 0, busy: false, lastAdvance: -Infinity, lastWheel: -Infinity, timer: null, initialized: false };
  go('chat');
  return true;
}
function cancelWalkthrough() {
  if (walkthrough) clearTimeout(walkthrough.timer);
  walkthrough = null;
  log.classList.remove('walkthrough');
  sampleControls.hidden = true;
  document.querySelector('#sample-next').disabled = false;
}
function renderWalkthrough() {
  document.querySelector('#chat-form').hidden = true;
  document.querySelector('#smart-chat-pill').hidden = true;
  document.querySelector('#more-slot').hidden = true;
  optionBox.remove();
  progress.remove();
  sampleControls.hidden = false;
  if (walkthrough.initialized) return;
  walkthrough.initialized = true;
  log.replaceChildren(el('p', 'Sample walkthrough', 'walkthrough-label'));
  log.classList.add('walkthrough');
  log.append(el('div', walkthrough.steps[0].question, 'bubble assistant reveal'));
  document.querySelector('#sample-next').focus({ preventScroll: true });
  log.scrollTop = 0;
}
function advanceSample(fromScroll = false) {
  const current = walkthrough;
  if (!current || current.busy || (fromScroll && performance.now() - current.lastAdvance < 700)) return;
  current.lastAdvance = performance.now();
  current.busy = true;
  document.querySelector('#sample-next').disabled = true;
  log.append(el('div', current.steps[current.index].answer, 'bubble user reveal'));
  log.scrollTop = log.scrollHeight;
  current.timer = setTimeout(() => {
    if (walkthrough !== current) return;
    current.index++;
    if (current.index === current.steps.length) { finishSample(); return; }
    log.append(el('div', current.steps[current.index].question, 'bubble assistant reveal'));
    current.busy = false;
    document.querySelector('#sample-next').disabled = false;
    document.querySelector('#sample-next').focus({ preventScroll: true });
    log.scrollTop = log.scrollHeight;
  }, 350);
}
function finishSample() {
  if (!walkthrough) return;
  cancelWalkthrough();
  const different = !state.profile || QUESTIONS.some(({ id }) => JSON.stringify(state.profile[id]) !== JSON.stringify(SAMPLE_PROFILE[id]));
  if (different) {
    state.profile = structuredClone(SAMPLE_PROFILE);
    state.feedback = { liked: [], disliked: [], saved: [] };
    state.shown = [];
    state.requests = [];
    persist();
  }
  lastRequest = null;
  lastQuick = null;
  resetTurn();
  turn.assistant = '';
  renderChat();
  document.querySelector('#chat-title').focus({ preventScroll: true });
}
document.querySelector('#sample-next').addEventListener('click', () => advanceSample());
document.querySelector('#sample-skip').addEventListener('click', finishSample);
document.querySelector('#more-ideas').addEventListener('click', () => requestIdeas(QUICK_REQUESTS.at(-1)));
const atTranscriptBottom = () => log.scrollTop + log.clientHeight >= log.scrollHeight - 3;
log.addEventListener('wheel', (event) => {
  if (!walkthrough) return;
  const now = performance.now();
  const paused = now - walkthrough.lastWheel >= 200;
  walkthrough.lastWheel = now;
  if (paused && event.deltaY > 0 && atTranscriptBottom()) advanceSample(true);
}, { passive: true });
let touchStart = null;
let touchAtBottom = false;
log.addEventListener('touchstart', (event) => {
  touchStart = event.touches[0]?.clientY;
  touchAtBottom = atTranscriptBottom();
}, { passive: true });
log.addEventListener('touchend', (event) => {
  if (walkthrough && touchAtBottom && touchStart !== null && touchStart - event.changedTouches[0]?.clientY > 30) advanceSample(true);
  touchStart = null;
}, { passive: true });
function renderWelcome() {
  const screen = document.querySelector('#welcome');
  screen.replaceChildren();
  const title = el('h1', 'Silver Lining', 'sr-only');
  title.id = 'welcome-title';
  const orbit = el('div', undefined, 'start-orbit');
  for (let index = 0; index < 3; index++) {
    const arc = el('span', undefined, 'orbit-arc arc-' + index);
    arc.setAttribute('aria-hidden', 'true');
    orbit.append(arc);
  }
  orbit.append(button('START', () => go('chat'), 'start-button primary'));
  screen.append(title, orbit, el('p', "New activity ideas for when you've run out.", 'tagline'), button('Try a sample', trySample, 'sample-button'),
    el('p', 'Stays on this device.', 'privacy-line'), el('p', 'Ideas only, not medical advice.', 'disclaimer'));
}
function screenTitle(screen, text) {
  const title = el('h1', text);
  title.id = screen.id + '-title';
  screen.append(title);
}
function renderSaved() {
  const screen = document.querySelector('#saved');
  screen.replaceChildren();
  screenTitle(screen, 'Saved');
  const picks = ACTIVITIES.filter(({ id }) => state.feedback.saved.includes(id) && !state.feedback.disliked.includes(id));
  if (!picks.length) screen.append(el('p', 'Nothing saved yet.'));
  for (const activity of picks) screen.append(ideaRow({ activity }));
}
function renderProfile() {
  const screen = document.querySelector('#profile');
  screen.replaceChildren();
  screenTitle(screen, 'Profile');
  const list = el('dl', undefined, 'profile-answers');
  for (const question of QUESTIONS) {
    const row = el('div', undefined, 'profile-answer');
    const edit = button('', () => {
      editing = question.id;
      resetTurn();
      go('chat');
    });
    edit.className = 'icon-button';
    edit.append(icon('edit'));
    edit.setAttribute('aria-label', 'Edit ' + labels[question.id]);
    row.append(el('dt', labels[question.id]), el('dd', answerLabel(question, state.profile?.[question.id])), edit);
    list.append(row);
  }
  const smartRow = el('div', undefined, 'smart-mode');
  smartRow.id = 'smart-mode-row';
  screen.append(list, smartRow, button('Delete all my data', deleteData, 'danger'));
  renderSmartRow();
}
async function deleteData() {
  if (!confirm('Delete your profile, activity history, feedback, and downloaded model from this device? This cannot be undone.')) return;
  const operation = ++smartOperation;
  smartReady = false;
  smartLoading = false;
  smartRemoving = true;
  smartNotice = '';
  const removal = smart.unload();
  cancelWalkthrough();
  const cleared = clearState();
  state = loadState(null);
  state.smart.size = 'better';
  turn = null;
  lastRequest = null;
  lastQuick = null;
  editing = null;
  ++requestSequence;
  input.value = '';
  log.replaceChildren();
  for (const content of document.querySelectorAll('.content-screen')) content.replaceChildren();
  history.replaceState(null, '', location.pathname + '#/welcome');
  renderRoute();
  const dataNotice = cleared ? 'Your data was deleted.' : 'Session cleared. Saved data could not be removed.';
  notice(dataNotice + ' Removing download\u2026');
  const removed = await removal;
  if (operation !== smartOperation) return;
  smartRemoving = false;
  renderSmartRow();
  notice(dataNotice + (removed ? ' Downloaded model data is cleared.' : 'Download removal could not be confirmed. Clear browser site data to remove remaining files.'));
}
function renderSmartRow() {
  const row = document.querySelector('#smart-mode-row');
  if (!row) return;
  row.replaceChildren();
  if (smartSupport === null) {
    supportCheck ??= smart.isSupported().then((supported) => {
      smartSupport = supported;
      if (!supported && state.smart.on) { state.smart.on = false; persist(); }
      renderSmartRow();
    });
    return;
  }
  if (!smartSupport) { row.append(el('p', 'Not available in this browser.', 'smart-muted')); return; }
  row.append(el('h2', 'Smart mode'), el('p', 'Chat in your own words. Runs on this device after a one-time 710 MB download.'),
    el('p', 'Model: Llama 3.2 1B.', 'metadata'));
  if (smartNotice) {
    const status = el('p', smartNotice, 'smart-status');
    status.setAttribute('role', 'status');
    row.append(status);
  }
  const actions = el('div', undefined, 'smart-actions');
  if (smartLoading) {
    const label = el('label', Math.round(smartProgress * 100) + '%');
    label.htmlFor = 'smart-progress';
    label.id = 'smart-progress-label';
    const progress = el('progress');
    progress.id = 'smart-progress';
    progress.max = 1;
    progress.value = smartProgress;
    row.append(label, progress);
    actions.append(button('Cancel', stopSmart));
  } else if (smartReady) {
    row.append(el('p', 'On', 'smart-status'));
    actions.append(button('Turn off', stopSmart), button('Remove download', removeDownload));
  } else {
    const turnOn = button('Turn on', startSmart, 'primary');
    turnOn.disabled = smartLoadPending || smartRemoving;
    actions.append(turnOn);
  }
  row.append(actions);
}
function stopSmart() {
  ++smartOperation;
  smartReady = false;
  smartLoading = false;
  state.smart.on = false;
  smartNotice = '';
  persist();
  renderSmartRow();
  updateComposer();
  void smart.unload(false);
}
async function removeDownload() {
  const operation = ++smartOperation;
  smartReady = false;
  smartLoading = false;
  smartRemoving = true;
  state.smart.on = false;
  smartNotice = '';
  persist();
  renderSmartRow();
  updateComposer();
  const removed = await smart.unload();
  if (operation !== smartOperation) return;
  smartRemoving = false;
  smartNotice = removed ? '' : 'Download removal could not be confirmed.';
  renderSmartRow();
}
async function startSmart() {
  if (smartLoading || smartLoadPending || smartReady || smartRemoving) return;
  const operation = ++smartOperation;
  smartLoading = true;
  smartLoadPending = true;
  smartProgress = 0;
  smartNotice = '';
  state.smart.on = false;
  persist();
  renderSmartRow();
  try {
    await smart.load((update) => {
      if (operation !== smartOperation) return;
      smartProgress = Math.max(0, Math.min(1, Number(update.progress) || 0));
      const progress = document.querySelector('#smart-progress');
      const label = document.querySelector('#smart-progress-label');
      if (progress) progress.value = smartProgress;
      if (label) label.textContent = Math.round(smartProgress * 100) + '%';
    });
    if (operation !== smartOperation) return;
    smartReady = true;
    state.smart.on = true;
  } catch {
    if (operation !== smartOperation) return;
    smartReady = false;
    state.smart.on = false;
    smartNotice = "Couldn't start here. Everything else still works.";
  } finally {
    smartLoadPending = false;
    smartLoading = false;
    if (operation === smartOperation) persist();
    renderSmartRow();
    updateComposer();
  }
}
function renderFeedback() {
  const screen = document.querySelector('#feedback');
  screen.replaceChildren();
  screenTitle(screen, 'Feedback');
  const form = el('form', undefined, 'feedback-form');
  const label = el('label', 'What should we add or fix?');
  label.htmlFor = 'feedback-input';
  const text = el('textarea');
  text.id = 'feedback-input';
  text.required = true;
  text.maxLength = 4000;
  const submit = el('button', 'Send', 'primary');
  submit.type = 'submit';
  const status = el('p', '', 'status');
  status.setAttribute('role', 'status');
  form.append(label, text, submit, el('p', 'Saved on this device only.', 'privacy-line'), status);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!text.value.trim()) return;
    state.requests.push({ text: text.value.trim(), date: new Date().toISOString() });
    const saved = persist();
    text.value = '';
    status.textContent = saved ? 'Thanks. Saved.' : 'Kept for this session. Storage unavailable.';
  });
  screen.append(form);
}
function reference(apa, title) {
  const item = el('li');
  const start = apa.indexOf(title);
  item.append(document.createTextNode(apa.slice(0, start)), el('em', title), document.createTextNode(apa.slice(start + title.length)));
  return item;
}
function renderAbout() {
  const screen = document.querySelector('#about');
  screen.replaceChildren();
  screenTitle(screen, 'About');
  const copy = el('div', undefined, 'copy-card');
  screen.append(copy);
  for (const text of ['Silver Lining helps caregivers who have run out of activity ideas find new ones that fit the person they care for.',
    'Everything you enter stays on this device. Smart mode downloads its model once from Hugging Face, jsDelivr and GitHub.',
    'Ideas only, not medical advice. AFA Helpline: 866-232-8484.', 'A student prototype for an AP Psychology project.']) copy.append(el('p', text));
  const sources = el('details');
  sources.append(el('summary', 'Sources'));
  const list = el('ul', undefined, 'references');
  const titles = {
    afa_guide: "Alzheimer's today: A caregiver resource guide for Alzheimer's & dementia-related illnesses",
    afa_stages: "Therapeutic activities for 3 main stages of Alzheimer's disease",
    alz_assoc: 'Activities', nia: "Adapting activities for people with Alzheimer's disease",
  };
  for (const source of Object.values(SOURCES)) list.append(reference(source.apa, titles[source.id]));
  list.append(reference("Daly, L. (2026, November 19). Alzheimer's Disease Project Kick-Off. Alzheimer's Foundation of America.", "Alzheimer's Disease Project Kick-Off"),
    reference("Gloeckner, S. (2026, December 1). Alzheimer's and Dementia Care. Peachtree Christian Health.", "Alzheimer's and Dementia Care"));
  list.append(el('li', 'Smart mode: Llama 3.2 1B Instruct (Meta), run in the browser with WebLLM (MLC).'));
  sources.append(list);
  screen.append(sources);
}
function renderRoute() {
  if (sheet.open) sheet.close();
  const requested = location.hash.slice(2);
  route = ['welcome', 'chat', 'saved', 'profile', 'feedback', 'about'].includes(requested) ? requested : state.profile ? 'chat' : 'welcome';
  if (walkthrough && route !== 'chat') cancelWalkthrough();
  document.querySelector('.app-header').hidden = route !== 'welcome';
  if (location.hash !== '#/' + route) history.replaceState(null, '', location.pathname + location.search + '#/' + route);
  for (const screen of document.querySelectorAll('.screen')) screen.hidden = screen.id !== route;
  nav.hidden = route === 'welcome';
  for (const link of nav.querySelectorAll('a')) {
    if (link.hash === '#/' + route) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (route === 'welcome') renderWelcome();
  else if (route === 'chat') renderChat();
  else if (route === 'saved') renderSaved();
  else if (route === 'profile') renderProfile();
  else if (route === 'feedback') renderFeedback();
  else renderAbout();
}
optionBox.addEventListener('wheel', (event) => {
  if (!optionBox.classList.contains('quick-requests') || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
  const before = optionBox.scrollLeft;
  optionBox.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 20 : event.deltaMode === 2 ? optionBox.clientWidth : 1);
  if (optionBox.scrollLeft !== before) event.preventDefault();
}, { passive: false });
optionBox.addEventListener('keydown', (event) => {
  if (!optionBox.classList.contains('quick-requests') || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  const buttons = [...optionBox.querySelectorAll('button')];
  const current = buttons.indexOf(document.activeElement);
  const index = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
    : Math.max(0, Math.min(buttons.length - 1, current + (event.key === 'ArrowRight' ? 1 : -1)));
  event.preventDefault();
  buttons[index].focus({ preventScroll: true });
  buttons[index].scrollIntoView({ block: 'nearest', inline: 'nearest' });
});
document.querySelector('#chat-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  const question = activeQuestion();
  input.value = '';
  if (question) {
    if (question.kind === 'text' || question.id === 'occupation') answer(question, text);
    else { turn.assistant = 'Please tap an option.'; renderChat(); }
  } else void requestIdeas({ id: 'typed', needs: [] }, text);
});
function resizeApp() {
  const viewport = window.visualViewport;
  const height = viewport?.height ?? window.innerHeight;
  document.documentElement.style.setProperty('--phone-scale', Math.min(1, Math.max(0.1, (height - 24) / 844)));
  document.documentElement.style.setProperty('--app-height', height + 'px');
  document.documentElement.style.setProperty('--viewport-top', (viewport?.offsetTop ?? 0) + 'px');
  document.querySelector('#app').classList.toggle('keyboard-open', window.innerWidth <= 520 && height < window.innerHeight * 0.75);
  positionSheet();
}
window.addEventListener('resize', resizeApp);
window.visualViewport?.addEventListener('resize', resizeApp);
window.visualViewport?.addEventListener('scroll', resizeApp);
window.addEventListener('hashchange', renderRoute);
resizeApp();
if (new URLSearchParams(location.search).get('sample') === '1') {
  history.replaceState(null, '', location.pathname + location.hash);
  trySample();
}
renderRoute();
