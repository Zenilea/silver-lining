# Silver Lining

**Ideas for good moments together.** A student prototype for an AP Psychology Alzheimer's Innovation Project, made for caregivers of people with Alzheimer's.

Live app: https://zenilea.github.io/silver-lining/

A guided chat asks about a person's past work, interests, favorite activity, stage, physical needs, budget, and available time. A matching engine selects three personalized ideas from a sourced activity library. Each card explains why it fits and includes materials, steps, stage adaptations, a safety note when relevant, and a source. Caregivers can like, dismiss, or save ideas, edit the profile, and keep feedback on the device.

Try the fictional sample person, Walter, with the Welcome button or https://zenilea.github.io/silver-lining/?sample=1. Replacing a different saved profile requires confirmation.

## Run locally

Serve the repository with any static server, then open the local address in a browser. For example:

```sh
python -m http.server 8765
```

On Windows, use `py -3 -m http.server 8765`. Open http://localhost:8765/. Alternatively, use `npx serve`. Opening the HTML directly as a file does not support JavaScript modules in many browsers.

The app uses plain HTML, CSS, and JavaScript ES modules. No build step, framework, runtime dependencies, external assets, or language model is required.

Typed messages first use keywords and words from the activity library; an optional on-device model helps only when neither finds a match. Small adds a one-label request classifier, while Better also personalizes introductions for requests without a need or library match; both keep activity steps and safety notes unchanged. Turn it on in Profile to download Small (about 210 MB) or Better (about 710 MB); answers stay on the device and downloads never start automatically.

## Tests

With Node.js 18 or newer:

```sh
npm test
```

If PowerShell blocks `npm.ps1`, use `npm.cmd test`. Tests use Node's built-in runner and cover the matching engine, activity library, chat questions, and storage. No package installation is necessary.

## Privacy

Everything entered stays on the device. There are no accounts, analytics, tracking, or network requests carrying user data. The profile, likes, dislikes, saved activities, shown activity ids, typed activity requests, and feedback are saved in this browser's local storage under `silverlining.v1`. Chat bubbles are kept for the current session; the profile and typed requests persist. Feedback is saved locally and is not sent to the creators.

If storage is blocked or full, the app continues in memory and displays a notice. Data may be lost when the page closes. Profile → Delete all my data asks for confirmation and clears the app's storage key. Other websites' or apps' data is not removed. Delete your data after using a shared device.

## Disclaimer

Ideas only, not medical advice. A student prototype for an AP Psychology Alzheimer's Innovation Project. Choose activities that feel comfortable, stay nearby, and stop if an activity causes discomfort. For caregiver support, the Alzheimer's Foundation of America (AFA) Helpline is 866-232-8484.

## Sources and class presentations

- Alzheimer's Foundation of America. (2026). *Alzheimer's today: A caregiver resource guide for Alzheimer's & dementia-related illnesses.* *Alzheimer's Today, 21*(2).
- Alzheimer's Foundation of America. (n.d.). *Therapeutic activities for 3 main stages of Alzheimer's disease.* https://alzfdn.org/therapeutic-activities-for-3-main-stages-of-alzheimers-disease/
- Alzheimer's Association. (n.d.). *Activities.* https://www.alz.org/help-support/caregiving/daily-care/activities
- National Institute on Aging. (2024, July 8). *Adapting activities for people with Alzheimer's disease.* U.S. Department of Health and Human Services, National Institutes of Health. https://www.nia.nih.gov/health/alzheimers-caregiving/adapting-activities-people-alzheimers-disease
- Daly, L. (2026, November 19). *Alzheimer's Disease Project Kick-Off.* Alzheimer's Foundation of America.
- Gloeckner, S. (2026, December 1). *Alzheimer's and Dementia Care.* Peachtree Christian Health.
