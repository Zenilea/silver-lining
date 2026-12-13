import { SAMPLE_PROFILE, CATEGORIES } from './taxonomy.js';
import { ACTIVITIES } from './activities.js';
import { SOURCES } from './sources.js';
import { suggest, parseNeeds, textMatches } from './engine.js';
import { QUESTIONS, QUICK_REQUESTS, nextQuestion, applyAnswer, introTemplate } from './chat.js';
import { loadState, saveState, clearState } from './storage.js';
import * as smart from './smart.js';

let state = loadState();
let messages = [];
let chatReady = false;
let editing = null;
let selected = [];
let lastNeeds = [];
let lastText = '';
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
const disclaimer = "Ideas only, not medical advice. A student prototype for an AP Psychology Alzheimer's Innovation Project.";
const log = document.querySelector('#chat-log');
const optionBox = document.querySelector('#chat-options');
const input = document.querySelector('#chat-input');
const nav = document.querySelector('.bottom-nav');
const labels = { name: 'First name or nickname', stage: 'Stage', occupation: 'Former occupation',
  interests: 'Hobbies and interests', favorite: 'Favorite activity', limits: 'Physical limits',
  budget: 'Materials and budget', timeOfDay: 'Best time of day', minutes: 'Activity length' };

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
  const saved = saveState(state);
  notice(saved ? '' : 'Browser storage is unavailable. You can keep using the app, but changes may be lost when you close it.');
  return saved;
}

function go(destination) {
  if (location.hash === `#/${destination}`) renderRoute();
  else location.hash = `#/${destination}`;
}

function newest() {
  requestAnimationFrame(() => {
    const question = activeQuestion();
    const pending = question && log.querySelector('.question-reply[data-question-id=' + question.id + ']');
    // Each question with its options, or each set of cards, is one reply.
    const latest = pending || log.lastElementChild;
    if (latest) log.scrollTop = latest.offsetTop - 16;
  });
}

function addMessage(text, role = 'assistant') {
  messages.push({ kind: 'text', text, role });
  log.append(el('div', text, `bubble ${role}`));
  newest();
}

function activeQuestion() {
  return editing ? QUESTIONS.find(({ id }) => id === editing) : nextQuestion(state.profile);
}

function answerLabel(question, value) {
  if (value === undefined) return 'Not answered yet';
  if (question.id === 'occupation') return value.text;
  if (question.kind === 'multi') return value.map((id) => question.options.find((o) => o.id === id)?.label ?? id).join(', ') || (question.id === 'limits' ? 'None of these' : 'No interests selected');
  if (question.kind === 'single') return question.options.find((o) => o.id === value)?.label ?? String(value);
  return value || 'Skipped';
}

function showQuestion() {
  selected = [];
  const question = activeQuestion();
  if (question) {
    if (editing && question.kind === 'multi') selected = [...(state.profile[question.id] ?? [])];
    const message = { kind: 'question', questionId: question.id, text: question.prompt(state.profile ?? {}) };
    messages.push(message);
    renderQuestion(message);
  }
  renderOptions();
  newest();
}

function renderQuestion(message) {
  const reply = el('div', undefined, 'question-reply');
  reply.dataset.questionId = message.questionId;
  reply.append(el('div', message.text, 'bubble assistant'));
  log.append(reply);
}

function initializeChat() {
  if (chatReady) return;
  chatReady = true;
  messages = [];
  log.replaceChildren();
  addMessage('Welcome. A few familiar details can help us find ideas for comfort, enjoyment, and connection. A first name or nickname is enough.');
  if (editing) { showQuestion(); return; }
  for (const question of QUESTIONS) {
    if (state.profile && Object.hasOwn(state.profile, question.id)) {
      addMessage(question.prompt(state.profile));
      addMessage(answerLabel(question, state.profile[question.id]), 'user');
    }
  }
  if (nextQuestion(state.profile)) showQuestion();
  else requestIdeas(QUICK_REQUESTS[0]);
}

function renderOptions() {
  const focusedRequest = document.activeElement?.dataset.requestId;
  const previousScroll = optionBox.scrollLeft;
  optionBox.remove();
  optionBox.replaceChildren();
  const question = activeQuestion();
  optionBox.classList.toggle('quick-requests', !question);
  optionBox.tabIndex = question ? -1 : 0;
  optionBox.setAttribute('aria-label', question ? 'Answer options' : 'Quick requests. Scroll sideways for more ideas.');
  const progress = document.querySelector('#chat-progress');
  progress.textContent = editing ? 'Editing: ' + labels[editing] : question
    ? 'Getting to know a person - ' + (QUESTIONS.indexOf(question) + 1) + ' of ' + QUESTIONS.length
    : 'Ideas chosen for ' + state.profile.name;
  input.placeholder = question?.id === 'occupation' ? 'Type a former job...' : question?.kind === 'text' ? 'Type an answer...' : question ? 'Tap an option in the chat...' : 'What would feel good today?';
  if (!question) {
    optionBox.hidden = false;
    for (const request of QUICK_REQUESTS) {
      const chip = button(request.label, () => requestIdeas(request));
      chip.dataset.requestId = request.id;
      optionBox.append(chip);
    }
    document.querySelector('.chat-dock').prepend(optionBox);
    optionBox.scrollLeft = previousScroll;
    if (focusedRequest) optionBox.querySelector('[data-request-id=' + focusedRequest + ']')?.focus({ preventScroll: true });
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
    if (question.id === 'limits') optionBox.append(button('None of these', () => answer(question, [])));
    optionBox.append(button('Continue', () => answer(question, selected), 'primary'));
  }
  if (question.optional) optionBox.append(button('Skip', () => answer(question, '')));
  if (editing) optionBox.append(button('Cancel edit', () => { editing = null; chatReady = false; go('profile'); }, 'text-button'));
  optionBox.hidden = !optionBox.childNodes.length;
  const reply = log.querySelector('.question-reply[data-question-id=' + question.id + ']');
  if (reply) reply.append(optionBox);
}

function answer(question, value) {
  try { state.profile = applyAnswer(state.profile, question.id, value); }
  catch { addMessage('Please add an answer, or tap one of the options.'); return; }
  optionBox.hidden = true;
  document.querySelector('.chat-dock').prepend(optionBox);
  addMessage(answerLabel(question, state.profile[question.id]), 'user');
  input.value = '';
  persist();
  if (editing) {
    editing = null;
    chatReady = false;
    messages = [];
    go('profile');
  } else if (nextQuestion(state.profile)) showQuestion();
  else {
    addMessage('Thank you. You can choose a quick request below or type what would help today.');
    requestIdeas(QUICK_REQUESTS[0]);
  }
}

function requestIdeas(request, typedText) {
  const sequence = ++requestSequence;
  const conversation = messages;
  const profile = JSON.parse(JSON.stringify(state.profile));
  const text = request.id === 'different' ? lastText : typedText ?? request.text ?? '';
  const needs = typedText ? parseNeeds(typedText) : request.id === 'different' ? [...lastNeeds] : [...request.needs];
  const mentioned = textMatches(text, ACTIVITIES);
  addMessage(typedText ?? request.label, 'user');
  if (typedText) state.requests.push({ text: typedText, date: new Date().toISOString() });
  const message = { kind: 'suggestions', picks: [], relaxed: [], exhausted: false, thinking: false };
  messages.push(message);

  function finish(chosenNeeds) {
    if (messages !== conversation) return;
    if (sequence === requestSequence) { lastNeeds = chosenNeeds; lastText = text; }
    message.needs = chosenNeeds;
    message.mention = mentioned ? text : '';
    Object.assign(message, suggest(profile, { text, needs: chosenNeeds,
      exclude: request.id === 'different' ? state.shown : [] }, state.feedback, ACTIVITIES));
    state.shown = [...new Set([...state.shown, ...message.picks.map(({ activity }) => activity.id)])];
    persist();
    message.thinking = smartReady && state.smart.on && state.smart.size === 'better'
      && !chosenNeeds.length && !mentioned && message.picks.length > 0;
    renderSuggestion(message);
    renderOptions();
    newest();
    if (message.thinking) {
      smart.writeIntro(profile, message.picks).catch(() => null).then((intro) => {
        if (messages !== conversation) return;
        message.thinking = false;
        const stillFits = message.picks.every(({ activity }) => !state.feedback.disliked.includes(activity.id));
        if (smartReady && state.smart.on && stillFits) message.intro = intro;
        renderSuggestion(message);
      });
    }
  }

  if (typedText && !needs.length && !mentioned && smartReady && state.smart.on) {
    message.thinking = true;
    persist();
    renderSuggestion(message);
    renderOptions();
    newest();
    smart.parseRequest(typedText).catch(() => null).then((parsed) => {
      finish(smartReady && state.smart.on && parsed?.length ? parsed : needs);
    });
  } else finish(needs);
}

function renderSuggestion(result) {
  const reply = el('div', undefined, 'suggestion-reply');
  const remaining = result.picks.filter(({ activity }) => !state.feedback.disliked.includes(activity.id));
  if (result.thinking) reply.append(el('div', 'Thinking...', 'bubble assistant thinking'));
  else if (remaining.length) {
    const template = introTemplate(state.profile, remaining, result.relaxed, result.needs ?? [], result.mention ?? '');
    const relaxation = template.slice(introTemplate(state.profile, remaining, [], result.needs ?? [], result.mention ?? '').length);
    reply.append(el('div', result.intro ? result.intro + relaxation : template, 'bubble assistant'));
  }
  for (const pick of remaining) reply.append(activityCard(pick));
  if (result.exhausted) {
    const bubble = el('div', undefined, 'bubble assistant');
    bubble.append(el('p', "You've seen every idea that fits right now."), button('Start over with all ideas', () => {
      state.shown = [];
      persist();
      requestIdeas({ id: 'today', label: 'Start over with all ideas', needs: lastNeeds });
    }));
    reply.append(bubble);
  }
  if (result.element?.parentElement === log) result.element.replaceWith(reply);
  else if (reply.childNodes.length) log.append(reply);
  result.element = reply;
}

function redrawMessages() {
  log.replaceChildren();
  for (const message of messages) {
    if (message.kind === 'text') log.append(el('div', message.text, `bubble ${message.role}`));
    else if (message.kind === 'question') renderQuestion(message);
    else renderSuggestion(message);
  }
}

function activityCard({ activity, reasons }) {
  const card = el('article', undefined, 'card');
  card.dataset.activityId = activity.id;
  const category = CATEGORIES.find(({ id }) => id === activity.categories[0]);
  card.append(el('p', category.label, 'category'), el('h2', activity.title), el('p', activity.summary));
  const why = el('div', undefined, 'why');
  why.append(el('h3', `Why this fits ${state.profile.name}`));
  const list = el('ul');
  for (const reason of reasons) list.append(el('li', reason));
  why.append(list);
  card.append(why, el('p', `${activity.minutes[0]}–${activity.minutes[1]} minutes \u00b7 ${['Things at home', 'Small budget', 'Larger budget'][activity.cost]}`, 'metadata'),
    el('p', `Materials: ${activity.materials.join(', ')}`, 'metadata'));
  const details = el('details');
  details.append(el('summary', 'Show steps and safety'));
  if (activity.safety) card.append(el('p', 'Safety note inside', 'safety-tag'));
  const steps = el('ol');
  for (const step of activity.steps) steps.append(el('li', step));
  const stage = state.profile.stage === 'unsure' ? 'middle' : state.profile.stage;
  details.append(steps);
  const adaptation = el('div', undefined, 'adaptation');
  adaptation.append(el('h3', 'At this stage'), el('p', activity.adapt[stage] ?? 'This activity was saved for a different stage. Ask for new ideas in Chat to match the current profile.'));
  details.append(adaptation);
  if (activity.safety) {
    const safety = el('div', undefined, 'safety');
    safety.append(el('h3', 'Safety'), el('p', activity.safety));
    details.append(safety);
  }
  const source = SOURCES[activity.source];
  card.append(details, el('p', `Source: ${source.short}`, 'source'));
  const actions = el('div', undefined, 'card-actions');
  const liked = state.feedback.liked.includes(activity.id);
  const like = button(liked ? '\u2713 Liked it' : 'Liked it', () => {
    if (!state.feedback.liked.includes(activity.id)) state.feedback.liked.push(activity.id);
    persist();
    syncCardButtons(activity.id);
  });
  like.dataset.action = 'like';
  like.setAttribute('aria-pressed', String(liked));
  const saved = state.feedback.saved.includes(activity.id);
  const save = button(saved ? '\u2713 Saved' : 'Save', () => {
    state.feedback.saved = state.feedback.saved.includes(activity.id)
      ? state.feedback.saved.filter((id) => id !== activity.id) : [...state.feedback.saved, activity.id];
    persist();
    syncCardButtons(activity.id);
    if (route === 'saved') renderSaved();
  });
  save.dataset.action = 'save';
  save.setAttribute('aria-pressed', String(saved));
  actions.append(like, button('Not for us', () => {
    if (!state.feedback.disliked.includes(activity.id)) state.feedback.disliked.push(activity.id);
    state.feedback.liked = state.feedback.liked.filter((id) => id !== activity.id);
    state.feedback.saved = state.feedback.saved.filter((id) => id !== activity.id);
    persist();
    for (const old of document.querySelectorAll('[data-activity-id]')) {
      if (old.dataset.activityId !== activity.id) continue;
      const acknowledgement = el('p', "Thanks. This idea won't be suggested again.", 'bubble');
      acknowledgement.setAttribute('role', 'status');
      acknowledgement.tabIndex = -1;
      const heldFocus = old.contains(document.activeElement);
      old.replaceWith(acknowledgement);
      if (heldFocus) acknowledgement.focus();
    }
  }), save);
  card.append(actions);
  return card;
}

function syncCardButtons(id) {
  for (const card of document.querySelectorAll('[data-activity-id]')) {
    if (card.dataset.activityId !== id) continue;
    for (const [action, list, yes, no] of [['like', 'liked', '\u2713 Liked it', 'Liked it'], ['save', 'saved', '\u2713 Saved', 'Save']]) {
      const control = card.querySelector(`[data-action="${action}"]`);
      const on = state.feedback[list].includes(id);
      control.textContent = on ? yes : no;
      control.setAttribute('aria-pressed', String(on));
    }
  }
}

function trySample() {
  const different = state.profile && QUESTIONS.some(({ id }) => JSON.stringify(state.profile[id]) !== JSON.stringify(SAMPLE_PROFILE[id]));
  if (state.profile && !different) {
    if (editing) { editing = null; chatReady = false; }
    if (!chatReady) {
      chatReady = true;
      messages = [];
      log.replaceChildren();
      addMessage('Welcome back. Choose a request for another good moment with ' + state.profile.name + '.');
      const previous = ACTIVITIES.filter(({ id }) => state.shown.includes(id));
      const result = suggest(state.profile, { text: '', needs: [], exclude: [] }, state.feedback, previous);
      if (result.picks.length) {
        const message = { kind: 'suggestions', ...result, exhausted: false, thinking: false, needs: [], mention: '' };
        messages.push(message);
        renderSuggestion(message);
      }
    }
    go('chat');
    return true;
  }
  if (different && !window.confirm('Replace the current profile with the fictional sample person, Walter? Your saved and liked ideas and activity history will be cleared.')) return false;
  state.profile = JSON.parse(JSON.stringify(SAMPLE_PROFILE));
  state.feedback = { liked: [], disliked: [], saved: [] };
  state.shown = [];
  lastNeeds = [];
  lastText = '';
  editing = null;
  chatReady = true;
  messages = [];
  log.replaceChildren();
  addMessage('Meet Walter, a fictional sample person. Walter worked in building maintenance, loved gardening and music, and uses a walker.');
  requestIdeas(QUICK_REQUESTS[0]);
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
  panel.append(title, el('p', 'Ideas for good moments together.', 'tagline'),
    el('p', 'Tell us a little about the person you care for and get activity ideas that fit.', 'lead'));
  const actions = el('div', undefined, 'actions');
  actions.append(button(state.profile ? 'Continue in Chat' : 'Get started', () => go('chat'), 'primary'),
    button('Try with a sample person', trySample));
  panel.append(actions, el('p', 'Everything you enter stays on this device.', 'privacy-line'));
  screen.append(cloud, panel, el('p', disclaimer, 'disclaimer'));
}

function heading(screen, id, title, subtitle) {
  screen.replaceChildren();
  const h1 = el('h1', title);
  h1.id = `${id}-title`;
  screen.append(h1);
  if (subtitle) screen.append(el('p', subtitle));
}

function renderSaved() {
  const screen = document.querySelector('#saved');
  heading(screen, 'saved', 'Good moments to keep', 'Your saved and liked activities, all in one place.');
  const ids = [...new Set([...state.feedback.saved, ...state.feedback.liked])].filter((id) => !state.feedback.disliked.includes(id));
  const activities = ACTIVITIES.filter(({ id }) => ids.includes(id));
  if (!activities.length || !state.profile) {
    const panel = el('div', undefined, 'panel');
    panel.append(el('h2', 'A place for favorites'), el('p', 'Tap Save or Liked it on an activity in Chat to keep an idea here.'), button('Find an idea', () => go('chat'), 'primary'));
    screen.append(panel);
    return;
  }
  const list = el('div', undefined, 'card-list');
  // Reuse engine reasons while keeping saved cards available after a profile edit.
  const matches = suggest(state.profile, { text: '', needs: [], exclude: [] }, state.feedback, ACTIVITIES, ACTIVITIES.length).picks;
  for (const activity of activities) list.append(activityCard(matches.find((pick) => pick.activity.id === activity.id) ??
    { activity, reasons: [`An idea kept for a moment with ${state.profile.name}. Review the current stage and needs before trying it.`] }));
  screen.append(list);
}

function renderProfile() {
  const screen = document.querySelector('#profile');
  heading(screen, 'profile', 'A person, not a checklist', 'Familiar details help us choose a good place to start.');
  if (!state.profile) screen.append(button('Get started in Chat', () => go('chat'), 'primary'));
  else {
    const answers = el('dl', undefined, 'profile-answers');
    for (const question of QUESTIONS) {
      const row = el('div', undefined, 'profile-answer');
      const edit = button('Edit', () => {
        editing = question.id;
        chatReady = false;
        go('chat');
      });
      edit.setAttribute('aria-label', `Edit ${labels[question.id].toLowerCase()}`);
      row.append(el('dt', labels[question.id]), el('dd', answerLabel(question, state.profile[question.id])), edit);
      answers.append(row);
    }
    screen.append(answers);
  }
  const smartRow = el('div');
  smartRow.id = 'smart-mode-row';
  smartRow.className = 'smart-mode';
  screen.append(smartRow, el('p', 'Your profile and activity history are saved only in this browser on this device.', 'privacy-line'),
    button('Delete all my data', async () => {
      if (!window.confirm('Delete your profile, activity history, feedback, and downloaded model from this device? This cannot be undone.')) return;
      const operation = ++smartOperation;
      smartReady = false;
      smartLoading = false;
      smartRemoving = true;
      smartNotice = '';
      const removal = smart.unload();
      const cleared = clearState();
      state = loadState(null);
      messages = [];
      lastNeeds = [];
      lastText = '';
      editing = null;
      chatReady = false;
      log.replaceChildren();
      optionBox.replaceChildren();
      document.querySelector('#chat-progress').textContent = '';
      input.value = '';
      for (const content of document.querySelectorAll('.content-screen')) content.replaceChildren();
      history.replaceState(null, '', `${location.pathname}#/welcome`);
      renderRoute();
      const dataNotice = cleared ? 'Your profile, activity history, and feedback were deleted from this browser.'
        : 'This session is cleared. Browser storage is unavailable, so saved data could not be removed.';
      notice(dataNotice + ' Removing downloaded model files...');
      const removed = await removal;
      if (operation === smartOperation) {
        smartRemoving = false;
        renderSmartRow();
        notice(dataNotice + (removed ? ' Downloaded model data is cleared from this app.'
          : ' Downloaded model removal could not be confirmed. Clear browser site data to remove any remaining files.'));
      }
    }, 'danger'));
  renderSmartRow();
}


function renderSmartRow() {
  const row = document.querySelector('#smart-mode-row');
  if (!row) return;
  row.replaceChildren();
  if (smartSupport === null) {
    row.append(el('p', 'Checking Smart mode support...', 'smart-muted'));
    supportCheck ??= smart.isSupported().then((supported) => {
      smartSupport = supported;
      if (!supported && state.smart.on) { state.smart.on = false; persist(); }
      renderSmartRow();
    });
    return;
  }
  if (!smartSupport) {
    row.append(el('p', 'Smart mode needs a newer browser or device. Everything else works without it.', 'smart-muted'));
    return;
  }
  row.append(el('h2', 'Smart mode'), el('p', 'An optional language model that runs on this device. It understands typed messages and personalizes the wording. It only chooses from the same sourced activity ideas.'));
  const choices = el('fieldset', undefined, 'smart-choices');
  choices.append(el('legend', 'Choose a model'));
  choices.disabled = smartLoading || smartLoadPending || smartReady || smartRemoving;
  for (const [size, model] of Object.entries(smart.MODELS)) {
    const label = el('label', undefined, 'smart-choice');
    const radio = el('input');
    radio.type = 'radio';
    radio.name = 'smart-size';
    radio.value = size;
    radio.checked = state.smart.size === size;
    radio.addEventListener('change', () => { state.smart.size = size; persist(); });
    const text = el('span');
    text.append(el('strong', model.label + ' (about ' + model.mb + ' MB)'),
      el('span', size === 'small' ? 'Understands more of what you type. Works on most recent phones.' : 'Also personalizes the wording. For newer phones and computers.', 'smart-hint'));
    label.append(radio, text);
    choices.append(label);
  }
  const status = el('p', smartNotice || (smartLoading ? 'Downloading model...' : smartReady ? 'Smart mode is on.' : 'Ready to turn on'), 'smart-status');
  status.setAttribute('role', 'status');
  row.append(choices, el('p', 'Typed messages are matched by keywords first. The model only helps when keywords find nothing, and it never writes activity steps or safety notes.', 'smart-muted'), el('p', 'Downloaded once from the internet, then runs on this device. Your answers are never sent anywhere.', 'smart-muted'), status);
  if (smartLoading) {
    const label = el('label', 'Model download: ' + Math.round(smartProgress * 100) + '%');
    label.htmlFor = 'smart-progress';
    label.id = 'smart-progress-label';
    const progress = el('progress');
    progress.id = 'smart-progress';
    progress.max = 1;
    progress.value = smartProgress;
    row.append(label, progress);
  }
  const actions = el('div', undefined, 'smart-actions');
  if (smartReady || smartLoading) actions.append(button('Turn off', () => {
    ++smartOperation;
    smartReady = false;
    smartLoading = false;
    state.smart.on = false;
    smartNotice = 'Smart mode is off. Downloaded files stay on this device.';
    persist();
    renderSmartRow();
    void smart.unload(false);
  }));
  else {
    const turnOn = button('Turn on', startSmart, 'primary');
    turnOn.disabled = smartRemoving || smartLoadPending;
    actions.append(turnOn);
  }
  const remove = button('Remove downloaded model', async () => {
    const operation = ++smartOperation;
    smartReady = false;
    smartLoading = false;
    smartRemoving = true;
    state.smart.on = false;
    smartNotice = 'Removing downloaded model...';
    persist();
    renderSmartRow();
    const removed = await smart.unload();
    if (operation !== smartOperation) return;
    smartRemoving = false;
    smartNotice = removed ? 'Downloaded model data is cleared from this app.' : 'Downloaded model removal could not be confirmed. Clear browser site data to remove any remaining files.';
    renderSmartRow();
  }, 'text-button');
  remove.disabled = smartRemoving;
  actions.append(remove);
  row.append(actions);
}

async function startSmart() {
  if (smartLoading || smartLoadPending || smartReady || smartRemoving) return;
  const operation = ++smartOperation;
  smartReady = false;
  smartLoading = true;
  smartLoadPending = true;
  smartProgress = 0;
  smartNotice = '';
  state.smart.on = false;
  persist();
  renderSmartRow();
  try {
    await smart.load(state.smart.size, (update) => {
      if (operation !== smartOperation) return;
      smartProgress = Math.max(0, Math.min(1, Number(update.progress) || 0));
      const progress = document.querySelector('#smart-progress');
      const label = document.querySelector('#smart-progress-label');
      if (update.text === 'Getting ready...') {
        smartNotice = update.text;
        const status = document.querySelector('#smart-mode-row .smart-status');
        if (status) status.textContent = smartNotice;
      }
      if (progress) progress.value = smartProgress;
      if (label) label.textContent = 'Model download: ' + Math.round(smartProgress * 100) + '%';
    });
    if (operation !== smartOperation) return;
    smartReady = true;
    state.smart.on = true;
    smartNotice = 'Smart mode is on.';
  } catch {
    if (operation !== smartOperation) return;
    smartReady = false;
    state.smart.on = false;
    smartNotice = "Smart mode couldn't start on this device. Everything else still works.";
  } finally {
    smartLoadPending = false;
    smartLoading = false;
    if (operation === smartOperation) persist();
    renderSmartRow();
  }
}

function renderFeedback() {
  const screen = document.querySelector('#feedback');
  heading(screen, 'feedback', 'Help make brighter days', "Request a feature or tell us what's missing.");
  screen.append(el('p', 'Saved on this device only in this prototype.', 'privacy-line'));
  const form = el('form', undefined, 'feedback-form');
  const label = el('label', 'Your feedback');
  label.htmlFor = 'feedback-input';
  const text = el('textarea');
  text.id = 'feedback-input';
  text.name = 'feedback';
  text.required = true;
  text.maxLength = 4000;
  text.placeholder = 'An idea, a wish, something we missed…';
  const submit = el('button', 'Save feedback on this device', 'primary');
  submit.type = 'submit';
  const status = el('p', '', 'status');
  status.setAttribute('role', 'status');
  form.append(label, text, submit, status);
  const entries = el('div');
  function showEntries() {
    entries.replaceChildren();
    if (state.requests.length) entries.append(el('h2', 'Your notes and requests'));
    for (const request of [...state.requests].reverse()) {
      const entry = el('div', undefined, 'feedback-entry');
      const time = el('time', Number.isNaN(Date.parse(request.date)) ? request.date : new Date(request.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }));
      time.dateTime = request.date;
      entry.append(el('p', request.text), time);
      entries.append(entry);
    }
  }
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!text.value.trim()) { text.focus(); return; }
    state.requests.push({ text: text.value.trim(), date: new Date().toISOString() });
    const saved = persist();
    text.value = '';
    status.textContent = saved ? 'Feedback saved on this device. Thank you.' : 'Feedback kept for this session. Browser storage is unavailable.';
    showEntries();
  });
  showEntries();
  screen.append(form, entries);
}

function section(screen, title, text) {
  const panel = el('section', undefined, 'panel');
  panel.append(el('h2', title), el('p', text));
  screen.append(panel);
}

function reference(apa, title) {
  const item = el('li');
  const start = apa.indexOf(title);
  item.append(document.createTextNode(apa.slice(0, start)), el('em', title), document.createTextNode(apa.slice(start + title.length)));
  return item;
}

function renderAbout() {
  const screen = document.querySelector('#about');
  heading(screen, 'about', 'A familiar spark', 'Ideas for good moments together.');
  section(screen, 'How Silver Lining works', 'A few answers about a life, interests, and everyday needs help us choose three ideas from a sourced activity library. You can ask for a calmer moment, a short activity, or something outdoors. Stage and physical needs always guide the choices.');
  section(screen, 'Why familiar activities can help', 'Familiar skills and routines often stay longer than memory of recent events. Music and photos can bring back feelings and memories. Choices and small successes can support a sense of purpose, enjoyment, and connection.');
  section(screen, 'Your privacy', 'Everything you enter stays in this browser on this device. No accounts, analytics, or tracking. No answers are sent anywhere. Your profile, activity history, requests, and feedback use local storage. Conversation bubbles are kept for this session; profile answers and typed activity requests remain on this device. You can delete saved data in Profile. On a shared device, delete your data when finished. If you turn on Smart mode, the model and the open-source library that runs it are downloaded once from public hosts (Hugging Face and jsDelivr); your answers are still never sent anywhere.');
  section(screen, 'Ideas only, not medical advice', 'Choose what feels comfortable, stay nearby, and stop if an activity causes discomfort. For caregiver support, the Alzheimer’s Foundation of America (AFA) Helpline is 866-232-8484.');
  section(screen, 'A student prototype', "Created for an AP Psychology Alzheimer's Innovation Project. Walter is a fictional sample person. This prototype offers activity ideas for engagement, comfort, and quality of life.");
  const sources = el('section', undefined, 'panel');
  sources.append(el('h2', 'Sources & class presentations'));
  const list = el('ul', undefined, 'references');
  const titles = {
    afa_guide: "Alzheimer's today: A caregiver resource guide for Alzheimer's & dementia-related illnesses",
    afa_stages: "Therapeutic activities for 3 main stages of Alzheimer's disease",
    alz_assoc: 'Activities',
    nia: "Adapting activities for people with Alzheimer's disease",
  };
  for (const source of Object.values(SOURCES)) list.append(reference(source.apa, titles[source.id]));
  list.append(reference("Daly, L. (2026, November 19). Alzheimer's Disease Project Kick-Off. Alzheimer's Foundation of America.", "Alzheimer's Disease Project Kick-Off"),
    reference("Gloeckner, S. (2026, December 1). Alzheimer's and Dementia Care. Peachtree Christian Health.", "Alzheimer's and Dementia Care"));
  sources.append(list);
  screen.append(sources, el('p', disclaimer, 'disclaimer'));
}

function renderRoute() {
  const requested = location.hash.slice(2);
  route = ['welcome', 'chat', 'saved', 'profile', 'feedback', 'about'].includes(requested) ? requested : state.profile ? 'chat' : 'welcome';
  if (location.hash !== `#/${route}`) history.replaceState(null, '', `${location.pathname}${location.search}#/${route}`);
  for (const screen of document.querySelectorAll('.screen')) screen.hidden = screen.id !== route;
  nav.hidden = route === 'welcome';
  for (const link of nav.querySelectorAll('a')) {
    if (link.hash === `#/${route}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (route === 'welcome') renderWelcome();
  else if (route === 'chat') {
    initializeChat();
    redrawMessages();
    renderOptions();
    newest();
  } else if (route === 'saved') renderSaved();
  else if (route === 'profile') renderProfile();
  else if (route === 'feedback') renderFeedback();
  else renderAbout();
  const heading = document.querySelector(`#${route} h1`);
  if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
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
  if (question) {
    if (question.kind === 'text' || question.id === 'occupation') answer(question, text);
    else {
      addMessage(text, 'user');
      input.value = '';
      addMessage('Please tap an option above so we can use the right answer. For several choices, tap Continue when ready.');
    }
  } else {
    input.value = '';
    requestIdeas({ id: 'typed', label: 'Ideas for today', needs: [] }, text);
  }
});

function resizeApp() {
  const viewport = window.visualViewport;
  const height = viewport?.height ?? window.innerHeight;
  document.documentElement.style.setProperty('--phone-scale', Math.min(1, Math.max(0.1, (height - 24) / 844)));
  document.documentElement.style.setProperty('--app-height', `${height}px`);
  document.documentElement.style.setProperty('--viewport-top', `${viewport?.offsetTop ?? 0}px`);
  document.querySelector('#app').classList.toggle('keyboard-open', window.innerWidth <= 520 && height < window.innerHeight * 0.75);
  if (route === 'chat') newest();
}
window.addEventListener('resize', resizeApp);
window.visualViewport?.addEventListener('resize', resizeApp);
window.visualViewport?.addEventListener('scroll', resizeApp);
window.addEventListener('hashchange', renderRoute);
resizeApp();
if (new URLSearchParams(location.search).get('sample') === '1') {
  // Handle the query only once, so refresh/back cannot silently replace a later edit.
  history.replaceState(null, '', `${location.pathname}${location.hash}`);
  trySample();
}
renderRoute();
