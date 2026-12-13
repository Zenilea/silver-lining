# Silver Lining: design

Date: 2026-12-13. Owner: Adhitya. Presentation: 2026-12-14 (class and AFA representatives).

## Intent

Caregivers of people with Alzheimer's spend a lot of time searching for activities, and
generic lists do not fit a specific person. Silver Lining asks the caregiver about the
person they care for (who they were before Alzheimer's: job, hobbies, favourite
activities) and suggests activities that fit that person, through a guided chat with
tappable options, like a customer-support chat.

It is an AP Psychology class prototype (Alzheimer's Innovation Project). The rubric gives
full credit for a conceptual prototype, and warns against overclaiming.

## Goals

- A public link that opens with no sign-in, on a classroom laptop and on a phone.
- A guided chat that builds a profile and returns personalised activity ideas, each with
  a reason it fits this person.
- Private by design: profile and chat never leave the device.
- A small on-device language model as an optional extra, never required.
- Blue theme with clouds in the background. Name: Silver Lining.
- Clean phone-frame screenshots of the main screens for the PowerPoint.

## Non-goals

- Accounts, a server, a database, analytics, app-store packaging.
- Voice input or output.
- Use by the person with Alzheimer's (peer feedback moved the app to caregivers).
- Training or fine-tuning a model (see Future work).

## Anti-goals (a failure even if it works)

- Any claim that activities slow, treat or prevent Alzheimer's. Wording stays on
  engagement, comfort, purpose and quality of life (teacher feedback, rubric note).
- The language model inventing an activity or safety advice.
- A demo that depends on a model download, WebGPU, or fast Wi-Fi.
- Class files (AFA guide PDF, rubric, speaker slides, team notes) in the public repo.
- Real case-study names (Fernando, Kerry) used as demo people.

## Constraints

- Static files only, hosted on GitHub Pages from a new public repo `Zenilea/silver-lining`.
- No build step and no framework: plain HTML, CSS and JavaScript modules.
- Must work fully with the model switched off.
- Due before Monday 2026-12-14.

## Approaches

1. **Guided chat only.** Tappable options, a vetted activity library, a rule-based
   matching engine. Works on every device. No language model, typed text is not understood.
2. **Hybrid (picked).** Approach 1 as the core that always works. On capable devices the
   caregiver can turn on "Smart mode", which downloads a small language model that runs
   in the browser. The model reads typed messages and personalises the wording. It only
   chooses from, and talks about, activities in the vetted library.
3. **Full language model.** The model writes every suggestion. Needs about 1 GB, fails on
   many phones, and can produce made-up or unsafe advice.

Adhitya picked hybrid: the activities already exist in public sources, so nothing needs
to be invented, and the demo cannot fail.

## How it works

### Screens

Phone-shaped layout. On a wide screen the app sits in a centred phone frame over the sky.

1. **Welcome.** Name, one-line promise, "Get started", "Try with a sample person", and a
   short privacy line ("Everything you enter stays on this device").
2. **Chat (main screen).** The assistant asks one question at a time. Each question has
   tappable chips; some allow several choices; a text box is always available.
   Profile questions, from the team's parameter list:
   - what to call the person (first name or nickname)
   - stage: early, middle, late, or "not sure" (with one-line descriptions from the AFA
     kick-off)
   - former occupation (chips for common groups, plus free text)
   - hobbies and interests (multi-select)
   - favourite activity before Alzheimer's (free text, optional)
   - physical limits (walks independently, uses a walker or wheelchair, limited hand use,
     low vision, hard of hearing; multi-select)
   - materials and budget (things at home only, small budget, any)
   - best time of day
   - how long an activity should last
   After the profile, the chat offers quick requests: "Ideas for today", "We have 10
   minutes", "They seem restless", "Something outdoors", "Something calming",
   "Show me different ones".
3. **Suggestion cards** (inside the chat). Three at a time. Each card: title, a
   "Why this fits <name>" line tied to the profile ("He spent 35 years fixing things"),
   time and materials, steps, how to adapt it by stage, a safety note where relevant, the
   source, and three buttons: liked it, not for us, save.
4. **Saved.** Saved and liked activities.
5. **Profile.** View and edit answers. "Delete all my data" button.
6. **Feedback.** "Request a feature or tell us what's missing." Saved on the device only
   in this prototype, and the screen says so.
7. **About.** How it works, privacy, the disclaimer (ideas only, not medical advice; AFA
   Helpline 866-232-8484), a short "Why these activities can help" section in plain
   words, and the APA reference list.

### Activity library

About 40 activities in one data file. Every activity comes from a named public source:
the AFA caregiver resource guide (2026), the AFA therapeutic-activities page, the
Alzheimer's Association activities page, the NIA "adapting activities" page, and the
AdventHealth article (the team's four sources plus the guide). No activity is included
without a source.

Fields per activity: id, title, summary, steps, categories (music, repair and handiwork,
cooking, gardening and nature, arts and crafts, games and puzzles, reading and news,
photos and reminiscence, pets and nurturing, movement, household tasks, outings, sensory
and relaxation, conversation and storytelling), related occupations, suitable stages,
per-stage adaptation, physical needs (seated possible, needs hands, needs vision, needs
hearing), setting (indoor, outdoor), minutes, materials and cost level, good for
(restless, calm, short time), safety note, source.

### Matching engine

A pure function: profile + request + feedback history in, ranked activities out, each
with the reason it matched. Hard filters first (stage, physical limits, budget), then a
score from occupation match, interest match, favourite-activity keywords, time and
duration, the quick request, and past likes and dislikes (liked categories go up,
"not for us" activities are not shown again). The three results must not all be from one
category. Deterministic, so it is testable.

### Smart mode (the on-device model)

- Off by default. The toggle appears only when the browser supports WebGPU. Turning it
  on shows the download size and a progress bar, and says the model is downloaded once
  from the internet and then runs on the device.
- Loaded with WebLLM from a CDN. Model: the smallest instruction model in WebLLM's
  prebuilt list that follows the prompt reliably; the builder confirms the exact model
  ID and size against the current list (candidates: SmolLM2-360M, Qwen2.5-0.5B,
  Llama-3.2-1B).
- Two jobs only:
  1. Turn a typed message into the same structured request the chips produce
     (for example "he's pacing and it's raining" becomes restless + indoor).
  2. Write the two or three friendly sentences that introduce the chosen cards.
- Card content (steps, safety, adaptation, source) is always shown word for word from
  the library. If the model's output is empty, too long or not parseable, the app uses
  the built-in template text. Without Smart mode, typed text is matched by keywords.

### Privacy

Profile, chat, likes, saved items and feedback live in the browser's local storage. The
app makes no network requests with user data. The only external requests are the fonts
or files of the site itself and, if Smart mode is turned on, the one-time model download.

### Look

Sky-blue gradient, soft white clouds drifting slowly in the background (CSS only, and
still when the device asks for reduced motion). White rounded chat bubbles and cards,
large tap targets, large readable text, high contrast. Caregivers are often older and
tired: nothing small, nothing hidden.

## Calls made by Claude after the builder check

- **Library first.** Claude workers write the real activity data file before the app is
  finished. Codex builds against the schema above and three sample entries in parallel.
  Text is written in our own words from the sources, never copied.
- **"Why this fits" line.** A template per matched signal (occupation, interest,
  favourite activity, quick request), filled with the person's name. No pronouns are
  collected or used; sentences use the name.
- **Occupations.** A fixed list of about twelve groups (building and repair, office and
  finance, teaching, health and caring, homemaking and parenting, cooking and food,
  farming and gardening, music and arts, military and public service, sales and retail,
  driving and mechanics, other) with a keyword map for typed text. The builder writes it.
- **Too few results.** Stage and physical limits are never relaxed. The engine relaxes,
  in order: time of day, duration, budget, interests. A test checks the library has at
  least three activities for every stage, with and without "seated only".
- **Tests.** Node 18+, built-in `node --test`, no test framework. The engine and the
  library are pure modules with no browser globals.
- **Delete all my data.** Clears local storage and makes a best-effort removal of the
  downloaded model cache. The screen says what was removed.
- **Sample person.** "Walter", 78, retired building maintenance supervisor, loved
  gardening and big-band music, middle stage, uses a walker. Fictional.

## Who builds what

- Codex: the app code.
- Claude workers: activity content checked against the sources, a safety and wording
  review, and a test of the live link on desktop and phone sizes.
- Claude (lead): design, plan, final review, screenshots.

## Left to the builder

- Exact wording of chat messages, within the tone rules above.
- File layout, CSS details, cloud shapes, icon.
- Exact scoring weights, as long as the tests pass.
- Exact WebLLM model ID.

## Tests

- A Node self-check for the matching engine: hard filters hold, a retired building
  superintendent gets a repair activity first, disliked activities never return, results
  span more than one category, every activity has a source and at least one stage.
- A manual pass of the live link at phone and laptop sizes, model off.

## Future work (for the slides, not built)

- Train a small model on vetted caregiving guidance (fine-tuning or distillation) so it
  understands caregivers better while staying small.
- Review of the activity library by dementia-care professionals.
- Shared, moderated caregiver tips.
