# Silver Lining Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A public, no-sign-in web prototype where a caregiver answers a guided chat about the person they care for and gets personalized, sourced activity ideas, with an optional on-device language model.

**Architecture:** Static site, no build step. A pure matching engine ranks activities from a vetted library against a profile; a chat UI collects the profile with tappable chips and renders suggestion cards; an optional WebLLM model only parses typed text and writes a short intro. All state is in `localStorage`.

**Tech Stack:** HTML, CSS, JavaScript ES modules, Node 18+ built-in test runner (`node --test`), WebLLM 0.2.89 from CDN (Smart mode only), GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-13-silver-lining-design.md`

**Execution (chosen by the owner):** Codex implements Tasks 1, 3, 4 through `codex-delegate`. A Claude Sonnet `builder` writes Task 2. A Claude Opus `reviewer` does Task 6. The lead (Claude) reviews every diff, re-runs `npm test`, commits, publishes and takes screenshots.

## Global Constraints

- No framework, no bundler, no npm dependencies. `package.json` has only `"type": "module"` and `"scripts": {"test": "node --test"}`.
- Works fully with Smart mode off. No network request ever carries user data.
- American English in all app text ("favorite", "personalized").
- Never claim activities slow, treat, cure, prevent or reverse Alzheimer's. Words allowed: engagement, comfort, purpose, connection, enjoyment, quality of life.
- No pronouns for the person being cared for; use the name the caregiver gave.
- Activity text shown on a card comes word for word from `js/activities.js`. The model never writes steps, adaptations or safety notes.
- User-entered text is inserted with `textContent`, never `innerHTML`.
- Every activity cites one source id from `js/sources.js`. AdventHealth is not a source (the page could not be read).
- Stage and physical-limit filters are never relaxed.
- Class files (`*.pdf`, `*.docx`, `*.pptx`, `Alzheimers Project.md`) stay ignored by git.
- Layout: phone-shaped; on screens wider than 520px the app sits in a centered phone frame (390 x 844) over the sky. Minimum body text 17px, minimum tap target 48px, text contrast at least 4.5:1. Cloud animation stops under `prefers-reduced-motion`.
- Codex does not commit. The lead commits after review.

## Review Focus

1. Every limit selected + late stage + `home` budget + 10 minutes: the caregiver still gets three ideas, none breaking stage or limits. (Task 1 test, Task 2 test)
2. Name or free text containing HTML such as `<img src=x onerror=alert(1)>`: shown as text, nothing runs. (Task 3 test)
3. Corrupt, old or missing `localStorage`, or storage blocked: the app opens on Welcome, no blank screen. (Task 3 test)
4. "Show me different ones" pressed until nothing new is left: a friendly "you've seen every idea that fits" message with a "start over" chip, no empty reply. (Task 1 test, Task 3)
5. Smart mode download fails, WebGPU is missing, or the model returns junk: the switch goes back to off with a plain message and the chat keeps working with template text. (Task 4 test)

## File Structure

| File | Responsibility |
|---|---|
| `index.html` | Shell: sky background, phone frame, screen containers, nav |
| `css/styles.css` | Theme, clouds, chat, cards, chips |
| `js/taxonomy.js` | Shared vocabulary: ids, labels, keyword maps, sample profile |
| `js/engine.js` | `suggest`, `parseNeeds`, `occupationGroup` (pure) |
| `js/activities.js` | `ACTIVITIES` library (content) |
| `js/sources.js` | `SOURCES` with APA strings |
| `js/storage.js` | Load, save, clear state |
| `js/chat.js` | Question script and chat state machine (pure, no DOM) |
| `js/app.js` | Routing, rendering, events |
| `js/smart-guard.js` | Validate model output (pure) |
| `js/smart.js` | WebLLM loading and calls |
| `tests/*.test.js`, `tests/fixtures.js` | Node tests |
| `README.md`, `.nojekyll`, `package.json` | Repo basics |

---

### Task 1: Vocabulary and matching engine (Codex)

**Files:** Create `package.json`, `js/taxonomy.js`, `js/engine.js`, `tests/fixtures.js`, `tests/engine.test.js`.

**Interfaces produced** (exact names; Tasks 2 to 4 rely on them):

`js/taxonomy.js` exports:
- `STAGES = ['early','middle','late']` (a profile may also hold `'unsure'`, which the engine treats as `'middle'`)
- `CATEGORIES`: `{id,label}` for `music` Music, `repair` Fixing and building, `cooking` Cooking and baking, `nature` Gardening and nature, `arts` Arts and crafts, `games` Games and puzzles, `reading` Reading and news, `reminiscence` Photos and memories, `nurturing` Pets and nurturing, `movement` Movement, `household` Household tasks, `outings` Outings, `sensory` Sensory and relaxation, `conversation` Conversation and stories
- `OCCUPATIONS`: `{id,label,keywords[]}` for `building_repair`, `office_finance`, `teaching`, `health_caring`, `homemaking`, `cooking_food`, `farming_gardening`, `music_arts`, `military_public`, `sales_retail`, `driving_mechanics`, `other`
- `LIMITS`: `{id,label}` for `mobility` Uses a walker or wheelchair, `hands` Limited use of hands, `vision` Low vision, `hearing` Hard of hearing
- `BUDGETS = ['home','small','any']`, `TIMES = ['morning','afternoon','evening','any']`, `MINUTES = [10,20,30,60]`
- `NEEDS = ['short','restless','calm','outdoor','indoor']` and `NEED_KEYWORDS` (need id to keyword list, for typed text)
- `SAMPLE_PROFILE = { name:'Walter', stage:'middle', occupation:{group:'building_repair', text:'Building maintenance supervisor'}, interests:['nature','music'], favorite:'Tending the vegetable garden', limits:['mobility'], budget:'home', timeOfDay:'morning', minutes:30 }`

Activity shape (Task 2 writes these, fixtures mirror it):
`{ id, title, summary, steps: string[], categories: string[], occupations: string[], stages: string[], adapt: {early?,middle?,late?}, seated: boolean, needsHands: boolean, needsVision: boolean, needsHearing: boolean, setting: 'indoor'|'outdoor'|'either', minutes: [min,max], materials: string[], cost: 0|1|2, goodFor: ('restless'|'calm'|'short')[], keywords: string[], safety: string|null, source: string }`

`js/engine.js` exports:
- `suggest(profile, request, feedback, activities, count = 3)` returns `{ picks: Array<{activity, reasons: string[]}>, relaxed: string[], exhausted: boolean }`. `request = { needs: string[], exclude: string[] }`. `feedback = { liked: string[], disliked: string[], saved: string[] }`. `reasons[0]` is the headline sentence and contains `profile.name`.
- `parseNeeds(text)` returns `string[]` (subset of `NEEDS`, keyword match, case-insensitive).
- `occupationGroup(text)` returns an `OCCUPATIONS` id (`'other'` when nothing matches).

Rules: hard filters are stage (`'unsure'` as `'middle'`), limits (`mobility` requires `seated`; `hands`, `vision`, `hearing` exclude `needsHands`, `needsVision`, `needsHearing`), `disliked`, and `request.exclude`. Soft filters, relaxed in this order when fewer than `count` remain and reported in `relaxed`: `timeOfDay`, `minutes` (activity `minutes[0]` must be at most `profile.minutes`; need `short` means at most 10), `budget` (`home` cost 0, `small` cost at most 1), `needs` outdoor/indoor. Score: occupation match highest, then favorite-text keyword overlap, interests, needs (`restless`, `calm`, `short` via `goodFor`), liked categories; `evening` favors `calm`. No three picks from one single category when alternatives exist. `exhausted` is true when fewer than `count` remain after all relaxing. Deterministic: ties break by `id`.

- [ ] **Step 1:** Write `tests/fixtures.js` (about 12 fixture activities covering every stage, seated and not, each cost) and `tests/engine.test.js` with these tests:
  - `walter gets a repair activity first`: `suggest(SAMPLE_PROFILE, {needs:[],exclude:[]}, empty, FIXTURES).picks[0].activity.categories` includes `'repair'`, and its `seated` is `true`.
  - `stage and limits are never broken`: for every stage x every subset of limits, every pick has the stage in `stages` and passes each limit rule.
  - `disliked and excluded never return`.
  - `picks span more than one category`.
  - `relaxes soft filters in order and reports them`: a profile with `minutes:10`, `budget:'home'` over fixtures that need relaxing returns 3 picks and a non-empty `relaxed`.
  - `exhausted when nothing is left`: excluding every fixture id returns `picks: []`, `exhausted: true`.
  - `headline reason contains the name`, and no reason contains `he`, `she`, `his`, `her` as whole words.
  - `unsure stage behaves as middle`.
  - `parseNeeds("he's pacing and it's raining")` equals `['restless','indoor']` in `NEEDS` order; `parseNeeds('')` equals `[]`.
  - `occupationGroup('Building superintendent')` is `'building_repair'`; `occupationGroup('accountant')` is `'office_finance'`; `occupationGroup('zzz')` is `'other'`.
- [ ] **Step 2:** Run `npm test`; expect failures for missing modules.
- [ ] **Step 3:** Implement `js/taxonomy.js` and `js/engine.js`.
- [ ] **Step 4:** Run `npm test`; expect all pass.
- [ ] **Step 5:** Lead reviews and commits.

### Task 2: Activity library and sources (Claude Sonnet builder, parallel with Task 1)

**Files:** Create `js/activities.js`, `js/sources.js`, `tests/library.test.js`.

**Consumes:** the activity shape and ids from Task 1; the research notes file handed over in the brief (the only permitted content source).

**Produces:** `export const ACTIVITIES` (about 40 entries) and `export const SOURCES = { afa_guide, afa_stages, alz_assoc, nia }`, each `{ id, short, apa, url|null }`.

Content rules: every activity is traceable to the research notes and written in our own words; steps are short imperative sentences (3 to 6); `adapt` has an entry for each stage in `stages`; `safety` is set wherever tools, heat, sharp objects, small objects, water, going outdoors, food or animals are involved; no activity uses real tools or heat in the late stage. Coverage: at least 3 activities for every stage, and at least 3 with `seated: true` and `cost: 0` for every stage; every category and every occupation id except `other` appears at least once; at least one `seated`, `cost: 0`, middle-stage `repair` activity tied to `building_repair`.

- [ ] **Step 1:** Write `tests/library.test.js`: ids unique and kebab-case; every field present with the right type; every `categories`, `occupations`, `stages`, `goodFor` value exists in `js/taxonomy.js`; `source` is a key of `SOURCES`; `adapt` covers `stages`; `minutes[0] <= minutes[1]`; the coverage counts above; `suggest(SAMPLE_PROFILE, {needs:[],exclude:[]}, empty, ACTIVITIES).picks[0].activity.categories` includes `'repair'`; for every stage x every subset of limits x every budget, `suggest` returns 3 picks; no activity text matches `/\b(cure|slow|prevent|reverse|treat)/i`.
- [ ] **Step 2:** Write `js/sources.js` and `js/activities.js`.
- [ ] **Step 3:** Run `npm test` once Task 1 has landed; expect all pass.
- [ ] **Step 4:** Lead reviews against the research notes and commits.

### Task 3: App shell, chat and screens (Codex, after Tasks 1 and 2)

**Files:** Create `index.html`, `css/styles.css`, `js/storage.js`, `js/chat.js`, `js/app.js`, `tests/chat.test.js`, `tests/storage.test.js`, `README.md`, `.nojekyll`.

**Consumes:** everything exported by Tasks 1 and 2.

**Produces:**
- `js/storage.js`: `loadState(storage = globalThis.localStorage)`, `saveState(state, storage)`, `clearState(storage)`. Key `silverlining.v1`. State: `{ profile|null, feedback:{liked,disliked,saved}, shown: string[], requests: {text,date}[], smart: {on:boolean, size:'small'|'better'} }`. `loadState` returns a fresh default on missing, corrupt or wrong-shape data and when storage throws.
- `js/chat.js`: `QUESTIONS` (ordered list, each `{ id, prompt(profile), kind:'text'|'single'|'multi', options?, optional? }`), `nextQuestion(profile)`, `applyAnswer(profile, questionId, value)`, `QUICK_REQUESTS` (`{id,label,needs}`), `introTemplate(profile, picks, relaxed)`.
- Routes by hash: `#/welcome`, `#/chat`, `#/saved`, `#/profile`, `#/feedback`, `#/about`. `?sample=1` loads `SAMPLE_PROFILE` without saving over an existing profile unless the caregiver confirms, then shows the chat with "Ideas for today" already answered.

Question order and chips: name (text) ; stage (single: Early, Middle, Late, Not sure, each with a one-line description) ; occupation (single chips from `OCCUPATIONS` labels plus typed text, mapped with `occupationGroup`) ; interests (multi from `CATEGORIES`) ; favorite activity (text, optional, "Skip") ; limits (multi from `LIMITS` plus "None of these") ; budget (single: Things we already have, A small budget, Anything) ; time of day (single) ; minutes (single: About 10, 20, 30, 60 minutes).
Quick requests: Ideas for today `[]`, We have 10 minutes `['short']`, Feeling restless `['restless']`, Something outdoors `['outdoor']`, Something calming `['calm']`, Show me different ones (repeat last needs, exclude `shown`).

Screens as in the spec. Card: title, "Why this fits {name}" with `reasons`, time, materials, numbered steps, "At this stage" adaptation for the profile's stage, safety note, source short name, buttons Liked it / Not for us / Save. When `relaxed` is non-empty the intro says which preference was loosened. When `exhausted`, show the Review Focus 4 message. About: how it works, privacy, "ideas only, not medical advice", AFA Helpline 866-232-8484, a short plain-language "Why familiar activities can help" section (familiar skills and routines often stay longer than memory of recent events; music and photos can bring back feelings and memories; choices and small successes support a sense of purpose), and the APA list from `SOURCES`. Profile: edit answers, "Delete all my data". Feedback: text box, saved to `requests`, with the line "Saved on this device only in this prototype."

- [ ] **Step 1:** Write `tests/storage.test.js` (round trip with a fake storage object; corrupt JSON, wrong shape, and a storage whose `getItem` throws all return the default state) and `tests/chat.test.js` (answering every question in order yields a complete profile equal in shape to `SAMPLE_PROFILE`; `nextQuestion` of a complete profile is `null`; `applyAnswer` with `'<img src=x onerror=alert(1)>'` as name stores the string unchanged; `introTemplate` contains the name and none of `cure|slow|prevent|reverse|treat`).
- [ ] **Step 2:** Run `npm test`; expect the new tests to fail.
- [ ] **Step 3:** Implement the files.
- [ ] **Step 4:** Run `npm test`; expect all pass. Run `node --check` on every file in `js/`.
- [ ] **Step 5:** Lead opens the app in a browser at 390 px and 1366 px, walks the whole flow, tries the HTML-in-name input, then commits.

### Task 4: Smart mode (Codex, after Task 5 has a working link)

**Files:** Create `js/smart-guard.js`, `js/smart.js`, `tests/smart-guard.test.js`. Modify `js/app.js`, `index.html`, `css/styles.css`.

**Produces:**
- `js/smart-guard.js`: `validNeeds(value)` returns a `NEEDS` subset or `null` (accepts `{needs:[...]}` only; unknown ids, non-arrays and non-objects give `null`); `validIntro(text, name)` returns the trimmed text or `null` when empty, over 400 characters, missing `name`, or matching `/\b(cure|slow|prevent|reverse|treat|medic|dose|diagnos)/i`.
- `js/smart.js`: `MODELS = { small: {label:'Small', mb:210, f16:'SmolLM2-360M-Instruct-q4f16_1-MLC', f32:'SmolLM2-360M-Instruct-q4f32_1-MLC'}, better: {label:'Better', mb:710, f16:'Llama-3.2-1B-Instruct-q4f16_1-MLC', f32:'Llama-3.2-1B-Instruct-q4f32_1-MLC'} }`; `isSupported()` (true when `navigator.gpu` exists and `requestAdapter()` returns an adapter); `load(size, onProgress)`; `parseRequest(text)` returns `Promise<string[]|null>`; `writeIntro(profile, picks)` returns `Promise<string|null>`; `unload()` (also deletes the cached model, best effort).

Details: import with `await import('https://esm.run/@mlc-ai/web-llm@0.2.89')`. Pick the `f16` id when the adapter has the `shader-f16` feature, else `f32`. Confirm the id exists in `webllm.prebuiltAppConfig.model_list` before loading. `parseRequest` asks for JSON `{ "needs": [...] }` using WebLLM's JSON response format (with a schema if this version supports it), temperature 0, then `validNeeds`. `writeIntro` sends only the name, stage, occupation text and the picked titles; asks for two warm sentences under 60 words that mention the name and none of the banned words; `max_tokens` 90, temperature 0.4; then `validIntro`. Any `null` or thrown error means the app uses `parseNeeds` and `introTemplate`. UI: a "Smart mode" row in Profile, shown only when `isSupported()`; choosing Small or Better shows the download size, the line "Downloaded once from the internet, then runs on this device. Your answers are never sent anywhere.", and a progress bar. On failure the switch returns to off with "Smart mode couldn't start on this device. Everything else still works."

- [ ] **Step 1:** Write `tests/smart-guard.test.js`: `validNeeds({needs:['calm','indoor']})` is `['calm','indoor']`; `validNeeds({needs:['fly']})`, `validNeeds('calm')`, `validNeeds(null)` are `null`; `validIntro('Walter may enjoy these.', 'Walter')` returns the text; an intro with "slow the disease", an empty string, a 401-character string and one missing the name each return `null`.
- [ ] **Step 2:** Run `npm test`; expect failures.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test`; expect all pass.
- [ ] **Step 5:** Lead turns Smart mode on in a real WebGPU browser, types "it's raining and we only have a few minutes", checks the cards and intro, then tests a blocked download (offline) and commits.

### Task 5: Publish (lead, after Task 3)

- [ ] Create public repo `Zenilea/silver-lining`; confirm `git ls-files` lists no class files; push `master`.
- [ ] Enable GitHub Pages from `master`, folder `/`.
- [ ] Open `https://zenilea.github.io/silver-lining/` and `?sample=1` signed out; expect the Welcome screen and Walter's suggestions.

### Task 6: Independent review (Claude Opus reviewer, after Task 4)

- [ ] Read-only review of the whole repo against the spec and Global Constraints: safety and accuracy of every activity against the research notes, overclaiming words, pronouns, XSS paths, storage failure paths, Smart mode fallbacks. Findings go back to the implementer that wrote the code; lead re-verifies and commits.

### Task 7: Screenshots (lead)

- [ ] Capture 390 x 844 PNGs of Welcome, a chat question with chips, suggestion cards for Walter, an opened card, Saved, Profile with Smart mode, Feedback, About; plus one 1366 x 768 desktop view. Save to `screenshots/` in the repo and hand the folder path to the owner.
