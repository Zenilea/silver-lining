import { SAMPLE_PROFILE, CATEGORIES } from './taxonomy.js';
import { ACTIVITIES } from './activities.js';
import { SOURCES } from './sources.js';
import { suggest, parseNeeds, textMatches } from './engine.js';
import { QUESTIONS, QUICK_REQUESTS, nextQuestion, applyAnswer, introTemplate, careReply } from './chat.js';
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
function answerLabel(question, value) {
  if (value === undefined) return '\u2014';
  if (question.id === 'occupation') return value.text;
  if (question.kind === 'multi') return value.map((id) => question.options.find((o) => o.id === id)?.label ?? id).join(', ') || 'None';
  if (question.kind === 'single') return question.options.find((o) => o.id === value)?.label ?? String(value);
  return value || 'Skipped';
}
function resetTurn() {
  ++requestSequence;
  selected = editing && activeQuestion()?.kind === 'multi' ? [...(state.profile?.[editing] ?? [])] : [];
  turn = { assistant: activeQuestion() ? activeQuestion().prompt(state.profile ?? {})
    : state.profile.name + ' is all set. What would help right now?', picks: [] };
}
function renderChat() {
  const focusedRequest = document.activeElement?.dataset.requestId;
  if (!turn) resetTurn();
  // The options node moves between the current question and the dock.
  optionBox.remove();
  log.replaceChildren();
  const question = activeQuestion();
  const progress = document.querySelector('#chat-progress');
  progress.hidden = !question;
  progress.textContent = question ? (QUESTIONS.indexOf(question) + 1) + ' of ' + QUESTIONS.length : '';
  if (turn.user) log.append(el('div', turn.user, 'bubble user'));
  const response = el('div', undefined, question ? 'question-reply' : 'suggestion-reply');
  const assistant = el('div', turn.thinking ? 'Thinking\u2026' : turn.assistant, 'bubble assistant' + (turn.thinking ? ' thinking' : ''));
  assistant.setAttribute('aria-live', 'polite');
  assistant.setAttribute('aria-atomic', 'true');
  if (turn.smart && !turn.thinking) assistant.append(el('span', 'Smart mode', 'smart-tag'));
  response.append(assistant);
  if (question) response.append(optionBox);
  else {
    for (const pick of turn.picks ?? []) response.append(ideaRow(pick));
    document.querySelector('.chat-dock').prepend(optionBox);
  }
  log.append(response);
  renderOptions();
  if (focusedRequest) [...optionBox.querySelectorAll('button')].find((chip) => chip.dataset.requestId === focusedRequest)?.focus({ preventScroll: true });
  updateComposer();
  log.scrollTop = 0;
}
function updateComposer() {
  const question = activeQuestion();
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
    for (const request of QUICK_REQUESTS) {
      const chip = button(request.label, () => requestIdeas(request));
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
    }, option.description ? 'stage-chip' : '');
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
  if (question.optional) optionBox.append(button('Skip', () => answer(question, '')));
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
  const previous = request.id === 'different' ? lastRequest : null;
  const text = typed ? typedText : previous?.text ?? '';
  let needs = typed ? parseNeeds(text) : [...(previous?.needs ?? request.needs)];
  const mentioned = textMatches(text, ACTIVITIES);
  turn = { user: typed ? text : request.label, assistant: '', picks: [] };
  if (typed) {
    state.requests.push({ text, date: new Date().toISOString() });
    persist();
    const care = careReply(text);
    if (care) { turn.assistant = care; renderChat(); return; }
    if (!needs.length && !mentioned && !(smartReady && state.smart.on)) {
      turn.assistant = "I didn't catch that. Tap an option, or turn on Smart mode in Profile to chat in your own words.";
      renderChat();
      return;
    }
    if (smartReady && state.smart.on) {
      turn.thinking = true;
      renderChat();
      if (!needs.length && !mentioned) {
        const parsed = await smart.parseRequest(text).catch(() => null);
        if (sequence !== requestSequence) return;
        if (smartReady && state.smart.on && parsed?.length) needs = parsed;
      }
    }
  }
  const modelReply = typed && smartReady && state.smart.on;
  let result = suggest(profile, { text, needs, exclude: state.shown }, state.feedback, ACTIVITIES);
  const cycled = result.exhausted;
  if (cycled) {
    result = suggest(profile, { text, needs, exclude: [] }, state.feedback, ACTIVITIES);
  }
  const mention = mentioned ? result.picks.map(({ reasons }) => reasons[0]?.match(/because you mentioned "([^"]+)"\.$/)?.[1]).find(Boolean) ?? '' : '';
  let reply = null;
  if (modelReply && result.picks.length) reply = await smart.reply(profile, result.picks, text).catch(() => null);
  if (sequence !== requestSequence) return;
  if (!smartReady || !state.smart.on) reply = null;
  lastRequest = { needs: [...needs], text };
  if (cycled) state.shown = [];
  state.shown = [...new Set([...state.shown, ...result.picks.map(({ activity }) => activity.id)])];
  persist();
  turn = { user: typed ? text : request.label, assistant: reply ?? introTemplate(profile, result.picks, [], needs, mention),
    smart: Boolean(reply), picks: result.picks, needs, mention };
  renderChat();
}

function ideaRow(pick) {
  const { activity, reasons } = pick;
  const row = button('', () => openSheet(pick, row), 'idea-row');
  row.dataset.activityId = activity.id;
  row.setAttribute('aria-haspopup', 'dialog');
  const text = el('span', undefined, 'idea-row-text');
  text.append(el('span', CATEGORIES.find(({ id }) => id === activity.categories[0])?.label ?? '', 'category'),
    el('strong', activity.title), el('span', reasons[0], 'idea-reason'));
  const heart = el('span', state.feedback.saved.includes(activity.id) ? '\u2665' : '', 'saved-heart');
  heart.setAttribute('aria-label', 'Saved');
  heart.hidden = !state.feedback.saved.includes(activity.id);
  const arrow = el('span', '\u203a', 'row-chevron');
  arrow.setAttribute('aria-hidden', 'true');
  row.append(text, heart, arrow);
  return row;
}
function positionSheet() {
  if (!sheet.open) return;
  const rect = document.querySelector('#app').getBoundingClientRect();
  sheet.style.left = Math.max(0, rect.left) + 'px';
  sheet.style.width = rect.width + 'px';
  sheet.style.bottom = Math.max(0, innerHeight - rect.bottom) + 'px';
  sheet.style.maxHeight = Math.min(rect.height - 12, (window.visualViewport?.height ?? innerHeight) - 12) + 'px';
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
  const { activity } = sheetPick;
  sheet.replaceChildren();
  const close = button('Close', () => sheet.close(), 'sheet-close');
  close.autofocus = true;
  const title = el('h2', activity.title);
  title.id = 'idea-sheet-title';
  sheet.append(close, title, el('p', activity.minutes[0] + '\u2013' + activity.minutes[1] + ' min \u00b7 ' + activity.materials.join(', '), 'metadata'));
  const steps = el('ol');
  for (const step of activity.steps) steps.append(el('li', step));
  sheet.append(steps);
  const stage = state.profile.stage === 'unsure' ? 'middle' : state.profile.stage;
  const adaptation = el('div', undefined, 'adaptation');
  adaptation.append(el('h3', 'At this stage'), el('p', activity.adapt[stage] ?? 'No adaptation for this stage.'));
  sheet.append(adaptation);
  if (activity.safety) {
    const safety = el('div', undefined, 'safety');
    safety.append(el('h3', 'Safety'), el('p', activity.safety));
    sheet.append(safety);
  }
  sheet.append(el('p', SOURCES[activity.source].short, 'source'));
  const actions = el('div', undefined, 'sheet-actions');
  const liked = state.feedback.liked.includes(activity.id);
  const like = button(liked ? '\u2713 Liked it' : 'Liked it', () => {
    if (!state.feedback.liked.includes(activity.id)) state.feedback.liked.push(activity.id);
    persist();
    like.textContent = '\u2713 Liked it';
    like.setAttribute('aria-pressed', 'true');
  });
  like.setAttribute('aria-pressed', String(liked));
  const saved = state.feedback.saved.includes(activity.id);
  const save = button(saved ? '\u2713 Saved' : 'Save', () => {
    const on = !state.feedback.saved.includes(activity.id);
    state.feedback.saved = on ? [...state.feedback.saved, activity.id] : state.feedback.saved.filter((id) => id !== activity.id);
    persist();
    save.textContent = on ? '\u2713 Saved' : 'Save';
    save.setAttribute('aria-pressed', String(on));
    for (const row of document.querySelectorAll('.idea-row')) {
      if (row.dataset.activityId !== activity.id) continue;
      const heart = row.querySelector('.saved-heart');
      heart.hidden = !on;
      heart.textContent = on ? '\u2665' : '';
    }
    if (route === 'saved') renderSaved();
  });
  save.setAttribute('aria-pressed', String(saved));
  actions.append(like, button('Not for us', () => {
    ++requestSequence;
    if (!state.feedback.disliked.includes(activity.id)) state.feedback.disliked.push(activity.id);
    state.feedback.liked = state.feedback.liked.filter((id) => id !== activity.id);
    state.feedback.saved = state.feedback.saved.filter((id) => id !== activity.id);
    if (turn?.picks) {
      turn.picks = turn.picks.filter((pick) => pick.activity.id !== activity.id);
      turn.smart = false;
      turn.assistant = introTemplate(state.profile, turn.picks, [], turn.needs ?? [], turn.mention ?? '');
    }
    persist();
    sheet.close();
    if (route === 'chat') renderChat();
    else renderSaved();
  }), save);
  sheet.append(actions);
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
  if (!state.profile || different) {
    state.profile = structuredClone(SAMPLE_PROFILE);
    state.feedback = { liked: [], disliked: [], saved: [] };
    state.shown = [];
    state.requests = [];
    persist();
  }
  editing = null;
  lastRequest = null;
  resetTurn();
  go('chat');
  return true;
}
function renderWelcome() {
  const screen = document.querySelector('#welcome');
  screen.replaceChildren();
  const cloud = el('span', undefined, 'logo-cloud hero-cloud');
  cloud.setAttribute('aria-hidden', 'true');
  const panel = el('div', undefined, 'welcome-panel');
  const title = el('h1', 'Silver Lining');
  title.id = 'welcome-title';
  const actions = el('div', undefined, 'actions');
  actions.append(button('Get started', () => go('chat'), 'primary'), button('Try a sample', trySample));
  panel.append(title, el('p', 'Ideas for good moments together.', 'tagline'), actions, el('p', 'Stays on this device.', 'privacy-line'));
  screen.append(cloud, panel, el('p', 'Ideas only, not medical advice.', 'disclaimer'));
}
function renderSaved() {
  const screen = document.querySelector('#saved');
  screen.replaceChildren();
  const picks = ACTIVITIES.filter(({ id }) => state.feedback.saved.includes(id) && !state.feedback.disliked.includes(id));
  if (!picks.length) screen.append(el('p', 'Nothing saved yet.'));
  for (const activity of picks) screen.append(ideaRow({ activity, reasons: ['Saved for ' + state.profile.name + '.'] }));
}
function renderProfile() {
  const screen = document.querySelector('#profile');
  screen.replaceChildren();
  const list = el('dl', undefined, 'profile-answers');
  for (const question of QUESTIONS) {
    const row = el('div', undefined, 'profile-answer');
    const edit = button('Edit', () => {
      editing = question.id;
      resetTurn();
      go('chat');
    });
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
  const cleared = clearState();
  state = loadState(null);
  state.smart.size = 'better';
  turn = null;
  lastRequest = null;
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
  row.append(el('h2', 'Smart mode'), el('p', 'Chat in your own words. Runs on this device after a one-time 710 MB download.'));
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
  for (const text of ['Silver Lining suggests activities that fit the person you care for.',
    'Everything you enter stays on this device. Smart mode downloads its model once from Hugging Face and jsDelivr.',
    'Ideas only, not medical advice. AFA Helpline: 866-232-8484.', 'A student prototype for an AP Psychology project.']) screen.append(el('p', text));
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
  sources.append(list);
  screen.append(sources);
}
function renderRoute() {
  if (sheet.open) sheet.close();
  const requested = location.hash.slice(2);
  route = ['welcome', 'chat', 'saved', 'profile', 'feedback', 'about'].includes(requested) ? requested : state.profile ? 'chat' : 'welcome';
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
